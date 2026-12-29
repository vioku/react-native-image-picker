import AVFoundation
import Foundation
import ImageIO
import UIKit
import UniformTypeIdentifiers

private enum CameraCaptureOutput: Sendable {
  case cancelled
  case photo(URL)
  case video(URL)
}

@MainActor
final class CameraPresenter: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private var continuation: CheckedContinuation<CameraCaptureOutput, Error>?
  private var hasFinished = false

  static func capture(options: NativeCaptureOptions) async throws -> NativePickResult {
    #if targetEnvironment(simulator)
    throw pickerError(ErrorCodes.CAMERA_UNAVAILABLE, "Camera is not available on the iOS Simulator.")
    #else
    guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
      throw pickerError(ErrorCodes.CAMERA_UNAVAILABLE, "No camera is available on this device.")
    }

    let cameraStatus = await PermissionHelper.request(.camera)
    guard cameraStatus == .granted else {
      throw pickerError(ErrorCodes.PERMISSION_DENIED, "Camera permission was denied.")
    }

    if options.mediaType == .video {
      let micStatus = await PermissionHelper.request(.microphone)
      guard micStatus == .granted else {
        throw pickerError(ErrorCodes.PERMISSION_DENIED, "Microphone permission is required to record video.")
      }
    }

    let presenter = CameraPresenter()
    let captured = try await presenter.present(options: options)

    switch captured {
    case .cancelled:
      return NativePickResult(cancelled: true, assets: [])

    case .photo(let tempURL):
      let asset: NativeAsset
      do {
        asset = try await Task.detached(priority: .userInitiated) {
          try ImageProcessor.processFile(
            at: tempURL,
            options: options.process,
            extra: options.extra,
            displayName: tempURL.lastPathComponent,
            assetId: nil,
            creationDate: Date(),
            deleteSourceIfReplaced: true
          )
        }.value
      } catch {
        try? FileManager.default.removeItem(at: tempURL)
        throw error
      }

      if options.saveToPhotos, let finalURL = URL(string: asset.uri) {
        do {
          try await MediaFileHelper.saveToPhotos(fileURL: finalURL, isVideo: false)
        } catch {
          try? FileManager.default.removeItem(at: tempURL)
          try? FileManager.default.removeItem(at: finalURL)
          throw error
        }
      }
      return NativePickResult(cancelled: false, assets: [asset])

    case .video(let tempURL):
      let asset: NativeAsset
      do {
        asset = try await VideoProcessor.extractVideoAsset(
          at: tempURL,
          formatAsMp4: options.formatAsMp4,
          extra: options.extra,
          displayName: tempURL.lastPathComponent,
          assetId: nil,
          creationDate: Date(),
          deleteSourceIfReplaced: true
        )
      } catch {
        try? FileManager.default.removeItem(at: tempURL)
        throw error
      }

      if options.saveToPhotos, let finalURL = URL(string: asset.uri) {
        do {
          try await MediaFileHelper.saveToPhotos(fileURL: finalURL, isVideo: true)
        } catch {
          try? FileManager.default.removeItem(at: tempURL)
          try? FileManager.default.removeItem(at: finalURL)
          throw error
        }
      }
      return NativePickResult(cancelled: false, assets: [asset])
    }
    #endif
  }

  private func present(options: NativeCaptureOptions) async throws -> CameraCaptureOutput {
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.delegate = self
    picker.modalPresentationStyle = PresentationHelper.modalPresentationStyle(from: options.presentationStyle)
    picker.presentationController?.delegate = self

    if options.mediaType == .video {
      picker.mediaTypes = [UTType.movie.identifier]
      picker.videoQuality = mapVideoQuality(options.videoQuality)
      if options.maxDuration > 0 {
        picker.videoMaximumDuration = options.maxDuration
      }
    } else {
      picker.mediaTypes = [UTType.image.identifier]
    }

    if options.camera == .front && UIImagePickerController.isCameraDeviceAvailable(.front) {
      picker.cameraDevice = .front
    } else if UIImagePickerController.isCameraDeviceAvailable(.rear) {
      picker.cameraDevice = .rear
    }

    let presenterVC = try PresentationHelper.topViewController()

    return try await withCheckedThrowingContinuation { continuation in
      self.continuation = continuation
      presenterVC.present(picker, animated: true)
    }
  }

  func imagePickerController(
    _ picker: UIImagePickerController,
    didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
  ) {
    let mediaType = info[.mediaType] as? String
    let videoURL = info[.mediaURL] as? URL
    let capturedImage = (info[.editedImage] as? UIImage) ?? (info[.originalImage] as? UIImage)

    picker.dismiss(animated: true) { [weak self] in
      guard let self = self else { return }
      // Offload potentially large video copies & 48MP JPEG writes off MainActor.
      Task.detached(priority: .userInitiated) {
        do {
          if mediaType == UTType.movie.identifier {
            guard let sourceURL = videoURL else {
              await self.fail(with: pickerError(ErrorCodes.FILE_NOT_FOUND, "Captured video URL is missing."))
              return
            }
            let ext = sourceURL.pathExtension.isEmpty ? "mov" : sourceURL.pathExtension
            let destURL = MediaFileHelper.createTempFileURL(extension: ext)
            try FileManager.default.copyItem(at: sourceURL, to: destURL)
            await self.finish(with: .video(destURL))
            return
          }

          guard let image = capturedImage else {
            await self.fail(with: pickerError(ErrorCodes.DECODE_FAILED, "Captured photo image is missing."))
            return
          }

          let destURL = try Self.writeCapturedImage(image)
          await self.finish(with: .photo(destURL))
        } catch {
          await self.fail(with: error)
        }
      }
    }
  }

  func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
    picker.dismiss(animated: true) { [weak self] in
      self?.finish(with: .cancelled)
    }
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    finish(with: .cancelled)
  }

  private func finish(with output: CameraCaptureOutput) {
    guard !hasFinished else { return }
    hasFinished = true
    let cont = continuation
    continuation = nil
    cont?.resume(returning: output)
  }

  private func fail(with error: Error) {
    guard !hasFinished else { return }
    hasFinished = true
    let cont = continuation
    continuation = nil
    cont?.resume(throwing: error)
  }

  private func mapVideoQuality(_ quality: VideoQuality) -> UIImagePickerController.QualityType {
    switch quality {
    case .low: return .typeLow
    case .medium: return .typeMedium
    case .high: return .typeHigh
    }
  }

  nonisolated private static func writeCapturedImage(_ image: UIImage) throws -> URL {
    guard let cgImage = image.cgImage else {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Captured UIImage has no backing CGImage.")
    }
    let destURL = MediaFileHelper.createTempFileURL(extension: "jpg")
    guard let dest = CGImageDestinationCreateWithURL(
      destURL as CFURL,
      UTType.jpeg.identifier as CFString,
      1,
      nil
    ) else {
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Unable to create destination for captured photo.")
    }

    let orientation = cgImageOrientation(for: image.imageOrientation)
    let props: [CFString: Any] = [
      kCGImagePropertyOrientation: orientation.rawValue,
      kCGImageDestinationLossyCompressionQuality: 0.95,
    ]
    CGImageDestinationAddImage(dest, cgImage, props as CFDictionary)
    guard CGImageDestinationFinalize(dest) else {
      try? FileManager.default.removeItem(at: destURL)
      throw pickerError(ErrorCodes.ENCODE_FAILED, "Failed to save captured photo to temp cache.")
    }
    return destURL
  }

  nonisolated private static func cgImageOrientation(for uiOrientation: UIImage.Orientation) -> CGImagePropertyOrientation {
    switch uiOrientation {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}
