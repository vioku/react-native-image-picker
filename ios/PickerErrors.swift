import Foundation
import NitroModules

enum ErrorCodes {
  static let CAMERA_UNAVAILABLE = "CAMERA_UNAVAILABLE"
  static let PERMISSION_DENIED = "PERMISSION_DENIED"
  static let PICKER_BUSY = "PICKER_BUSY"
  static let ACTIVITY_UNAVAILABLE = "ACTIVITY_UNAVAILABLE"
  static let UNSUPPORTED_MEDIA = "UNSUPPORTED_MEDIA"
  static let FILE_NOT_FOUND = "FILE_NOT_FOUND"
  static let DECODE_FAILED = "DECODE_FAILED"
  static let ENCODE_FAILED = "ENCODE_FAILED"
  static let EXPORT_FAILED = "EXPORT_FAILED"
  static let INVALID_OPTIONS = "INVALID_OPTIONS"
  static let UNKNOWN = "UNKNOWN"
}

func pickerError(_ code: String, _ message: String) -> Error {
  return RuntimeError.error(withMessage: "[\(code)] \(message)")
}
