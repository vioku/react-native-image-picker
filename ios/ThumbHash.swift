import Foundation

/// Pure Swift implementation of Evan Wallace's ThumbHash encoder.
/// Produces byte-identical output to the Android Kotlin implementation.
enum ThumbHash {
  static func rgbaToThumbHash(w: Int, h: Int, rgba: [UInt8]) throws -> Data {
    guard (1...100).contains(w) && (1...100).contains(h) else {
      throw pickerError(
        ErrorCodes.ENCODE_FAILED,
        "ThumbHash input dimensions must be within 1..100 (got \(w)x\(h))."
      )
    }
    guard rgba.count >= w * h * 4 else {
      throw pickerError(
        ErrorCodes.ENCODE_FAILED,
        "ThumbHash RGBA buffer too small for \(w)x\(h)."
      )
    }

    var avgR: Float = 0
    var avgG: Float = 0
    var avgB: Float = 0
    var avgA: Float = 0

    let pixelCount = w * h
    for i in 0..<pixelCount {
      let idx = i * 4
      let alpha = Float(rgba[idx + 3]) / 255.0
      avgR += (alpha / 255.0) * Float(rgba[idx])
      avgG += (alpha / 255.0) * Float(rgba[idx + 1])
      avgB += (alpha / 255.0) * Float(rgba[idx + 2])
      avgA += alpha
    }

    if avgA > 0 {
      avgR /= avgA
      avgG /= avgA
      avgB /= avgA
    }

    let hasAlpha = avgA < Float(pixelCount)
    let lLimit = hasAlpha ? 5 : 7
    let maxDim = Float(max(w, h))
    let lx = max(1, Int((Float(lLimit * w) / maxDim).rounded()))
    let ly = max(1, Int((Float(lLimit * h) / maxDim).rounded()))

    var l = [Float](repeating: 0, count: pixelCount)
    var p = [Float](repeating: 0, count: pixelCount)
    var q = [Float](repeating: 0, count: pixelCount)
    var a = [Float](repeating: 0, count: pixelCount)

    for i in 0..<pixelCount {
      let idx = i * 4
      let alpha = Float(rgba[idx + 3]) / 255.0
      let r = avgR * (1 - alpha) + (alpha / 255.0) * Float(rgba[idx])
      let g = avgG * (1 - alpha) + (alpha / 255.0) * Float(rgba[idx + 1])
      let b = avgB * (1 - alpha) + (alpha / 255.0) * Float(rgba[idx + 2])
      l[i] = (r + g + b) / 3.0
      p[i] = (r + g) / 2.0 - b
      q[i] = r - g
      a[i] = alpha
    }

    let lChannel = encodeChannel(l, w: w, h: h, nx: max(3, lx), ny: max(3, ly))
    let pChannel = encodeChannel(p, w: w, h: h, nx: 3, ny: 3)
    let qChannel = encodeChannel(q, w: w, h: h, nx: 3, ny: 3)
    let aChannel = hasAlpha ? encodeChannel(a, w: w, h: h, nx: 5, ny: 5) : nil

    let isLandscape = w > h
    let header24 =
      Int((lChannel.dc * 63.0).rounded())
      | (Int((pChannel.dc * 31.5 + 31.5).rounded()) << 6)
      | (Int((qChannel.dc * 31.5 + 31.5).rounded()) << 12)
      | (Int((lChannel.scale * 31.0).rounded()) << 18)
      | ((hasAlpha ? 1 : 0) << 23)

    let header16 =
      (isLandscape ? ly : lx)
      | (Int((pChannel.scale * 63.0).rounded()) << 3)
      | (Int((qChannel.scale * 63.0).rounded()) << 9)
      | ((isLandscape ? 1 : 0) << 15)

    let acStart = hasAlpha ? 6 : 5
    let totalAc =
      lChannel.ac.count + pChannel.ac.count + qChannel.ac.count + (aChannel?.ac.count ?? 0)
    var hash = [UInt8](repeating: 0, count: acStart + (totalAc + 1) / 2)

    hash[0] = UInt8(header24 & 0xFF)
    hash[1] = UInt8((header24 >> 8) & 0xFF)
    hash[2] = UInt8((header24 >> 16) & 0xFF)
    hash[3] = UInt8(header16 & 0xFF)
    hash[4] = UInt8((header16 >> 8) & 0xFF)

    if let aChannel = aChannel, hasAlpha {
      hash[5] = UInt8(
        Int((aChannel.dc * 15.0).rounded())
          | (Int((aChannel.scale * 15.0).rounded()) << 4)
      )
    }

    var acIndex = 0
    func writeAc(_ values: [Float]) {
      for f in values {
        let byteIndex = acStart + (acIndex >> 1)
        let nibble = UInt8(min(15, max(0, Int((15.0 * f).rounded()))))
        hash[byteIndex] |= nibble << ((acIndex & 1) * 4)
        acIndex += 1
      }
    }

    writeAc(lChannel.ac)
    writeAc(pChannel.ac)
    writeAc(qChannel.ac)
    if let aChannel = aChannel {
      writeAc(aChannel.ac)
    }

    return Data(hash)
  }

  private struct Channel {
    let dc: Float
    let ac: [Float]
    let scale: Float
  }

  private static func encodeChannel(_ channel: [Float], w: Int, h: Int, nx: Int, ny: Int) -> Channel {
    var dc: Float = 0
    var acList: [Float] = []
    acList.reserveCapacity(nx * ny)
    var scale: Float = 0
    var fx = [Float](repeating: 0, count: w)

    for cy in 0..<ny {
      var cx = 0
      while cx * ny < nx * (ny - cy) {
        var f: Float = 0
        for x in 0..<w {
          fx[x] = Float(cos((Double.pi / Double(w)) * Double(cx) * (Double(x) + 0.5)))
        }
        for y in 0..<h {
          let fy = Float(cos((Double.pi / Double(h)) * Double(cy) * (Double(y) + 0.5)))
          let rowOffset = y * w
          for x in 0..<w {
            f += channel[rowOffset + x] * fx[x] * fy
          }
        }
        f /= Float(w * h)
        if cx > 0 || cy > 0 {
          acList.append(f)
          scale = max(scale, abs(f))
        } else {
          dc = f
        }
        cx += 1
      }
    }

    var ac = [Float](repeating: 0.5, count: acList.count)
    if scale > 0 {
      for i in acList.indices {
        ac[i] = min(1, max(0, 0.5 + 0.5 / scale * acList[i]))
      }
    }

    return Channel(dc: dc, ac: ac, scale: scale)
  }
}
