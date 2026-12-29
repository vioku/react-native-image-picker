import { describe, expect, it } from '@jest/globals';
import {
  IMAGE_PICKER_ERROR_CODES,
  ImagePickerError,
  isImagePickerError,
  normalizeNativeError,
} from '../errors';

describe('ImagePickerError', () => {
  it('sets name, code, message, and nativeCause correctly', () => {
    const cause = new Error('underlying native error');
    const err = new ImagePickerError(
      'PERMISSION_DENIED',
      'Camera denied',
      cause
    );

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ImagePickerError);
    expect(err.name).toBe('ImagePickerError');
    expect(err.code).toBe('PERMISSION_DENIED');
    expect(err.message).toBe('Camera denied');
    expect(err.nativeCause).toBe(cause);
    expect(isImagePickerError(err)).toBe(true);
    expect(isImagePickerError(new Error('plain'))).toBe(false);
    expect(isImagePickerError(null)).toBe(false);
  });

  it('includes LINKING_ERROR in the single source of truth error codes list', () => {
    expect(IMAGE_PICKER_ERROR_CODES).toContain('LINKING_ERROR');
  });
});

describe('normalizeNativeError', () => {
  it('returns existing ImagePickerError untouched', () => {
    const existing = new ImagePickerError('PICKER_BUSY', 'Already open');
    expect(normalizeNativeError(existing)).toBe(existing);
  });

  it('parses raw [CODE] wire format from native Error instances', () => {
    const raw = new Error('[CAMERA_UNAVAILABLE] No rear camera found.');
    const normalized = normalizeNativeError(raw);

    expect(normalized).toBeInstanceOf(ImagePickerError);
    expect(normalized.code).toBe('CAMERA_UNAVAILABLE');
    expect(normalized.message).toBe('No rear camera found.');
    expect(normalized.nativeCause).toBe(raw);
  });

  it('parses Nitro method-prefixed error format (`Method(...)`: [CODE] msg)', () => {
    const raw = new Error(
      '`ImagePicker.pickMedia(...)`: [PERMISSION_DENIED] Photo library access denied.'
    );
    const normalized = normalizeNativeError(raw);

    expect(normalized.code).toBe('PERMISSION_DENIED');
    expect(normalized.message).toBe('Photo library access denied.');
    expect(normalized.nativeCause).toBe(raw);
  });

  it('uses default message when [CODE] has no trailing detail', () => {
    const normalized = normalizeNativeError('[FILE_NOT_FOUND]');

    expect(normalized.code).toBe('FILE_NOT_FOUND');
    expect(normalized.message).toContain('FILE_NOT_FOUND');
  });

  it('falls back gracefully for unknown bracket codes, empty strings, and non-error values', () => {
    const unknownCode = normalizeNativeError(
      new Error('[NOT_A_REAL_CODE] Oops'),
      'DECODE_FAILED'
    );
    expect(unknownCode.code).toBe('DECODE_FAILED');
    expect(unknownCode.message).toBe('[NOT_A_REAL_CODE] Oops');

    const empty = normalizeNativeError('   ');
    expect(empty.code).toBe('UNKNOWN');
    expect(empty.message).toBe('An unexpected image picker error occurred.');

    const nonError = normalizeNativeError(42);
    expect(nonError.code).toBe('UNKNOWN');
    expect(nonError.message).toBe('An unexpected image picker error occurred.');
  });
});
