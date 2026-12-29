import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NitroModules } from 'react-native-nitro-modules';
import type { ImagePicker } from '../native/ImagePicker.nitro';
import { __resetNativeImagePickerForTesting } from '../native/loader';
import { clearCache, inspectImage, processImage } from '../processor';

const mockCreateHybridObject =
  NitroModules.createHybridObject as jest.MockedFunction<
    typeof NitroModules.createHybridObject
  >;

const mockNative = mockCreateHybridObject('ImagePicker') as unknown as {
  processImage: jest.MockedFunction<ImagePicker['processImage']>;
  inspectImage: jest.MockedFunction<ImagePicker['inspectImage']>;
  clearCache: jest.MockedFunction<ImagePicker['clearCache']>;
};

describe('processor & cache API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetNativeImagePickerForTesting();
    mockCreateHybridObject.mockReturnValue(mockNative as never);
  });

  it('processImage normalizes file:// URI, forwards options, and returns clean ProcessedImage', async () => {
    const buffer = new ArrayBuffer(16);
    mockNative.processImage.mockResolvedValue({
      kind: 'image',
      uri: 'file:///cache/vioku_imgpick_out.jpg',
      fileName: 'out.jpg',
      mimeType: 'image/jpeg',
      fileSize: 16,
      width: 512,
      height: 384,
      bytes: buffer,
      sha256: 'deadbeef',
      thumbHash: 'hash',
      originalPath: '/tmp/my photo.jpg',
      duration: 99,
    });

    const result = await processImage('file:///tmp/my%20photo.jpg', {
      maxWidth: 512,
      quality: 0.8,
      bytes: true,
      sha256: true,
      thumbHash: true,
    });

    expect(mockNative.processImage).toHaveBeenCalledWith(
      '/tmp/my photo.jpg',
      expect.objectContaining({
        maxWidth: 512,
        quality: 0.8,
        bytes: true,
        sha256: true,
        thumbHash: true,
      })
    );
    expect(result).toEqual({
      uri: 'file:///cache/vioku_imgpick_out.jpg',
      fileName: 'out.jpg',
      mimeType: 'image/jpeg',
      fileSize: 16,
      width: 512,
      height: 384,
      bytes: buffer,
      sha256: 'deadbeef',
      thumbHash: 'hash',
    });
    expect('kind' in result).toBe(false);
    expect('originalPath' in result).toBe(false);
    expect('duration' in result).toBe(false);
  });

  it('inspectImage normalizes path and maps NativeImageInfo cleanly', async () => {
    mockNative.inspectImage.mockResolvedValue({
      format: 'jpeg',
      mimeType: 'image/jpeg',
      width: 4000,
      height: 3000,
      fileSize: 2_500_000,
      orientation: 6,
      hasExif: true,
      timestamp: '2026-12-29T10:15:30.000Z',
    });

    const info = await inspectImage('file://localhost/var/tmp/img.jpg');
    expect(mockNative.inspectImage).toHaveBeenCalledWith('/var/tmp/img.jpg');
    expect(info).toEqual({
      format: 'jpeg',
      mimeType: 'image/jpeg',
      width: 4000,
      height: 3000,
      fileSize: 2_500_000,
      orientation: 6,
      hasExif: true,
      timestamp: '2026-12-29T10:15:30.000Z',
    });
  });

  it('fails fast with INVALID_OPTIONS without invoking native', async () => {
    await expect(
      processImage('content://media/external/images/1')
    ).rejects.toMatchObject({ code: 'INVALID_OPTIONS' });

    await expect(
      processImage('/tmp/a.jpg', { base64: true, bytes: true })
    ).rejects.toMatchObject({ code: 'INVALID_OPTIONS' });

    expect(mockNative.processImage).not.toHaveBeenCalled();
  });

  it('processImage supports base64 output cleanly', async () => {
    mockNative.processImage.mockResolvedValue({
      kind: 'image',
      uri: 'file:///cache/vioku_imgpick_b64.jpg',
      fileName: 'b64.jpg',
      mimeType: 'image/jpeg',
      fileSize: 12,
      width: 100,
      height: 100,
      base64: 'AQIDBA==',
    });

    const result = await processImage('/tmp/a.jpg', { base64: true });
    expect(result.base64).toBe('AQIDBA==');
    expect('bytes' in result).toBe(false);
  });

  it('clearCache returns deleted file count and normalizes errors', async () => {
    mockNative.clearCache.mockResolvedValueOnce(4);
    expect(await clearCache()).toBe(4);

    mockNative.clearCache.mockRejectedValueOnce(
      new Error('[ACTIVITY_UNAVAILABLE] No context')
    );
    await expect(clearCache()).rejects.toMatchObject({
      code: 'ACTIVITY_UNAVAILABLE',
    });
  });
});
