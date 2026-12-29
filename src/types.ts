export type ImageOutputFormat = 'preserve' | 'jpeg' | 'png' | 'webp' | 'heic';

export type DetectedImageFormat =
  'jpeg' | 'png' | 'gif' | 'webp' | 'heic' | 'avif' | 'unknown';

export type VideoQuality = 'low' | 'medium' | 'high';

export type CameraFacing = 'back' | 'front';

export type PresentationStyle =
  | 'currentContext'
  | 'fullScreen'
  | 'pageSheet'
  | 'formSheet'
  | 'popover'
  | 'overFullScreen'
  | 'overCurrentContext';

export interface ImageProcessOptions {
  /** Maximum output width in pixels. Preserves aspect ratio; never upscales. */
  maxWidth?: number;
  /** Maximum output height in pixels. Preserves aspect ratio; never upscales. */
  maxHeight?: number;
  /** Compression quality from 0 to 1 (used for JPEG/WebP). Default: 1. */
  quality?: number;
  /** Target output image format. Default: `'preserve'`. */
  format?: ImageOutputFormat;
  /** Strip EXIF/GPS metadata for privacy. Default: `true` when transforming. */
  stripExif?: boolean;
  /** Include base64-encoded image string in the returned asset. Default: `false`. */
  base64?: boolean;
  /** Include zero-copy binary `ArrayBuffer` payload via Nitro. Default: `false`. */
  bytes?: boolean;
  /** Include a compact Base64 ThumbHash (~25 bytes) for instant blur placeholders. Default: `false`. */
  thumbHash?: boolean;
  /** Include lowercase hex SHA-256 checksum of the final file. Default: `false`. */
  sha256?: boolean;
  /** Conversion quality (0..1) when converting HEIC/HEIF to JPEG. Default: `0.92`. */
  heicQuality?: number;
  /** Keep HEIC/HEIF untouched when no resize/format conversion is requested. Default: `false`. */
  preserveHeic?: boolean;
}

export interface CommonPickerOptions {
  /** Include platform metadata (`timestamp`, `id`). May request Photos access on iOS. Default: `false`. */
  extra?: boolean;
  /** Modal presentation style on iOS. Default: `'pageSheet'`. */
  presentationStyle?: PresentationStyle;
}

export interface PickImageOptions
  extends CommonPickerOptions, ImageProcessOptions {
  /** Restrict allowed MIME types on Android (e.g. `['image/jpeg', 'image/png']`). */
  mimeTypes?: string[];
}

export interface PickImagesOptions extends PickImageOptions {
  /** Maximum number of images to pick. `0` means unlimited. Default: `0`. */
  limit?: number;
}

export interface TakePhotoOptions
  extends CommonPickerOptions, ImageProcessOptions {
  /** Which camera to open. Default: `'back'`. */
  camera?: CameraFacing;
  /** Save the captured photo to the device's public Photos library. Default: `false`. */
  saveToPhotos?: boolean;
  /** Force a specific camera app package name on Android. */
  androidCameraPackage?: string;
}

export interface PickVideoOptions extends CommonPickerOptions {
  /** Remux non-MP4 videos to MP4 on iOS (hardware passthrough). Default: `false`. */
  formatAsMp4?: boolean;
  /** Restrict allowed MIME types on Android (e.g. `['video/mp4']`). */
  mimeTypes?: string[];
}

export interface PickVideosOptions extends PickVideoOptions {
  /** Maximum number of videos to pick. `0` means unlimited. Default: `0`. */
  limit?: number;
}

export interface RecordVideoOptions extends CommonPickerOptions {
  /** Which camera to open. Default: `'back'`. */
  camera?: CameraFacing;
  /** Recording quality preset. Default: `'high'`. */
  quality?: VideoQuality;
  /** Maximum recording duration in seconds. `0` means no limit. */
  maxDuration?: number;
  /** Save the recorded video to the device's public Photos library. Default: `false`. */
  saveToPhotos?: boolean;
  /** Remux non-MP4 videos to MP4 on iOS (hardware passthrough). Default: `false`. */
  formatAsMp4?: boolean;
}

export interface PickMediaOptions extends PickImagesOptions {
  /** Remux non-MP4 videos to MP4 on iOS (hardware passthrough). Default: `false`. */
  formatAsMp4?: boolean;
}

export interface BaseAsset {
  /** File URI in app cache directory (e.g. `file:///...`). */
  uri: string;
  /** File name with extension. */
  fileName: string;
  /** Detected MIME type (e.g. `image/webp`, `video/mp4`). */
  mimeType: string;
  /** File size in bytes. */
  fileSize: number;
  /** Orientation-corrected pixel width. */
  width: number;
  /** Orientation-corrected pixel height. */
  height: number;
  /** Original content file path on Android when available. */
  originalPath?: string;
  /** UTC ISO-8601 timestamp when `extra: true` or EXIF DateTime is present. */
  timestamp?: string;
  /** Platform asset identifier when `extra: true`. */
  id?: string;
}

export interface ImageAsset extends BaseAsset {
  readonly kind: 'image';
  /** Base64 string (without data URI prefix) when `base64: true`. */
  base64?: string;
  /** Zero-copy binary buffer when `bytes: true`. */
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
  timestamp?: string;
}

export interface ProcessedImage {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  base64?: string;
  bytes?: ArrayBuffer;
  thumbHash?: string;
  sha256?: string;
}
