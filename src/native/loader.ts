import { NitroModules } from 'react-native-nitro-modules';
import { ImagePickerError, normalizeNativeError } from '../errors';
import type { ImagePicker } from './ImagePicker.nitro';

let cachedHybridObject: ImagePicker | null = null;

/**
 * Lazily creates and caches the singleton `ImagePicker` Nitro HybridObject.
 * Per Nitro guidelines, singleton HybridObjects are never manually disposed.
 */
export function getNativeImagePicker(): ImagePicker {
  if (cachedHybridObject !== null) {
    return cachedHybridObject;
  }

  try {
    const instance =
      NitroModules.createHybridObject<ImagePicker>('ImagePicker');
    if (!instance) {
      throw new Error('NitroModules.createHybridObject returned null.');
    }
    cachedHybridObject = instance;
    return instance;
  } catch (error) {
    throw new ImagePickerError(
      'LINKING_ERROR',
      'Failed to initialize the native ImagePicker Nitro module. Ensure "react-native-nitro-modules" is installed and rebuild your native Android/iOS app (Expo Go is not supported).',
      error
    );
  }
}

/**
 * Executes an async native HybridObject call with consistent error normalization.
 */
export async function runNative<T>(
  operation: (native: ImagePicker) => Promise<T>
): Promise<T> {
  try {
    const native = getNativeImagePicker();
    return await operation(native);
  } catch (error) {
    throw normalizeNativeError(error);
  }
}

/**
 * Resets the cached singleton HybridObject. Intended strictly for unit tests.
 * @internal
 */
export function __resetNativeImagePickerForTesting(): void {
  cachedHybridObject = null;
}
