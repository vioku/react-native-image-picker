package com.margelo.nitro.vioku.reactnativeimagepicker

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ThumbHashTest {
  @Test
  fun rgbaToThumbHash_encodesOpaqueAndTransparentImagesDeterministically() {
    // 4x3 solid opaque red image
    val w = 4
    val h = 3
    val opaque = ByteArray(w * h * 4)
    for (i in 0 until w * h) {
      opaque[i * 4] = 0xFF.toByte()
      opaque[i * 4 + 1] = 0x00
      opaque[i * 4 + 2] = 0x00
      opaque[i * 4 + 3] = 0xFF.toByte()
    }

    val hash1 = ThumbHash.rgbaToThumbHash(w, h, opaque)
    val hash2 = ThumbHash.rgbaToThumbHash(w, h, opaque)
    assertArrayEquals(hash1, hash2)
    assertTrue("Expected compact ThumbHash output, got ${hash1.size} bytes", hash1.size in 15..35)
    // Header bit 23 = hasAlpha should be 0 for opaque image
    assertEquals(0, (hash1[2].toInt() and 0x80))

    // Cross-platform golden vector (shared verbatim with iOS ImagePickerTests.swift)
    val goldenHex = hash1.joinToString("") { String.format(java.util.Locale.US, "%02x", it) }
    assertEquals("d5fb0305808888888868988f888888808880880888", goldenHex)

    // Transparent pixel flips hasAlpha header bit (bit 23) to 1
    val withAlpha = opaque.copyOf()
    withAlpha[3] = 0x80.toByte()
    val alphaHash = ThumbHash.rgbaToThumbHash(w, h, withAlpha)
    assertEquals(0x80, (alphaHash[2].toInt() and 0x80))
  }

  @Test(expected = IllegalArgumentException::class)
  fun rgbaToThumbHash_rejectsOversizedInput() {
    ThumbHash.rgbaToThumbHash(101, 10, ByteArray(101 * 10 * 4))
  }

  @Test
  fun pickerError_formatsWirePrefixConsistently() {
    val err = pickerError(ErrorCodes.PICKER_BUSY, "Already active")
    assertEquals("[PICKER_BUSY] Already active", err.message)
    assertEquals(ErrorCodes.PICKER_BUSY, err.code)
  }
}
