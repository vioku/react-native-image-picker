import { describe, expect, it } from '@jest/globals';
import { ImagePickerError } from '../errors';
import {
  MAX_DIMENSION_PX,
  MAX_SELECTION_LIMIT,
  normalizeCaptureOptions,
  normalizeImageProcessOptions,
  normalizePermissionType,
  normalizePickOptions,
  normalizeSourcePath,
} from '../validation';

function expectInvalidOption(fn: () => unknown): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ImagePickerError);
  expect((caught as ImagePickerError).code).toBe('INVALID_OPTIONS');
}

describe('normalizeImageProcessOptions', () => {
  it('returns clean defaults when omitted', () => {
    expect(normalizeImageProcessOptions()).toEqual({
      maxWidth: 0,
      maxHeight: 0,
      quality: undefined,
      format: 'preserve',
      stripExif: false,
      base64: false,
      bytes: false,
      thumbHash: false,
      sha256: false,
      preserveHeic: false,
    });
  });

  it('supports single-axis dimensions, rounds fractional pixels (>= 1 when > 0), and preserves explicit flags', () => {
    expect(
      normalizeImageProcessOptions({
        maxWidth: 1080.6,
        maxHeight: 0.4,
        quality: 0.8,
        format: 'webp',
        stripExif: true,
        bytes: true,
        thumbHash: true,
        sha256: true,
        preserveHeic: true,
      })
    ).toEqual({
      maxWidth: 1081,
      maxHeight: 1,
      quality: 0.8,
      format: 'webp',
      stripExif: true,
      base64: false,
      bytes: true,
      thumbHash: true,
      sha256: true,
      preserveHeic: true,
    });
  });

  it('rejects simultaneous base64 + bytes to prevent duplicated memory payloads', () => {
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ base64: true, bytes: true })
    );
  });

  it('rejects out-of-range quality, invalid dimensions, null fields, and invalid enums', () => {
    expectInvalidOption(() => normalizeImageProcessOptions({ quality: -0.1 }));
    expectInvalidOption(() => normalizeImageProcessOptions({ quality: 1.01 }));
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ quality: Number.NaN })
    );
    expectInvalidOption(() => normalizeImageProcessOptions({ maxWidth: -1 }));
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ maxHeight: Number.POSITIVE_INFINITY })
    );
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ maxWidth: MAX_DIMENSION_PX + 1 })
    );
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ format: 'bmp' as never })
    );
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ stripExif: 'yes' as never })
    );
    expectInvalidOption(() =>
      normalizeImageProcessOptions({ maxWidth: null as never })
    );
    expectInvalidOption(() => normalizeImageProcessOptions(null as never));
  });
});

describe('normalizePickOptions', () => {
  it('applies defaultLimit, deduplicates mimeTypes, and allows wildcards (*/* and image/*)', () => {
    const result = normalizePickOptions(
      'photo',
      {
        mimeTypes: [' image/JPEG ', 'image/*', '*/*', 'IMAGE/jpeg'],
        maxWidth: 800,
        extra: true,
      },
      1
    );

    expect(result.mediaType).toBe('photo');
    expect(result.limit).toBe(1);
    expect(result.extra).toBe(true);
    expect(result.presentationStyle).toBe('pageSheet');
    expect(result.mimeTypes).toEqual(['image/jpeg', 'image/*', '*/*']);
    expect(result.process.maxWidth).toBe(800);
  });

  it('allows limit in [0, MAX_SELECTION_LIMIT] and rejects out-of-range limits or malformed MIME types', () => {
    expect(normalizePickOptions('mixed', { limit: 0 }, 0).limit).toBe(0);
    expect(
      normalizePickOptions('mixed', { limit: MAX_SELECTION_LIMIT }, 0).limit
    ).toBe(MAX_SELECTION_LIMIT);

    expectInvalidOption(() => normalizePickOptions('photo', { limit: -1 }));
    expectInvalidOption(() => normalizePickOptions('photo', { limit: 1.5 }));
    expectInvalidOption(() =>
      normalizePickOptions('photo', { limit: MAX_SELECTION_LIMIT + 1 })
    );
    expectInvalidOption(() =>
      normalizePickOptions('photo', { mimeTypes: ['not-a-mime'] })
    );
    expectInvalidOption(() =>
      normalizePickOptions('photo', { mimeTypes: [''] })
    );
    expectInvalidOption(() =>
      normalizePickOptions('photo', { mimeTypes: 'image/jpeg' as never })
    );
    expectInvalidOption(() =>
      normalizePickOptions('photo', { presentationStyle: 'modal' as never })
    );
  });

  it('ignores image processing options when picking video only', () => {
    const result = normalizePickOptions(
      'video',
      { formatAsMp4: true, maxWidth: 500 },
      1
    );
    expect(result.formatAsMp4).toBe(true);
    expect(result.process.maxWidth).toBe(0);
  });
});

