export type ImageOutputFormat = 'preserve' | 'jpeg' | 'png' | 'webp' | 'heic';

export type DetectedImageFormat =
  'jpeg' | 'png' | 'gif' | 'webp' | 'heic' | 'avif' | 'unknown';

export type VideoQuality = 'low' | 'medium' | 'high';

export type CameraFacing = 'back' | 'front';

/**
 * Modal presentation style for iOS pickers.
 * @platform ios
 */
export type PresentationStyle =
  | 'currentContext'
  | 'fullScreen'
  | 'pageSheet'
  | 'formSheet'
  | 'popover'
  | 'overFullScreen'
  | 'overCurrentContext';

/**
 * OS permission category supported by permission helpers.
 * - `'camera'`: iOS `AVCaptureDevice(.video)`; Android returns `'granted'` unless `Manifest.permission.CAMERA` is declared in the app manifest.
 * - `'microphone'`: iOS `AVCaptureDevice(.audio)`; Android `Manifest.permission.RECORD_AUDIO` (returns `'granted'` for system camera intents unless declared).
 * - `'photoLibrary'`: iOS `PHPhotoLibrary(.readWrite)`; Android returns `'granted'` on API 29+ (Photo Picker needs no permission) and checks `WRITE_EXTERNAL_STORAGE` on API 24–28.
 */
export type PermissionType = 'camera' | 'microphone' | 'photoLibrary';

/**
 * Cross-platform authorization status.
 * - `'limited'` and `'restricted'` are iOS-specific states and never returned on Android.
 */
export type PermissionStatus =
  'granted' | 'limited' | 'denied' | 'restricted' | 'undetermined';

export interface ImageProcessOptions {
  /** Maximum output width in pixels (rounded to >= 1 when > 0). Preserves aspect ratio; never upscales. */
  maxWidth?: number;
  /** Maximum output height in pixels (rounded to >= 1 when > 0). Preserves aspect ratio; never upscales. */
  maxHeight?: number;
  /**
   * Compression quality from `0` to `1` for lossy outputs (JPEG, WebP, HEIC)
   * and automatic HEIC→JPEG conversion. When omitted, untouched images skip
   * re-encoding and automatic HEIC→JPEG conversion defaults to `0.92`.
   *
   * Note: Re-encoding with `quality` alone (without `maxWidth`/`maxHeight`) decodes
   * at full source resolution; pair with `maxWidth` or `maxHeight` on very large photos
   * to benefit from subsampled low-memory decode. Transforming an animated GIF produces
   * a static image.
   */
  quality?: number;
  /**
   * Target output image format. Default: `'preserve'`.
   * - `'jpeg'` & `'png'`: supported on iOS and Android.
   * - `'webp'`: Android native encoder only (`UNSUPPORTED_MEDIA` on iOS).
   * - `'heic'`: iOS native encoder only (`UNSUPPORTED_MEDIA` on Android).
   */
  format?: ImageOutputFormat;
  /** Strip EXIF/GPS metadata for privacy. Default: `false`. */
  stripExif?: boolean;
  /** Include base64-encoded image string (mutually exclusive with `bytes`). Default: `false`. */
  base64?: boolean;
  /** Include zero-copy binary `ArrayBuffer` payload via Nitro (mutually exclusive with `base64`). Default: `false`. */
  bytes?: boolean;
  /** Include a compact Base64 ThumbHash (~25 bytes) for instant blur placeholders. Default: `false`. */
  thumbHash?: boolean;
  /** Include lowercase hex SHA-256 checksum of the final file. Default: `false`. */
  sha256?: boolean;
  /** Keep HEIC/HEIF untouched when no resize/format/quality/stripExif transform is requested. Default: `false`. */
  preserveHeic?: boolean;
}

export interface CommonPickerOptions {
  /** Include platform metadata (`timestamp`, `id`). May request Photos access on iOS. Default: `false`. */
  extra?: boolean;
  /**
   * Modal presentation style on iOS. Default: `'pageSheet'`.
   * @platform ios
   */
  presentationStyle?: PresentationStyle;
}

export interface PickImageOptions
  extends CommonPickerOptions, ImageProcessOptions {
  /**
   * Restrict allowed MIME types (e.g. `['image/jpeg', 'image/png']`). Ignored on iOS.
   * @platform android
   */
  mimeTypes?: string[];
}

export interface PickImagesOptions extends PickImageOptions {
  /** Maximum number of images to pick (`0` = unlimited, max `1000`). Default: `0`. */
  limit?: number;
}

