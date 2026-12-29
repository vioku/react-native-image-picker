import type { HybridObject } from 'react-native-nitro-modules';
import type {
  CameraFacing,
  DetectedImageFormat,
  ImageOutputFormat,
  PermissionStatus,
  PermissionType,
  PresentationStyle,
  VideoQuality,
} from '../types';

export type NativeMediaType = 'photo' | 'video' | 'mixed';
export type NativeCaptureMediaType = 'photo' | 'video';
export type NativeAssetKind = 'image' | 'video';

/**
 * Normalized image processing options shared across pick, capture, and
 * standalone `processImage`.
 *
 * Contract:
 * - Native ignores `process` for video assets (`mediaType === 'video'` or video items in `'mixed'`).
 * - `base64` and `bytes` are mutually exclusive (enforced by JS validation).
 * - `quality === undefined` preserves untouched images without re-encoding and defaults
 *   to `0.92` only when auto-converting HEIC→JPEG.
 */
export interface NativeImageProcessOptions {
  maxWidth: number;
  maxHeight: number;
  quality?: number;
  format: ImageOutputFormat;
  stripExif: boolean;
  base64: boolean;
  bytes: boolean;
  thumbHash: boolean;
  sha256: boolean;
  preserveHeic: boolean;
}

export interface NativePickOptions {
  mediaType: NativeMediaType;
  /** `0` = unlimited, otherwise clamped integer in `[1, 1000]`. */
  limit: number;
  extra: boolean;
  /** @platform ios */
  presentationStyle: PresentationStyle;
  /** @platform ios */
  formatAsMp4: boolean;
  /** @platform android (ignored on iOS) */
  mimeTypes: string[];
  /** Applied only to image assets; ignored for video assets. */
  process: NativeImageProcessOptions;
}

export interface NativeCaptureOptions {
  mediaType: NativeCaptureMediaType;
  camera: CameraFacing;
  videoQuality: VideoQuality;
  maxDuration: number;
  saveToPhotos: boolean;
  extra: boolean;
  /** @platform ios */
  presentationStyle: PresentationStyle;
  /** @platform ios */
  formatAsMp4: boolean;
  /** @platform android */
  androidCameraPackage?: string;
  /** Applied only when `mediaType === 'photo'`; ignored when `mediaType === 'video'`. */
  process: NativeImageProcessOptions;
}

/**
 * Flat transport struct across JSI.
 *
 * Invariants (enforced by native implementations and mapped per-kind in JS):
 * - When `kind === 'image'`, `duration` and `bitrate` MUST be `undefined`.
 * - When `kind === 'video'`, `base64`, `bytes`, `thumbHash`, and `sha256` MUST be `undefined`.
 * - `timestamp` and `id` MUST only be populated when `extra === true`.
 */
export interface NativeAsset {
  kind: NativeAssetKind;
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  /** @platform android */
  originalPath?: string;
  timestamp?: string;
  id?: string;
  base64?: string;
  bytes?: ArrayBuffer;
  thumbHash?: string;
  sha256?: string;
  duration?: number;
  bitrate?: number;
}

export interface NativePickResult {
  cancelled: boolean;
  assets: NativeAsset[];
}

export interface NativeImageInfo {
  format: DetectedImageFormat;
  mimeType: string;
  width: number;
  height: number;
  fileSize: number;
  orientation: number;
  hasExif: boolean;
  timestamp?: string;
}

export interface ImagePicker extends HybridObject<{
  ios: 'swift';
  android: 'kotlin';
}> {
  /** Opens the system photo/video picker with normalized options. */
  pickMedia(options: NativePickOptions): Promise<NativePickResult>;

  /** Opens the system camera to capture a photo or record a video. */
  captureMedia(options: NativeCaptureOptions): Promise<NativePickResult>;

  /** Processes a local image file (resize, orient, compress, strip EXIF, hash). */
  processImage(
    sourcePath: string,
    options: NativeImageProcessOptions
  ): Promise<NativeAsset>;

  /** Reads image header dimensions, format, and EXIF without full pixel decode. */
  inspectImage(sourcePath: string): Promise<NativeImageInfo>;

  /**
   * Queries OS authorization status without triggering a system prompt.
   * Android returns `'granted'` when the permission is not required/declared for system intents.
   */
  getPermissionStatus(permission: PermissionType): Promise<PermissionStatus>;

  /**
   * Requests OS authorization for the given permission type.
   * Android returns `'granted'` immediately when no runtime permission is required/declared.
   */
  requestPermission(permission: PermissionType): Promise<PermissionStatus>;

  /** Opens the app's system settings screen so users can update denied permissions. */
  openSettings(): Promise<void>;

  /** Deletes temporary files created by this library in app cache and returns count deleted. */
  clearCache(): Promise<number>;
}
