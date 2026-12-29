import { mapNativeToImageInfo, mapNativeToProcessedImage } from './mappers';
import { runNative } from './native/loader';
import type { ImageInfo, ImageProcessOptions, ProcessedImage } from './types';
import {
  normalizeImageProcessOptions,
  normalizeSourcePath,
} from './validation';

/**
 * Processes a local image file (absolute path or `file://` URI):
 * subsampled resize, auto-orientation, format conversion, lossless EXIF/GPS strip,
 * Base64 or zero-copy `ArrayBuffer`, SHA-256, and ThumbHash.
 *
 * Passthrough behavior: when no pixel or metadata transform is required (and the source
 * does not need automatic HEIC→JPEG conversion), the returned `uri` references the input
 * file directly without creating a duplicate copy.
 */
export async function processImage(
  sourcePath: string,
  options?: ImageProcessOptions
): Promise<ProcessedImage> {
  const normalizedPath = normalizeSourcePath(sourcePath);
  const normalizedOptions = normalizeImageProcessOptions(options);
  const raw = await runNative((native) =>
    native.processImage(normalizedPath, normalizedOptions)
  );
  return mapNativeToProcessedImage(raw);
}

/**
 * Inspects an image file's format, orientation-corrected dimensions, file size,
 * and EXIF metadata without decoding full pixel data.
 */
export async function inspectImage(sourcePath: string): Promise<ImageInfo> {
  const normalizedPath = normalizeSourcePath(sourcePath);
  const raw = await runNative((native) => native.inspectImage(normalizedPath));
  return mapNativeToImageInfo(raw);
}

/**
 * Deletes temporary files created by this library (`vioku_imgpick_*`) in app cache
 * and returns the number of removed files.
 */
export async function clearCache(): Promise<number> {
  return runNative((native) => native.clearCache());
}
