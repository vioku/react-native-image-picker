package com.margelo.nitro.vioku.reactnativeimagepicker

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import kotlin.math.max
import kotlin.math.roundToInt

internal object ImageProcessor {
  private const val THUMBHASH_MAX_DIM = 100

  fun inspectFile(file: File): NativeImageInfo {
    if (!file.exists() || !file.isFile) {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Image file not found: ${file.path}")
    }

    val header = MediaStorageHelper.readLeadingBytes(file)
    val format = ImageMath.detectFormatFromHeader(header)
    val mimeType = ImageMath.mimeTypeForFormat(format)

    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)

    val exifData = readExif(file)
    val rawW = max(0, bounds.outWidth)
    val rawH = max(0, bounds.outHeight)
    val swapped = ImageMath.isExifRotated90Or270(exifData.orientation)

    return NativeImageInfo(
      format = format,
      mimeType = mimeType,
      width = (if (swapped) rawH else rawW).toDouble(),
      height = (if (swapped) rawW else rawH).toDouble(),
      fileSize = file.length().toDouble(),
      orientation = exifData.orientation.toDouble(),
      hasExif = exifData.hasExif,
      timestamp = exifData.timestamp,
    )
  }

  fun processFile(
    context: Context,
    sourceFile: File,
    options: NativeImageProcessOptions,
    extra: Boolean = false,
    originalPath: String? = null,
    displayName: String? = null,
    deleteSourceIfReplaced: Boolean = false,
  ): NativeAsset {
    if (!sourceFile.exists() || !sourceFile.isFile) {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Image file not found: ${sourceFile.path}")
    }

    if (options.format == ImageOutputFormat.HEIC) {
      throw pickerError(
        ErrorCodes.UNSUPPORTED_MEDIA,
        "HEIC encoding is not natively supported on Android. Use 'jpeg', 'png', 'webp', or 'preserve'.",
      )
    }

    val info = inspectFile(sourceFile)
    val srcW = info.width.toInt()
    val srcH = info.height.toInt()
    val orientation = info.orientation.toInt()
    val (targetW, targetH) = ImageMath.computeTargetDimensions(
      srcWidth = srcW,
      srcHeight = srcH,
      maxWidth = options.maxWidth.toInt(),
      maxHeight = options.maxHeight.toInt(),
    )

    val needsResize = srcW > 0 && srcH > 0 && (targetW != srcW || targetH != srcH)
    val initialTargetFormat = resolveTargetFormat(info.format, options, willReencode = false)
    val needsFormatChange = initialTargetFormat != info.format
    val needsQualityReencode = options.quality != null &&
      (initialTargetFormat == DetectedImageFormat.JPEG ||
        initialTargetFormat == DetectedImageFormat.WEBP ||
        initialTargetFormat == DetectedImageFormat.HEIC)
    // Fail-closed privacy: when stripExif is requested, ALWAYS strip regardless of heuristic hasExif.
    val needsExifStrip = options.stripExif
    val isGifPassthrough = info.format == DetectedImageFormat.GIF &&
      !needsResize && !needsFormatChange && !needsExifStrip
    val canLosslessStripJpeg = needsExifStrip &&
      !needsResize &&
      !needsFormatChange &&
      !needsQualityReencode &&
      info.format == DetectedImageFormat.JPEG &&
      orientation == ExifInterface.ORIENTATION_NORMAL

    var finalFile = sourceFile
    var finalW = srcW
    var finalH = srcH
    var finalFormat = info.format
    var thumbHashStr: String? = null
    var handledLosslessly = false

    if (canLosslessStripJpeg) {
      val outFile = MediaStorageHelper.createTempFile(context, "jpg")
      if (JpegMetadataStripper.stripToFile(sourceFile, outFile)) {
        finalFile = outFile
        finalFormat = DetectedImageFormat.JPEG
        handledLosslessly = true
        if (deleteSourceIfReplaced && sourceFile != finalFile) {
          sourceFile.delete()
        }
      } else {
        outFile.delete()
      }
    }

    val needsReencode = !handledLosslessly && !isGifPassthrough &&
      (needsResize || needsFormatChange || needsQualityReencode || needsExifStrip)

    if (needsReencode) {
      val targetFormat = resolveTargetFormat(info.format, options, willReencode = true)
      val bitmap = decodeOrientedBitmap(
        file = sourceFile,
        srcW = srcW,
        srcH = srcH,
        targetW = if (targetW > 0) targetW else srcW,
        targetH = if (targetH > 0) targetH else srcH,
        orientation = orientation,
      )
      try {
        finalW = bitmap.width
        finalH = bitmap.height
        if (options.thumbHash) {
          thumbHashStr = computeThumbHashFromBitmap(bitmap)
        }

        val ext = ImageMath.extensionForFormat(targetFormat)
        val outFile = MediaStorageHelper.createTempFile(context, ext)
        val fallbackQuality = if (info.format == DetectedImageFormat.HEIC) 0.92 else 0.95
        val qualityInt = ImageMath.clampQuality(options.quality, fallback = fallbackQuality)

        val compressed = try {
          FileOutputStream(outFile).use { stream ->
            bitmap.compress(resolveCompressFormat(targetFormat), qualityInt, stream)
          }
        } catch (e: Exception) {
          outFile.delete()
          throw pickerError(ErrorCodes.ENCODE_FAILED, "Failed to encode image: ${e.message}", e)
        }

        if (!compressed) {
          outFile.delete()
          throw pickerError(ErrorCodes.ENCODE_FAILED, "Bitmap compression returned false.")
        }

        finalFile = outFile
        finalFormat = targetFormat
      } finally {
        bitmap.recycle()
      }

      if (deleteSourceIfReplaced && sourceFile != finalFile) {
        sourceFile.delete()
      }
    } else if (options.thumbHash) {
      thumbHashStr = computeThumbHashFromFile(finalFile, finalW, finalH, orientation)
    }

    val finalMimeType = ImageMath.mimeTypeForFormat(finalFormat)
    val base64 = if (options.base64) MediaStorageHelper.readFileToBase64(finalFile) else null
    val bytes = if (options.bytes) MediaStorageHelper.readFileToDirectArrayBuffer(finalFile) else null
    val sha256 = if (options.sha256) MediaStorageHelper.computeSha256Hex(finalFile) else null

    val effectiveFileName = resolveFinalFileName(displayName, finalFile, finalFormat)

    return NativeAsset(
      kind = NativeAssetKind.IMAGE,
      uri = Uri.fromFile(finalFile).toString(),
      fileName = effectiveFileName,
      mimeType = finalMimeType,
      fileSize = finalFile.length().toDouble(),
      width = finalW.toDouble(),
      height = finalH.toDouble(),
      originalPath = originalPath,
      timestamp = if (extra) info.timestamp else null,
      id = if (extra) (displayName ?: finalFile.name) else null,
      base64 = base64,
      bytes = bytes,
      thumbHash = thumbHashStr,
      sha256 = sha256,
      duration = null,
      bitrate = null,
    )
  }

  private fun resolveTargetFormat(
    sourceFormat: DetectedImageFormat,
    options: NativeImageProcessOptions,
    willReencode: Boolean,
  ): DetectedImageFormat {
    return when (options.format) {
      ImageOutputFormat.JPEG -> DetectedImageFormat.JPEG
      ImageOutputFormat.PNG -> DetectedImageFormat.PNG
      ImageOutputFormat.WEBP -> DetectedImageFormat.WEBP
      ImageOutputFormat.HEIC -> DetectedImageFormat.HEIC
      ImageOutputFormat.PRESERVE -> {
        if (sourceFormat == DetectedImageFormat.HEIC && (!options.preserveHeic || willReencode)) {
          // Android has no native HEIC encoder; when re-encoding is required, emit JPEG so mime/ext match bytes.
          DetectedImageFormat.JPEG
        } else if (sourceFormat == DetectedImageFormat.GIF && willReencode) {
          // Android Bitmap.compress has no GIF encoder; encode as PNG so mime/ext match bytes and alpha is preserved.
          DetectedImageFormat.PNG
        } else if (sourceFormat == DetectedImageFormat.UNKNOWN || sourceFormat == DetectedImageFormat.AVIF) {
          DetectedImageFormat.JPEG
        } else {
          sourceFormat
        }
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun resolveCompressFormat(format: DetectedImageFormat): Bitmap.CompressFormat {
    return when (format) {
      DetectedImageFormat.PNG -> Bitmap.CompressFormat.PNG
      DetectedImageFormat.WEBP -> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          Bitmap.CompressFormat.WEBP_LOSSY
        } else {
          Bitmap.CompressFormat.WEBP
        }
      }
      else -> Bitmap.CompressFormat.JPEG
    }
  }

  private fun decodeOrientedBitmap(
    file: File,
    srcW: Int,
    srcH: Int,
    targetW: Int,
    targetH: Int,
    orientation: Int,
  ): Bitmap {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      try {
        val source = ImageDecoder.createSource(file)
        return ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
          decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
          if (targetW > 0 && targetH > 0) {
            decoder.setTargetSize(targetW, targetH)
          }
        }
      } catch (e: Exception) {
        // Fall through to BitmapFactory fallback if ImageDecoder rejects an edge-case file
      }
    }

    val sampleSize = ImageMath.computeInSampleSize(srcW, srcH, targetW, targetH)
    val decodeOpts = BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }

    val decoded = BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
      ?: throw pickerError(ErrorCodes.DECODE_FAILED, "Unable to decode image file: ${file.name}")

    val oriented = applyExifOrientation(decoded, orientation)
    if (oriented !== decoded) {
      decoded.recycle()
    }

    if (targetW > 0 && targetH > 0 && (oriented.width != targetW || oriented.height != targetH)) {
      val scaled = Bitmap.createScaledBitmap(oriented, targetW, targetH, true)
      if (scaled !== oriented) {
        oriented.recycle()
      }
      return scaled
    }

    return oriented
  }

  private fun applyExifOrientation(bitmap: Bitmap, orientation: Int): Bitmap {
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1f, 1f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> {
        matrix.setRotate(180f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        matrix.setRotate(90f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90f)
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        matrix.setRotate(-90f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(-90f)
      else -> return bitmap
    }
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
  }

  private fun computeThumbHashFromFile(
    file: File,
    srcW: Int,
    srcH: Int,
    orientation: Int,
  ): String? {
    val (thumbW, thumbH) = ImageMath.computeTargetDimensions(
      srcW,
      srcH,
      THUMBHASH_MAX_DIM,
      THUMBHASH_MAX_DIM,
    )
    if (thumbW <= 0 || thumbH <= 0) return null

    val bitmap = decodeOrientedBitmap(file, srcW, srcH, thumbW, thumbH, orientation)
    return try {
      computeThumbHashFromBitmap(bitmap)
    } finally {
      bitmap.recycle()
    }
  }

  private fun computeThumbHashFromBitmap(bitmap: Bitmap): String {
    val maxSide = max(bitmap.width, bitmap.height)
    val scaled = if (maxSide > THUMBHASH_MAX_DIM) {
      val scale = THUMBHASH_MAX_DIM.toFloat() / maxSide.toFloat()
      val w = max(1, (bitmap.width * scale).roundToInt())
      val h = max(1, (bitmap.height * scale).roundToInt())
      Bitmap.createScaledBitmap(bitmap, w, h, true)
    } else {
      bitmap
    }

    val rgbaBitmap = if (scaled.config != Bitmap.Config.ARGB_8888) {
      scaled.copy(Bitmap.Config.ARGB_8888, false)
    } else {
      scaled
    }

    return try {
      val buffer = ByteBuffer.allocate(rgbaBitmap.width * rgbaBitmap.height * 4)
      rgbaBitmap.copyPixelsToBuffer(buffer)
      val hashBytes = ThumbHash.rgbaToThumbHash(rgbaBitmap.width, rgbaBitmap.height, buffer.array())
      Base64.encodeToString(hashBytes, Base64.NO_WRAP)
    } finally {
      if (rgbaBitmap !== scaled) rgbaBitmap.recycle()
      if (scaled !== bitmap) scaled.recycle()
    }
  }

  private data class ExifSummary(
    val orientation: Int,
    val hasExif: Boolean,
    val timestamp: String?,
  )

  private fun readExif(file: File): ExifSummary {
    return try {
      val exif = ExifInterface(file)
      val orientation = exif.getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL,
      )
      val rawDate = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)
        ?: exif.getAttribute(ExifInterface.TAG_DATETIME)
      val hasExif = orientation != ExifInterface.ORIENTATION_UNDEFINED &&
        (
          orientation != ExifInterface.ORIENTATION_NORMAL ||
            rawDate != null ||
            exif.getAttribute(ExifInterface.TAG_MAKE) != null ||
            exif.getAttribute(ExifInterface.TAG_MODEL) != null ||
            exif.getAttribute(ExifInterface.TAG_GPS_LATITUDE) != null ||
            exif.getAttribute(ExifInterface.TAG_GPS_LONGITUDE) != null
          )
      ExifSummary(
        orientation = if (orientation == ExifInterface.ORIENTATION_UNDEFINED) {
          ExifInterface.ORIENTATION_NORMAL
        } else {
          orientation
        },
        hasExif = hasExif,
        timestamp = ImageMath.parseExifTimestampToIsoUtc(rawDate),
      )
    } catch (_: Exception) {
      ExifSummary(
        orientation = ExifInterface.ORIENTATION_NORMAL,
        hasExif = false,
        timestamp = null,
      )
    }
  }

  private fun resolveFinalFileName(
    displayName: String?,
    finalFile: File,
    finalFormat: DetectedImageFormat,
  ): String {
    val ext = ImageMath.extensionForFormat(finalFormat)
    val base = displayName?.trim()?.takeIf { it.isNotEmpty() } ?: return finalFile.name
    val dot = base.lastIndexOf('.')
    return if (dot > 0) "${base.substring(0, dot)}.$ext" else "$base.$ext"
  }
}
