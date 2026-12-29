export const IMAGE_PICKER_ERROR_CODES = [
  'CAMERA_UNAVAILABLE',
  'PERMISSION_DENIED',
  'PICKER_BUSY',
  'ACTIVITY_UNAVAILABLE',
  'UNSUPPORTED_MEDIA',
  'FILE_NOT_FOUND',
  'DECODE_FAILED',
  'ENCODE_FAILED',
  'EXPORT_FAILED',
  'INVALID_OPTIONS',
  'LINKING_ERROR',
  'UNKNOWN',
] as const;

export type ImagePickerErrorCode = (typeof IMAGE_PICKER_ERROR_CODES)[number];

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<string>(
  IMAGE_PICKER_ERROR_CODES
);

/**
 * Matches either raw `"[CODE] message"` or Nitro-prefixed
 * ``"`HybridObject.method(...)`: [CODE] message"``.
 */
const NATIVE_ERROR_PREFIX_RE = /^(?:`[^`]+`\s*:\s*)?\[([A-Z0-9_]+)\]\s*(.*)$/s;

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

/**
 * Normalizes any thrown native/JS error into a typed `ImagePickerError`.
 * Supports both raw `"[CODE] message"` and Nitro method-prefixed messages.
 */
export function normalizeNativeError(
  error: unknown,
  fallbackCode: ImagePickerErrorCode = 'UNKNOWN'
): ImagePickerError {
  if (isImagePickerError(error)) {
    return error;
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'An unexpected image picker error occurred.';

  const trimmed = rawMessage.trim();
  const match = NATIVE_ERROR_PREFIX_RE.exec(trimmed);

  if (match) {
    const [, rawCode, detail] = match;
    if (rawCode && KNOWN_ERROR_CODES.has(rawCode)) {
      const code = rawCode as ImagePickerErrorCode;
      const cleanMessage = detail?.trim() || `Image picker failed (${code}).`;
      return new ImagePickerError(code, cleanMessage, error);
    }
  }

  return new ImagePickerError(
    fallbackCode,
    trimmed || 'An unexpected image picker error occurred.',
    error
  );
}
