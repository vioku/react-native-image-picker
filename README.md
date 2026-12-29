<div align="center">

# @vioku/react-native-image-picker

<p>
  <a href="https://github.com/vioku/react-native-image-picker/actions/workflows/ci.yml">
    <img src="https://github.com/vioku/react-native-image-picker/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://www.npmjs.com/package/@vioku/react-native-image-picker">
    <img src="https://img.shields.io/npm/v/@vioku/react-native-image-picker.svg?color=CB3837&logo=npm&logoColor=white" alt="npm version" />
  </a>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" />
  </a>
  <a href="https://www.typescriptlang.org">
    <img src="https://img.shields.io/badge/TypeScript-strict-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript" />
  </a>
  <img src="https://img.shields.io/badge/React%20Native-Nitro%20Modules-0A7EA4.svg?logo=react&logoColor=61DAFB" alt="React Native | Nitro Modules" />
  <img src="https://img.shields.io/badge/Android-API%2024%2B-3DDC84.svg?logo=android&logoColor=white" alt="Android API 24+" />
  <img src="https://img.shields.io/badge/Android%2015%2B-16KB%20Page%20Aligned-3DDC84.svg?logo=android&logoColor=white" alt="Android 15+ | 16KB Page Aligned" />
  <img src="https://img.shields.io/badge/iOS-15.1%2B-000000.svg?logo=apple&logoColor=white" alt="iOS 15.1+" />
</p>

<p>
  Fast, lightweight, modern React Native media picker and image processor for
  <strong>Android (API 24–36)</strong> &amp; <strong>iOS (15.1+)</strong>, powered by
  <strong>Nitro Modules</strong> (pure Swift &amp; Kotlin, zero third-party native binary bloat).
</p>

<p>
  <a href="#highlights">Highlights</a> ·
  <a href="#requirements">Requirements</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#error-handling">Error Handling</a> ·
  <a href="#react-hooks">React Hooks</a> ·
  <a href="#documentation">Documentation</a>
</p>

</div>

## Highlights

