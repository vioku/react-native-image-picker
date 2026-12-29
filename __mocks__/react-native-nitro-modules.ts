import { jest } from '@jest/globals';

export const mockImagePicker = {
  pickMedia: jest.fn(),
  captureMedia: jest.fn(),
  processImage: jest.fn(),
  inspectImage: jest.fn(),
  getPermissionStatus: jest.fn(),
  requestPermission: jest.fn(),
  openSettings: jest.fn(),
  clearCache: jest.fn(),
};

export const NitroModules = {
  createHybridObject: jest.fn(() => mockImagePicker),
};
