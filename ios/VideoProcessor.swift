import AVFoundation
import Foundation
import UniformTypeIdentifiers

struct ExtractedVideoResult {
  let uri: String
  let fileName: String
  let mimeType: String
  let fileSize: Int64
  let width: Double
  let height: Double
  let duration: Double
  let bitrate: Double?
  let timestamp: String?
  let id: String?
}

enum VideoProcessor {
  static func extractVideoAsset(
    at sourceURL: URL,
    formatAsMp4: Bool,
    extra: Bool = false,
    displayName: String? = nil,
    assetId: String? = nil,
    creationDate: Date? = nil,
    deleteSourceIfReplaced: Bool = false
  ) async throws -> NativeAsset {
    let res = try await extract(
      at: sourceURL,
      formatAsMp4: formatAsMp4,
      extra: extra,
      displayName: displayName,
      assetId: assetId,
      creationDate: creationDate,
      deleteSourceIfReplaced: deleteSourceIfReplaced
    )
    return NativeAsset(
      kind: .video,
      uri: res.uri,
      fileName: res.fileName,
      mimeType: res.mimeType,
      fileSize: Double(res.fileSize),
      width: res.width,
      height: res.height,
      originalPath: nil,
      timestamp: res.timestamp,
      id: res.id,
      base64: nil,
      bytes: nil,
      thumbHash: nil,
      sha256: nil,
      duration: res.duration,
      bitrate: res.bitrate
    )
  }

  static func extract(
    at sourceURL: URL,
    formatAsMp4: Bool,
    extra: Bool = false,
    displayName: String? = nil,
    assetId: String? = nil,
    creationDate: Date? = nil,
    deleteSourceIfReplaced: Bool = false
  ) async throws -> ExtractedVideoResult {
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: sourceURL.path, isDirectory: &isDir), !isDir.boolValue else {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Video file not found: \(sourceURL.path)")
    }

    var finalURL = sourceURL
    if formatAsMp4 && sourceURL.pathExtension.lowercased() != "mp4" {
      finalURL = try await exportAsMp4(from: sourceURL)
      if deleteSourceIfReplaced && finalURL != sourceURL {
        try? FileManager.default.removeItem(at: sourceURL)
      }
    }

    let avAsset = AVURLAsset(url: finalURL)
    let durationCM = try await avAsset.load(.duration)
    let durationSec = durationCM.isNumeric ? max(0.0, CMTimeGetSeconds(durationCM)) : 0.0

    var width: Double = 0
    var height: Double = 0
    var bitrate: Double? = nil

    let videoTracks = try await avAsset.loadTracks(withMediaType: .video)
    if let track = videoTracks.first {
      let naturalSize = try await track.load(.naturalSize)
      let preferredTransform = try await track.load(.preferredTransform)
      let orientedSize = naturalSize.applying(preferredTransform)
      width = abs(Double(orientedSize.width)).rounded()
      height = abs(Double(orientedSize.height)).rounded()

      let dataRate = try await track.load(.estimatedDataRate)
      if dataRate.isFinite && dataRate > 0 {
        bitrate = Double(dataRate)
      }
    }

    let fileSize = try MediaFileHelper.fileSize(at: finalURL)
    let mimeType = UTType(filenameExtension: finalURL.pathExtension)?.preferredMIMEType ?? "video/mp4"

    var resolvedTimestamp: String? = nil
    if extra {
      if let creationDate = creationDate {
        resolvedTimestamp = ImageMath.formatIsoUtc(creationDate)
      } else if let metaItem = try? await avAsset.load(.creationDate) {
        if #available(iOS 16.0, *) {
          if let metaDate = try? await metaItem.load(.dateValue) {
            resolvedTimestamp = ImageMath.formatIsoUtc(metaDate)
          }
        } else if let metaDate = metaItem.dateValue {
          resolvedTimestamp = ImageMath.formatIsoUtc(metaDate)
        }
      }
    }

    let fileName: String
    if let base = displayName?.trimmingCharacters(in: .whitespacesAndNewlines), !base.isEmpty {
      let stem = (base as NSString).deletingPathExtension
      let ext = finalURL.pathExtension.isEmpty ? "mp4" : finalURL.pathExtension
      fileName = stem.isEmpty ? finalURL.lastPathComponent : "\(stem).\(ext)"
    } else {
      fileName = finalURL.lastPathComponent
    }

    return ExtractedVideoResult(
      uri: finalURL.absoluteString,
      fileName: fileName,
      mimeType: mimeType,
      fileSize: fileSize,
      width: width,
      height: height,
      duration: durationSec,
      bitrate: bitrate,
      timestamp: resolvedTimestamp,
      id: extra ? (assetId ?? fileName) : nil
    )
  }

  private static func exportAsMp4(from sourceURL: URL) async throws -> URL {
    let outputURL = MediaFileHelper.createTempFileURL(extension: "mp4")
    try? FileManager.default.removeItem(at: outputURL)

    let avAsset = AVURLAsset(url: sourceURL)
    guard let session = AVAssetExportSession(
      asset: avAsset,
      presetName: AVAssetExportPresetPassthrough
    ) else {
      throw pickerError(ErrorCodes.EXPORT_FAILED, "Unable to initialize AVAssetExportSession.")
    }

    session.outputURL = outputURL
    session.outputFileType = .mp4
    session.shouldOptimizeForNetworkUse = true

    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      session.exportAsynchronously {
        switch session.status {
        case .completed:
          continuation.resume()
        case .cancelled:
          try? FileManager.default.removeItem(at: outputURL)
          continuation.resume(
            throwing: pickerError(ErrorCodes.EXPORT_FAILED, "Video MP4 export was cancelled.")
          )
        default:
          try? FileManager.default.removeItem(at: outputURL)
          let detail = session.error?.localizedDescription ?? "Unknown AVAssetExportSession error."
          continuation.resume(
            throwing: pickerError(ErrorCodes.EXPORT_FAILED, "Video MP4 export failed: \(detail)")
          )
        }
      }
    }

    return outputURL
  }
}
