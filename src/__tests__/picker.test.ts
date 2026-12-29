import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NitroModules } from 'react-native-nitro-modules';
import { ImagePickerError } from '../errors';
import type {
  ImagePicker,
  NativeAsset,
  NativePickResult,
} from '../native/ImagePicker.nitro';
import { __resetNativeImagePickerForTesting } from '../native/loader';
import {
  getPermissionStatus,
  openSettings,
  pickImage,
  pickImages,
  pickMedia,
  pickVideo,
  pickVideos,
  recordVideo,
  requestPermission,
  takePhoto,
} from '../picker';

const mockCreateHybridObject =
  NitroModules.createHybridObject as jest.MockedFunction<
    typeof NitroModules.createHybridObject
  >;

const mockNative = mockCreateHybridObject('ImagePicker') as unknown as {
  pickMedia: jest.MockedFunction<ImagePicker['pickMedia']>;
  captureMedia: jest.MockedFunction<ImagePicker['captureMedia']>;
  getPermissionStatus: jest.MockedFunction<ImagePicker['getPermissionStatus']>;
  requestPermission: jest.MockedFunction<ImagePicker['requestPermission']>;
  openSettings: jest.MockedFunction<ImagePicker['openSettings']>;
};

const sampleImageRaw: NativeAsset = {
  kind: 'image',
  uri: 'file:///cache/vioku_imgpick_1.jpg',
  fileName: 'photo.jpg',
  mimeType: 'image/jpeg',
  fileSize: 42_000,
  width: 1080,
  height: 720,
  thumbHash: '1fsDBQWIiIiIiIiIiIiIiIiIiIg=',
  sha256: 'abc123',
  // Intentionally include cross-kind fields to prove mapper strips them
  duration: 99,
  bitrate: 500_000,
};

const sampleVideoRaw: NativeAsset = {
  kind: 'video',
  uri: 'file:///cache/vioku_imgpick_2.mp4',
  fileName: 'clip.mp4',
  mimeType: 'video/mp4',
  fileSize: 1_500_000,
  width: 1080,
  height: 1920,
  duration: 12.5,
  bitrate: 4_000_000,
  // Intentionally include cross-kind fields to prove mapper strips them
  base64: 'SHOULD_NOT_LEAK',
  thumbHash: 'SHOULD_NOT_LEAK',
  sha256: 'SHOULD_NOT_LEAK',
};

