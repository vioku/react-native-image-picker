[← Back to README](../README.md) · [Documentation Index](./README.md)

# Image Processing & Memory Guide

`@vioku/react-native-image-picker` executes all image inspection, resizing, metadata stripping, hashing, and encoding natively in Swift (`ImageIO` + `CryptoKit`) and Kotlin (`ImageDecoder`/`BitmapFactory` + `MessageDigest`) with bounded concurrency (max 2 parallel workers for multi-select).

---

## Low-Memory Resize Pipeline

When `maxWidth` or `maxHeight` is provided:

- **iOS**: Uses `CGImageSourceCreateThumbnailAtIndex` with `kCGImageSourceThumbnailMaxPixelSize` and `kCGImageSourceCreateThumbnailWithTransform = true`. Hardware decoders scale down during decode and apply EXIF orientation in a single pass.
- **Android**: Uses `ImageDecoder.setTargetSize` (API 28+) or power-of-two `BitmapFactory.Options.inSampleSize` + EXIF matrix rotation (API 24–27).
- **No upscaling**: Images smaller than `maxWidth`/`maxHeight` keep their original dimensions.

> **Tip for 48MP+ camera photos**: Re-encoding with `quality` alone (without `maxWidth` or `maxHeight`) must decode pixels at full source resolution. Always pair `quality` with a sensible `maxWidth` or `maxHeight` (e.g. `1600` or `2048`) for user uploads to stay memory-safe on low-RAM devices.

---

## Fail-Closed EXIF & GPS Stripping (`stripExif: true`)

Privacy stripping is **fail-closed** — it never relies on heuristic EXIF detection to decide whether to strip:

- **Lossless strip-only fast path** (when only `stripExif: true` is requested, without resize/quality/format changes):
  - **Android JPEG**: Streaming binary `JpegMetadataStripper` removes `APP1` (EXIF/GPS/XMP), `APP13` (IPTC), and `COM` segments directly (preserving `APP2` ICC color profiles) without decoding pixels or losing JPEG quality.
  - **iOS**: Uses `CGImageDestinationCopyImageSource` to strip EXIF, GPS, TIFF, IPTC, and XMP metadata losslessly without decoding pixels.
- **With transforms**: Strips all metadata during encode, writing clean upright pixels with EXIF orientation reset to `1`.

---

## HEIC, GIF, WebP, & Format Rules

| Format | Behavior |
| --- | --- |
| **HEIC / HEIF** | By default (`preserveHeic: false`), HEIC images are automatically converted to JPEG (`quality ?? 0.92`) for maximum server/browser compatibility. Pass `preserveHeic: true` (with no resize/quality/format/stripExif) to keep HEIC untouched. When a HEIC source must be re-encoded (resize, `stripExif`, or `quality`), Android outputs JPEG while iOS re-encodes as HEIC. |
| **Animated GIF** | Preserved untouched when no resize, quality, format, or `stripExif` transform is requested. If transformed (e.g. resized), output becomes a static image (`PNG` on Android, static `GIF` or target format on iOS). |
| **WebP** | Native encoding supported on **Android** (`format: 'webp'`). Requesting `format: 'webp'` on iOS rejects with `UNSUPPORTED_MEDIA`. |
| **HEIC output** | Native encoding supported on **iOS** (`format: 'heic'`). Requesting `format: 'heic'` on Android rejects with `UNSUPPORTED_MEDIA`. |

---

## Payloads: `uri` vs `bytes` vs `base64`

1. **`uri` (default, recommended)**: Always returned. Pass directly to `FormData` uploads or `<Image source={{ uri }} />` with near-zero JS heap impact.
2. **`bytes: true`**: Returns a binary `ArrayBuffer` via Nitro Modules without Base64's +33% size overhead. Ideal for binary uploads or custom native/JSI pipelines.
3. **`base64: true`**: Returns raw Base64 (no `data:image/...;base64,` prefix). Mutually exclusive with `bytes: true` (combining both rejects fail-fast with `INVALID_OPTIONS`).

---

## ThumbHash & SHA-256

- **`thumbHash: true`**: Encodes a compact (~25-byte) Base64 [ThumbHash](https://evanw.github.io/thumbhash/) placeholder from a tiny downsampled RGBA image. Both Swift and Kotlin implementations produce **byte-identical** output for the same RGBA pixels.
- **`sha256: true`**: Computes the streaming lowercase hex SHA-256 digest of the final output file for upload deduplication and integrity verification.

---

## Cache Lifecycle

Every returned asset is stored under your app's cache directory with the prefix `vioku_imgpick_`.

> **Warning:** Calling `clearCache()` permanently deletes the files behind all previously returned `vioku_imgpick_*` URIs. Only call `clearCache()` when your app no longer needs those assets (for example, after uploads complete or when discarding draft selections). Avoid blindly clearing cache on startup if you persist picker URIs across app restarts — copy assets to permanent app storage first if they must outlive the cache.

- Multi-select batches and failed `saveToPhotos` captures automatically clean up temporary files on error.

---

[← Previous: API Reference](./api-reference.md) | [Documentation Index](./README.md) | Next: [Troubleshooting & Platform Notes →](./troubleshooting.md)
