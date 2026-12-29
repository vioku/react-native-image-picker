export type ImagePickerErrorCode =
  | 'CAMERA_UNAVAILABLE'
  | 'PERMISSION_DENIED'
  | 'PICKER_BUSY'
  | 'ACTIVITY_UNAVAILABLE'
  | 'UNSUPPORTED_MEDIA'
  | 'FILE_NOT_FOUND'
  | 'DECODE_FAILED'
  | 'ENCODE_FAILED'
  | 'EXPORT_FAILED'
  | 'INVALID_OPTIONS'
  | 'UNKNOWN';

export class ImagePickerError extends Error {
  public readonly code: ImagePickerErrorCode;
  public readonly nativeCause?: unknown;

  constructor(
    code: ImagePickerErrorCode,
    message: string,
    nativeCause?: unknown
  ) {
    super(message);
    this.name = 'ImagePickerError';
    this.code = code;
    this.nativeCause = nativeCause;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isImagePickerError(value: unknown): value is ImagePickerError {
  return value instanceof ImagePickerError;
}
