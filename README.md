# @vioku/react-native-image-picker

> **Status: Pre-release (in active development).** Native Android/iOS implementations and public JS entry points are being built for the initial release. Do not publish or use in production until `v0.1.0` is released.

Fast, lightweight, modern React Native media picker and image processor for **Android (API 24–36)** & **iOS (15.1+)**, powered by **Nitro Modules** (pure Swift & Kotlin, zero third-party native binary bloat).

## Planned API Preview

```ts
import {
  pickImage,
  pickImages,
  takePhoto,
  recordVideo,
  pickMedia,
  processImage,
  clearCache,
} from '@vioku/react-native-image-picker';

const photo = await pickImage({
  maxWidth: 1280,
  quality: 0.85,
  stripExif: true,
});
if (!photo) return; // cancelled

const selfie = await takePhoto({ camera: 'front', saveToPhotos: true });
const clip = await recordVideo({ maxDuration: 30, videoQuality: 'high' });
const items = await pickMedia({ limit: 10 });
```

## Requirements

- React Native New Architecture with `react-native-nitro-modules`
- Android API 24+ (16KB page-size aligned)
- iOS 15.1+

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License

MIT
