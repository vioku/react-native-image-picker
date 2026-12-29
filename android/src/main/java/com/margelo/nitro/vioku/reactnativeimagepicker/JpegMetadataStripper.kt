package com.margelo.nitro.vioku.reactnativeimagepicker

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

/**
 * Lossless streaming JPEG metadata stripper.
 * Removes APP1 (EXIF, GPS, XMP), APP13 (IPTC/Photoshop), and COM comment segments
 * without decoding or re-compressing image pixels (O(1) memory, safe for 100MP+ photos).
 */
internal object JpegMetadataStripper {
  private const val BUFFER_SIZE = 16_384

  fun stripToFile(source: File, destination: File): Boolean {
    return try {
      BufferedInputStream(FileInputStream(source), BUFFER_SIZE).use { input ->
        BufferedOutputStream(FileOutputStream(destination), BUFFER_SIZE).use { output ->
          stripStream(input, output)
        }
      }
    } catch (_: Exception) {
      destination.delete()
      false
    }
  }

  internal fun stripStream(input: InputStream, output: OutputStream): Boolean {
    val b0 = input.read()
    val b1 = input.read()
    if (b0 != 0xFF || b1 != 0xD8) {
      return false
    }
    output.write(0xFF)
    output.write(0xD8)

    val buffer = ByteArray(BUFFER_SIZE)

    while (true) {
      var markerPrefix = input.read()
      if (markerPrefix == -1) return false
      if (markerPrefix != 0xFF) return false

      var marker = input.read()
      while (marker == 0xFF) {
        marker = input.read()
      }
      if (marker == -1) return false

      // End of Image
      if (marker == 0xD9) {
        output.write(0xFF)
        output.write(0xD9)
        return true
      }

      // Standalone markers without length (RST0..RST7, TEM)
      if (marker == 0x01 || (marker in 0xD0..0xD7)) {
        output.write(0xFF)
        output.write(marker)
        continue
      }

      // Start of Scan: copy marker and all remaining entropy-coded data verbatim through EOI.
      // Note: Standard EXIF/XMP/IPTC/COM markers appear before the first SOS; any non-standard
      // metadata placed between scans in multi-scan progressive JPEGs is copied verbatim.
      if (marker == 0xDA) {
        output.write(0xFF)
        output.write(0xDA)
        while (true) {
          val read = input.read(buffer)
          if (read == -1) break
          output.write(buffer, 0, read)
        }
        return true
      }

      val lenHi = input.read()
      val lenLo = input.read()
      if (lenHi == -1 || lenLo == -1) return false
      val segmentLength = (lenHi shl 8) or lenLo
      if (segmentLength < 2) return false
      val payloadLength = segmentLength - 2

      // Strip APP1 (EXIF/GPS/XMP), APP13 (IPTC), and COM (comments)
      val shouldStrip = marker == 0xE1 || marker == 0xED || marker == 0xFE
      if (shouldStrip) {
        if (!skipExact(input, payloadLength.toLong())) return false
      } else {
        output.write(0xFF)
        output.write(marker)
        output.write(lenHi)
        output.write(lenLo)
        if (!copyExact(input, output, payloadLength, buffer)) return false
      }
    }
  }

  private fun skipExact(input: InputStream, count: Long): Boolean {
    var remaining = count
    while (remaining > 0) {
      val skipped = input.skip(remaining)
      if (skipped > 0) {
        remaining -= skipped
      } else {
        if (input.read() == -1) return false
        remaining--
      }
    }
    return true
  }

  private fun copyExact(
    input: InputStream,
    output: OutputStream,
    count: Int,
    buffer: ByteArray,
  ): Boolean {
    var remaining = count
    while (remaining > 0) {
      val toRead = minOf(remaining, buffer.size)
      val read = input.read(buffer, 0, toRead)
      if (read == -1) return false
      output.write(buffer, 0, read)
      remaining -= read
    }
    return true
  }
}
