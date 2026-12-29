import { describe, expect, it } from '@jest/globals';
import { ImagePickerError, isImagePickerError } from '../errors';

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
});
