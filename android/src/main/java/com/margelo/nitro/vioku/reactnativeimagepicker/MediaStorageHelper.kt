package com.margelo.nitro.vioku.reactnativeimagepicker

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.util.Base64OutputStream
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import com.margelo.nitro.core.ArrayBuffer
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

internal object MediaStorageHelper {
  const val TEMP_FILE_PREFIX = "vioku_imgpick_"
  private const val IO_BUFFER_SIZE = 16_384

  fun createTempFile(context: Context, extension: String): File {
    val cleanExt = extension.trim().trimStart('.').lowercase(Locale.ROOT).ifEmpty { "bin" }
    val name = "$TEMP_FILE_PREFIX${UUID.randomUUID()}.$cleanExt"
    val file = File(context.cacheDir, name)
    if (!file.exists()) {
      file.createNewFile()
    }
    return file
  }

  fun createProviderUri(context: Context, file: File): Uri {
    val authority = "${context.applicationContext.packageName}.viokuimagepickerprovider"
    return FileProvider.getUriForFile(context, authority, file)
  }

  fun copyUriToTempFile(context: Context, uri: Uri, fallbackExtension: String = "bin"): File {
    val resolver = context.contentResolver
    val mimeType = resolver.getType(uri)
    val ext = resolveExtension(context, uri, mimeType) ?: fallbackExtension
    val destFile = createTempFile(context, ext)

    try {
      resolver.openInputStream(uri)?.use { input ->
        FileOutputStream(destFile).use { output ->
          val buffer = ByteArray(IO_BUFFER_SIZE)
          while (true) {
            val read = input.read(buffer)
            if (read == -1) break
            output.write(buffer, 0, read)
          }
        }
      } ?: throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Unable to open selected media URI.")
      return destFile
    } catch (e: ImagePickerNativeException) {
      destFile.delete()
      throw e
    } catch (e: Exception) {
      destFile.delete()
      throw pickerError(ErrorCodes.DECODE_FAILED, "Failed to copy selected media: ${e.message}", e)
    }
  }

