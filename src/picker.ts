import {
  mapNativeToImageAsset,
  mapNativeToMediaAsset,
  mapNativeToVideoAsset,
} from './mappers';
import type { NativeAsset, NativePickResult } from './native/ImagePicker.nitro';
import { runNative } from './native/loader';
import type {
  ImageAsset,
  MediaAsset,
  PermissionStatus,
  PermissionType,
  PickImageOptions,
  PickImagesOptions,
  PickMediaOptions,
  PickVideoOptions,
  PickVideosOptions,
  RecordVideoOptions,
  TakePhotoOptions,
  VideoAsset,
} from './types';
import {
  normalizeCaptureOptions,
  normalizePermissionType,
  normalizePickOptions,
} from './validation';

function extractFirst<T>(
  result: NativePickResult,
  mapper: (raw: NativeAsset) => T
): T | null {
  if (result.cancelled || result.assets.length === 0) {
    return null;
  }
  const first = result.assets[0];
  return first ? mapper(first) : null;
}

function extractAll<T>(
  result: NativePickResult,
  mapper: (raw: NativeAsset) => T
): T[] {
  if (result.cancelled || result.assets.length === 0) {
    return [];
  }
  return result.assets.map(mapper);
}

/**
 * Opens the system gallery to pick a single image.
 * Returns `null` if the user cancels. Throws `ImagePickerError` on failure.
 */
export async function pickImage(
  options?: PickImageOptions
): Promise<ImageAsset | null> {
  const normalized = normalizePickOptions('photo', options, 1);
  const result = await runNative((native) => native.pickMedia(normalized));
  return extractFirst(result, mapNativeToImageAsset);
}

/**
 * Opens the system gallery to pick multiple images (`limit` defaults to `0` = unlimited).
 * Returns an empty array `[]` if the user cancels.
 */
export async function pickImages(
  options?: PickImagesOptions
): Promise<ImageAsset[]> {
  const normalized = normalizePickOptions('photo', options, 0);
  const result = await runNative((native) => native.pickMedia(normalized));
  return extractAll(result, mapNativeToImageAsset);
}

/**
 * Opens the system gallery to pick a single video.
 * Returns `null` if the user cancels.
 */
export async function pickVideo(
  options?: PickVideoOptions
): Promise<VideoAsset | null> {
  const normalized = normalizePickOptions('video', options, 1);
  const result = await runNative((native) => native.pickMedia(normalized));
  return extractFirst(result, mapNativeToVideoAsset);
}

/**
 * Opens the system gallery to pick multiple videos (`limit` defaults to `0` = unlimited).
 * Returns an empty array `[]` if the user cancels.
 */
export async function pickVideos(
  options?: PickVideosOptions
): Promise<VideoAsset[]> {
  const normalized = normalizePickOptions('video', options, 0);
  const result = await runNative((native) => native.pickMedia(normalized));
  return extractAll(result, mapNativeToVideoAsset);
}

/**
 * Opens the system gallery to pick mixed photos and videos (`limit` defaults to `0` = unlimited).
 * Each returned asset is a discriminated union (`asset.kind === 'image' | 'video'`).
 * Returns an empty array `[]` if the user cancels.
 */
export async function pickMedia(
  options?: PickMediaOptions
): Promise<MediaAsset[]> {
  const normalized = normalizePickOptions('mixed', options, 0);
  const result = await runNative((native) => native.pickMedia(normalized));
  return extractAll(result, mapNativeToMediaAsset);
}

/**
 * Opens the system camera to capture a single photo.
 * Returns `null` if the user cancels.
 */
export async function takePhoto(
  options?: TakePhotoOptions
): Promise<ImageAsset | null> {
  const normalized = normalizeCaptureOptions('photo', options);
  const result = await runNative((native) => native.captureMedia(normalized));
  return extractFirst(result, mapNativeToImageAsset);
}

/**
 * Opens the system camera to record a video.
 * Returns `null` if the user cancels.
 */
export async function recordVideo(
  options?: RecordVideoOptions
): Promise<VideoAsset | null> {
  const normalized = normalizeCaptureOptions('video', options);
  const result = await runNative((native) => native.captureMedia(normalized));
  return extractFirst(result, mapNativeToVideoAsset);
}

/**
 * Queries current OS permission status without showing a system dialog.
 */
export async function getPermissionStatus(
  permission: PermissionType
): Promise<PermissionStatus> {
  const validPermission = normalizePermissionType(permission);
  return runNative((native) => native.getPermissionStatus(validPermission));
}

/**
 * Requests OS authorization for the given permission type.
 */
export async function requestPermission(
  permission: PermissionType
): Promise<PermissionStatus> {
  const validPermission = normalizePermissionType(permission);
  return runNative((native) => native.requestPermission(validPermission));
}

/**
 * Opens the host app's OS Settings screen so the user can update denied permissions.
 */
export async function openSettings(): Promise<void> {
  await runNative((native) => native.openSettings());
}
