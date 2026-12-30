import CoreGraphics
import Foundation
import ImageIO
import NitroModules
import UniformTypeIdentifiers

struct InspectedImage {
  let formatName: String
  let mimeType: String
  let width: Int
  let height: Int
  let fileSize: Int64
  let orientation: Int
  let hasExif: Bool
  let timestamp: String?
}

struct ImageProcessConfig {
  let maxWidth: Int
  let maxHeight: Int
  let quality: Double?
  let formatName: String
  let stripExif: Bool
  let base64: Bool
  let bytes: Bool
  let thumbHash: Bool
  let sha256: Bool
  let preserveHeic: Bool
}

struct ProcessedImageResult {
  let uri: String
  let fileName: String
  let mimeType: String
  let fileSize: Int64
  let width: Int
  let height: Int
  let timestamp: String?
  let id: String?
  let base64: String?
  let bytes: ArrayBuffer?
  let bytesSize: Int?
  let thumbHash: String?
  let sha256: String?
}

enum ImageProcessor {
  private static let thumbHashMaxDim = 100

  static func inspect(at url: URL) throws -> InspectedImage {
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir), !isDir.boolValue else {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Image file not found: \(url.path)")
    }

    let leading = try MediaFileHelper.readLeadingBytes(at: url)
    let format = ImageMath.detectFormatFromHeader(leading)
    let mimeType = ImageMath.mimeType(for: format)
    let fileSize = try MediaFileHelper.fileSize(at: url)

    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else {
      throw pickerError(ErrorCodes.DECODE_FAILED, "Unable to create CGImageSource for \(url.lastPathComponent).")
    }

    let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
    let rawW = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.intValue ?? 0
    let rawH = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.intValue ?? 0
    let orientation = (props[kCGImagePropertyOrientation] as? NSNumber)?.intValue ?? 1
    let swapped = ImageMath.isExifRotated90Or270(orientation)

    let exifDict = props[kCGImagePropertyExifDictionary] as? [CFString: Any]
    let tiffDict = props[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
    let gpsDict = props[kCGImagePropertyGPSDictionary] as? [CFString: Any]

    let rawDate = (exifDict?[kCGImagePropertyExifDateTimeOriginal] as? String)
      ?? (tiffDict?[kCGImagePropertyTIFFDateTime] as? String)
    let timestamp = ImageMath.parseExifTimestampToIsoUtc(rawDate)

    let syntheticExifKeys: Set<CFString> = [
      kCGImagePropertyExifPixelXDimension,
      kCGImagePropertyExifPixelYDimension,
      kCGImagePropertyExifColorSpace,
    ]
    let hasRealExifTags = exifDict?.keys.contains(where: { !syntheticExifKeys.contains($0) }) ?? false

    let hasExif = hasRealExifTags
      || (gpsDict != nil && !(gpsDict?.isEmpty ?? true))
      || (tiffDict?[kCGImagePropertyTIFFMake] != nil)
      || (tiffDict?[kCGImagePropertyTIFFModel] != nil)
      || orientation != 1

    return InspectedImage(
      formatName: format.stringValue,
      mimeType: mimeType,
      width: swapped ? rawH : rawW,
      height: swapped ? rawW : rawH,
      fileSize: fileSize,
      orientation: orientation,
      hasExif: hasExif,
      timestamp: timestamp
    )
  }

  static func inspectFile(at url: URL) throws -> NativeImageInfo {
    let info = try inspect(at: url)
    let format = DetectedImageFormat(fromString: info.formatName) ?? .unknown
    return NativeImageInfo(
      format: format,
      mimeType: info.mimeType,
      width: Double(info.width),
      height: Double(info.height),
      fileSize: Double(info.fileSize),
      orientation: Double(info.orientation),
      hasExif: info.hasExif,
      timestamp: info.timestamp
    )
  }

