import { ImagePickerError } from './errors';
import type { NativeAsset, NativeImageInfo } from './native/ImagePicker.nitro';
import type {
  BaseAsset,
  ImageAsset,
  ImageInfo,
  MediaAsset,
  ProcessedImage,
  VideoAsset,
} from './types';

function mapBaseFields(raw: NativeAsset): BaseAsset {
  const base: BaseAsset = {
    uri: raw.uri,
    fileName: raw.fileName,
    mimeType: raw.mimeType,
    fileSize: raw.fileSize,
    width: raw.width,
    height: raw.height,
  };

  if (raw.originalPath !== undefined) {
    base.originalPath = raw.originalPath;
  }
  if (raw.timestamp !== undefined) {
    base.timestamp = raw.timestamp;
  }
  if (raw.id !== undefined) {
    base.id = raw.id;
  }

  return base;
}

/**
 * Maps a flat `NativeAsset` into a strict `ImageAsset`, copying only image-valid fields
 * so video-only properties (`duration`, `bitrate`) can never leak across kinds.
 */
export function mapNativeToImageAsset(raw: NativeAsset): ImageAsset {
  if (raw.kind !== 'image') {
    throw new ImagePickerError(
      'UNSUPPORTED_MEDIA',
      `Expected an image asset from native picker, but received "${raw.kind}".`
    );
  }

  const asset: ImageAsset = {
    ...mapBaseFields(raw),
    kind: 'image',
  };

  if (raw.base64 !== undefined) {
    asset.base64 = raw.base64;
  }
  if (raw.bytes !== undefined) {
    asset.bytes = raw.bytes;
  }
  if (raw.thumbHash !== undefined) {
    asset.thumbHash = raw.thumbHash;
  }
  if (raw.sha256 !== undefined) {
    asset.sha256 = raw.sha256;
  }

  return asset;
}

/**
 * Maps a flat `NativeAsset` into a strict `VideoAsset`, copying only video-valid fields
 * so image-only properties (`base64`, `bytes`, `thumbHash`, `sha256`) can never leak.
 */
export function mapNativeToVideoAsset(raw: NativeAsset): VideoAsset {
  if (raw.kind !== 'video') {
    throw new ImagePickerError(
      'UNSUPPORTED_MEDIA',
      `Expected a video asset from native picker, but received "${raw.kind}".`
    );
  }

  const asset: VideoAsset = {
    ...mapBaseFields(raw),
    kind: 'video',
    duration: raw.duration ?? 0,
  };

  if (raw.bitrate !== undefined) {
    asset.bitrate = raw.bitrate;
  }

  return asset;
}

export function mapNativeToMediaAsset(raw: NativeAsset): MediaAsset {
  return raw.kind === 'video'
    ? mapNativeToVideoAsset(raw)
    : mapNativeToImageAsset(raw);
}

export function mapNativeToProcessedImage(raw: NativeAsset): ProcessedImage {
  const image = mapNativeToImageAsset(raw);
  const processed: ProcessedImage = {
    uri: image.uri,
    fileName: image.fileName,
    mimeType: image.mimeType,
    fileSize: image.fileSize,
    width: image.width,
    height: image.height,
  };

  if (image.base64 !== undefined) {
    processed.base64 = image.base64;
  }
  if (image.bytes !== undefined) {
    processed.bytes = image.bytes;
  }
  if (image.thumbHash !== undefined) {
    processed.thumbHash = image.thumbHash;
  }
  if (image.sha256 !== undefined) {
    processed.sha256 = image.sha256;
  }

  return processed;
}

export function mapNativeToImageInfo(raw: NativeImageInfo): ImageInfo {
  const info: ImageInfo = {
    format: raw.format,
    mimeType: raw.mimeType,
    width: raw.width,
    height: raw.height,
    fileSize: raw.fileSize,
    orientation: raw.orientation,
    hasExif: raw.hasExif,
  };

  if (raw.timestamp !== undefined) {
    info.timestamp = raw.timestamp;
  }

  return info;
}