describe('normalizeCaptureOptions', () => {
  it('normalizes photo capture options and leaves omitted androidCameraPackage undefined', () => {
    const withPkg = normalizeCaptureOptions('photo', {
      camera: 'front',
      saveToPhotos: true,
      androidCameraPackage: '  com.google.android.GoogleCamera  ',
      maxWidth: 1280,
      quality: 0.9,
    });

    expect(withPkg.mediaType).toBe('photo');
    expect(withPkg.camera).toBe('front');
    expect(withPkg.saveToPhotos).toBe(true);
    expect(withPkg.androidCameraPackage).toBe(
      'com.google.android.GoogleCamera'
    );
    expect(withPkg.videoQuality).toBe('high');
    expect(withPkg.maxDuration).toBe(0);
    expect(withPkg.process.maxWidth).toBe(1280);
    expect(withPkg.process.quality).toBe(0.9);

    const withoutPkg = normalizeCaptureOptions('photo');
    expect(withoutPkg.androidCameraPackage).toBeUndefined();
  });

  it('normalizes video capture options including videoQuality and androidCameraPackage', () => {
    const result = normalizeCaptureOptions('video', {
      videoQuality: 'medium',
      maxDuration: 30.4,
      formatAsMp4: true,
      androidCameraPackage: 'com.sec.android.app.camera',
    });

    expect(result.mediaType).toBe('video');
    expect(result.videoQuality).toBe('medium');
    expect(result.maxDuration).toBe(30);
    expect(result.formatAsMp4).toBe(true);
    expect(result.androidCameraPackage).toBe('com.sec.android.app.camera');
    expect(result.process.quality).toBeUndefined();

    expectInvalidOption(() =>
      normalizeCaptureOptions('video', { maxDuration: -5 })
    );
    expectInvalidOption(() =>
      normalizeCaptureOptions('video', { videoQuality: 'ultra' as never })
    );
    expectInvalidOption(() =>
      normalizeCaptureOptions('photo', { camera: 'side' as never })
    );
    expectInvalidOption(() =>
      normalizeCaptureOptions('photo', {
        androidCameraPackage: 'invalid package name',
      })
    );
    expectInvalidOption(() =>
      normalizeCaptureOptions('video', {
        androidCameraPackage: 'singleword',
      })
    );
  });
});

describe('normalizeSourcePath & normalizePermissionType', () => {
  it('accepts absolute paths, file:/// URIs, and file://localhost/ URIs', () => {
    expect(normalizeSourcePath('file:///tmp/my%20photo.jpg')).toBe(
      '/tmp/my photo.jpg'
    );
    expect(normalizeSourcePath('file://localhost/tmp/a%20b.png')).toBe(
      '/tmp/a b.png'
    );
    expect(normalizeSourcePath('  /var/tmp/photo.png  ')).toBe(
      '/var/tmp/photo.png'
    );
  });

  it('rejects relative paths, non-file schemes, remote hosts, query/fragment, and malformed URIs', () => {
    expectInvalidOption(() => normalizeSourcePath(''));
    expectInvalidOption(() => normalizeSourcePath('   '));
    expectInvalidOption(() => normalizeSourcePath('relative/photo.jpg'));
    expectInvalidOption(() => normalizeSourcePath('file://'));
    expectInvalidOption(() => normalizeSourcePath('file:///'));
    expectInvalidOption(() =>
      normalizeSourcePath('file://remotehost/tmp/photo.jpg')
    );
    expectInvalidOption(() =>
      normalizeSourcePath('file:///tmp/photo.jpg?size=1')
    );
    expectInvalidOption(() =>
      normalizeSourcePath('file:///tmp/photo.jpg#hash')
    );
    expectInvalidOption(() =>
      normalizeSourcePath('content://media/external/images/media/42')
    );
    expectInvalidOption(() =>
      normalizeSourcePath('https://example.com/photo.jpg')
    );
    expectInvalidOption(() => normalizeSourcePath('file:///tmp/%E0%A4%A'));
    expectInvalidOption(() => normalizeSourcePath('/tmp/bad\0path.jpg'));
    expectInvalidOption(() => normalizeSourcePath(123 as never));
  });

  it('validates permission identifiers', () => {
    expect(normalizePermissionType('camera')).toBe('camera');
    expect(normalizePermissionType('microphone')).toBe('microphone');
    expect(normalizePermissionType('photoLibrary')).toBe('photoLibrary');
    expectInvalidOption(() => normalizePermissionType('contacts' as never));
  });
});
