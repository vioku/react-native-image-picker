import Foundation
import UniformTypeIdentifiers

enum ImageMath {
  static let maxSelectionLimit = 1_000
  static let defaultHeicJpegQuality = 0.92

  private static let heicBrands: Set<String> = [
    "heic", "heix", "hevc", "hevx", "mif1", "msf1", "heis", "heim",
  ]
  private static let avifBrands: Set<String> = ["avif", "avis"]

  static func computeTargetDimensions(
    srcWidth: Int,
    srcHeight: Int,
    maxWidth: Int,
    maxHeight: Int
  ) -> (width: Int, height: Int) {
    guard srcWidth > 0 && srcHeight > 0 else { return (0, 0) }
    guard maxWidth > 0 || maxHeight > 0 else { return (srcWidth, srcHeight) }

    let widthScale = maxWidth > 0 ? Double(maxWidth) / Double(srcWidth) : 1.0
    let heightScale = maxHeight > 0 ? Double(maxHeight) / Double(srcHeight) : 1.0
    let scale = min(1.0, min(widthScale, heightScale))

    if scale >= 1.0 {
      return (srcWidth, srcHeight)
    }

    let targetW = max(1, Int((Double(srcWidth) * scale).rounded()))
    let targetH = max(1, Int((Double(srcHeight) * scale).rounded()))
    return (targetW, targetH)
  }

  static func clampLimit(_ rawLimit: Double) -> Int {
    guard rawLimit.isFinite && rawLimit > 0 else { return 0 }
    return min(Int(min(rawLimit, Double(maxSelectionLimit))), maxSelectionLimit)
  }

  static func clampQuality(_ rawQuality: Double?, fallback: Double = defaultHeicJpegQuality) -> Double {
    let effective = rawQuality ?? fallback
    guard effective.isFinite else { return fallback }
    return min(1.0, max(0.0, effective))
  }

  static func detectFormatFromHeader(_ data: Data) -> DetectedImageFormat {
    let bytes = [UInt8](data)

    if bytes.count >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
      return .jpeg
    }

    if bytes.count >= 8
      && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
      && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A
    {
      return .png
    }

    if bytes.count >= 6 {
      let sig = String(bytes: bytes[0..<6], encoding: .ascii)
      if sig == "GIF87a" || sig == "GIF89a" {
        return .gif
      }
    }

    if bytes.count >= 12 {
      let riff = String(bytes: bytes[0..<4], encoding: .ascii)
      let webp = String(bytes: bytes[8..<12], encoding: .ascii)
      if riff == "RIFF" && webp == "WEBP" {
        return .webp
      }

      let ftyp = String(bytes: bytes[4..<8], encoding: .ascii)
      if ftyp == "ftyp" {
        if let major = String(bytes: bytes[8..<12], encoding: .ascii)?.lowercased() {
          if heicBrands.contains(major) { return .heic }
          if avifBrands.contains(major) { return .avif }
        }

        var offset = 16
        while offset + 4 <= bytes.count {
          if let brand = String(bytes: bytes[offset..<(offset + 4)], encoding: .ascii)?.lowercased() {
            if heicBrands.contains(brand) { return .heic }
            if avifBrands.contains(brand) { return .avif }
          }
          offset += 4
        }
      }
    }

    return .unknown
  }

  static func detectMimeTypeFromHeader(_ data: Data) -> String {
    return mimeType(for: detectFormatFromHeader(data))
  }

  static func mimeType(for format: DetectedImageFormat) -> String {
    switch format {
    case .jpeg: return "image/jpeg"
    case .png: return "image/png"
    case .gif: return "image/gif"
    case .webp: return "image/webp"
    case .heic: return "image/heic"
    case .avif: return "image/avif"
    case .unknown: return "application/octet-stream"
    }
  }

  static func fileExtension(for format: DetectedImageFormat) -> String {
    switch format {
    case .jpeg: return "jpg"
    case .png: return "png"
    case .gif: return "gif"
    case .webp: return "webp"
    case .heic: return "heic"
    case .avif: return "avif"
    case .unknown: return "bin"
    }
  }

  static func utType(for format: DetectedImageFormat) -> UTType {
    switch format {
    case .png: return .png
    case .heic: return .heic
    case .gif: return .gif
    case .webp: return .webP
    default: return .jpeg
    }
  }

  static func isExifRotated90Or270(_ orientation: Int) -> Bool {
    return orientation == 5 || orientation == 6 || orientation == 7 || orientation == 8
  }

  /// Parses a naive EXIF wall-clock timestamp (`yyyy:MM:dd HH:mm:ss`) in `sourceTimeZone`
  /// (defaults to device local timezone) and formats it as UTC ISO-8601.
  static func parseExifTimestampToIsoUtc(
    _ rawDateTime: String?,
    sourceTimeZone: TimeZone = .current
  ) -> String? {
    guard let trimmed = rawDateTime?.trimmingCharacters(in: .whitespacesAndNewlines),
      !trimmed.isEmpty
    else {
      return nil
    }
    let parser = DateFormatter()
    parser.locale = Locale(identifier: "en_US_POSIX")
    parser.timeZone = sourceTimeZone
    parser.dateFormat = "yyyy:MM:dd HH:mm:ss"
    guard let date = parser.date(from: trimmed) else { return nil }
    return formatIsoUtc(date)
  }

  static func formatIsoUtc(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.timeZone = TimeZone(secondsFromGMT: 0)
    formatter.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
    return formatter.string(from: date)
  }
}
