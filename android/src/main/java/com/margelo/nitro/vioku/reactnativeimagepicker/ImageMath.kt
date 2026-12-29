package com.margelo.nitro.vioku.reactnativeimagepicker

import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pure JVM-testable image geometry, magic-byte sniffing, clamping, and timestamp utilities.
 */
internal object ImageMath {
  private const val MAX_SELECTION_LIMIT = 1_000
  private const val DEFAULT_HEIC_JPEG_QUALITY = 0.92

  private val HEIC_BRANDS = setOf("heic", "heix", "hevc", "hevx", "mif1", "msf1", "heis", "heim")
  private val AVIF_BRANDS = setOf("avif", "avis")

  /**
   * Computes aspect-ratio-preserving target dimensions without upscaling.
   * Supports single-axis (`maxWidth > 0` OR `maxHeight > 0`) and dual-axis constraints.
   */
  fun computeTargetDimensions(
    srcWidth: Int,
    srcHeight: Int,
    maxWidth: Int,
    maxHeight: Int,
  ): Pair<Int, Int> {
    if (srcWidth <= 0 || srcHeight <= 0) {
      return 0 to 0
    }
    if (maxWidth <= 0 && maxHeight <= 0) {
      return srcWidth to srcHeight
    }

    val widthScale = if (maxWidth > 0) maxWidth.toDouble() / srcWidth.toDouble() else 1.0
    val heightScale = if (maxHeight > 0) maxHeight.toDouble() / srcHeight.toDouble() else 1.0
    val scale = min(1.0, min(widthScale, heightScale))

    if (scale >= 1.0) {
      return srcWidth to srcHeight
    }

    val targetW = max(1, (srcWidth * scale).roundToInt())
    val targetH = max(1, (srcHeight * scale).roundToInt())
    return targetW to targetH
  }

  /**
   * Computes power-of-2 subsampling factor for `BitmapFactory.Options.inSampleSize`
   * so large images (48MP+) decode safely without OOM.
   */
  fun computeInSampleSize(
    srcWidth: Int,
    srcHeight: Int,
    targetWidth: Int,
    targetHeight: Int,
  ): Int {
    if (srcWidth <= 0 || srcHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
      return 1
    }

    var sampleSize = 1
    val halfWidth = srcWidth / 2
    val halfHeight = srcHeight / 2

    while ((halfWidth / sampleSize) >= targetWidth && (halfHeight / sampleSize) >= targetHeight) {
      sampleSize *= 2
    }
    return sampleSize
  }

  /**
   * Safely clamps a JS `Double` selection limit to a bounded Kotlin `Int`.
   * Returns `0` for unlimited.
   */
  fun clampLimit(rawLimit: Double, systemMax: Int = MAX_SELECTION_LIMIT): Int {
    if (!rawLimit.isFinite() || rawLimit <= 0.0) {
      return 0
    }
    val bounded = min(rawLimit, MAX_SELECTION_LIMIT.toDouble()).toInt()
    return min(bounded, max(1, systemMax))
  }

  /**
   * Converts optional quality in `[0.0, 1.0]` to Android integer `[0, 100]`.
   */
  fun clampQuality(rawQuality: Double?, fallback: Double = DEFAULT_HEIC_JPEG_QUALITY): Int {
    val effective = (rawQuality ?: fallback).coerceIn(0.0, 1.0)
    return (effective * 100.0).roundToInt().coerceIn(0, 100)
  }

  /**
   * Sniffs the real image format from leading magic bytes (first 32+ bytes).
   */
  fun detectFormatFromHeader(bytes: ByteArray): DetectedImageFormat {
    if (bytes.size >= 3 &&
      bytes[0] == 0xFF.toByte() &&
      bytes[1] == 0xD8.toByte() &&
      bytes[2] == 0xFF.toByte()
    ) {
      return DetectedImageFormat.JPEG
    }

    if (bytes.size >= 8 &&
      bytes[0] == 0x89.toByte() &&
      bytes[1] == 0x50.toByte() &&
      bytes[2] == 0x4E.toByte() &&
      bytes[3] == 0x47.toByte() &&
      bytes[4] == 0x0D.toByte() &&
      bytes[5] == 0x0A.toByte() &&
      bytes[6] == 0x1A.toByte() &&
      bytes[7] == 0x0A.toByte()
    ) {
      return DetectedImageFormat.PNG
    }

    if (bytes.size >= 6) {
      val header6 = String(bytes, 0, 6, Charsets.US_ASCII)
      if (header6 == "GIF87a" || header6 == "GIF89a") {
        return DetectedImageFormat.GIF
      }
    }

    if (bytes.size >= 12) {
      val riff = String(bytes, 0, 4, Charsets.US_ASCII)
      val webp = String(bytes, 8, 4, Charsets.US_ASCII)
      if (riff == "RIFF" && webp == "WEBP") {
        return DetectedImageFormat.WEBP
      }

      val ftyp = String(bytes, 4, 4, Charsets.US_ASCII)
      if (ftyp == "ftyp") {
        val majorBrand = String(bytes, 8, 4, Charsets.US_ASCII).lowercase(Locale.ROOT)
        if (majorBrand in HEIC_BRANDS) return DetectedImageFormat.HEIC
        if (majorBrand in AVIF_BRANDS) return DetectedImageFormat.AVIF

        // Inspect compatible brands starting at byte offset 16.
        var offset = 16
        while (offset + 4 <= bytes.size) {
          val brand = String(bytes, offset, 4, Charsets.US_ASCII).lowercase(Locale.ROOT)
          if (brand in HEIC_BRANDS) return DetectedImageFormat.HEIC
          if (brand in AVIF_BRANDS) return DetectedImageFormat.AVIF
          offset += 4
        }
      }
    }

    return DetectedImageFormat.UNKNOWN
  }

