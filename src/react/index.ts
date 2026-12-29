import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ImagePickerError,
  isImagePickerError,
  normalizeNativeError,
  type ImagePickerErrorCode,
} from '../errors';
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
import { clearCache, inspectImage, processImage } from '../processor';
import type {
  ImageAsset,
  ImageInfo,
  ImageProcessOptions,
  MediaAsset,
  PermissionStatus,
  PermissionType,
  PickImageOptions,
  PickImagesOptions,
  PickMediaOptions,
  PickVideoOptions,
  PickVideosOptions,
  ProcessedImage,
  RecordVideoOptions,
  TakePhotoOptions,
  VideoAsset,
} from '../types';

export { ImagePickerError, isImagePickerError, type ImagePickerErrorCode };

function useAsyncRunner(initialLoading: boolean = false) {
  const mountedRef = useRef(true);
  const pendingCountRef = useRef(0);
  const [loading, setLoading] = useState(initialLoading);
  const [error, setError] = useState<ImagePickerError | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const run = useCallback(
    async <T>(
      task: () => Promise<T>,
      onSuccess?: (value: T) => void
    ): Promise<T> => {
      pendingCountRef.current += 1;
      setLoading(true);
      setError(null);
      try {
        const value = await task();
        if (mountedRef.current) {
          onSuccess?.(value);
        }
        return value;
      } catch (err) {
        const normalized = normalizeNativeError(err);
        if (mountedRef.current) {
          setError(normalized);
        }
        throw normalized;
      } finally {
        pendingCountRef.current -= 1;
        if (mountedRef.current && pendingCountRef.current === 0) {
          setLoading(false);
        }
      }
    },
    []
  );

  return { loading, error, clearError, run };
}

export interface UseImagePickerResult {
  /** Most recently selected/captured assets (preserved if a subsequent pick is cancelled). */
  assets: MediaAsset[];
  /** True while a picker or camera session is active. */
  loading: boolean;
  /** Last typed error from a picker/camera call, or `null`. */
  error: ImagePickerError | null;
  /** Clears `assets` and `error` state. */
  reset: () => void;
  pickImage: (options?: PickImageOptions) => Promise<ImageAsset | null>;
  pickImages: (options?: PickImagesOptions) => Promise<ImageAsset[]>;
  pickVideo: (options?: PickVideoOptions) => Promise<VideoAsset | null>;
  pickVideos: (options?: PickVideosOptions) => Promise<VideoAsset[]>;
  pickMedia: (options?: PickMediaOptions) => Promise<MediaAsset[]>;
  takePhoto: (options?: TakePhotoOptions) => Promise<ImageAsset | null>;
  recordVideo: (options?: RecordVideoOptions) => Promise<VideoAsset | null>;
}

/**
 * Stateful React hook wrapping gallery & camera actions with unmount-safe loading/error tracking.
 */
export function useImagePicker(): UseImagePickerResult {
  const { loading, error, clearError, run } = useAsyncRunner(false);
  const [assets, setAssets] = useState<MediaAsset[]>([]);

  const reset = useCallback(() => {
    setAssets([]);
    clearError();
  }, [clearError]);

  const applySingle = useCallback((value: MediaAsset | null) => {
    if (value) {
      setAssets([value]);
    }
  }, []);

  const applyMultiple = useCallback((values: MediaAsset[]) => {
    if (values.length > 0) {
      setAssets(values);
    }
  }, []);

  const handlePickImage = useCallback(
    (options?: PickImageOptions) => run(() => pickImage(options), applySingle),
    [run, applySingle]
  );

  const handlePickImages = useCallback(
    (options?: PickImagesOptions) =>
      run(() => pickImages(options), applyMultiple),
    [run, applyMultiple]
  );

  const handlePickVideo = useCallback(
    (options?: PickVideoOptions) => run(() => pickVideo(options), applySingle),
    [run, applySingle]
  );

  const handlePickVideos = useCallback(
    (options?: PickVideosOptions) =>
      run(() => pickVideos(options), applyMultiple),
    [run, applyMultiple]
  );

  const handlePickMedia = useCallback(
    (options?: PickMediaOptions) =>
      run(() => pickMedia(options), applyMultiple),
    [run, applyMultiple]
  );

  const handleTakePhoto = useCallback(
    (options?: TakePhotoOptions) => run(() => takePhoto(options), applySingle),
    [run, applySingle]
  );

  const handleRecordVideo = useCallback(
    (options?: RecordVideoOptions) =>
      run(() => recordVideo(options), applySingle),
    [run, applySingle]
  );

  return {
    assets,
    loading,
    error,
    reset,
    pickImage: handlePickImage,
    pickImages: handlePickImages,
    pickVideo: handlePickVideo,
    pickVideos: handlePickVideos,
    pickMedia: handlePickMedia,
    takePhoto: handleTakePhoto,
    recordVideo: handleRecordVideo,
  };
}