  static func processFile(
    at sourceURL: URL,
    options: NativeImageProcessOptions,
    extra: Bool = false,
    displayName: String? = nil,
    assetId: String? = nil,
    creationDate: Date? = nil,
    deleteSourceIfReplaced: Bool = false
  ) throws -> NativeAsset {
    let config = ImageProcessConfig(
      maxWidth: Int(options.maxWidth),
      maxHeight: Int(options.maxHeight),
      quality: options.quality,
      formatName: options.format.stringValue,
      stripExif: options.stripExif,
      base64: options.base64,
      bytes: options.bytes,
      thumbHash: options.thumbHash,
      sha256: options.sha256,
      preserveHeic: options.preserveHeic
    )
    let res = try process(
      at: sourceURL,
      config: config,
      extra: extra,
      displayName: displayName,
      assetId: assetId,
      creationDate: creationDate,
      deleteSourceIfReplaced: deleteSourceIfReplaced
    )
    return NativeAsset(
      kind: .image,
      uri: res.uri,
      fileName: res.fileName,
      mimeType: res.mimeType,
      fileSize: Double(res.fileSize),
      width: Double(res.width),
      height: Double(res.height),
      originalPath: nil,
      timestamp: res.timestamp,
      id: res.id,
      base64: res.base64,
      bytes: res.bytes,
      thumbHash: res.thumbHash,
      sha256: res.sha256,
      duration: nil,
      bitrate: nil
    )
  }

  static func process(
    at sourceURL: URL,
    config: ImageProcessConfig,
    extra: Bool = false,
    displayName: String? = nil,
    assetId: String? = nil,
    creationDate: Date? = nil,
    deleteSourceIfReplaced: Bool = false
  ) throws -> ProcessedImageResult {
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: sourceURL.path, isDirectory: &isDir), !isDir.boolValue else {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Image file not found: \(sourceURL.path)")
    }

    let outputFormat = ImageOutputFormat(fromString: config.formatName) ?? .preserve
    if outputFormat == .webp {
      throw pickerError(
        ErrorCodes.UNSUPPORTED_MEDIA,
        "WebP encoding is not natively supported on iOS. Use 'jpeg', 'png', 'heic', or 'preserve'."
      )
    }

    let info = try inspect(at: sourceURL)
    let sourceFormat = DetectedImageFormat(fromString: info.formatName) ?? .unknown
    let srcW = info.width
    let srcH = info.height
    let targetFormat = resolveTargetFormat(
      sourceFormat: sourceFormat,
      outputFormat: outputFormat,
      preserveHeic: config.preserveHeic
    )
    let target = ImageMath.computeTargetDimensions(
      srcWidth: srcW,
      srcHeight: srcH,
      maxWidth: config.maxWidth,
      maxHeight: config.maxHeight
    )

    let needsResize = srcW > 0 && srcH > 0 && (target.width != srcW || target.height != srcH)
    let needsFormatChange = targetFormat != sourceFormat
    let needsQualityReencode = config.quality != nil
      && (targetFormat == .jpeg || targetFormat == .heic)
    // Fail-closed privacy: when stripExif is requested, ALWAYS strip regardless of heuristic hasExif.
    let needsExifStrip = config.stripExif
    let isGifPassthrough = sourceFormat == .gif
      && !needsResize && !needsFormatChange && !needsExifStrip
    let canLosslessStrip = needsExifStrip
      && !needsResize
      && !needsFormatChange
      && !needsQualityReencode
      && info.orientation == 1
      && (sourceFormat == .jpeg || sourceFormat == .heic)

    var finalURL = sourceURL
    var finalW = srcW
    var finalH = srcH
    var finalFormat = sourceFormat
    var thumbHashStr: String? = nil
    var handledLosslessly = false

    if canLosslessStrip {
      let outURL = MediaFileHelper.createTempFileURL(extension: ImageMath.fileExtension(for: sourceFormat))
      if losslessStripMetadata(from: sourceURL, to: outURL, format: sourceFormat) {
        finalURL = outURL
        finalFormat = sourceFormat
        handledLosslessly = true
        if deleteSourceIfReplaced && sourceURL != finalURL {
          try? FileManager.default.removeItem(at: sourceURL)
        }
      } else {
        try? FileManager.default.removeItem(at: outURL)
      }
    }

    let needsReencode = !handledLosslessly && !isGifPassthrough
      && (needsResize || needsFormatChange || needsQualityReencode || needsExifStrip)

