import NitroModules

final class ImagePicker: HybridImagePickerSpec {
  func pickMedia(options: NativePickOptions) throws -> Promise<NativePickResult> {
    return notImplemented("pickMedia")
  }

  func captureMedia(options: NativeCaptureOptions) throws -> Promise<NativePickResult> {
    return notImplemented("captureMedia")
  }

  func processImage(
    sourcePath: String,
    options: NativeImageProcessOptions
  ) throws -> Promise<NativeAsset> {
    return notImplemented("processImage")
  }

  func inspectImage(sourcePath: String) throws -> Promise<NativeImageInfo> {
    return notImplemented("inspectImage")
  }

  func getPermissionStatus(permission: PermissionType) throws -> Promise<PermissionStatus> {
    return notImplemented("getPermissionStatus")
  }

  func requestPermission(permission: PermissionType) throws -> Promise<PermissionStatus> {
    return notImplemented("requestPermission")
  }

  func openSettings() throws -> Promise<Void> {
    return notImplemented("openSettings")
  }

  func clearCache() throws -> Promise<Double> {
    return notImplemented("clearCache")
  }

  private func notImplemented<T>(_ method: String) -> Promise<T> {
    return Promise.rejected(
      withError: RuntimeError.error(
        withMessage: "[UNKNOWN] ImagePicker.\(method) is not implemented yet on iOS."
      )
    )
  }
}