export interface UseImageProcessorResult {
  /** Last processed image result, or `null`. */
  result: ProcessedImage | null;
  /** Last inspected image metadata, or `null`. */
  info: ImageInfo | null;
  /** True while processing, inspecting, or clearing cache. */
  loading: boolean;
  /** Last typed error, or `null`. */
  error: ImagePickerError | null;
  /** Clears `result`, `info`, and `error` state. */
  reset: () => void;
  processImage: (
    sourcePath: string,
    options?: ImageProcessOptions
  ) => Promise<ProcessedImage>;
  inspectImage: (sourcePath: string) => Promise<ImageInfo>;
  clearCache: () => Promise<number>;
}

/**
 * Stateful React hook for standalone image processing, inspection, and cache cleanup.
 */
export function useImageProcessor(): UseImageProcessorResult {
  const { loading, error, clearError, run } = useAsyncRunner(false);
  const [result, setResult] = useState<ProcessedImage | null>(null);
  const [info, setInfo] = useState<ImageInfo | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setInfo(null);
    clearError();
  }, [clearError]);

  const handleProcess = useCallback(
    (sourcePath: string, options?: ImageProcessOptions) =>
      run(() => processImage(sourcePath, options), setResult),
    [run]
  );

  const handleInspect = useCallback(
    (sourcePath: string) => run(() => inspectImage(sourcePath), setInfo),
    [run]
  );

  const handleClearCache = useCallback(() => run(() => clearCache()), [run]);

  return {
    result,
    info,
    loading,
    error,
    reset,
    processImage: handleProcess,
    inspectImage: handleInspect,
    clearCache: handleClearCache,
  };
}

export interface UsePermissionResult {
  /** Current OS permission status, or `null` while initial check is pending. */
  status: PermissionStatus | null;
  /** True while querying or requesting permission. */
  loading: boolean;
  /** Last typed error, or `null`. */
  error: ImagePickerError | null;
  /** Re-queries permission status without showing a system prompt. */
  check: () => Promise<PermissionStatus>;
  /** Requests the OS permission and updates `status`. */
  request: () => Promise<PermissionStatus>;
  /** Opens system app settings. */
  openSettings: () => Promise<void>;
}

/**
 * Tracks and requests an OS media permission (`camera`, `microphone`, or `photoLibrary`).
 */
export function usePermission(permission: PermissionType): UsePermissionResult {
  const { loading, error, run } = useAsyncRunner(true);
  const [status, setStatus] = useState<PermissionStatus | null>(null);
  const permissionRef = useRef(permission);
  permissionRef.current = permission;

  const check = useCallback(
    () =>
      run(
        () => getPermissionStatus(permission),
        (next) => {
          if (permissionRef.current === permission) {
            setStatus(next);
          }
        }
      ),
    [permission, run]
  );

  const request = useCallback(
    () =>
      run(
        () => requestPermission(permission),
        (next) => {
          if (permissionRef.current === permission) {
            setStatus(next);
          }
        }
      ),
    [permission, run]
  );

  const handleOpenSettings = useCallback(
    () => run(() => openSettings()),
    [run]
  );

  useEffect(() => {
    check().catch(() => {});
  }, [check]);

  return {
    status,
    loading,
    error,
    check,
    request,
    openSettings: handleOpenSettings,
  };
}