    if needsReencode {
      let decoded = try decodeOrientedCGImage(
        at: sourceURL,
        targetWidth: target.width > 0 ? target.width : srcW,
        targetHeight: target.height > 0 ? target.height : srcH
      )
      finalW = decoded.width
      finalH = decoded.height

      if config.thumbHash {
        thumbHashStr = try computeThumbHash(from: decoded)
      }

      let outURL = MediaFileHelper.createTempFileURL(extension: ImageMath.fileExtension(for: targetFormat))
      let fallbackQuality = sourceFormat == .heic ? 0.92 : 0.95
      let quality = ImageMath.clampQuality(config.quality, fallback: fallbackQuality)

      try encodeCGImage(
        decoded,
        to: outURL,
        format: targetFormat,
        quality: quality
      )

      finalURL = outURL
      finalFormat = targetFormat

      if deleteSourceIfReplaced && sourceURL != finalURL {
        try? FileManager.default.removeItem(at: sourceURL)
      }
    } else if config.thumbHash {
      let thumbDims = ImageMath.computeTargetDimensions(
        srcWidth: finalW,
        srcHeight: finalH,
        maxWidth: thumbHashMaxDim,
        maxHeight: thumbHashMaxDim
      )
      if thumbDims.width > 0 && thumbDims.height > 0 {
        let thumbImage = try decodeOrientedCGImage(
          at: finalURL,
          targetWidth: thumbDims.width,
          targetHeight: thumbDims.height
        )
        thumbHashStr = try computeThumbHash(from: thumbImage)
      }
    }

    let finalSize = try MediaFileHelper.fileSize(at: finalURL)
    let finalMime = ImageMath.mimeType(for: finalFormat)
    let base64 = config.base64 ? try MediaFileHelper.readFileToBase64(at: finalURL) : nil
    let bytes = config.bytes ? try MediaFileHelper.readFileToDirectArrayBuffer(at: finalURL) : nil
    let sha256 = config.sha256 ? try MediaFileHelper.computeSha256Hex(at: finalURL) : nil

    let resolvedTimestamp: String? = extra
      ? (creationDate.map { ImageMath.formatIsoUtc($0) } ?? info.timestamp)
      : nil
    let resolvedId: String? = extra ? (assetId ?? displayName ?? finalURL.lastPathComponent) : nil
    let effectiveFileName = resolveFinalFileName(
      displayName: displayName,
      finalURL: finalURL,
      finalFormat: finalFormat
    )

