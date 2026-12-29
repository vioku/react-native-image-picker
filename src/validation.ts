import { ImagePickerError } from './errors';
import type {
  NativeCaptureMediaType,
  NativeCaptureOptions,
  NativeImageProcessOptions,
  NativeMediaType,
  NativePickOptions,
} from './native/ImagePicker.nitro';
import type {
  CameraFacing,
  ImageOutputFormat,
  ImageProcessOptions,
  PermissionType,
  PickMediaOptions,
  PresentationStyle,
  RecordVideoOptions,
  TakePhotoOptions,
  VideoQuality,
} from './types';

export const MAX_DIMENSION_PX = 32_768;
export const MAX_SELECTION_LIMIT = 1_000;
export const MAX_DURATION_SEC = 86_400; // 24 hours sanity bound

const MIME_TYPE_RE =
  /^(?:\*\/\*|[a-z0-9!#$&^_.+-]+\/(?:\*|[a-z0-9!#$&^_.+-]+))$/i;
const ANDROID_PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;
const URI_SCHEME_RE = /^([a-z][a-z0-9+.-]*):\/\//i;

const VALID_IMAGE_FORMATS: readonly ImageOutputFormat[] = [
  'preserve',
  'jpeg',
  'png',
  'webp',
  'heic',
];

const VALID_VIDEO_QUALITIES: readonly VideoQuality[] = [
  'low',
  'medium',
  'high',
];

const VALID_CAMERA_FACINGS: readonly CameraFacing[] = ['back', 'front'];

const VALID_PRESENTATION_STYLES: readonly PresentationStyle[] = [
  'currentContext',
  'fullScreen',
  'pageSheet',
  'formSheet',
  'popover',
  'overFullScreen',
  'overCurrentContext',
];

const VALID_PERMISSIONS: readonly PermissionType[] = [
  'camera',
  'microphone',
  'photoLibrary',
];

function invalidOption(message: string): never {
  throw new ImagePickerError('INVALID_OPTIONS', message);
}

function normalizeEnum<T extends string>(
  name: string,
  value: T | undefined,
  allowed: readonly T[],
  fallback: T
): T {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'string' || !allowed.includes(value)) {
    invalidOption(
      `Invalid option "${name}": expected one of ${allowed.join(', ')}.`
    );
  }
  return value;
}

function normalizeBoolean(
  name: string,
  value: boolean | undefined,
  fallback: boolean
): boolean {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'boolean') {
    invalidOption(`Invalid option "${name}": expected a boolean.`);
  }
  return value;
}

function normalizeDimension(name: string, value: number | undefined): number {
  if (value === undefined || value === 0) {
    return 0;
  }
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_DIMENSION_PX
  ) {
    invalidOption(
      `Invalid option "${name}": expected a finite number between 0 and ${MAX_DIMENSION_PX}.`
    );
  }
  return Math.max(1, Math.round(value));
}

function normalizeOptionalQuality(
  name: string,
  value: number | undefined
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    invalidOption(
      `Invalid option "${name}": expected a finite number between 0 and 1.`
    );
  }
  return value;
}

function normalizeLimit(value: number | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_SELECTION_LIMIT
  ) {
    invalidOption(
      `Invalid option "limit": expected an integer between 0 (unlimited) and ${MAX_SELECTION_LIMIT}.`
    );
  }
  return value;
}

function normalizeMaxDuration(value: number | undefined): number {
  if (value === undefined) {
    return 0;
  }
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_DURATION_SEC
  ) {
    invalidOption(
      `Invalid option "maxDuration": expected a finite number between 0 and ${MAX_DURATION_SEC} seconds.`
    );
  }
  return Math.round(value);
}

function normalizeMimeTypes(value: string[] | undefined): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    invalidOption('Invalid option "mimeTypes": expected an array of strings.');
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of value) {
    if (typeof raw !== 'string') {
      invalidOption(
        'Invalid option "mimeTypes": every entry must be a string.'
      );
    }
    const trimmed = raw.trim().toLowerCase();
    if (!MIME_TYPE_RE.test(trimmed)) {
      invalidOption(
        `Invalid MIME type "${raw}" in "mimeTypes": expected format "type/subtype" or "*/*".`
      );
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }

  return result;
}

function normalizeAndroidCameraPackage(
  value: string | undefined
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    invalidOption('Invalid option "androidCameraPackage": expected a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (!ANDROID_PACKAGE_RE.test(trimmed)) {
    invalidOption(
      `Invalid option "androidCameraPackage": "${value}" is not a valid Android package name.`
    );
  }
  return trimmed;
}

/**
 * Validates and normalizes an absolute local file path or `file://` URI
 * (supporting empty or `localhost` authority) for native processing.
 * Rejects relative paths, remote hosts, query/fragment suffixes, and non-file schemes.
 */
