package com.margelo.nitro.vioku.reactnativeimagepicker

internal object ErrorCodes {
  const val CAMERA_UNAVAILABLE = "CAMERA_UNAVAILABLE"
  const val PERMISSION_DENIED = "PERMISSION_DENIED"
  const val PICKER_BUSY = "PICKER_BUSY"
  const val ACTIVITY_UNAVAILABLE = "ACTIVITY_UNAVAILABLE"
  const val UNSUPPORTED_MEDIA = "UNSUPPORTED_MEDIA"
  const val FILE_NOT_FOUND = "FILE_NOT_FOUND"
  const val DECODE_FAILED = "DECODE_FAILED"
  const val ENCODE_FAILED = "ENCODE_FAILED"
  const val EXPORT_FAILED = "EXPORT_FAILED"
  const val INVALID_OPTIONS = "INVALID_OPTIONS"
  const val UNKNOWN = "UNKNOWN"
}

internal class ImagePickerNativeException(
  val code: String,
  detail: String,
  cause: Throwable? = null,
) : RuntimeException("[$code] $detail", cause)

internal fun pickerError(
  code: String,
  message: String,
  cause: Throwable? = null,
): ImagePickerNativeException = ImagePickerNativeException(code, message, cause)
