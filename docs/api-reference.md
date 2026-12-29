[← Back to README](../README.md) · [Documentation Index](./README.md)

# API Reference

---

## Gallery & Camera Functions

Imported from `@vioku/react-native-image-picker`:

| Function | Signature | On Cancel |
| --- | --- | --- |
| `pickImage` | `(options?: PickImageOptions) => Promise<ImageAsset \| null>` | `null` |
| `pickImages` | `(options?: PickImagesOptions) => Promise<ImageAsset[]>` | `[]` |
| `pickVideo` | `(options?: PickVideoOptions) => Promise<VideoAsset \| null>` | `null` |
| `pickVideos` | `(options?: PickVideosOptions) => Promise<VideoAsset[]>` | `[]` |
| `pickMedia` | `(options?: PickMediaOptions) => Promise<MediaAsset[]>` | `[]` |
| `takePhoto` | `(options?: TakePhotoOptions) => Promise<ImageAsset \| null>` | `null` |
| `recordVideo` | `(options?: RecordVideoOptions) => Promise<VideoAsset \| null>` | `null` |

---

## Image Processor & Cache Functions

| Function | Signature | Description |
| --- | --- | --- |
| `processImage` | `(sourcePath: string, options?: ImageProcessOptions) => Promise<ProcessedImage>` | Resize, compress, convert format, strip EXIF, or compute `base64`/`bytes`/`thumbHash`/`sha256` on any local image path or `file://` URI. When no transform is required, returns the input `uri` directly (passthrough without duplicating the file). |
| `inspectImage` | `(sourcePath: string) => Promise<ImageInfo>` | Header-only probe returning format, orientation-corrected dimensions, byte size, EXIF presence, and EXIF timestamp without decoding pixels. |
| `clearCache` | `() => Promise<number>` | Deletes temporary `vioku_imgpick_*` cache files created by this library and returns the count of removed files. |

---

## Permission Helpers

| Function | Signature | Description |
| --- | --- | --- |
| `getPermissionStatus` | `(permission: PermissionType) => Promise<PermissionStatus>` | Non-interactive permission status check. |
| `requestPermission` | `(permission: PermissionType) => Promise<PermissionStatus>` | Prompts the user when undetermined and returns the resulting status. |
| `openSettings` | `() => Promise<void>` | Opens the OS app settings screen. |

### Platform Permission Semantics

| `PermissionType` | iOS | Android |
| --- | --- | --- |
| `'camera'` | `AVCaptureDevice(.video)` (`granted`, `denied`, `restricted`, `undetermined`). | `'granted'` unless `CAMERA` is declared in your manifest. When declared, distinguishes `'undetermined'` vs `'denied'` (including permanent denial). |
| `'microphone'` | `AVCaptureDevice(.audio)`. | `'granted'` unless `RECORD_AUDIO` is declared in your manifest. |
| `'photoLibrary'` | `PHPhotoLibrary(.readWrite)` (`granted`, `limited`, `denied`, `restricted`, `undetermined`). | `'granted'` on API 29+ (Photo Picker needs no permission). Checks `WRITE_EXTERNAL_STORAGE` on API 24–28. |

`'limited'` and `'restricted'` are iOS-only states and are never returned on Android.

---

## Options Reference

