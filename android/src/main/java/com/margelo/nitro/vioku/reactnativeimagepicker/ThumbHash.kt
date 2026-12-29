package com.margelo.nitro.vioku.reactnativeimagepicker

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pure Kotlin implementation of Evan Wallace's ThumbHash encoder.
 * Encodes a small RGBA image (max 100x100) into a compact ~25-byte blur placeholder.
 */
internal object ThumbHash {
  fun rgbaToThumbHash(w: Int, h: Int, rgba: ByteArray): ByteArray {
    require(w in 1..100 && h in 1..100) {
      "ThumbHash input dimensions must be within 1..100 (got ${w}x${h})."
    }
    require(rgba.size >= w * h * 4) {
      "ThumbHash RGBA buffer too small for ${w}x${h}."
    }

    var avgR = 0f
    var avgG = 0f
    var avgB = 0f
    var avgA = 0f

    val pixelCount = w * h
    for (i in 0 until pixelCount) {
      val idx = i * 4
      val alpha = (rgba[idx + 3].toInt() and 0xFF) / 255f
      avgR += (alpha / 255f) * (rgba[idx].toInt() and 0xFF)
      avgG += (alpha / 255f) * (rgba[idx + 1].toInt() and 0xFF)
      avgB += (alpha / 255f) * (rgba[idx + 2].toInt() and 0xFF)
      avgA += alpha
    }

    if (avgA > 0f) {
      avgR /= avgA
      avgG /= avgA
      avgB /= avgA
    }

    val hasAlpha = avgA < pixelCount.toFloat()
    val lLimit = if (hasAlpha) 5 else 7
    val lx = max(1, ((lLimit * w).toFloat() / max(w, h).toFloat()).roundToInt())
    val ly = max(1, ((lLimit * h).toFloat() / max(w, h).toFloat()).roundToInt())

    val l = FloatArray(pixelCount)
    val p = FloatArray(pixelCount)
    val q = FloatArray(pixelCount)
    val a = FloatArray(pixelCount)

    for (i in 0 until pixelCount) {
      val idx = i * 4
      val alpha = (rgba[idx + 3].toInt() and 0xFF) / 255f
      val r = avgR * (1f - alpha) + (alpha / 255f) * (rgba[idx].toInt() and 0xFF)
      val g = avgG * (1f - alpha) + (alpha / 255f) * (rgba[idx + 1].toInt() and 0xFF)
      val b = avgB * (1f - alpha) + (alpha / 255f) * (rgba[idx + 2].toInt() and 0xFF)
      l[i] = (r + g + b) / 3f
      p[i] = (r + g) / 2f - b
      q[i] = r - g
      a[i] = alpha
    }

    val lChannel = encodeChannel(l, w, h, max(3, lx), max(3, ly))
    val pChannel = encodeChannel(p, w, h, 3, 3)
    val qChannel = encodeChannel(q, w, h, 3, 3)
    val aChannel = if (hasAlpha) encodeChannel(a, w, h, 5, 5) else null

    val isLandscape = w > h
    val header24 =
      (lChannel.dc * 63f).roundToInt() or
        ((pChannel.dc * 31.5f + 31.5f).roundToInt() shl 6) or
        ((qChannel.dc * 31.5f + 31.5f).roundToInt() shl 12) or
        ((lChannel.scale * 31f).roundToInt() shl 18) or
        ((if (hasAlpha) 1 else 0) shl 23)

    val header16 =
      (if (isLandscape) ly else lx) or
        ((pChannel.scale * 63f).roundToInt() shl 3) or
        ((qChannel.scale * 63f).roundToInt() shl 9) or
        ((if (isLandscape) 1 else 0) shl 15)

    val acStart = if (hasAlpha) 6 else 5
    val totalAc =
      lChannel.ac.size + pChannel.ac.size + qChannel.ac.size + (aChannel?.ac?.size ?: 0)
    val hash = ByteArray(acStart + (totalAc + 1) / 2)

    hash[0] = (header24 and 0xFF).toByte()
    hash[1] = ((header24 shr 8) and 0xFF).toByte()
    hash[2] = ((header24 shr 16) and 0xFF).toByte()
    hash[3] = (header16 and 0xFF).toByte()
    hash[4] = ((header16 shr 8) and 0xFF).toByte()

    if (hasAlpha && aChannel != null) {
      hash[5] =
        ((aChannel.dc * 15f).roundToInt() or ((aChannel.scale * 15f).roundToInt() shl 4)).toByte()
    }

    var acIndex = 0
    fun writeAc(values: FloatArray) {
      for (f in values) {
        val byteIndex = acStart + (acIndex shr 1)
        val nibble = (15f * f).roundToInt().coerceIn(0, 15)
        hash[byteIndex] = (hash[byteIndex].toInt() or (nibble shl ((acIndex and 1) * 4))).toByte()
        acIndex++
      }
    }

    writeAc(lChannel.ac)
    writeAc(pChannel.ac)
    writeAc(qChannel.ac)
    if (aChannel != null) {
      writeAc(aChannel.ac)
    }

    return hash
  }

  private data class Channel(
    val dc: Float,
    val ac: FloatArray,
    val scale: Float,
  )

  private fun encodeChannel(
    channel: FloatArray,
    w: Int,
    h: Int,
    nx: Int,
    ny: Int,
  ): Channel {
    var dc = 0f
    val acList = ArrayList<Float>(nx * ny)
    var scale = 0f
    val fx = FloatArray(w)

    for (cy in 0 until ny) {
      var cx = 0
      while (cx * ny < nx * (ny - cy)) {
        var f = 0f
        for (x in 0 until w) {
          fx[x] = cos((PI / w) * cx * (x + 0.5)).toFloat()
        }
        for (y in 0 until h) {
          val fy = cos((PI / h) * cy * (y + 0.5)).toFloat()
          val rowOffset = y * w
          for (x in 0 until w) {
            f += channel[rowOffset + x] * fx[x] * fy
          }
        }
        f /= (w * h).toFloat()
        if (cx > 0 || cy > 0) {
          acList.add(f)
          scale = max(scale, abs(f))
        } else {
          dc = f
        }
        cx++
      }
    }

    val ac = FloatArray(acList.size)
    if (scale > 0f) {
      for (i in acList.indices) {
        ac[i] = min(1f, max(0f, 0.5f + 0.5f / scale * acList[i]))
      }
    } else {
      ac.fill(0.5f)
    }

    return Channel(dc, ac, scale)
  }
}
