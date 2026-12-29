import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NitroModules } from 'react-native-nitro-modules';
import type { ImagePicker, NativeAsset } from '../native/ImagePicker.nitro';
import { __resetNativeImagePickerForTesting } from '../native/loader';

// Lightweight synchronous React hook harness (avoids external react-test-renderer dependency)
interface HookHarness {
  states: unknown[];
  refs: Array<{ current: unknown }>;
  cleanups: Array<() => void>;
  effects: Array<() => void | (() => void)>;
  stateCursor: number;
  refCursor: number;
}

const mockHarness: HookHarness = {
  states: [],
  refs: [],
  cleanups: [],
  effects: [],
  stateCursor: 0,
  refCursor: 0,
};

function resetHarness() {
  mockHarness.cleanups.forEach((fn) => fn());
  mockHarness.states = [];
  mockHarness.refs = [];
  mockHarness.cleanups = [];
  mockHarness.effects = [];
  mockHarness.stateCursor = 0;
  mockHarness.refCursor = 0;
}

jest.mock('react', () => ({
  useState: (initial: unknown) => {
    const idx = mockHarness.stateCursor++;
    if (!(idx in mockHarness.states)) {
      mockHarness.states[idx] =
        typeof initial === 'function' ? (initial as Function)() : initial;
    }
    const setState = (next: unknown) => {
      mockHarness.states[idx] =
        typeof next === 'function'
          ? (next as Function)(mockHarness.states[idx])
          : next;
    };
    return [mockHarness.states[idx], setState];
  },
  useRef: (initial: unknown) => {
    const idx = mockHarness.refCursor++;
    if (!(idx in mockHarness.refs)) {
      mockHarness.refs[idx] = { current: initial };
    }
    return mockHarness.refs[idx];
  },
  useCallback: <T extends Function>(fn: T) => fn,
  useEffect: (effect: () => void | (() => void)) => {
    mockHarness.effects.push(effect);
  },
}));

import {
  useImagePicker,
  useImageProcessor,
  usePermission,
} from '../react/index';

function renderHook<T>(hookFn: () => T): {
  current: () => T;
  rerender: () => T;
  unmount: () => void;
} {
  let latest: T;
  const invoke = () => {
    mockHarness.stateCursor = 0;
    mockHarness.refCursor = 0;
    mockHarness.effects = [];
    latest = hookFn();
    for (const effect of mockHarness.effects) {
      const cleanup = effect();
      if (typeof cleanup === 'function') {
        mockHarness.cleanups.push(cleanup);
      }
    }
    return latest;
  };
  invoke();
  return {
    current: () => {
      mockHarness.stateCursor = 0;
      mockHarness.refCursor = 0;
      mockHarness.effects = [];
      return hookFn();
    },
    rerender: invoke,
    unmount: () => {
      mockHarness.cleanups.forEach((fn) => fn());
      mockHarness.cleanups = [];
    },
  };
}

const mockCreateHybridObject =
  NitroModules.createHybridObject as jest.MockedFunction<
    typeof NitroModules.createHybridObject
  >;

const mockNative = mockCreateHybridObject('ImagePicker') as unknown as {
  pickMedia: jest.MockedFunction<ImagePicker['pickMedia']>;
  captureMedia: jest.MockedFunction<ImagePicker['captureMedia']>;
  processImage: jest.MockedFunction<ImagePicker['processImage']>;
  inspectImage: jest.MockedFunction<ImagePicker['inspectImage']>;
  getPermissionStatus: jest.MockedFunction<ImagePicker['getPermissionStatus']>;
  requestPermission: jest.MockedFunction<ImagePicker['requestPermission']>;
  openSettings: jest.MockedFunction<ImagePicker['openSettings']>;
  clearCache: jest.MockedFunction<ImagePicker['clearCache']>;
};

const sampleAsset: NativeAsset = {
  kind: 'image',
  uri: 'file:///cache/vioku_imgpick_h1.jpg',
  fileName: 'h1.jpg',
  mimeType: 'image/jpeg',
  fileSize: 1024,
  width: 800,
  height: 600,
};

const sampleVideoAsset: NativeAsset = {
  kind: 'video',
  uri: 'file:///cache/vioku_imgpick_v1.mp4',
  fileName: 'v1.mp4',
  mimeType: 'video/mp4',
  fileSize: 8192,
  width: 1920,
  height: 1080,
  duration: 12.5,
  bitrate: 4_000_000,
  id: 'ph-video-1',
  originalPath: '/storage/DCIM/v1.mp4',
};