describe('picker & permissions API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetNativeImagePickerForTesting();
    mockCreateHybridObject.mockReturnValue(mockNative as never);
  });

  it('caches the singleton Nitro HybridObject across calls', async () => {
    const empty: NativePickResult = { cancelled: true, assets: [] };
    mockNative.pickMedia.mockResolvedValue(empty);

    await pickImage();
    await pickImages();

    expect(mockCreateHybridObject).toHaveBeenCalledTimes(1);
    expect(mockCreateHybridObject).toHaveBeenCalledWith('ImagePicker');
  });

  it('throws LINKING_ERROR when Nitro HybridObject creation fails', async () => {
    mockCreateHybridObject.mockReturnValueOnce(null as never);
    await expect(pickImage()).rejects.toMatchObject({
      name: 'ImagePickerError',
      code: 'LINKING_ERROR',
    });

    mockCreateHybridObject.mockImplementation(() => {
      throw new Error('HybridObject ImagePicker is not registered');
    });

    await expect(pickImage()).rejects.toMatchObject({
      name: 'ImagePickerError',
      code: 'LINKING_ERROR',
    });
  });

  it('rejects with UNSUPPORTED_MEDIA when native returns a mismatched asset kind', async () => {
    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoRaw],
    });
    await expect(pickImage()).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA',
    });

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleImageRaw],
    });
    await expect(pickVideo()).rejects.toMatchObject({
      code: 'UNSUPPORTED_MEDIA',
    });
  });

  it('pickImage returns strict ImageAsset without cross-kind field leakage and null on cancel', async () => {
    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleImageRaw],
    });

    const photo = await pickImage({
      maxWidth: 1080,
      quality: 0.85,
      stripExif: true,
    });

    expect(photo).toEqual({
      kind: 'image',
      uri: 'file:///cache/vioku_imgpick_1.jpg',
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
      fileSize: 42_000,
      width: 1080,
      height: 720,
      thumbHash: '1fsDBQWIiIiIiIiIiIiIiIiIiIg=',
      sha256: 'abc123',
    });
    expect('duration' in (photo as object)).toBe(false);
    expect('bitrate' in (photo as object)).toBe(false);
    expect(mockNative.pickMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaType: 'photo',
        limit: 1,
        process: expect.objectContaining({
          maxWidth: 1080,
          quality: 0.85,
          stripExif: true,
        }),
      })
    );

    mockNative.pickMedia.mockResolvedValueOnce({ cancelled: true, assets: [] });
    expect(await pickImage()).toBeNull();
  });

  it('pickImages, pickVideo, pickVideos, and pickMedia map kinds and handle cancel cleanly', async () => {
    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleImageRaw],
    });
    const images = await pickImages({ limit: 5 });
    expect(images).toHaveLength(1);
    expect(mockNative.pickMedia).toHaveBeenLastCalledWith(
      expect.objectContaining({ mediaType: 'photo', limit: 5 })
    );

    mockNative.pickMedia.mockResolvedValueOnce({ cancelled: true, assets: [] });
    expect(await pickImages()).toEqual([]);

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoRaw],
    });
    const video = await pickVideo({ formatAsMp4: true });
    expect(video).toEqual({
      kind: 'video',
      uri: 'file:///cache/vioku_imgpick_2.mp4',
      fileName: 'clip.mp4',
      mimeType: 'video/mp4',
      fileSize: 1_500_000,
      width: 1080,
      height: 1920,
      duration: 12.5,
      bitrate: 4_000_000,
    });
    expect('base64' in (video as object)).toBe(false);
    expect('thumbHash' in (video as object)).toBe(false);

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoRaw],
    });
    expect(await pickVideos()).toHaveLength(1);

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleImageRaw, sampleVideoRaw],
    });
    const mixed = await pickMedia({ limit: 10 });
    expect(mixed.map((a) => a.kind)).toEqual(['image', 'video']);
  });

  it('takePhoto and recordVideo forward normalized capture options and normalize native errors', async () => {
    mockNative.captureMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleImageRaw],
    });
    const captured = await takePhoto({ camera: 'front', saveToPhotos: true });
    expect(captured?.kind).toBe('image');
    expect(mockNative.captureMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaType: 'photo',
        camera: 'front',
        saveToPhotos: true,
      })
    );

    mockNative.captureMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoRaw],
    });
    const clip = await recordVideo({
      videoQuality: 'medium',
      maxDuration: 30,
      formatAsMp4: true,
    });
    expect(clip?.kind).toBe('video');

    mockNative.captureMedia.mockRejectedValueOnce(
      new Error('`ImagePicker.captureMedia(...)`: [PICKER_BUSY] Active session')
    );
    await expect(takePhoto()).rejects.toMatchObject({
      code: 'PICKER_BUSY',
      message: 'Active session',
    });
  });

  it('supports smooth permission status, request, and openSettings helpers', async () => {
    mockNative.getPermissionStatus.mockResolvedValue('undetermined');
    mockNative.requestPermission.mockResolvedValue('granted');
    mockNative.openSettings.mockResolvedValue(undefined);

    expect(await getPermissionStatus('camera')).toBe('undetermined');
    expect(await requestPermission('camera')).toBe('granted');
    await openSettings();

    expect(mockNative.getPermissionStatus).toHaveBeenCalledWith('camera');
    expect(mockNative.requestPermission).toHaveBeenCalledWith('camera');
    expect(mockNative.openSettings).toHaveBeenCalledTimes(1);

    await expect(
      getPermissionStatus('invalid' as never)
    ).rejects.toBeInstanceOf(ImagePickerError);
  });
});
