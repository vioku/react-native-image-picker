import Foundation
import Photos
import PhotosUI
import UIKit
import UniformTypeIdentifiers

private struct RawPickedItem: Sendable {
  let index: Int
  let fileURL: URL
  let isVideo: Bool
  let displayName: String?
  let assetId: String?
  let creationDate: Date?
}

@MainActor
final class PhotoLibraryPresenter: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private var continuation: CheckedContinuation<[PHPickerResult], Error>?
  private var hasFinished = false

  static func pick(options: NativePickOptions) async throws -> NativePickResult {
    if options.extra {
      let status = await PermissionHelper.request(.photolibrary)
      guard status == .granted || status == .limited else {
        throw pickerError(
          ErrorCodes.PERMISSION_DENIED,
          "Photo library permission is required when extra metadata is requested."
        )
      }
    }

    let presenter = PhotoLibraryPresenter()
    let results = try await presenter.present(options: options)
    if results.isEmpty {
      return NativePickResult(cancelled: true, assets: [])
    }

    let rawItems = try await loadRawItems(from: results, mediaType: options.mediaType, extra: options.extra)
    if rawItems.isEmpty {
      return NativePickResult(cancelled: true, assets: [])
    }

    do {
      let assets = try await processRawItems(rawItems, options: options)
      return NativePickResult(cancelled: false, assets: assets)
    } catch {
      for item in rawItems {
        try? FileManager.default.removeItem(at: item.fileURL)
      }
      throw error
    }
  }

  private func present(options: NativePickOptions) async throws -> [PHPickerResult] {
    var config = options.extra
      ? PHPickerConfiguration(photoLibrary: .shared())
      : PHPickerConfiguration()

    config.selectionLimit = ImageMath.clampLimit(options.limit)
    config.preferredAssetRepresentationMode = options.process.preserveHeic ? .current : .compatible

    switch options.mediaType {
    case .photo:
      config.filter = .images
    case .video:
      config.filter = .videos
    case .mixed:
      config.filter = .any(of: [.images, .videos])
    }

    let picker = PHPickerViewController(configuration: config)
    picker.delegate = self
    picker.modalPresentationStyle = PresentationHelper.modalPresentationStyle(from: options.presentationStyle)
    picker.presentationController?.delegate = self

    let presenterVC = try PresentationHelper.topViewController()

    return try await withCheckedThrowingContinuation { continuation in
      self.continuation = continuation
      presenterVC.present(picker, animated: true)
    }
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true) { [weak self] in
      self?.finish(with: results)
    }
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    finish(with: [])
  }

  private func finish(with results: [PHPickerResult]) {
    guard !hasFinished else { return }
    hasFinished = true
    let cont = continuation
    continuation = nil
    cont?.resume(returning: results)
  }

  private static func loadRawItems(
    from results: [PHPickerResult],
    mediaType: NativeMediaType,
    extra: Bool
  ) async throws -> [RawPickedItem] {
    var items: [RawPickedItem] = []
    items.reserveCapacity(results.count)

    do {
      for (index, result) in results.enumerated() {
        let provider = result.itemProvider
        var phAsset: PHAsset? = nil
        if extra, let identifier = result.assetIdentifier {
          phAsset = PHAsset.fetchAssets(withLocalIdentifiers: [identifier], options: nil).firstObject
        }

        // Check image conformance BEFORE movie unless video-only mode was requested,
        // because Live Photos conform to both image and movie/live-photo-bundle.
        let isImageCandidate = mediaType != .video
          && provider.hasItemConformingToTypeIdentifier(UTType.image.identifier)

        if isImageCandidate {
          let imageTypeId = resolvePreferredImageTypeIdentifier(for: provider)
          let copiedURL = try await copyFileRepresentation(
            from: provider,
            typeIdentifier: imageTypeId,
            fallbackExtension: "jpg"
          )
          items.append(
            RawPickedItem(
              index: index,
              fileURL: copiedURL,
              isVideo: false,
              displayName: provider.suggestedName,
              assetId: phAsset?.localIdentifier ?? result.assetIdentifier,
              creationDate: phAsset?.creationDate
            )
          )
        } else if provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
          let copiedURL = try await copyFileRepresentation(
            from: provider,
            typeIdentifier: UTType.movie.identifier,
            fallbackExtension: "mov"
          )
          items.append(
            RawPickedItem(
              index: index,
              fileURL: copiedURL,
              isVideo: true,
              displayName: provider.suggestedName,
              assetId: phAsset?.localIdentifier ?? result.assetIdentifier,
              creationDate: phAsset?.creationDate
            )
          )
        } else {
          throw pickerError(
            ErrorCodes.UNSUPPORTED_MEDIA,
            "Selected item does not conform to a supported image or video type."
          )
        }
      }
      return items
    } catch {
      for item in items {
        try? FileManager.default.removeItem(at: item.fileURL)
      }
      throw error
    }
  }

  private static func resolvePreferredImageTypeIdentifier(for provider: NSItemProvider) -> String {
    for id in provider.registeredTypeIdentifiers {
      if id.contains("live-photo-bundle") {
        continue
      }
      if let ut = UTType(id), ut.conforms(to: .image) {
        return id
      }
    }
    return UTType.image.identifier
  }

  private static func copyFileRepresentation(
    from provider: NSItemProvider,
    typeIdentifier: String,
    fallbackExtension: String
  ) async throws -> URL {
    return try await withCheckedThrowingContinuation { continuation in
      provider.loadFileRepresentation(forTypeIdentifier: typeIdentifier) { url, error in
        if let error = error {
          continuation.resume(
            throwing: pickerError(
              ErrorCodes.DECODE_FAILED,
              "Failed to load selected media: \(error.localizedDescription)"
            )
          )
          return
        }
        guard let sourceURL = url else {
          continuation.resume(
            throwing: pickerError(ErrorCodes.FILE_NOT_FOUND, "Selected media URL is missing.")
          )
          return
        }

        let ext = sourceURL.pathExtension.isEmpty ? fallbackExtension : sourceURL.pathExtension
        let destURL = MediaFileHelper.createTempFileURL(extension: ext)
        do {
          try FileManager.default.copyItem(at: sourceURL, to: destURL)
          continuation.resume(returning: destURL)
        } catch {
          continuation.resume(
            throwing: pickerError(
              ErrorCodes.DECODE_FAILED,
              "Failed to copy selected media to cache: \(error.localizedDescription)"
            )
          )
        }
      }
    }
  }

  /// Processes picked items off the main actor with bounded concurrency (max 2)
  /// to prevent memory spikes on multi-select 48MP photos while preserving order.
  nonisolated private static func processRawItems(
    _ items: [RawPickedItem],
    options: NativePickOptions
  ) async throws -> [NativeAsset] {
    let maxConcurrent = 2
    var ordered = [NativeAsset?](repeating: nil, count: items.count)

    try await withThrowingTaskGroup(of: (Int, NativeAsset).self) { group in
      var nextIndex = 0

      func enqueue(_ item: RawPickedItem) {
        group.addTask(priority: .userInitiated) {
          if item.isVideo {
            let asset = try await VideoProcessor.extractVideoAsset(
              at: item.fileURL,
              formatAsMp4: options.formatAsMp4,
              extra: options.extra,
              displayName: item.displayName,
              assetId: item.assetId,
              creationDate: item.creationDate,
              deleteSourceIfReplaced: true
            )
            return (item.index, asset)
          } else {
            let asset = try ImageProcessor.processFile(
              at: item.fileURL,
              options: options.process,
              extra: options.extra,
              displayName: item.displayName,
              assetId: item.assetId,
              creationDate: item.creationDate,
              deleteSourceIfReplaced: true
            )
            return (item.index, asset)
          }
        }
      }

      while nextIndex < min(maxConcurrent, items.count) {
        enqueue(items[nextIndex])
        nextIndex += 1
      }

      while let (idx, asset) = try await group.next() {
        ordered[idx] = asset
        if nextIndex < items.count {
          enqueue(items[nextIndex])
          nextIndex += 1
        }
      }
    }

    return ordered.compactMap { $0 }
  }
}