function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('React hooks (@vioku/react-native-image-picker/react)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetNativeImagePickerForTesting();
    mockCreateHybridObject.mockReturnValue(mockNative as never);
    resetHarness();
  });

  it('useImagePicker tracks assets across all actions, preserves on cancel, captures errors, and resets', async () => {
    const hook = renderHook(() => useImagePicker());
    expect(hook.current().assets).toEqual([]);
    expect(hook.current().loading).toBe(false);
    expect(hook.current().error).toBeNull();

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleAsset],
    });
    const picked = await hook.current().pickImage();
    expect(picked?.uri).toBe(sampleAsset.uri);
    expect(hook.current().assets).toHaveLength(1);
    expect(hook.current().loading).toBe(false);

    // Cancel preserves previously selected assets
    mockNative.pickMedia.mockResolvedValueOnce({ cancelled: true, assets: [] });
    expect(await hook.current().pickImage()).toBeNull();
    expect(hook.current().assets).toHaveLength(1);

    // Multi-pick and video/media actions update assets
    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleAsset, sampleAsset],
    });
    expect(await hook.current().pickImages({ limit: 2 })).toHaveLength(2);
    expect(hook.current().assets).toHaveLength(2);

    // Multi-pick cancel preserves existing assets
    mockNative.pickMedia.mockResolvedValueOnce({ cancelled: true, assets: [] });
    expect(await hook.current().pickImages()).toEqual([]);
    expect(hook.current().assets).toHaveLength(2);

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoAsset],
    });
    const video = await hook.current().pickVideo();
    expect(video?.kind).toBe('video');
    expect(video?.id).toBe('ph-video-1');
    expect(video?.originalPath).toBe('/storage/DCIM/v1.mp4');

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoAsset],
    });
    expect(await hook.current().pickVideos()).toHaveLength(1);

    mockNative.pickMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleAsset, sampleVideoAsset],
    });
    expect(await hook.current().pickMedia()).toHaveLength(2);

    mockNative.captureMedia.mockResolvedValueOnce({
      cancelled: false,
      assets: [sampleVideoAsset],
    });
    expect((await hook.current().recordVideo())?.duration).toBe(12.5);

    // Errors are stored in error state and propagated
    mockNative.captureMedia.mockRejectedValueOnce(
      new Error('[CAMERA_UNAVAILABLE] No camera')
    );
    await expect(hook.current().takePhoto()).rejects.toMatchObject({
      code: 'CAMERA_UNAVAILABLE',
    });
    expect(hook.current().error?.code).toBe('CAMERA_UNAVAILABLE');

    hook.current().reset();
    expect(hook.current().assets).toEqual([]);
    expect(hook.current().error).toBeNull();
    hook.unmount();
  });

  it('useImagePicker skips state updates after unmount', async () => {
    let resolvePick!: (value: {
      cancelled: boolean;
      assets: NativeAsset[];
    }) => void;
    mockNative.pickMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePick = resolve;
        })
    );

    const hook = renderHook(() => useImagePicker());
    const pending = hook.current().pickImage();
    hook.unmount();
    resolvePick({ cancelled: false, assets: [sampleAsset] });
    const result = await pending;
    expect(result?.uri).toBe(sampleAsset.uri);
    expect(hook.current().assets).toEqual([]);
  });

  it('useImageProcessor updates result, info, clearCache, and resets cleanly', async () => {
    const hook = renderHook(() => useImageProcessor());

    mockNative.processImage.mockResolvedValueOnce(sampleAsset);
    const out = await hook.current().processImage('/tmp/a.jpg', {
      maxWidth: 400,
    });
    expect(out.width).toBe(800);
    expect(hook.current().result?.uri).toBe(sampleAsset.uri);

    mockNative.inspectImage.mockResolvedValueOnce({
      format: 'jpeg',
      mimeType: 'image/jpeg',
      width: 800,
      height: 600,
      fileSize: 1024,
      orientation: 1,
      hasExif: false,
    });
    await hook.current().inspectImage('/tmp/a.jpg');
    expect(hook.current().info?.format).toBe('jpeg');

    mockNative.clearCache.mockResolvedValueOnce(3);
    expect(await hook.current().clearCache()).toBe(3);

    hook.current().reset();
    expect(hook.current().result).toBeNull();
    expect(hook.current().info).toBeNull();
    hook.unmount();
  });

  it('usePermission checks status on mount, updates on request, and exposes openSettings', async () => {
    mockNative.getPermissionStatus.mockResolvedValueOnce('undetermined');
    const hook = renderHook(() => usePermission('camera'));

    await flushPromises();
    expect(hook.current().status).toBe('undetermined');
    expect(hook.current().loading).toBe(false);

    mockNative.requestPermission.mockResolvedValueOnce('granted');
    expect(await hook.current().request()).toBe('granted');
    expect(hook.current().status).toBe('granted');

    mockNative.openSettings.mockResolvedValueOnce(undefined);
    await hook.current().openSettings();
    expect(mockNative.openSettings).toHaveBeenCalledTimes(1);

    mockNative.openSettings.mockRejectedValueOnce(
      new Error('[ACTIVITY_UNAVAILABLE] Cannot open settings')
    );
    await expect(hook.current().openSettings()).rejects.toMatchObject({
      code: 'ACTIVITY_UNAVAILABLE',
    });
    expect(hook.current().error?.code).toBe('ACTIVITY_UNAVAILABLE');
    hook.unmount();
  });

  it('usePermission handles mount check error gracefully without unhandled rejection', async () => {
    mockNative.getPermissionStatus.mockRejectedValueOnce(
      new Error('[LINKING_ERROR] Not linked')
    );
    const hook = renderHook(() => usePermission('photoLibrary'));

    await flushPromises();
    expect(hook.current().status).toBeNull();
    expect(hook.current().error?.code).toBe('LINKING_ERROR');
    expect(hook.current().loading).toBe(false);
    hook.unmount();
  });
});