    return ProcessedImageResult(
      uri: finalURL.absoluteString,
      fileName: effectiveFileName,
      mimeType: finalMime,
      fileSize: finalSize,
      width: finalW,
      height: finalH,
      timestamp: resolvedTimestamp,
      id: resolvedId,
      base64: base64,
      bytes: bytes,
      bytesSize: bytes?.size,
      thumbHash: thumbHashStr,
      sha256: sha256
    )
  }

  private static func resolveTargetFormat(
    sourceFormat: DetectedImageFormat,
    outputFormat: ImageOutputFormat,
    preserveHeic: Bool
  ) -> DetectedImageFormat {
    switch outputFormat {
    case .jpeg: return .jpeg
    case .png: return .png
    case .heic: return .heic
    case .webp: return .webp
    case .preserve:
      if sourceFormat == .heic && !preserveHeic {
        return .jpeg
      }
      if sourceFormat == .unknown || sourceFormat == .avif || sourceFormat == .webp {
        return .jpeg
      }
      return sourceFormat
    }
  }

  /// Subsampled hardware-backed decode + automatic EXIF orientation via `ImageIO`.
  private static func decodeOrientedCGImage(
    at url: URL,
    targetWidth: Int,
    targetHeight: Int
  ) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else {
      throw pickerError(ErrorCodes.DECODE_FAILED, "Unable to open image for decoding: \(url.lastPathComponent).")
    }

    let maxPixelSize = max(1, max(targetWidth, targetHeight))
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
    ]

    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw pickerError(ErrorCodes.DECODE_FAILED, "Failed to decode image: \(url.lastPathComponent).")
    }

    if targetWidth > 0 && targetHeight > 0 && (image.width != targetWidth || image.height != targetHeight) {
      return try redrawCGImage(image, width: targetWidth, height: targetHeight)
    }

    return image
  }

  private static func redrawCGImage(_ image: CGImage, width: Int, height: Int) throws -> CGImage {
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
    guard let ctx = CGContext(
      data: nil,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: width * 4,
      space: colorSpace,
      bitmapInfo: bitmapInfo
    ) else {
      throw pickerError(ErrorCodes.DECODE_FAILED, "Failed to create CoreGraphics context for scaling.")
    }
    ctx.interpolationQuality = .high
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    guard let scaled = ctx.makeImage() else {
      throw pickerError(ErrorCodes.DECODE_FAILED, "Failed to render scaled CGImage.")
    }
    return scaled
  }

  /// Losslessly strips EXIF/GPS/TIFF/IPTC/XMP metadata without decoding pixels
  /// using `CGImageDestinationCopyImageSource` (O(1) memory for large JPEG/HEIC photos).
  private static func losslessStripMetadata(
    from sourceURL: URL,
    to destURL: URL,
    format: DetectedImageFormat
  ) -> Bool {
    guard let source = CGImageSourceCreateWithURL(sourceURL as CFURL, nil) else {
      return false
    }
    let utType = ImageMath.utType(for: format)
    guard let dest = CGImageDestinationCreateWithURL(
      destURL as CFURL,
      utType.identifier as CFString,
      1,
      nil
    ) else {
      return false
    }

    let emptyMetadata = CGImageMetadataCreateMutable()
    let nullValue = NSNull()
    let copyOptions: [CFString: Any] = [
      kCGImageDestinationMetadata: emptyMetadata,
      kCGImageDestinationMergeMetadata: false,
      kCGImagePropertyExifDictionary: nullValue,
      kCGImagePropertyGPSDictionary: nullValue,
      kCGImagePropertyTIFFDictionary: nullValue,
      kCGImagePropertyIPTCDictionary: nullValue,
    ]

    var cfError: Unmanaged<CFError>?
    let ok = CGImageDestinationCopyImageSource(dest, source, copyOptions as CFDictionary, &cfError)
    cfError?.release()
    return ok
  }

  private static func encodeCGImage(
    _ image: CGImage,
    to url: URL,
    format: DetectedImageFormat,
    quality: Double
  ) throws {
    let utType = ImageMath.utType(for: format)
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, utType.identifier as CFString, 1, nil) else {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Unable to create CGImageDestination for \(utType.identifier).")
    }

    // Decoded CGImage carries raw upright pixels with no EXIF/GPS/TIFF/IPTC metadata.
    // Do NOT pass kCFNull/NSNull dictionaries to CGImageDestinationAddImage: Apple's PNG/HEIC
    // encoders reject null metadata dictionaries (those are only valid for CGImageDestinationCopyImageSource).
    var props: [CFString: Any] = [:]
    if format == .jpeg || format == .heic {
      props[kCGImagePropertyOrientation] = 1
      props[kCGImageDestinationLossyCompressionQuality] = quality
    }

    CGImageDestinationAddImage(dest, image, props.isEmpty ? nil : (props as CFDictionary))
    guard CGImageDestinationFinalize(dest) else {
      try? FileManager.default.removeItem(at: url)
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Failed to finalize encoded image.")
    }
  }

  private static func computeThumbHash(from image: CGImage) throws -> String {
    let thumb = ImageMath.computeTargetDimensions(
      srcWidth: image.width,
      srcHeight: image.height,
      maxWidth: thumbHashMaxDim,
      maxHeight: thumbHashMaxDim
    )
    let w = max(1, thumb.width)
    let h = max(1, thumb.height)

    var rgba = [UInt8](repeating: 0, count: w * h * 4)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue

    let drawn = rgba.withUnsafeMutableBytes { ptr -> Bool in
      guard let baseAddress = ptr.baseAddress,
        let ctx = CGContext(
          data: baseAddress,
          width: w,
          height: h,
          bitsPerComponent: 8,
          bytesPerRow: w * 4,
          space: colorSpace,
          bitmapInfo: bitmapInfo
        )
      else {
        return false
      }
      ctx.interpolationQuality = .medium
      ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }

    guard drawn else {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Failed to rasterize ThumbHash pixels.")
    }

    // Un-premultiply RGBA for ThumbHash when alpha < 255
    for i in 0..<(w * h) {
      let idx = i * 4
      let alpha = rgba[idx + 3]
      if alpha > 0 && alpha < 255 {
        let a = Int(alpha)
        rgba[idx] = UInt8(min(255, (Int(rgba[idx]) * 255) / a))
        rgba[idx + 1] = UInt8(min(255, (Int(rgba[idx + 1]) * 255) / a))
        rgba[idx + 2] = UInt8(min(255, (Int(rgba[idx + 2]) * 255) / a))
      }
    }

    let hashData = try ThumbHash.rgbaToThumbHash(w: w, h: h, rgba: rgba)
    return hashData.base64EncodedString()
  }

  private static func resolveFinalFileName(
    displayName: String?,
    finalURL: URL,
    finalFormat: DetectedImageFormat
  ) -> String {
    let ext = ImageMath.fileExtension(for: finalFormat)
    guard let base = displayName?.trimmingCharacters(in: .whitespacesAndNewlines), !base.isEmpty else {
      return finalURL.lastPathComponent
    }
    let stem = (base as NSString).deletingPathExtension
    return stem.isEmpty ? finalURL.lastPathComponent : "\(stem).\(ext)"
  }
}
