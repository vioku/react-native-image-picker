import AVFoundation
import CoreGraphics
import CoreVideo
import Foundation
import ImageIO
import UniformTypeIdentifiers
import XCTest
@testable import ViokuReactNativeImagePicker

final class ImagePickerTests: XCTestCase {
  override func tearDown() {
    _ = MediaFileHelper.clearCache()
    super.tearDown()
  }

  func testComputeTargetDimensionsSingleAndDualAxisWithoutUpscaling() {
    XCTAssertEqual(
      ImageMath.computeTargetDimensions(srcWidth: 4000, srcHeight: 3000, maxWidth: 0, maxHeight: 0).width,
      4000
    )

    let widthOnly = ImageMath.computeTargetDimensions(srcWidth: 4000, srcHeight: 3000, maxWidth: 1000, maxHeight: 0)
    XCTAssertEqual(widthOnly.width, 1000)
    XCTAssertEqual(widthOnly.height, 750)

    let heightOnly = ImageMath.computeTargetDimensions(srcWidth: 4000, srcHeight: 3000, maxWidth: 0, maxHeight: 750)
    XCTAssertEqual(heightOnly.width, 1000)
    XCTAssertEqual(heightOnly.height, 750)

    let noUpscale = ImageMath.computeTargetDimensions(srcWidth: 640, srcHeight: 480, maxWidth: 1920, maxHeight: 1080)
    XCTAssertEqual(noUpscale.width, 640)
    XCTAssertEqual(noUpscale.height, 480)
  }

