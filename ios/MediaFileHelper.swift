import CryptoKit
import Darwin
import Foundation
import NitroModules
import Photos

enum MediaFileHelper {
  static let tempFilePrefix = "vioku_imgpick_"
  private static let ioChunkSize = 16_384

  static func createTempFileURL(extension ext: String) -> URL {
    let cleanExt = ext
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .trimmingCharacters(in: CharacterSet(charactersIn: "."))
      .lowercased()
    let finalExt = cleanExt.isEmpty ? "bin" : cleanExt
    let fileName = "\(tempFilePrefix)\(UUID().uuidString).\(finalExt)"
    return FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
  }

  static func fileSize(at url: URL) throws -> Int64 {
    let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
    return (attrs[.size] as? NSNumber)?.int64Value ?? 0
  }

  static func readLeadingBytes(at url: URL, maxBytes: Int = 64) throws -> Data {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    return try handle.read(upToCount: maxBytes) ?? Data()
  }

  /// Reads a file straight into a Nitro owning `ArrayBuffer` via POSIX `read()`
  /// without allocating an intermediate `Data` copy.
  static func readFileToDirectArrayBuffer(at url: URL) throws -> ArrayBuffer {
    let totalSize64 = try fileSize(at: url)
    if totalSize64 <= 0 {
      return ArrayBuffer.allocate(size: 0)
    }
    guard totalSize64 <= Int64(Int.max) else {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "File is too large to fit into an ArrayBuffer.")
    }
    let totalSize = Int(totalSize64)

    let fd = Darwin.open(url.path, O_RDONLY)
    guard fd >= 0 else {
      throw pickerError(ErrorCodes.FILE_NOT_FOUND, "Unable to open file for reading: \(url.path)")
    }
    defer { Darwin.close(fd) }

    let buffer = ArrayBuffer.allocate(size: totalSize)
    var offset = 0
    while offset < totalSize {
      let bytesRead = Darwin.read(fd, buffer.data.advanced(by: offset), totalSize - offset)
      if bytesRead < 0 {
        if errno == EINTR { continue }
        throw pickerError(ErrorCodes.DECODE_FAILED, "Failed reading file bytes (errno=\(errno)).")
      }
      if bytesRead == 0 {
        break
      }
      offset += bytesRead
    }
    return buffer
  }

  static func readFileToBase64(at url: URL) throws -> String {
    let data = try Data(contentsOf: url, options: .mappedIfSafe)
    return data.base64EncodedString()
  }

  static func computeSha256Hex(at url: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }

    var hasher = SHA256()
    while true {
      let chunk = try handle.read(upToCount: ioChunkSize)
      guard let data = chunk, !data.isEmpty else { break }
      hasher.update(data: data)
    }

    let digest = hasher.finalize()
    return digest.map { String(format: "%02x", $0) }.joined()
  }

  static func saveToPhotos(fileURL: URL, isVideo: Bool) async throws {
    let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
    guard status == .authorized || status == .limited else {
      throw pickerError(
        ErrorCodes.PERMISSION_DENIED,
        "Photo library add permission is required for saveToPhotos."
      )
    }

    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      PHPhotoLibrary.shared().performChanges({
        if isVideo {
          PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: fileURL)
        } else {
          PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: fileURL)
        }
      }, completionHandler: { success, error in
        if success {
          continuation.resume()
        } else {
          continuation.resume(
            throwing: pickerError(
              ErrorCodes.EXPORT_FAILED,
              error?.localizedDescription ?? "Failed to save media to Photos."
            )
          )
        }
      })
    }
  }

  static func clearCache() -> Int {
    let tempDir = FileManager.default.temporaryDirectory
    guard let entries = try? FileManager.default.contentsOfDirectory(
      at: tempDir,
      includingPropertiesForKeys: [.isRegularFileKey],
      options: [.skipsHiddenFiles]
    ) else {
      return 0
    }

    var deleted = 0
    for url in entries where url.lastPathComponent.hasPrefix(tempFilePrefix) {
      if (try? FileManager.default.removeItem(at: url)) != nil {
        deleted += 1
      }
    }
    return deleted
  }
}