### `ImageProcessOptions`

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `maxWidth` | `number` | — | Max width in pixels (rounded to `>= 1` when `> 0`). Preserves aspect ratio; never upscales. |
| `maxHeight` | `number` | — | Max height in pixels. Preserves aspect ratio; never upscales. |
| `quality` | `number` | `undefined` | `0..1` for lossy outputs (`jpeg`, `webp`, `heic`) and auto HEIC→JPEG (`0.92` fallback). When omitted, untouched images skip re-encoding (passthrough without creating a duplicate file). |
| `format` | `ImageOutputFormat` | `'preserve'` | `'webp'` is Android-only; `'heic'` is iOS-only (rejects with `UNSUPPORTED_MEDIA` on the other OS). |
| `stripExif` | `boolean` | `false` | Fail-closed removal of EXIF/GPS/XMP/IPTC metadata. |
| `base64` | `boolean` | `false` | Base64 output string without data URI prefix. Mutually exclusive with `bytes`. |
| `bytes` | `boolean` | `false` | Zero-copy Nitro `ArrayBuffer`. Mutually exclusive with `base64`. |
| `thumbHash` | `boolean` | `false` | Compact Base64 ThumbHash (~25 bytes), byte-identical across iOS & Android. |
| `sha256` | `boolean` | `false` | Lowercase hex SHA-256 digest of the final output file. |
| `preserveHeic` | `boolean` | `false` | Keeps HEIC/HEIF untouched when no resize, format, quality, or `stripExif` transform is requested. When re-encoding is required, Android outputs JPEG (no native HEIC encoder) while iOS re-encodes as HEIC. |

### `CommonPickerOptions`

Inherited by all `pick*`, `takePhoto`, and `recordVideo` options:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `extra` | `boolean` | `false` | Populates `timestamp` and `id`. May request Photos access on iOS. |
| `presentationStyle` | `PresentationStyle` | `'pageSheet'` | **iOS only.** Modal presentation style for `PHPickerViewController` / `UIImagePickerController`. |

### `PickImageOptions` & `PickImagesOptions`

Inherits `CommonPickerOptions` and `ImageProcessOptions`:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `mimeTypes` | `string[]` | — | **Android only.** Restricts selectable MIME types (e.g. `['image/jpeg', 'image/png']`). Ignored on iOS. |
| `limit` | `number` | `0` | `PickImagesOptions` only. Max number of images to pick (`0` = unlimited, max `1000`). |

### `PickVideoOptions` & `PickVideosOptions`

Inherits `CommonPickerOptions`:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `formatAsMp4` | `boolean` | `false` | **iOS only.** Remuxes non-MP4 videos (`.mov`) to MP4 using hardware passthrough. |
| `mimeTypes` | `string[]` | — | **Android only.** Restricts selectable MIME types (e.g. `['video/mp4']`). Ignored on iOS. |
| `limit` | `number` | `0` | `PickVideosOptions` only. Max number of videos to pick (`0` = unlimited, max `1000`). |

### `PickMediaOptions`

Inherits `PickImagesOptions`:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `formatAsMp4` | `boolean` | `false` | **iOS only.** Applies hardware MP4 remuxing to picked video items. |

### `TakePhotoOptions`

Inherits `CommonPickerOptions` and `ImageProcessOptions`:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `camera` | `CameraFacing` | `'back'` | Opens `'back'` or `'front'` camera. On Android, `'front'` is a best-effort hint to the OEM camera app. |
| `saveToPhotos` | `boolean` | `false` | Saves the captured photo to the public Photos library. If saving fails, the promise rejects and no asset is returned. |
| `androidCameraPackage` | `string` | — | **Android only.** Targets a specific camera app package (e.g. `'com.google.android.GoogleCamera'`). |

### `RecordVideoOptions`

Inherits `CommonPickerOptions`:

| Option | Type | Default | Platform / Notes |
| --- | --- | --- | --- |
| `camera` | `CameraFacing` | `'back'` | Opens `'back'` or `'front'` camera (best-effort hint on Android). |
| `videoQuality` | `VideoQuality` | `'high'` | Recording quality preset. On Android, `'medium'` maps to `'high'` (`EXTRA_VIDEO_QUALITY` supports `0` and `1`). |
| `maxDuration` | `number` | `0` | Maximum recording duration in seconds (`0` = no limit). |
| `saveToPhotos` | `boolean` | `false` | Saves the recorded video to the public Photos library. Rejects if saving fails. |
| `formatAsMp4` | `boolean` | `false` | **iOS only.** Remuxes recorded video to MP4 via hardware passthrough. |
| `androidCameraPackage` | `string` | — | **Android only.** Targets a specific camera app package. |