  fun resolveDisplayName(context: Context, uri: Uri): String? {
    if (uri.scheme == "file") {
      return uri.lastPathSegment
    }
    if (uri.scheme == "content") {
      try {
        context.contentResolver.query(
          uri,
          arrayOf(OpenableColumns.DISPLAY_NAME),
          null,
          null,
          null,
        )?.use { cursor ->
          if (cursor.moveToFirst()) {
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0) {
              return cursor.getString(idx)
            }
          }
        }
      } catch (_: Exception) {
        // Fallback below
      }
    }
    return uri.lastPathSegment
  }

  @Suppress("DEPRECATION")
  fun resolveOriginalPath(context: Context, uri: Uri): String? {
    if (uri.scheme == "file") {
      return uri.path
    }
    if (uri.scheme != "content") {
      return null
    }
    return try {
      context.contentResolver.query(
        uri,
        arrayOf(MediaStore.MediaColumns.DATA),
        null,
        null,
        null,
      )?.use { cursor ->
        val idx = cursor.getColumnIndex(MediaStore.MediaColumns.DATA)
        if (idx >= 0 && cursor.moveToFirst()) {
          cursor.getString(idx)
        } else {
          null
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  fun saveToPublicPhotos(
    context: Context,
    file: File,
    mimeType: String,
    isVideo: Boolean,
    displayName: String? = null,
  ) {
    val resolver = context.contentResolver
    val collection = if (isVideo) {
      MediaStore.Video.Media.EXTERNAL_CONTENT_URI
    } else {
      MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    }

    val finalDisplayName = displayName?.takeIf { it.isNotBlank() && !it.startsWith(TEMP_FILE_PREFIX) }
      ?: buildPublicDisplayName(isVideo, file.extension.ifEmpty { if (isVideo) "mp4" else "jpg" })

    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, finalDisplayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
    }

    val targetUri = resolver.insert(collection, values)
      ?: throw pickerError(ErrorCodes.EXPORT_FAILED, "Failed to insert entry into MediaStore.")

    try {
      resolver.openOutputStream(targetUri)?.use { output ->
        FileInputStream(file).use { input ->
          val buffer = ByteArray(IO_BUFFER_SIZE)
          while (true) {
            val read = input.read(buffer)
            if (read == -1) break
            output.write(buffer, 0, read)
          }
        }
      } ?: throw pickerError(ErrorCodes.EXPORT_FAILED, "Unable to open MediaStore output stream.")

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val completed = ContentValues().apply {
          put(MediaStore.MediaColumns.IS_PENDING, 0)
        }
        resolver.update(targetUri, completed, null, null)
      }
    } catch (e: Exception) {
      try {
        resolver.delete(targetUri, null, null)
      } catch (_: Exception) {
        // Best-effort cleanup
      }
      if (e is ImagePickerNativeException) throw e
      throw pickerError(ErrorCodes.EXPORT_FAILED, "Failed to save media to Photos: ${e.message}", e)
    }
  }

  /**
   * Reads a file directly into an owning direct `ByteBuffer` and wraps it into a Nitro
   * `ArrayBuffer` without intermediate heap `ByteArray` copies.
   */
  fun readFileToDirectArrayBuffer(file: File): ArrayBuffer {
    val length = file.length()
    if (length > Int.MAX_VALUE) {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "File is too large to fit into an ArrayBuffer.")
    }
    val size = length.toInt()
    val direct = ByteBuffer.allocateDirect(size)
    FileInputStream(file).channel.use { channel ->
      while (direct.hasRemaining()) {
        val read = channel.read(direct)
        if (read == -1) break
      }
    }
    direct.rewind()
    return ArrayBuffer.wrap(direct)
  }

  fun readFileToBase64(file: File): String {
    val estimatedSize = ((file.length() * 4L) / 3L + 16L).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
    val byteOut = ByteArrayOutputStream(estimatedSize)
    Base64OutputStream(byteOut, Base64.NO_WRAP).use { b64Out ->
      FileInputStream(file).use { input ->
        val buffer = ByteArray(IO_BUFFER_SIZE)
        while (true) {
          val read = input.read(buffer)
          if (read == -1) break
          b64Out.write(buffer, 0, read)
        }
      }
    }
    return byteOut.toString(Charsets.US_ASCII.name())
  }

  private fun buildPublicDisplayName(isVideo: Boolean, extension: String): String {
    val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
    val prefix = if (isVideo) "VID" else "IMG"
    return "${prefix}_$stamp.$extension"
  }

  fun computeSha256Hex(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(IO_BUFFER_SIZE)
      while (true) {
        val read = input.read(buffer)
        if (read == -1) break
        digest.update(buffer, 0, read)
      }
    }
    val hash = digest.digest()
    val hex = StringBuilder(hash.size * 2)
    for (b in hash) {
      hex.append(String.format(Locale.US, "%02x", b))
    }
    return hex.toString()
  }

  fun readLeadingBytes(file: File, maxBytes: Int = 64): ByteArray {
    val buffer = ByteArray(maxBytes)
    val count = FileInputStream(file).use { it.read(buffer) }
    return if (count <= 0) ByteArray(0) else buffer.copyOf(count)
  }

  fun clearCache(context: Context): Int {
    val files = context.cacheDir.listFiles { file ->
      file.isFile && file.name.startsWith(TEMP_FILE_PREFIX)
    } ?: return 0

    var deleted = 0
    for (file in files) {
      if (file.delete()) {
        deleted++
      }
    }
    return deleted
  }

  private fun resolveExtension(context: Context, uri: Uri, mimeType: String?): String? {
    if (!mimeType.isNullOrBlank()) {
      when (mimeType.lowercase(Locale.ROOT)) {
        "image/jpeg" -> return "jpg"
        "image/png" -> return "png"
        "image/gif" -> return "gif"
        "image/webp" -> return "webp"
        "image/heic", "image/heif" -> return "heic"
        "video/mp4" -> return "mp4"
      }
      val fromMime = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType)
      if (!fromMime.isNullOrBlank()) {
        return fromMime.lowercase(Locale.ROOT)
      }
    }

    val displayName = resolveDisplayName(context, uri)
    if (!displayName.isNullOrBlank()) {
      val dot = displayName.lastIndexOf('.')
      if (dot > 0 && dot < displayName.length - 1) {
        return displayName.substring(dot + 1).lowercase(Locale.ROOT)
      }
    }
    return null
  }
}