  func testDetectFormatFromHeaderAllSupportedFormats() {
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data([0xFF, 0xD8, 0xFF, 0xE0])), "image/jpeg")
    XCTAssertEqual(
      ImageMath.detectMimeTypeFromHeader(Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])),
      "image/png"
    )
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data("GIF89a\0\0".utf8)), "image/gif")
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data("RIFF\0\0\0\0WEBP".utf8)), "image/webp")
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data("\0\0\0\u{18}ftypheic\0\0\0\0".utf8)), "image/heic")
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data("\0\0\0\u{18}ftypavif\0\0\0\0".utf8)), "image/avif")
    XCTAssertEqual(ImageMath.detectMimeTypeFromHeader(Data([1, 2])), "application/octet-stream")
  }

  func testExifTimestampConvertsFromSourceTimeZoneToUtc() {
    let utcPlus7 = TimeZone(secondsFromGMT: 7 * 3600)!
    XCTAssertEqual(
      ImageMath.parseExifTimestampToIsoUtc("2026:12:29 10:15:30", sourceTimeZone: utcPlus7),
      "2026-12-29T03:15:30.000Z"
    )
    XCTAssertNil(ImageMath.parseExifTimestampToIsoUtc("invalid", sourceTimeZone: utcPlus7))
  }

  func testThumbHashOpaqueAlphaAndCrossPlatformGoldenVector() throws {
    let w = 4
    let h = 3
    var opaque = [UInt8](repeating: 0, count: w * h * 4)
    for i in 0..<(w * h) {
      opaque[i * 4] = 255
      opaque[i * 4 + 3] = 255
    }

    let hash1 = try ThumbHash.rgbaToThumbHash(w: w, h: h, rgba: opaque)
    let hash2 = try ThumbHash.rgbaToThumbHash(w: w, h: h, rgba: opaque)
    XCTAssertEqual(hash1, hash2)
    XCTAssertTrue((15...35).contains(hash1.count))
    XCTAssertEqual(hash1[2] & 0x80, 0)

    // Cross-platform golden vector shared verbatim with Android ThumbHashTest.kt
    let goldenHex = hash1.map { String(format: "%02x", $0) }.joined()
    XCTAssertEqual(goldenHex, "d5fb0305808888888868988f888888808880880888")

    var withAlpha = opaque
    withAlpha[3] = 128
    let alphaHash = try ThumbHash.rgbaToThumbHash(w: w, h: h, rgba: withAlpha)
    XCTAssertEqual(alphaHash[2] & 0x80, 0x80)
  }

  func testExactSha256Vector() throws {
    let url = MediaFileHelper.createTempFileURL(extension: "txt")
    try Data("abc".utf8).write(to: url)
    let sha = try MediaFileHelper.computeSha256Hex(at: url)
    XCTAssertEqual(sha, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  }

  func testAllEightExifOrientationsInspectAndNormalizeCorrectly() throws {
    for orientation in 1...8 {
      let url = try createTestJpeg(width: 120, height: 80, orientation: orientation, includeGps: false)
      let info = try ImageProcessor.inspect(at: url)
      let expectedSwapped = orientation >= 5
      XCTAssertEqual(info.width, expectedSwapped ? 80 : 120, "width mismatch for orientation \(orientation)")
      XCTAssertEqual(info.height, expectedSwapped ? 120 : 80, "height mismatch for orientation \(orientation)")
      XCTAssertEqual(info.orientation, orientation)

      let config = ImageProcessConfig(
        maxWidth: 60,
        maxHeight: 0,
        quality: 0.85,
        formatName: "jpeg",
        stripExif: true,
        base64: false,
        bytes: false,
        thumbHash: false,
        sha256: false,
        preserveHeic: false
      )
      let out = try ImageProcessor.process(at: url, config: config)
      XCTAssertEqual(out.width, 60)
      XCTAssertEqual(out.height, expectedSwapped ? 90 : 40)

      let outURL = try XCTUnwrap(URL(string: out.uri))
      let outInfo = try ImageProcessor.inspect(at: outURL)
      XCTAssertEqual(outInfo.orientation, 1)
    }
  }

  func testLosslessStripExifRemovesGpsWithoutOrientationOrPixelResize() throws {
    let inputURL = try createTestJpeg(width: 100, height: 80, orientation: 1, includeGps: true)
    let before = try ImageProcessor.inspect(at: inputURL)
    XCTAssertTrue(before.hasExif)

    let config = ImageProcessConfig(
      maxWidth: 0,
      maxHeight: 0,
      quality: nil,
      formatName: "preserve",
      stripExif: true,
      base64: false,
      bytes: false,
      thumbHash: false,
      sha256: false,
      preserveHeic: false
    )

    let out = try ImageProcessor.process(at: inputURL, config: config)
    XCTAssertEqual(out.width, 100)
    XCTAssertEqual(out.height, 80)

    let outURL = try XCTUnwrap(URL(string: out.uri))
    XCTAssertNotEqual(outURL, inputURL)
    let after = try ImageProcessor.inspect(at: outURL)
    XCTAssertFalse(after.hasExif)
    XCTAssertNil(after.timestamp)
  }

  func testInspectAndProcessRotatedJpegWithExifStripThumbHashSha256AndBytes() throws {
    let inputURL = try createTestJpeg(width: 200, height: 100, orientation: 6, includeGps: true)

    let info = try ImageProcessor.inspect(at: inputURL)
    XCTAssertEqual(info.formatName, "jpeg")
    XCTAssertEqual(info.mimeType, "image/jpeg")
    XCTAssertEqual(info.width, 100)
    XCTAssertEqual(info.height, 200)
    XCTAssertEqual(info.orientation, 6)
    XCTAssertTrue(info.hasExif)

    let config = ImageProcessConfig(
      maxWidth: 0,
      maxHeight: 100,
      quality: 0.85,
      formatName: "jpeg",
      stripExif: true,
      base64: false,
      bytes: true,
      thumbHash: true,
      sha256: true,
      preserveHeic: false
    )

    let asset = try ImageProcessor.process(at: inputURL, config: config, extra: false)
    XCTAssertEqual(asset.mimeType, "image/jpeg")
    XCTAssertEqual(asset.width, 50)
    XCTAssertEqual(asset.height, 100)
    XCTAssertNil(asset.base64)
    XCTAssertNil(asset.timestamp)
    XCTAssertEqual(Int64(asset.bytesSize ?? 0), asset.fileSize)
    XCTAssertEqual(asset.sha256?.count, 64)
    XCTAssertNotNil(asset.thumbHash)

    let outURL = try XCTUnwrap(URL(string: asset.uri))
    let outInfo = try ImageProcessor.inspect(at: outURL)
    XCTAssertEqual(outInfo.orientation, 1)
    XCTAssertFalse(outInfo.hasExif)

    let removed = MediaFileHelper.clearCache()
    XCTAssertGreaterThanOrEqual(removed, 2)
  }

  func testPngWithStripExifSucceedsForJpegHeicAndPngSources() throws {
    let jpegURL = try createTestJpeg(width: 120, height: 80, orientation: 6, includeGps: true)
    let heicURL = try createTestHeic(width: 100, height: 80, includeGps: true)
    let pngAlphaURL = try createTestPng(width: 90, height: 60, hasAlpha: true)
    let pngOpaqueURL = try createTestPng(width: 90, height: 60, hasAlpha: false)

    let sources: [(String, URL, Int, Int)] = [
      ("jpeg", jpegURL, 80, 120),
      ("heic", heicURL, 100, 80),
      ("png-alpha", pngAlphaURL, 90, 60),
      ("png-opaque", pngOpaqueURL, 90, 60),
    ]

    let config = ImageProcessConfig(
      maxWidth: 0,
      maxHeight: 0,
      quality: nil,
      formatName: "png",
      stripExif: true,
      base64: false,
      bytes: false,
      thumbHash: false,
      sha256: false,
      preserveHeic: false
    )

    for (label, sourceURL, expectedW, expectedH) in sources {
      let result = try ImageProcessor.process(at: sourceURL, config: config)
      XCTAssertEqual(result.mimeType, "image/png", "mimeType failed for \(label)")
      XCTAssertGreaterThan(result.fileSize, 0, "fileSize failed for \(label)")
      XCTAssertEqual(result.width, expectedW, "width failed for \(label)")
      XCTAssertEqual(result.height, expectedH, "height failed for \(label)")

      let outURL = try XCTUnwrap(URL(string: result.uri))
      let inspected = try ImageProcessor.inspect(at: outURL)
      XCTAssertEqual(inspected.formatName, "png", "format failed for \(label)")
      XCTAssertFalse(inspected.hasExif, "hasExif should be false for \(label)")
      XCTAssertNil(inspected.timestamp, "timestamp should be nil for \(label)")
      XCTAssertEqual(inspected.orientation, 1, "orientation should be 1 for \(label)")
    }
  }

  func testAllOutputFormatsMatrixWithAlphaAndStripExif() throws {
    let alphaPngURL = try createTestPng(width: 80, height: 60, hasAlpha: true)
    let opaqueJpegURL = try createTestJpeg(width: 80, height: 60, orientation: 1, includeGps: true)

    let cases: [(String, URL)] = [
      ("alpha-png", alphaPngURL),
      ("opaque-jpeg", opaqueJpegURL),
    ]
    let formats: [(String, String)] = [
      ("png", "image/png"),
      ("jpeg", "image/jpeg"),
      ("heic", "image/heic"),
    ]

    for (sourceLabel, sourceURL) in cases {
      for (formatName, expectedMime) in formats {
        for stripExif in [false, true] {
          let config = ImageProcessConfig(
            maxWidth: 64,
            maxHeight: 0,
            quality: 0.85,
            formatName: formatName,
            stripExif: stripExif,
            base64: false,
            bytes: false,
            thumbHash: false,
            sha256: false,
            preserveHeic: false
          )
          let out = try ImageProcessor.process(at: sourceURL, config: config)
          XCTAssertEqual(
            out.mimeType,
            expectedMime,
            "mime mismatch for \(sourceLabel) -> \(formatName) (stripExif=\(stripExif))"
          )
          XCTAssertGreaterThan(out.fileSize, 0)
          XCTAssertEqual(out.width, 64)
          XCTAssertEqual(out.height, 48)

          if stripExif {
            let outURL = try XCTUnwrap(URL(string: out.uri))
            let info = try ImageProcessor.inspect(at: outURL)
            XCTAssertFalse(
              info.hasExif,
              "EXIF leaked for \(sourceLabel) -> \(formatName)"
            )
          }
        }
      }
    }
  }

  func testWebpOutputRejectedCleanlyOnIOS() throws {
    let inputURL = try createTestJpeg(width: 40, height: 40, orientation: 1, includeGps: false)
    let config = ImageProcessConfig(
      maxWidth: 0,
      maxHeight: 0,
      quality: 0.8,
      formatName: "webp",
      stripExif: false,
      base64: false,
      bytes: false,
      thumbHash: false,
      sha256: false,
      preserveHeic: false
    )

    XCTAssertThrowsError(try ImageProcessor.process(at: inputURL, config: config)) { error in
      XCTAssertTrue(error.localizedDescription.contains("[UNSUPPORTED_MEDIA]"))
    }
  }

  func testVideoProcessorAppliesPreferredTransformAndExportsMp4PreservingMetadata() async throws {
    let movURL = try await createRotatedTestMov(naturalWidth: 160, naturalHeight: 96)
    let creationDate = Date(timeIntervalSince1970: 1_767_000_000)

    let asset = try await VideoProcessor.extract(
      at: movURL,
      formatAsMp4: true,
      extra: true,
      displayName: "sample.mov",
      assetId: "local-video-id-123",
      creationDate: creationDate,
      deleteSourceIfReplaced: true
    )

    // 90-degree preferredTransform must swap natural 160x96 -> portrait 96x160
    XCTAssertEqual(asset.width, 96)
    XCTAssertEqual(asset.height, 160)
    XCTAssertEqual(asset.mimeType, "video/mp4")
    XCTAssertEqual(asset.fileName, "sample.mp4")
    XCTAssertGreaterThan(asset.duration, 0)
    XCTAssertEqual(asset.id, "local-video-id-123")
    XCTAssertEqual(asset.timestamp, ImageMath.formatIsoUtc(creationDate))
  }

  private func createTestJpeg(width: Int, height: Int, orientation: Int, includeGps: Bool) throws -> URL {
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
      throw XCTSkip("Could not create CGContext")
    }
    ctx.setFillColor(red: 0.2, green: 0.6, blue: 0.9, alpha: 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    let cgImage = try XCTUnwrap(ctx.makeImage())

    let url = MediaFileHelper.createTempFileURL(extension: "jpg")
    let dest = try XCTUnwrap(
      CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
    )

    var props: [CFString: Any] = [
      kCGImagePropertyOrientation: orientation,
      kCGImageDestinationLossyCompressionQuality: 0.9,
      kCGImagePropertyExifDictionary: [
        kCGImagePropertyExifDateTimeOriginal: "2026:12:29 10:15:30",
      ],
    ]
    if includeGps {
      props[kCGImagePropertyGPSDictionary] = [
        kCGImagePropertyGPSLatitude: 6.2088,
        kCGImagePropertyGPSLatitudeRef: "S",
        kCGImagePropertyGPSLongitude: 106.8456,
        kCGImagePropertyGPSLongitudeRef: "E",
      ]
    }

    CGImageDestinationAddImage(dest, cgImage, props as CFDictionary)
    XCTAssertTrue(CGImageDestinationFinalize(dest))
    return url
  }

  private func createTestHeic(width: Int, height: Int, includeGps: Bool) throws -> URL {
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
      throw XCTSkip("Could not create CGContext")
    }
    ctx.setFillColor(red: 0.7, green: 0.3, blue: 0.2, alpha: 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    let cgImage = try XCTUnwrap(ctx.makeImage())

    let url = MediaFileHelper.createTempFileURL(extension: "heic")
    let dest = try XCTUnwrap(
      CGImageDestinationCreateWithURL(url as CFURL, UTType.heic.identifier as CFString, 1, nil)
    )

    var props: [CFString: Any] = [
      kCGImagePropertyOrientation: 1,
      kCGImageDestinationLossyCompressionQuality: 0.9,
      kCGImagePropertyExifDictionary: [
        kCGImagePropertyExifDateTimeOriginal: "2026:12:29 10:15:30",
      ],
    ]
    if includeGps {
      props[kCGImagePropertyGPSDictionary] = [
        kCGImagePropertyGPSLatitude: 6.2088,
        kCGImagePropertyGPSLatitudeRef: "S",
        kCGImagePropertyGPSLongitude: 106.8456,
        kCGImagePropertyGPSLongitudeRef: "E",
      ]
    }

    CGImageDestinationAddImage(dest, cgImage, props as CFDictionary)
    XCTAssertTrue(CGImageDestinationFinalize(dest))
    return url
  }

  private func createTestPng(width: Int, height: Int, hasAlpha: Bool) throws -> URL {
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let alphaInfo: CGImageAlphaInfo = hasAlpha ? .premultipliedLast : .noneSkipLast
    let bitmapInfo = CGBitmapInfo.byteOrder32Big.rawValue | alphaInfo.rawValue
    guard let ctx = CGContext(
      data: nil,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: width * 4,
      space: colorSpace,
      bitmapInfo: bitmapInfo
    ) else {
      throw XCTSkip("Could not create CGContext")
    }
    ctx.setFillColor(red: 0.1, green: 0.8, blue: 0.4, alpha: hasAlpha ? 0.5 : 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    let cgImage = try XCTUnwrap(ctx.makeImage())

    let url = MediaFileHelper.createTempFileURL(extension: "png")
    let dest = try XCTUnwrap(
      CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
    )
    CGImageDestinationAddImage(dest, cgImage, nil)
    XCTAssertTrue(CGImageDestinationFinalize(dest))
    return url
  }

  private func createRotatedTestMov(naturalWidth: Int, naturalHeight: Int) async throws -> URL {
    let url = MediaFileHelper.createTempFileURL(extension: "mov")
    try? FileManager.default.removeItem(at: url)

    let writer = try AVAssetWriter(outputURL: url, fileType: .mov)
    let settings: [String: Any] = [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: naturalWidth,
      AVVideoHeightKey: naturalHeight,
    ]
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.transform = CGAffineTransform(rotationAngle: .pi / 2)

    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: input,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: naturalWidth,
        kCVPixelBufferHeightKey as String: naturalHeight,
      ]
    )

    XCTAssertTrue(writer.canAdd(input))
    writer.add(input)
    XCTAssertTrue(writer.startWriting())
    writer.startSession(atSourceTime: .zero)

    for frame in 0..<5 {
      while !input.isReadyForMoreMediaData {
        try await Task.sleep(nanoseconds: 5_000_000)
      }
      var pixelBuffer: CVPixelBuffer?
      CVPixelBufferCreate(
        kCFAllocatorDefault,
        naturalWidth,
        naturalHeight,
        kCVPixelFormatType_32BGRA,
        nil,
        &pixelBuffer
      )
      let pb = try XCTUnwrap(pixelBuffer)
      let pts = CMTime(value: CMTimeValue(frame), timescale: 10)
      XCTAssertTrue(adaptor.append(pb, withPresentationTime: pts))
    }

    input.markAsFinished()
    await writer.finishWriting()
    XCTAssertEqual(writer.status, .completed)
    return url
  }
}
