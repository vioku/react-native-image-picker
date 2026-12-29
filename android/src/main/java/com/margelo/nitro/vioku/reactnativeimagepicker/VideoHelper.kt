package com.margelo.nitro.vioku.reactnativeimagepicker

import android.media.MediaMetadataRetriever
import android.net.Uri
import android.webkit.MimeTypeMap
import java.io.File
import java.util.Locale

internal object VideoHelper {
  fun extractVideoAsset(
    file: File,
    originalPath: String? = null,
    extra: Boolean = false,
    displayName: String? = null,
  ): NativeAsset {
    if (!file.exists() || !file.isFile) {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Video file not found: ${file.path}")
    }

    val retriever = MediaMetadataRetriever()
    var durationSec = 0.0
    var bitrate: Double? = null
    var width = 0
    var height = 0
    var timestamp: String? = null
    var mimeType: String? = null

    try {
      retriever.setDataSource(file.absolutePath)

      val rawDurationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
      if (rawDurationMs != null) {
        durationSec = (rawDurationMs.toDoubleOrNull() ?: 0.0) / 1000.0
      }

      val rawBitrate = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE)
      bitrate = rawBitrate?.toDoubleOrNull()

      val rawW = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        ?.toIntOrNull() ?: 0
      val rawH = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
        ?.toIntOrNull() ?: 0
      val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)
        ?.toIntOrNull() ?: 0

      if (rotation == 90 || rotation == 270) {
        width = rawH
        height = rawW
      } else {
        width = rawW
        height = rawH
      }

      mimeType = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)

      if (extra) {
        val rawDate = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE)
        timestamp = ImageMath.parseMediaRetrieverDateToIsoUtc(rawDate)
      }
    } catch (e: Exception) {
      throw pickerError(
        ErrorCodes.DECODE_FAILED,
        "Failed to inspect video metadata: ${e.message}",
        e,
      )
    } finally {
      runCatching { retriever.release() }
    }

    val resolvedMime = mimeType?.takeIf { it.isNotBlank() }
      ?: resolveVideoMimeType(file)

    return NativeAsset(
      kind = NativeAssetKind.VIDEO,
      uri = Uri.fromFile(file).toString(),
      fileName = displayName?.takeIf { it.isNotBlank() } ?: file.name,
      mimeType = resolvedMime,
      fileSize = file.length().toDouble(),
      width = width.toDouble(),
      height = height.toDouble(),
      originalPath = originalPath,
      timestamp = timestamp,
      id = if (extra) (displayName ?: file.name) else null,
      base64 = null,
      bytes = null,
      thumbHash = null,
      sha256 = null,
      duration = durationSec,
      bitrate = bitrate,
    )
  }

  private fun resolveVideoMimeType(file: File): String {
    val ext = file.extension.lowercase(Locale.ROOT)
    return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "video/mp4"
  }
}
