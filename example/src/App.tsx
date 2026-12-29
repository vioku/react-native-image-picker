import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { ImageAsset, MediaAsset } from '@vioku/react-native-image-picker';
import {
  useImagePicker,
  useImageProcessor,
  usePermission,
} from '@vioku/react-native-image-picker/react';

type MaxWidthPreset = undefined | 1280 | 720;
type QualityPreset = undefined | 0.85 | 0.6;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ActionButton({
  label,
  onPress,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === 'secondary' && styles.buttonTextSecondary,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function App() {
  const picker = useImagePicker();
  const processor = useImageProcessor();
  const cameraPerm = usePermission('camera');
  const photoPerm = usePermission('photoLibrary');

  const [stripExif, setStripExif] = useState(true);
  const [extra, setExtra] = useState(true);
  const [includeHashes, setIncludeHashes] = useState(true);
  const [saveToPhotos, setSaveToPhotos] = useState(false);
  const [maxWidth, setMaxWidth] = useState<MaxWidthPreset>(1280);
  const [quality, setQuality] = useState<QualityPreset>(0.85);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  const imageOptions = {
    maxWidth,
    quality,
    stripExif,
    extra,
    thumbHash: includeHashes,
    sha256: includeHashes,
  };

  const firstImage: ImageAsset | undefined = picker.assets.find(
    (item): item is ImageAsset => item.kind === 'image'
  );

  const activeError =
    picker.error ?? processor.error ?? cameraPerm.error ?? photoPerm.error;

  const handleAction = async (fn: () => Promise<unknown>) => {
    setCacheNotice(null);
    try {
      await fn();
    } catch {
      // Errors are already captured in hook state and shown in the banner.
    }
  };

  const handleClearCache = async () => {
    try {
      const removed = await processor.clearCache();
      setCacheNotice(`Cleared ${removed} cached file(s).`);
    } catch {
      // Handled by processor.error
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Image Picker</Text>
          <Text style={styles.subtitle}>
            @vioku/react-native-image-picker · Nitro ({Platform.OS})
          </Text>
        </View>

        {activeError && (
          <View style={styles.errorCard}>
            <Text style={styles.errorCode}>{activeError.code}</Text>
            <Text style={styles.errorMessage}>{activeError.message}</Text>
          </View>
        )}

        {cacheNotice && (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>{cacheNotice}</Text>
          </View>
        )}

        {/* Options */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Image Options</Text>

          <View style={styles.optionRow}>
            <Text style={styles.optionLabel}>Strip EXIF / GPS</Text>
            <Switch value={stripExif} onValueChange={setStripExif} />
          </View>
          <View style={styles.optionRow}>
            <Text style={styles.optionLabel}>
              Extra Metadata (timestamp/id)
            </Text>
            <Switch value={extra} onValueChange={setExtra} />
          </View>
          <View style={styles.optionRow}>
            <Text style={styles.optionLabel}>ThumbHash + SHA-256</Text>
            <Switch value={includeHashes} onValueChange={setIncludeHashes} />
          </View>
          <View style={styles.optionRow}>
            <Text style={styles.optionLabel}>Save Camera to Photos</Text>
            <Switch value={saveToPhotos} onValueChange={setSaveToPhotos} />
          </View>

          <Text style={styles.chipGroupLabel}>Max Width</Text>
          <View style={styles.chipRow}>
            {([undefined, 1280, 720] as const).map((preset) => {
              const selected = maxWidth === preset;
              return (
                <Pressable
                  key={String(preset)}
                  onPress={() => setMaxWidth(preset)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {preset ? `${preset}px` : 'Original'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.chipGroupLabel}>Quality</Text>
          <View style={styles.chipRow}>
            {([undefined, 0.85, 0.6] as const).map((preset) => {
              const selected = quality === preset;
              return (
                <Pressable
                  key={String(preset)}
                  onPress={() => setQuality(preset)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {preset !== undefined
                      ? `${Math.round(preset * 100)}%`
                      : 'Preserve'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Gallery & Camera */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Gallery & Camera</Text>
            {picker.loading && (
              <ActivityIndicator size="small" color="#111827" />
            )}
          </View>

          <View style={styles.buttonGrid}>
            <ActionButton
              label="Pick Image"
              disabled={picker.loading}
              onPress={() => handleAction(() => picker.pickImage(imageOptions))}
            />
            <ActionButton
              label="Pick Images (5)"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.pickImages({ ...imageOptions, limit: 5 })
                )
              }
            />
            <ActionButton
              label="Take Photo"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.takePhoto({
                    ...imageOptions,
                    camera: 'back',
                    saveToPhotos,
                  })
                )
              }
            />
            <ActionButton
              label="Selfie (Front)"
              variant="secondary"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.takePhoto({
                    ...imageOptions,
                    camera: 'front',
                    saveToPhotos,
                  })
                )
              }
            />
            <ActionButton
              label="Pick Video"
              variant="secondary"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.pickVideo({ extra, formatAsMp4: true })
                )
              }
            />
            <ActionButton
              label="Record Video (15s)"
              variant="secondary"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.recordVideo({
                    maxDuration: 15,
                    videoQuality: 'high',
                    saveToPhotos,
                    formatAsMp4: true,
                    extra,
                  })
                )
              }
            />
            <ActionButton
              label="Pick Mixed Media"
              variant="secondary"
              disabled={picker.loading}
              onPress={() =>
                handleAction(() =>
                  picker.pickMedia({
                    ...imageOptions,
                    limit: 5,
                    formatAsMp4: true,
                  })
                )
              }
            />
            <ActionButton
              label="Reset"
              variant="danger"
              disabled={picker.loading}
              onPress={() => {
                picker.reset();
                processor.reset();
                setCacheNotice(null);
              }}
            />
          </View>
        </View>

        {/* Standalone Image Processor & Cache */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Processor & Cache</Text>
            {processor.loading && (
              <ActivityIndicator size="small" color="#111827" />
            )}
          </View>

          <View style={styles.buttonGrid}>
            <ActionButton
              label="Inspect First Image"
              variant="secondary"
              disabled={!firstImage || processor.loading}
              onPress={() =>
                firstImage &&
                handleAction(() => processor.inspectImage(firstImage.uri))
              }
            />
            <ActionButton
              label="Compress 800px / 70%"
              disabled={!firstImage || processor.loading}
              onPress={() =>
                firstImage &&
                handleAction(() =>
                  processor.processImage(firstImage.uri, {
                    maxWidth: 800,
                    quality: 0.7,
                    stripExif: true,
                    thumbHash: true,
                    sha256: true,
                  })
                )
              }
            />
            <ActionButton
              label="Clear Cache"
              variant="danger"
              disabled={processor.loading}
              onPress={handleClearCache}
            />
          </View>

          {processor.info && (
            <View style={styles.metaBox}>
              <Text style={styles.metaTitle}>Inspect Result</Text>
              <Text style={styles.metaLine}>
                Format: {processor.info.format.toUpperCase()} (
                {processor.info.mimeType})
              </Text>
              <Text style={styles.metaLine}>
                Dimensions: {processor.info.width} × {processor.info.height} ·
                Orientation: {processor.info.orientation}
              </Text>
              <Text style={styles.metaLine}>
                Size: {formatBytes(processor.info.fileSize)} · EXIF:{' '}
                {processor.info.hasExif ? 'Present' : 'None'}
              </Text>
              {processor.info.timestamp && (
                <Text style={styles.metaLine}>
                  EXIF Timestamp: {processor.info.timestamp}
                </Text>
              )}
            </View>
          )}

          {processor.result && firstImage && (
            <View style={styles.metaBox}>
              <Text style={styles.metaTitle}>Processed Output Comparison</Text>
              <Text style={styles.metaLine}>
                Size: {formatBytes(firstImage.fileSize)} →{' '}
                {formatBytes(processor.result.fileSize)} (
                {Math.round(
                  ((firstImage.fileSize - processor.result.fileSize) /
                    Math.max(1, firstImage.fileSize)) *
                    100
                )}
                % saved)
              </Text>
              <Text style={styles.metaLine}>
                Dimensions: {processor.result.width} × {processor.result.height}{' '}
                ({processor.result.mimeType})
              </Text>
              {processor.result.thumbHash && (
                <Text style={styles.metaLine} numberOfLines={1}>
                  ThumbHash: {processor.result.thumbHash}
                </Text>
              )}
              {processor.result.sha256 && (
                <Text style={styles.metaLine} numberOfLines={1}>
                  SHA-256: {processor.result.sha256.slice(0, 24)}…
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Permissions */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Permissions</Text>

          <View style={styles.permRow}>
            <View>
              <Text style={styles.permName}>Camera</Text>
              <Text style={styles.permStatus}>
                Status: {cameraPerm.status ?? 'checking…'}
              </Text>
            </View>
            <View style={styles.permActions}>
              <ActionButton
                label="Request"
                variant="secondary"
                onPress={() => handleAction(() => cameraPerm.request())}
              />
            </View>
          </View>

          <View style={styles.permRow}>
            <View>
              <Text style={styles.permName}>Photo Library</Text>
              <Text style={styles.permStatus}>
                Status: {photoPerm.status ?? 'checking…'}
              </Text>
            </View>
            <View style={styles.permActions}>
              <ActionButton
                label="Request"
                variant="secondary"
                onPress={() => handleAction(() => photoPerm.request())}
              />
            </View>
          </View>

          <ActionButton
            label="Open App Settings"
            variant="secondary"
            onPress={() => handleAction(() => cameraPerm.openSettings())}
          />
        </View>

        {/* Selected Assets */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Selected Assets ({picker.assets.length})
          </Text>

          {picker.assets.length === 0 ? (
            <Text style={styles.emptyText}>
              Pick an image, video, or capture from camera to inspect metadata.
            </Text>
          ) : (
            picker.assets.map((asset: MediaAsset, index: number) => (
              <View key={`${asset.uri}-${index}`} style={styles.assetCard}>
                {asset.kind === 'image' && (
                  <Image
                    source={{ uri: asset.uri }}
                    style={styles.previewImage}
                    resizeMode="cover"
                  />
                )}
                <View style={styles.assetInfo}>
                  <View style={styles.assetHeaderRow}>
                    <Text style={styles.assetBadge}>
                      {asset.kind.toUpperCase()}
                    </Text>
                    <Text style={styles.assetFileName} numberOfLines={1}>
                      {asset.fileName}
                    </Text>
                  </View>
                  <Text style={styles.metaLine}>
                    {asset.width} × {asset.height} ·{' '}
                    {formatBytes(asset.fileSize)} · {asset.mimeType}
                  </Text>
                  {asset.kind === 'video' && (
                    <Text style={styles.metaLine}>
                      Duration: {asset.duration.toFixed(1)}s
                      {asset.bitrate
                        ? ` · ${Math.round(asset.bitrate / 1000)} kbps`
                        : ''}
                    </Text>
                  )}
                  {asset.kind === 'image' && asset.thumbHash && (
                    <Text style={styles.metaLine} numberOfLines={1}>
                      ThumbHash: {asset.thumbHash}
                    </Text>
                  )}
                  {asset.kind === 'image' && asset.sha256 && (
                    <Text style={styles.metaLine} numberOfLines={1}>
                      SHA-256: {asset.sha256.slice(0, 24)}…
                    </Text>
                  )}
                  {asset.timestamp && (
                    <Text style={styles.metaLine}>
                      Timestamp: {asset.timestamp}
                    </Text>
                  )}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 52,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  header: {
    marginBottom: 4,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5E7EB',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionLabel: {
    fontSize: 14,
    color: '#374151',
  },
  chipGroupLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  chipSelected: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    backgroundColor: '#111827',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  buttonSecondary: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  buttonDanger: {
    backgroundColor: '#DC2626',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonPressed: {
    opacity: 0.78,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  buttonTextSecondary: {
    color: '#111827',
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorCode: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  errorMessage: {
    fontSize: 13,
    color: '#B91C1C',
    marginTop: 2,
  },
  noticeCard: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  noticeText: {
    fontSize: 13,
    color: '#065F46',
    fontWeight: '500',
  },
  metaBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5E7EB',
  },
  metaTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  metaLine: {
    fontSize: 12,
    color: '#4B5563',
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  permName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  permStatus: {
    fontSize: 12,
    color: '#6B7280',
  },
  permActions: {
    flexDirection: 'row',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#6B7280',
  },
  assetCard: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  previewImage: {
    width: '100%',
    height: 190,
    backgroundColor: '#E5E7EB',
  },
  assetInfo: {
    padding: 12,
    gap: 4,
  },
  assetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assetBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#111827',
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  assetFileName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
});
