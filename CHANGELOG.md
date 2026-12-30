# Changelog

All notable changes to `@vioku/react-native-image-picker` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-30

### Fixed

- **iOS (`ImageProcessor.swift`)**: Fixed `ENCODE_FAILED` when encoding PNG (or HEIC) with `stripExif: true` by removing invalid `kCFNull` metadata dictionaries from `CGImageDestinationAddImage` (decoded `CGImage` pixel buffers already contain no EXIF/GPS/TIFF/IPTC metadata; `NSNull()` stripping now remains strictly on `CGImageDestinationCopyImageSource` in `losslessStripMetadata()`).
- **iOS (`ImageProcessor.swift`)**: Fixed false-positive `hasExif: true` in `inspectImage()` for clean PNG/JPEG files by filtering out Apple ImageIO's synthetic EXIF dimension/color-space properties (`PixelXDimension`, `PixelYDimension`, `ColorSpace`).
- **iOS (`ImageProcessor.swift`)**: Resolved Swift optional-bridging compiler warnings on `kCFNull` by passing `NSNull()`.

### Tests

- Added iOS `XCTest` regression suites covering `format: 'png' + stripExif: true` across JPEG (rotated with EXIF/GPS), HEIC (with GPS), and alpha/opaque PNG sources, plus a full format matrix (`png` / `jpeg` / `heic` × `stripExif: true/false` × alpha/non-alpha).

## [0.1.0] - 2026-12-30

### Added

- Initial release of `@vioku/react-native-image-picker` powered by Nitro Modules (pure Swift & Kotlin).
- Gallery & camera imperative API (`pickImage`, `pickImages`, `pickVideo`, `pickVideos`, `pickMedia`, `takePhoto`, `recordVideo`), standalone utilities (`processImage`, `inspectImage`, `clearCache`), and permission helpers (`getPermissionStatus`, `requestPermission`, `openSettings`).
- Optional React hooks subpath `@vioku/react-native-image-picker/react` (`useImagePicker`, `useImageProcessor`, `usePermission`).
- Low-memory subsampled decode, fail-closed lossless EXIF/GPS stripping, orientation normalization, SHA-256 checksums, cross-platform byte-identical ThumbHash, zero-copy Nitro `ArrayBuffer` payloads, bundled iOS `PrivacyInfo.xcprivacy`, and Android 15+ 16KB ELF page-size alignment.

[0.1.1]: https://github.com/vioku/react-native-image-picker/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/vioku/react-native-image-picker/releases/tag/v0.1.0
