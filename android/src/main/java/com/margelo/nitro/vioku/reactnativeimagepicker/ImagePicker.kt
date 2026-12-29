package com.margelo.nitro.vioku.reactnativeimagepicker

import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.Promise

@DoNotStrip
class ImagePicker : HybridImagePickerSpec() {
  override fun pickMedia(options: NativePickOptions): Promise<NativePickResult> {
    return notImplemented("pickMedia")
  }

  override fun captureMedia(options: NativeCaptureOptions): Promise<NativePickResult> {
    return notImplemented("captureMedia")
  }

  override fun processImage(
    sourcePath: String,
    options: NativeImageProcessOptions,
  ): Promise<NativeAsset> {
    return notImplemented("processImage")
  }

  override fun inspectImage(sourcePath: String): Promise<NativeImageInfo> {
    return notImplemented("inspectImage")
  }

  override fun getPermissionStatus(permission: PermissionType): Promise<PermissionStatus> {
    return notImplemented("getPermissionStatus")
  }

  override fun requestPermission(permission: PermissionType): Promise<PermissionStatus> {
    return notImplemented("requestPermission")
  }

  override fun openSettings(): Promise<Unit> {
    return notImplemented("openSettings")
  }

  override fun clearCache(): Promise<Double> {
    return notImplemented("clearCache")
  }

  private fun <T> notImplemented(method: String): Promise<T> {
    return Promise.rejected(
      RuntimeException("[UNKNOWN] ImagePicker.$method is not implemented yet on Android.")
    )
  }
}