  fun mimeTypeForFormat(format: DetectedImageFormat): String = when (format) {
    DetectedImageFormat.JPEG -> "image/jpeg"
    DetectedImageFormat.PNG -> "image/png"
    DetectedImageFormat.GIF -> "image/gif"
    DetectedImageFormat.WEBP -> "image/webp"
    DetectedImageFormat.HEIC -> "image/heic"
    DetectedImageFormat.AVIF -> "image/avif"
    DetectedImageFormat.UNKNOWN -> "application/octet-stream"
  }

  fun extensionForFormat(format: DetectedImageFormat): String = when (format) {
    DetectedImageFormat.JPEG -> "jpg"
    DetectedImageFormat.PNG -> "png"
    DetectedImageFormat.GIF -> "gif"
    DetectedImageFormat.WEBP -> "webp"
    DetectedImageFormat.HEIC -> "heic"
    DetectedImageFormat.AVIF -> "avif"
    DetectedImageFormat.UNKNOWN -> "bin"
  }

  fun isExifRotated90Or270(orientation: Int): Boolean {
    // EXIF values: 5 (TRANSPOSE), 6 (ROTATE_90), 7 (TRANSVERSE), 8 (ROTATE_270)
    return orientation == 5 || orientation == 6 || orientation == 7 || orientation == 8
  }

  /**
   * Parses a naive EXIF wall-clock timestamp (`yyyy:MM:dd HH:mm:ss`) in the given
   * [sourceTimeZone] (defaults to device local timezone) and formats it as UTC ISO-8601.
   */
  fun parseExifTimestampToIsoUtc(
    rawDateTime: String?,
    sourceTimeZone: TimeZone = TimeZone.getDefault(),
  ): String? {
    val trimmed = rawDateTime?.trim().orEmpty()
    if (trimmed.isEmpty()) return null
    return try {
      val parser = SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US).apply {
        timeZone = sourceTimeZone
        isLenient = false
      }
      val parsed = parser.parse(trimmed) ?: return null
      formatIsoUtc(parsed.time)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * Parses MediaMetadataRetriever `METADATA_KEY_DATE` values while preserving explicit
   * UTC (`Z`) or numeric timezone offsets (`+0700`, `+07:00`, `-0500`).
   */
  fun parseMediaRetrieverDateToIsoUtc(rawDate: String?): String? {
    val trimmed = rawDate?.trim().orEmpty()
    if (trimmed.isEmpty()) return null

    // Strip fractional seconds (e.g. ".000") while preserving any trailing Z or +/-offset.
    val withoutFraction = trimmed.replace(Regex("\\.\\d+(?=(Z|[+-]\\d{2}:?\\d{2})?$)"), "")
    val patterns = listOf(
      "yyyyMMdd'T'HHmmssX",
      "yyyy-MM-dd'T'HH:mm:ssX",
      "yyyyMMdd'T'HHmmss",
      "yyyy-MM-dd'T'HH:mm:ss",
    )

    for (pattern in patterns) {
      try {
        val parser = SimpleDateFormat(pattern, Locale.US).apply {
          timeZone = TimeZone.getTimeZone("UTC")
          isLenient = false
        }
        val parsed = parser.parse(withoutFraction)
        if (parsed != null) {
          return formatIsoUtc(parsed.time)
        }
      } catch (_: Exception) {
        // Try next pattern
      }
    }
    return null
  }

  fun formatIsoUtc(epochMillis: Long): String {
    val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    return formatter.format(epochMillis)
  }
}