---

## Return & Supporting Types

### `BaseAsset`, `ImageAsset`, `VideoAsset`, & `MediaAsset`

```ts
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
  /** Original content file path when available (Android only). */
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
```

### `ProcessedImage` & `ImageInfo`

```ts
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

export interface ImageInfo {
  format: DetectedImageFormat;
  mimeType: string;
  width: number;
  height: number;
  fileSize: number;
  orientation: number;
  hasExif: boolean;
  /** UTC ISO-8601 timestamp parsed from EXIF metadata when present. */
  timestamp?: string;
}
```

### Union & Enum Types

```ts
export type ImageOutputFormat = 'preserve' | 'jpeg' | 'png' | 'webp' | 'heic';

export type DetectedImageFormat =
  | 'jpeg'
  | 'png'
  | 'gif'
  | 'webp'
  | 'heic'
  | 'avif'
  | 'unknown';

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

export type PermissionType = 'camera' | 'microphone' | 'photoLibrary';

export type PermissionStatus =
  | 'granted'
  | 'limited'
  | 'denied'
  | 'restricted'
  | 'undetermined';
```

### `ImagePickerError`

```ts
export class ImagePickerError extends Error {
  public readonly code: ImagePickerErrorCode;
  public readonly nativeCause?: unknown;
}

export function isImagePickerError(value: unknown): value is ImagePickerError;
```

---

## Error Codes

All errors reject with an `ImagePickerError` instance (checkable via `isImagePickerError(err)`):

| Code | Meaning |
| --- | --- |
| `CAMERA_UNAVAILABLE` | No camera hardware available (e.g. iOS Simulator or missing camera intent). |
| `PERMISSION_DENIED` | Required camera, microphone, or Photos permission was denied or restricted. |
| `PICKER_BUSY` | Another picker or camera session is already active. |
| `ACTIVITY_UNAVAILABLE` | Android `Activity` or iOS root `UIViewController` is not available. |
| `UNSUPPORTED_MEDIA` | Requested output format (`webp` on iOS, `heic` on Android) or asset type is unsupported. |
| `FILE_NOT_FOUND` | Source path passed to `processImage`/`inspectImage` does not exist or cannot be read. |
| `DECODE_FAILED` | Image file could not be decoded. |
| `ENCODE_FAILED` | Output image could not be encoded or written. |
| `EXPORT_FAILED` | Video export/remux or Photos save failed. |
| `INVALID_OPTIONS` | Client-side validation failed before calling native (e.g. `base64` + `bytes` together, invalid `quality`, non-`file://` URI). |
| `LINKING_ERROR` | Native Nitro `ImagePicker` HybridObject is not linked (app needs a native rebuild). |
| `UNKNOWN` | Unexpected native or runtime failure. |

---

## React Hooks

Imported from `@vioku/react-native-image-picker/react`:

| Hook | Returns | State & Lifecycle Semantics |
| --- | --- | --- |
| `useImagePicker()` | `{ assets, loading, error, reset, pickImage, pickImages, pickVideo, pickVideos, pickMedia, takePhoto, recordVideo }` | Updates `assets` on non-empty selection; cancelling preserves previous `assets`. Unmount-safe with concurrency-counted `loading` and typed `error`. |
| `useImageProcessor()` | `{ result, info, loading, error, reset, processImage, inspectImage, clearCache }` | Stores latest `ProcessedImage` in `result` and latest `ImageInfo` in `info`. `reset()` clears `result`, `info`, and `error`. |
| `usePermission(permission)` | `{ status, loading, error, check, request, openSettings }` | Automatically calls `check()` on mount. Guards against unmounted or stale `permission`-prop updates; all actions (`check`, `request`, `openSettings`) update `loading` and `error`. |

---

[← Previous: Getting Started](./getting-started.md) | [Documentation Index](./README.md) | Next: [Image Processing & Memory Guide →](./image-processing.md)
