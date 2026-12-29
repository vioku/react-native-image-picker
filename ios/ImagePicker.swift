import Foundation
import NitroModules

final class ImagePicker: HybridImagePickerSpec {
  private static let lock = NSLock()
  private static var isPickerBusy = false

  func pickMedia(options: NativePickOptions) throws -> Promise<NativePickResult> {
    return Promise.async {
      try self.acquirePickerLock()
      defer { self.releasePickerLock() }
      return try await PhotoLibraryPresenter.pick(options: options)
    }
  }

  func captureMedia(options: NativeCaptureOptions) throws -> Promise<NativePickResult> {
    return Promise.async {
      try self.acquirePickerLock()
      defer { self.releasePickerLock() }
      return try await CameraPresenter.capture(options: options)
    }
  }

  func processImage(
    sourcePath: String,
    options: NativeImageProcessOptions
  ) throws -> Promise<NativeAsset> {
    return Promise.async {
      try await Task.detached(priority: .userInitiated) {
        let url = URL(fileURLWithPath: sourcePath)
        return try ImageProcessor.processFile(
          at: url,
          options: options,
          extra: false,
          displayName: url.lastPathComponent,
          assetId: nil,
          creationDate: nil,
          deleteSourceIfReplaced: false
        )
      }.value
    }
  }

  func inspectImage(sourcePath: String) throws -> Promise<NativeImageInfo> {
    return Promise.async {
      try await Task.detached(priority: .userInitiated) {
        try ImageProcessor.inspectFile(at: URL(fileURLWithPath: sourcePath))
      }.value
    }
  }

  func getPermissionStatus(permission: PermissionType) throws -> Promise<PermissionStatus> {
    return Promise.async {
      PermissionHelper.getStatus(for: permission)
    }
  }

  func requestPermission(permission: PermissionType) throws -> Promise<PermissionStatus> {
    return Promise.async {
      await PermissionHelper.request(permission)
    }
  }

  func openSettings() throws -> Promise<Void> {
    return Promise.async {
      try await PermissionHelper.openSettings()
    }
  }

  func clearCache() throws -> Promise<Double> {
    return Promise.async {
      await Task.detached(priority: .utility) {
        Double(MediaFileHelper.clearCache())
      }.value
    }
  }

  private func acquirePickerLock() throws {
    Self.lock.lock()
    defer { Self.lock.unlock() }
    if Self.isPickerBusy {
      throw pickerError(
        ErrorCodes.PICKER_BUSY,
        "Another image picker or camera session is already in progress."
      )
    }
    Self.isPickerBusy = true
  }

  private func releasePickerLock() {
    Self.lock.lock()
    Self.isPickerBusy = false
    Self.lock.unlock()
  }
}
