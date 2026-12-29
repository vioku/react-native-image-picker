[← Back to README](../README.md) · [Documentation Index](./README.md)

# Troubleshooting & Platform Notes

---

## `LINKING_ERROR` at Runtime

**Cause:** The Nitro HybridObject `'ImagePicker'` is not compiled into your app binary.

**Fix:**
1. Verify `react-native-nitro-modules` is installed in your app's `dependencies`.
2. Ensure React Native **New Architecture** is enabled.
3. On iOS, run `cd ios && pod install` and rebuild (`npx react-native run-ios`).
4. On Android, clean and rebuild (`cd android && ./gradlew clean`, then `npx react-native run-android`).
5. Expo Go does not support Nitro Modules — follow the [Expo (Development Build) guide](./getting-started.md#expo-development-build).

---

## `CAMERA_UNAVAILABLE` on iOS Simulator

The iOS Simulator does not have camera hardware. `takePhoto()` and `recordVideo()` immediately reject with `ImagePickerError('CAMERA_UNAVAILABLE')` on Simulator; test camera flows on a physical device.

---

## `PICKER_BUSY` Error

The library enforces a process-wide atomic lock across the entire picker/camera + processing lifecycle on both iOS and Android. If a user double-taps a button while a picker is already active, the second call cleanly rejects with `PICKER_BUSY`. Disable your trigger button while `loading` is `true` (or ignore `PICKER_BUSY` in your catch handler).

---

## `INVALID_OPTIONS` with `content://` URIs in `processImage` / `inspectImage`

`processImage()` and `inspectImage()` accept local filesystem paths (`/path/to/file.jpg`) or `file://` URIs (`file:///...`, `file://localhost/...`). Android `content://` URIs from external pickers must be copied to a local file first (assets returned by `pickImage`/`takePhoto` already have local `file://` cache URIs).

---

## iOS Limited Photo Access (`PHAuthorizationStatus.limited`)

When `extra: true` is passed on iOS, both `.authorized` and `.limited` Photos permissions are treated as valid. Users who select "Limit Access" can still pick any photo via `PHPickerViewController`, and `PHAsset` metadata (`timestamp`, `id`) is populated for assets within their granted selection.

---

## Android `camera: 'front'` Opens Rear Camera on Some Devices

Android delegates camera capture to the system/OEM camera app via `MediaStore.ACTION_IMAGE_CAPTURE`. The library passes standard front-camera intent hints, but OEM camera apps treat this hint as best-effort. To target a specific camera app, pass `androidCameraPackage` (e.g. `'com.google.android.GoogleCamera'`).

---

## `mimeTypes` is Android-only

`mimeTypes` is supported on Android (`PickVisualMedia` / `ACTION_OPEN_DOCUMENT`) and ignored on iOS, where `PHPickerViewController` filters by media category (`images`, `videos`, or both).

---

## Timestamps & EXIF Timezone

- `BaseAsset.timestamp` is populated **only when `extra: true`** (zero-cost by default).
- `ImageInfo.timestamp` from `inspectImage()` is always parsed from EXIF metadata when present.
- Naive EXIF timestamps (`yyyy:MM:dd HH:mm:ss` without offset) are interpreted in the device's local timezone and formatted as UTC ISO-8601 strings consistently across Android and iOS.

---

[← Previous: Image Processing & Memory Guide](./image-processing.md) | [Documentation Index](./README.md) | [Back to README →](../README.md)