- **Simple, modern API**: `pickImage`, `pickImages`, `takePhoto`, `pickVideo`, `pickVideos`, `recordVideo`, `pickMedia`, plus standalone `processImage`, `inspectImage`, and `clearCache`.
- **Clean TypeScript contracts**: Cancel returns `null` (single) or `[]` (multi); errors always reject with a typed `ImagePickerError` (`err.code`).
- **Low-memory native image pipeline**: Subsampled decode (`ImageDecoder` / `inSampleSize` on Android, `CGImageSourceCreateThumbnailAtIndex` on iOS), lossless fail-closed EXIF/GPS stripping, orientation normalization, SHA-256 checksum, cross-platform byte-identical ThumbHash, and zero-copy Nitro [`ArrayBuffer` payloads](./docs/image-processing.md#payloads-uri-vs-bytes-vs-base64).
- **Modern platform defaults**: AndroidX Photo Picker (`PickVisualMedia`, zero gallery permissions needed), iOS `PHPickerViewController`, `PrivacyInfo.xcprivacy` bundled, and Android 15+ 16KB ELF page-size aligned.
- **Process-wide concurrency lock**: Double-tap / overlapping picker calls deterministically reject with `PICKER_BUSY`.
- **Optional React hooks**: `@vioku/react-native-image-picker/react` provides `useImagePicker`, `useImageProcessor`, and `usePermission` (see [React Hooks API](./docs/api-reference.md#react-hooks)).

## Requirements

- React Native `>= 0.75` (New Architecture enabled; tested on `0.89`)
- `react-native-nitro-modules` `0.37.2`
- **Android**: `minSdk 24+`, Kotlin 2.x
- **iOS**: `iOS 15.1+`, Xcode `16.4+`

## Installation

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

> CI is tested with Yarn and npm; `pnpm` and `bun` work through standard React Native autolinking. Using **Expo**? Follow the [Expo (Development Build) setup guide](./docs/getting-started.md#expo-development-build).

### iOS

```sh
cd ios && pod install
```

Add only the usage descriptions your app actually uses to `Info.plist`:

```xml
<!-- Required for takePhoto() / recordVideo() -->
<key>NSCameraUsageDescription</key>
<string>Allow camera access to capture photos and videos.</string>

<!-- Required for recordVideo() audio -->
<key>NSMicrophoneUsageDescription</key>
<string>Allow microphone access to record audio with videos.</string>

<!-- Required only when passing extra: true to pick* functions -->
<key>NSPhotoLibraryUsageDescription</key>
<string>Allow photo library access to read asset metadata.</string>

<!-- Required only when passing saveToPhotos: true -->
<key>NSPhotoLibraryAddUsageDescription</key>
<string>Allow saving captured media to your photo library.</string>
```

### Android

No manual `FileProvider` or gallery permissions are required — the library ships an isolated `FileProvider` merged automatically into your manifest, and uses the system AndroidX Photo Picker (`PickVisualMedia`). See [Getting Started](./docs/getting-started.md#3-android-setup) for full Android details.

## Quick Start

```ts
import {
  pickImage,
  pickImages,
  takePhoto,
  recordVideo,
  pickMedia,
  processImage,
  inspectImage,
  clearCache,
} from '@vioku/react-native-image-picker';

// Pick a single image, resize to max 1280px wide, strip EXIF/GPS, and generate ThumbHash
const photo = await pickImage({
  maxWidth: 1280,
  quality: 0.85,
  stripExif: true,
  thumbHash: true,
});
if (!photo) return; // user cancelled

console.log(photo.uri, photo.width, photo.height, photo.thumbHash);

// Pick multiple images
const photos = await pickImages({ limit: 5, maxWidth: 1080, quality: 0.8 });

// Capture from camera
const selfie = await takePhoto({ camera: 'front', saveToPhotos: true });
const clip = await recordVideo({ maxDuration: 30, videoQuality: 'high' });

// Pick mixed photos & videos with type narrowing
const items = await pickMedia({ limit: 10, sha256: true });
for (const item of items) {
  if (item.kind === 'image') {
    console.log('Image:', item.uri, item.sha256);
  } else {
    console.log('Video:', item.uri, item.duration);
  }
}

// Standalone image processing & inspection
const info = await inspectImage(photo.uri);
const compressed = await processImage(photo.uri, {
  maxWidth: 800,
  quality: 0.75,
  stripExif: true,
});

// Clean up temporary cache files created by this library once uploads finish
const removedCount = await clearCache();
```

## Error Handling

```ts
import {
  isImagePickerError,
  openSettings,
  takePhoto,
} from '@vioku/react-native-image-picker';

try {
  const photo = await takePhoto();
} catch (err) {
  if (isImagePickerError(err)) {
    switch (err.code) {
      case 'PERMISSION_DENIED':
        await openSettings();
        break;
      case 'CAMERA_UNAVAILABLE':
        // Simulator or device without camera hardware
        break;
      case 'PICKER_BUSY':
        // Ignore duplicate tap while another picker session is open
        break;
      default:
        console.warn(err.code, err.message);
    }
  }
}
```

See the full [Error Codes reference](./docs/api-reference.md#error-codes) and [Troubleshooting guide](./docs/troubleshooting.md#linking_error-at-runtime).

## React Hooks

```tsx
import { Button, Image, Text, View } from 'react-native';
import { useImagePicker } from '@vioku/react-native-image-picker/react';

export function ProfileAvatarButton() {
  const { assets, loading, error, pickImage } = useImagePicker();
  const avatar = assets[0];

  const onSelect = () => {
    pickImage({ maxWidth: 512, quality: 0.85, stripExif: true }).catch(
      () => {}
    );
  };

  return (
    <View>
      <Button
        title={loading ? 'Opening Picker…' : 'Choose Avatar'}
        disabled={loading}
        onPress={onSelect}
      />
      {avatar?.kind === 'image' && (
        <Image
          source={{ uri: avatar.uri }}
          style={{ width: 96, height: 96, borderRadius: 48 }}
        />
      )}
      {error && (
        <Text>
          [{error.code}] {error.message}
        </Text>
      )}
    </View>
  );
}
```

See [React Hooks API](./docs/api-reference.md#react-hooks) for `useImagePicker`, `useImageProcessor`, and `usePermission`.

## Documentation

Browse the full [Documentation Index](./docs/README.md):

- [Getting Started & Platform Setup](./docs/getting-started.md) — Bare React Native & [Expo Development Builds](./docs/getting-started.md#expo-development-build)
- [API Reference](./docs/api-reference.md) — Imperative API, options tables, return types, error codes, and [React Hooks](./docs/api-reference.md#react-hooks)
- [Image Processing & Memory Guide](./docs/image-processing.md) — Subsampled resize, fail-closed EXIF strip, [payloads (`uri` / `bytes` / `base64`)](./docs/image-processing.md#payloads-uri-vs-bytes-vs-base64), and cache lifecycle
- [Troubleshooting & Platform Notes](./docs/troubleshooting.md) — [`LINKING_ERROR`](./docs/troubleshooting.md#linking_error-at-runtime), Simulator camera, `PICKER_BUSY`, `content://`, and iOS Limited Photos

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License

MIT

## Inspiration

Inspired by [react-native-image-picker](https://github.com/react-native-image-picker/react-native-image-picker).
