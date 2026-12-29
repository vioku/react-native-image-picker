[← Back to README](../README.md) · [Documentation Index](./README.md)

# Getting Started

## Prerequisites

- **React Native**: `>= 0.75` with **New Architecture** enabled (tested on `0.89`)
- **Nitro Modules**: `react-native-nitro-modules` `0.37.2`
- **Android**: `minSdkVersion >= 24`, Kotlin 2.x, Gradle 8+
- **iOS**: `iOS 15.1+`, Xcode `16.4+`

---

## 1. Install Packages

```sh
# npm
npm install @vioku/react-native-image-picker react-native-nitro-modules

# yarn
yarn add @vioku/react-native-image-picker react-native-nitro-modules

# pnpm
pnpm add @vioku/react-native-image-picker react-native-nitro-modules

# bun
bun add @vioku/react-native-image-picker react-native-nitro-modules
```

> **Package manager note:** Automated CI tests run with Yarn and npm. `pnpm` and `bun` work via standard React Native autolinking, though they are not part of the CI test matrix yet.

---

## 2. iOS Setup

Install CocoaPods dependencies:

```sh
cd ios && pod install
```

### `Info.plist` Permissions

Only add the keys for features your app uses:

| Feature | Required `Info.plist` Key |
| --- | --- |
| `takePhoto()` | `NSCameraUsageDescription` |
| `recordVideo()` | `NSCameraUsageDescription`, `NSMicrophoneUsageDescription` |
| `pick*({ extra: true })` | `NSPhotoLibraryUsageDescription` |
| `saveToPhotos: true` | `NSPhotoLibraryAddUsageDescription` |
| `pick*()` with `extra: false` (default) | **None required** (`PHPickerViewController` is out-of-process) |

### Privacy Manifest

`PrivacyInfo.xcprivacy` is bundled automatically as a CocoaPods resource bundle (`ViokuReactNativeImagePicker`) declaring file timestamp access (`C617.1`). No extra configuration is needed for App Store submission.

---

## 3. Android Setup

Autolinking configures both Gradle and the Nitro C++ bridge automatically.

### Manifest & `FileProvider`

- **No gallery permissions required**: `pickImage`, `pickImages`, `pickVideo`, `pickVideos`, and `pickMedia` use AndroidX `PickVisualMedia` / `PickMultipleVisualMedia` (which automatically falls back to the standard system file picker on older Android versions).
- **No `FileProvider` boilerplate**: The library declares its own scoped `FileProvider` (`${applicationId}.viokuimagepickerprovider`) restricted to the app cache directory.
- **Camera permission**: System camera intents (`ACTION_IMAGE_CAPTURE` / `ACTION_VIDEO_CAPTURE`) do not require `android.permission.CAMERA` unless your app explicitly declares `CAMERA` in its own `AndroidManifest.xml`. If your app declares `CAMERA`, the library checks whether it is granted and rejects with `PERMISSION_DENIED` if missing — call `requestPermission('camera')` first before calling `takePhoto()`/`recordVideo()`.
- **Saving to Photos on API 24–28**: On Android 10+ (API 29+), `saveToPhotos: true` writes via `MediaStore` with zero permissions. On API 24–28, add `android.permission.WRITE_EXTERNAL_STORAGE` with `android:maxSdkVersion="28"` if you need `saveToPhotos: true`.

### Android 15+ 16KB Page Size

The native CMake target compiles with `-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` and `-Wl,-z,max-page-size=16384`, producing `0x4000`-aligned ELF `LOAD` segments compatible with Android 15+ 16KB devices.

---

## 4. Rebuild Your Native App (Bare React Native)

Because Nitro registers C++/Swift/Kotlin HybridObjects natively, rebuild your iOS/Android app after installation:

```sh
npx react-native run-ios
# or
npx react-native run-android
```

---

## Expo (Development Build)

> **Important:** **Expo Go is not supported** because Nitro Modules require custom native C++/Swift/Kotlin code. Use an [Expo Development Build](https://docs.expo.dev/develop/development-builds/introduction/) instead.

### 1. Install with Expo CLI

```sh
# npm / yarn / pnpm (detected automatically)
npx expo install @vioku/react-native-image-picker react-native-nitro-modules

# bun
bunx expo install @vioku/react-native-image-picker react-native-nitro-modules
```

### 2. Configure iOS `infoPlist` in `app.json`

Add only the descriptions needed for the features you use:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSCameraUsageDescription": "Allow camera access to capture photos and videos.",
        "NSMicrophoneUsageDescription": "Allow microphone access to record audio with videos.",
        "NSPhotoLibraryUsageDescription": "Allow photo library access to read asset metadata.",
        "NSPhotoLibraryAddUsageDescription": "Allow saving captured media to your photo library."
      }
    }
  }
}
```

### 3. Prebuild & Run

The published package includes pre-generated Nitro bindings, podspec autolinking, and Gradle configuration, so Expo autolinking picks it up automatically:

```sh
# Generate native projects (run once if ios/ and android/ do not exist yet)
npx expo prebuild --clean

# Run locally on simulator / device
npx expo run:ios
# or
npx expo run:android

# Or build with EAS
eas build -p ios --profile development
eas build -p android --profile development
```

---

[← Documentation Index](./README.md) | Next: [API Reference →](./api-reference.md)