export interface TakePhotoOptions
  extends CommonPickerOptions, ImageProcessOptions {
  /**
   * Which camera to open. Default: `'back'`.
   * Note: On Android, requesting `'front'` is a best-effort hint to the system/OEM camera app.
   */
  camera?: CameraFacing;
  /**
   * Save the captured photo to the device's public Photos library. Default: `false`.
   * If saving to Photos fails, the promise rejects and the captured asset is not returned.
   */
  saveToPhotos?: boolean;
  /**
   * Force a specific camera app package name (e.g. `'com.google.android.GoogleCamera'`).
   * @platform android
   */
  androidCameraPackage?: string;
}

export interface PickVideoOptions extends CommonPickerOptions {
  /**
   * Remux non-MP4 videos to MP4 using hardware passthrough.
   * @platform ios
   */
  formatAsMp4?: boolean;
  /**
   * Restrict allowed MIME types (e.g. `['video/mp4']`). Ignored on iOS.
   * @platform android
   */
  mimeTypes?: string[];
}

export interface PickVideosOptions extends PickVideoOptions {
  /** Maximum number of videos to pick (`0` = unlimited, max `1000`). Default: `0`. */
  limit?: number;
}

export interface RecordVideoOptions extends CommonPickerOptions {
  /**
   * Which camera to open. Default: `'back'`.
   * Note: On Android, requesting `'front'` is a best-effort hint to the system/OEM camera app.
   */
  camera?: CameraFacing;
  /**
   * Video recording quality preset. Default: `'high'`.
   * Note: On Android, `'medium'` maps to `'high'` because `MediaStore.EXTRA_VIDEO_QUALITY` only supports low (`0`) and high (`1`).
   */
  videoQuality?: VideoQuality;
  /** Maximum recording duration in seconds. `0` means no limit. */
  maxDuration?: number;
  /**
   * Save the recorded video to the device's public Photos library. Default: `false`.
   * If saving to Photos fails, the promise rejects and the recorded asset is not returned.
   */
  saveToPhotos?: boolean;
  /**
   * Remux non-MP4 videos to MP4 using hardware passthrough.
   * @platform ios
   */
  formatAsMp4?: boolean;
  /**
   * Force a specific camera app package name.
   * @platform android
   */
  androidCameraPackage?: string;
}

export interface PickMediaOptions extends PickImagesOptions {
  /**
   * Remux non-MP4 videos to MP4 using hardware passthrough.
   * @platform ios
   */
  formatAsMp4?: boolean;
}

export interface BaseAsset {
  /** File URI in app cache directory (e.g. `file:///...`). */
  uri: string;
  /** File name with extension. */
  fileName: string;
  /** Detected MIME type (e.g. `image/jpeg`, `video/mp4`). */
  mimeType: string;
  /** File size in bytes. */
  fileSize: number;
  /** Orientation-corrected pixel width. */
  width: number;
  /** Orientation-corrected pixel height. */
  height: number;
  /**
   * Original content file path when available.
   * @platform android
   */
  originalPath?: string;
  /** UTC ISO-8601 creation timestamp. Only populated when `extra: true`. */
  timestamp?: string;
  /** Platform asset identifier. Only populated when `extra: true`. */
  id?: string;
}

export interface ImageAsset extends BaseAsset {
  readonly kind: 'image';
  /** Base64 string (without data URI prefix) when `base64: true`. */
  base64?: string;
  /** Binary buffer when `bytes: true` (backed by Nitro `ArrayBuffer`). */
  bytes?: ArrayBuffer;
  /** Compact Base64 ThumbHash when `thumbHash: true`. */
  thumbHash?: string;
  /** Lowercase hex SHA-256 digest when `sha256: true`. */
  sha256?: string;
}

export interface VideoAsset extends BaseAsset {
  readonly kind: 'video';
  /** Duration in seconds. */
  duration: number;
  /** Average bitrate in bits/sec when available. */
  bitrate?: number;
}

export type MediaAsset = ImageAsset | VideoAsset;

export interface ImageInfo {
  format: DetectedImageFormat;
  mimeType: string;
  width: number;
  height: number;
  fileSize: number;
  orientation: number;
  hasExif: boolean;
  /** UTC ISO-8601 timestamp parsed from EXIF metadata when present (always inspected regardless of `extra`). */
  timestamp?: string;
}

export type ProcessedImage = Pick<
  BaseAsset,
  'uri' | 'fileName' | 'mimeType' | 'fileSize' | 'width' | 'height'
> &
  Pick<ImageAsset, 'base64' | 'bytes' | 'thumbHash' | 'sha256'>;
