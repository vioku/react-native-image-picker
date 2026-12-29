package com.margelo.nitro.vioku.reactnativeimagepicker

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ImageMathTest {
  @Test
  fun computeTargetDimensions_handlesSingleAndDualAxisWithoutUpscaling() {
    // No constraints -> unchanged
    assertEquals(4000 to 3000, ImageMath.computeTargetDimensions(4000, 3000, 0, 0))

    // Single-axis maxWidth only
    assertEquals(1000 to 750, ImageMath.computeTargetDimensions(4000, 3000, 1000, 0))

    // Single-axis maxHeight only
    assertEquals(1000 to 750, ImageMath.computeTargetDimensions(4000, 3000, 0, 750))

    // Dual-axis: constrained by height
    assertEquals(800 to 600, ImageMath.computeTargetDimensions(4000, 3000, 2000, 600))

    // Dual-axis: constrained by width
    assertEquals(1000 to 750, ImageMath.computeTargetDimensions(4000, 3000, 1000, 2000))

    // Never upscales smaller images
    assertEquals(640 to 480, ImageMath.computeTargetDimensions(640, 480, 1920, 1080))

    // Extreme aspect ratio still clamps to >= 1
    assertEquals(100 to 1, ImageMath.computeTargetDimensions(10_000, 10, 100, 0))

    // Invalid source dimensions
    assertEquals(0 to 0, ImageMath.computeTargetDimensions(0, 100, 50, 50))
  }

  @Test
  fun computeInSampleSize_returnsSafePowerOfTwo() {
    assertEquals(1, ImageMath.computeInSampleSize(1000, 1000, 1000, 1000))
    assertEquals(2, ImageMath.computeInSampleSize(2500, 1800, 1000, 750))
    assertEquals(4, ImageMath.computeInSampleSize(4000, 3000, 1000, 750))
    assertEquals(8, ImageMath.computeInSampleSize(8000, 6000, 1000, 750))
    assertEquals(1, ImageMath.computeInSampleSize(400, 300, 1000, 1000))
  }

  @Test
  fun detectFormatFromHeader_identifiesAllSupportedFormats() {
    val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte())
    assertEquals(DetectedImageFormat.JPEG, ImageMath.detectFormatFromHeader(jpeg))

    val png = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
    assertEquals(DetectedImageFormat.PNG, ImageMath.detectFormatFromHeader(png))

    val gif = "GIF89a\u0001\u0000".toByteArray(Charsets.US_ASCII)
    assertEquals(DetectedImageFormat.GIF, ImageMath.detectFormatFromHeader(gif))

    val webp = "RIFF\u0000\u0000\u0000\u0000WEBP".toByteArray(Charsets.US_ASCII)
    assertEquals(DetectedImageFormat.WEBP, ImageMath.detectFormatFromHeader(webp))

    val heic = "\u0000\u0000\u0000\u0018ftypheic\u0000\u0000\u0000\u0000".toByteArray(Charsets.US_ASCII)
    assertEquals(DetectedImageFormat.HEIC, ImageMath.detectFormatFromHeader(heic))

    val heicCompat = "\u0000\u0000\u0000\u0018ftypmif1\u0000\u0000\u0000\u0000heic".toByteArray(Charsets.US_ASCII)
    assertEquals(DetectedImageFormat.HEIC, ImageMath.detectFormatFromHeader(heicCompat))

    val avif = "\u0000\u0000\u0000\u0018ftypavif\u0000\u0000\u0000\u0000".toByteArray(Charsets.US_ASCII)
    assertEquals(DetectedImageFormat.AVIF, ImageMath.detectFormatFromHeader(avif))

    assertEquals(DetectedImageFormat.UNKNOWN, ImageMath.detectFormatFromHeader(byteArrayOf(1, 2)))
  }

  @Test
  fun clampLimitAndQuality_guardExtremeValues() {
    assertEquals(0, ImageMath.clampLimit(0.0, 100))
    assertEquals(0, ImageMath.clampLimit(-5.0, 100))
    assertEquals(0, ImageMath.clampLimit(Double.NaN, 100))
    assertEquals(5, ImageMath.clampLimit(5.0, 100))
    assertEquals(50, ImageMath.clampLimit(500.0, 50))
    assertEquals(1_000, ImageMath.clampLimit(1e12, 10_000))

    assertEquals(92, ImageMath.clampQuality(null))
    assertEquals(80, ImageMath.clampQuality(0.8))
    assertEquals(0, ImageMath.clampQuality(-0.5))
    assertEquals(100, ImageMath.clampQuality(2.0))
  }

  @Test
  fun orientationAndTimestampHelpers_behaveDeterministically() {
    assertFalse(ImageMath.isExifRotated90Or270(1))
    assertFalse(ImageMath.isExifRotated90Or270(3))
    assertTrue(ImageMath.isExifRotated90Or270(6))
    assertTrue(ImageMath.isExifRotated90Or270(8))

    val utcPlus7 = java.util.TimeZone.getTimeZone("GMT+07:00")
    assertEquals(
      "2026-12-29T03:15:30.000Z",
      ImageMath.parseExifTimestampToIsoUtc("2026:12:29 10:15:30", utcPlus7),
    )
    assertNull(ImageMath.parseExifTimestampToIsoUtc("invalid", utcPlus7))

    assertEquals(
      "2026-12-29T10:15:30.000Z",
      ImageMath.parseMediaRetrieverDateToIsoUtc("20261229T101530.000Z"),
    )
    assertEquals(
      "2026-12-29T03:15:30.000Z",
      ImageMath.parseMediaRetrieverDateToIsoUtc("20261229T101530.000+0700"),
    )
    assertNull(ImageMath.parseMediaRetrieverDateToIsoUtc(""))
  }

  @Test
  fun jpegMetadataStripper_removesApp1AndApp13WhilePreservingJfifAndScanData() {
    // Minimal synthetic JPEG: SOI + APP0 (JFIF) + APP1 (EXIF/GPS) + APP13 (IPTC) + SOS + scan + EOI
    val app0 = byteArrayOf(0xFF.toByte(), 0xE0.toByte(), 0x00, 0x06, 0x4A, 0x46, 0x49, 0x46)
    val app1 = byteArrayOf(0xFF.toByte(), 0xE1.toByte(), 0x00, 0x06, 0x45, 0x78, 0x69, 0x66)
    val app13 = byteArrayOf(0xFF.toByte(), 0xED.toByte(), 0x00, 0x04, 0x49, 0x50)
    val sosAndBody = byteArrayOf(0xFF.toByte(), 0xDA.toByte(), 0x01, 0x02, 0x03, 0xFF.toByte(), 0xD9.toByte())
    val input = byteArrayOf(0xFF.toByte(), 0xD8.toByte()) + app0 + app1 + app13 + sosAndBody

    val out = java.io.ByteArrayOutputStream()
    assertTrue(JpegMetadataStripper.stripStream(java.io.ByteArrayInputStream(input), out))
    val expected = byteArrayOf(0xFF.toByte(), 0xD8.toByte()) + app0 + sosAndBody
    org.junit.Assert.assertArrayEquals(expected, out.toByteArray())
  }
}