export function normalizeSourcePath(sourcePath: string): string {
  if (typeof sourcePath !== 'string') {
    invalidOption('Invalid "sourcePath": expected a non-empty string.');
  }

  const trimmed = sourcePath.trim();
  if (trimmed.length === 0) {
    invalidOption('Invalid "sourcePath": path cannot be empty.');
  }

  if (trimmed.includes('\0')) {
    invalidOption('Invalid "sourcePath": path contains a NUL byte.');
  }

  const schemeMatch = URI_SCHEME_RE.exec(trimmed);
  if (schemeMatch) {
    const scheme = schemeMatch[1]?.toLowerCase();
    if (scheme !== 'file') {
      invalidOption(
        `Invalid "sourcePath": unsupported URI scheme "${scheme}://". Expected a local file path or "file://" URI.`
      );
    }

    const rest = trimmed.slice(schemeMatch[0].length);
    if (rest.includes('?') || rest.includes('#')) {
      invalidOption(
        'Invalid "sourcePath": file URI must not contain query or fragment components.'
      );
    }

    let rawPath: string;
    if (rest.startsWith('/')) {
      rawPath = rest;
    } else if (rest.toLowerCase().startsWith('localhost/')) {
      rawPath = rest.slice('localhost'.length);
    } else {
      invalidOption(
        'Invalid "sourcePath": file URI must use an empty or "localhost" host (e.g. "file:///path/to/image.jpg").'
      );
    }

    let decoded: string;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      invalidOption(
        'Invalid "sourcePath": file URI contains malformed percent-encoding.'
      );
    }

    if (decoded.length <= 1 || decoded.includes('\0')) {
      invalidOption(
        'Invalid "sourcePath": file URI resolves to an invalid path.'
      );
    }
    return decoded;
  }

  if (!trimmed.startsWith('/')) {
    invalidOption(
      'Invalid "sourcePath": expected an absolute local file path (starting with "/") or "file://" URI.'
    );
  }

  return trimmed;
}

/**
 * Validates a permission identifier at runtime.
 */
export function normalizePermissionType(
  permission: PermissionType
): PermissionType {
  if (
    typeof permission !== 'string' ||
    !VALID_PERMISSIONS.includes(permission)
  ) {
    invalidOption(
      `Invalid permission "${String(permission)}": expected one of ${VALID_PERMISSIONS.join(', ')}.`
    );
  }
  return permission;
}

/**
 * Single source of truth for normalizing image processing options across
 * picker, camera, and standalone `processImage` calls.
 */
export function normalizeImageProcessOptions(
  options?: ImageProcessOptions
): NativeImageProcessOptions {
  if (
    options !== undefined &&
    (typeof options !== 'object' || options === null)
  ) {
    invalidOption('Invalid options: expected an object.');
  }

  const base64 = normalizeBoolean('base64', options?.base64, false);
  const bytes = normalizeBoolean('bytes', options?.bytes, false);

  if (base64 && bytes) {
    invalidOption(
      'Invalid options: "base64" and "bytes" cannot both be true (choose one payload format to avoid duplicating memory).'
    );
  }

  return {
    maxWidth: normalizeDimension('maxWidth', options?.maxWidth),
    maxHeight: normalizeDimension('maxHeight', options?.maxHeight),
    quality: normalizeOptionalQuality('quality', options?.quality),
    format: normalizeEnum(
      'format',
      options?.format,
      VALID_IMAGE_FORMATS,
      'preserve'
    ),
    stripExif: normalizeBoolean('stripExif', options?.stripExif, false),
    base64,
    bytes,
    thumbHash: normalizeBoolean('thumbHash', options?.thumbHash, false),
    sha256: normalizeBoolean('sha256', options?.sha256, false),
    preserveHeic: normalizeBoolean(
      'preserveHeic',
      options?.preserveHeic,
      false
    ),
  };
}

/**
 * Normalizes gallery picker options for `pickImage`, `pickImages`,
 * `pickVideo`, `pickVideos`, and `pickMedia`.
 */
export function normalizePickOptions(
  mediaType: NativeMediaType,
  options?: PickMediaOptions,
  defaultLimit: number = 1
): NativePickOptions {
  if (
    options !== undefined &&
    (typeof options !== 'object' || options === null)
  ) {
    invalidOption('Invalid options: expected an object.');
  }

  return {
    mediaType,
    limit: normalizeLimit(options?.limit, defaultLimit),
    extra: normalizeBoolean('extra', options?.extra, false),
    presentationStyle: normalizeEnum(
      'presentationStyle',
      options?.presentationStyle,
      VALID_PRESENTATION_STYLES,
      'pageSheet'
    ),
    formatAsMp4: normalizeBoolean('formatAsMp4', options?.formatAsMp4, false),
    mimeTypes: normalizeMimeTypes(options?.mimeTypes),
    process: normalizeImageProcessOptions(
      mediaType === 'video' ? undefined : options
    ),
  };
}

/**
 * Normalizes camera options for `takePhoto` and `recordVideo`.
 */
export function normalizeCaptureOptions(
  mediaType: NativeCaptureMediaType,
  options?: TakePhotoOptions | RecordVideoOptions
): NativeCaptureOptions {
  if (
    options !== undefined &&
    (typeof options !== 'object' || options === null)
  ) {
    invalidOption('Invalid options: expected an object.');
  }

  const isVideo = mediaType === 'video';
  const photoOpts = !isVideo
    ? (options as TakePhotoOptions | undefined)
    : undefined;
  const videoOpts = isVideo
    ? (options as RecordVideoOptions | undefined)
    : undefined;

  return {
    mediaType,
    camera: normalizeEnum(
      'camera',
      options?.camera,
      VALID_CAMERA_FACINGS,
      'back'
    ),
    videoQuality: normalizeEnum(
      'videoQuality',
      videoOpts?.videoQuality,
      VALID_VIDEO_QUALITIES,
      'high'
    ),
    maxDuration: normalizeMaxDuration(videoOpts?.maxDuration),
    saveToPhotos: normalizeBoolean(
      'saveToPhotos',
      options?.saveToPhotos,
      false
    ),
    extra: normalizeBoolean('extra', options?.extra, false),
    presentationStyle: normalizeEnum(
      'presentationStyle',
      options?.presentationStyle,
      VALID_PRESENTATION_STYLES,
      'pageSheet'
    ),
    formatAsMp4: normalizeBoolean('formatAsMp4', videoOpts?.formatAsMp4, false),
    androidCameraPackage: normalizeAndroidCameraPackage(
      options?.androidCameraPackage
    ),
    process: normalizeImageProcessOptions(photoOpts),
  };
}
