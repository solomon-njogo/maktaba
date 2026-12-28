import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import { SymbolView } from 'expo-symbols';

import { theme } from '@/constants/design-system';
import { isbnFromBarcode } from '@/lib/isbn';
import { isbnFromImageUri, pickIsbnImageUri } from '@/lib/isbn-from-image';

const { color, type, space, presets } = theme;

type Props = {
  onScan: (isbn: string) => void;
  onClose: () => void;
  onInvalid?: () => void;
  onNoIsbn?: () => void;
  /** Label for the secondary escape to manual entry / leave scanner. */
  closeLabel?: string;
};

export function IsbnBarcodeScanner({
  onScan,
  onClose,
  onInvalid,
  onNoIsbn,
  closeLabel = 'Type ISBN instead',
}: Props) {
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const locked = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('Reading ISBN…');
  const cameraHeight = Math.min(Math.max(windowHeight * 0.52, 280), 460);
  const compactActions = windowWidth < 380;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  function unlockSoon() {
    setTimeout(() => {
      locked.current = false;
    }, 1400);
  }

  function acceptIsbn(isbn: string) {
    locked.current = true;
    onScan(isbn);
    unlockSoon();
  }

  async function readIsbnFromUri(uri: string, emptyMessage: 'barcode' | 'page') {
    if (locked.current || busy) return;
    locked.current = true;
    setBusy(true);
    setBusyLabel('Reading ISBN…');
    try {
      const isbn = await isbnFromImageUri(uri);
      if (!isbn) {
        if (emptyMessage === 'page') onNoIsbn?.();
        else onInvalid?.();
        locked.current = false;
        return;
      }
      onScan(isbn);
      unlockSoon();
    } catch {
      onNoIsbn?.();
      locked.current = false;
    } finally {
      setBusy(false);
    }
  }

  function handleBarcode(result: BarcodeScanningResult) {
    if (locked.current || busy) return;
    const isbn = isbnFromBarcode(result.data?.trim() ?? '');
    if (!isbn) {
      onInvalid?.();
      return;
    }
    acceptIsbn(isbn);
  }

  async function handleGallery() {
    if (busy) return;
    const uri = await pickIsbnImageUri();
    if (!uri) return;
    await readIsbnFromUri(uri, 'page');
  }

  async function handleReadPage() {
    if (busy || !cameraRef.current || !cameraReady) return;
    setBusy(true);
    setBusyLabel('Reading page…');
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        shutterSound: false,
      });
      if (!photo?.uri) {
        onNoIsbn?.();
        setBusy(false);
        return;
      }
      setBusy(false);
      await readIsbnFromUri(photo.uri, 'page');
    } catch {
      onNoIsbn?.();
      setBusy(false);
    }
  }

  const galleryButton = (
    <Pressable
      onPress={() => void handleGallery()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Choose ISBN photo from gallery"
      style={styles.ghostBtn}>
      <Text style={styles.ghostBtnText}>
        {compactActions ? 'Gallery' : 'From gallery'}
      </Text>
    </Pressable>
  );

  if (Platform.OS === 'web') {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          Choose a photo of the barcode or the ISBN page. Live camera scan is
          available on iOS and Android.
        </Text>
        {busy ? (
          <View style={styles.busyRow}>
            <ActivityIndicator color={color.accent} />
            <Text style={styles.fallbackText}>{busyLabel}</Text>
          </View>
        ) : (
          <Pressable
            onPress={() => void handleGallery()}
            style={styles.closeBtn}>
            <Text style={styles.closeText}>Choose photo</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, styles.secondary]}>
          <Text style={[styles.closeText, styles.secondaryText]}>
            {closeLabel}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!permission) {
    return (
      <View style={[styles.fallback, { minHeight: cameraHeight * 0.5 }]}>
        <Text style={styles.fallbackText}>Starting camera…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          Camera access is needed to scan barcodes and ISBN pages. You can still
          choose a photo from the gallery.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          style={styles.closeBtn}>
          <Text style={styles.closeText}>Allow camera</Text>
        </Pressable>
        <Pressable
          onPress={() => void handleGallery()}
          disabled={busy}
          style={[styles.closeBtn, styles.secondary]}>
          <Text style={[styles.closeText, styles.secondaryText]}>
            {busy ? busyLabel : 'Choose photo'}
          </Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, styles.secondary]}>
          <Text style={[styles.closeText, styles.secondaryText]}>
            {closeLabel}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.cameraWrap, { height: cameraHeight }]}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
        }}
        onCameraReady={() => setCameraReady(true)}
        onBarcodeScanned={handleBarcode}
      />
      <View style={styles.dimTop} pointerEvents="none" />
      <View style={styles.dimBottom} pointerEvents="none" />
      <View style={styles.viewfinder} pointerEvents="none">
        <View style={[styles.corner, styles.cornerTL]} />
        <View style={[styles.corner, styles.cornerTR]} />
        <View style={[styles.corner, styles.cornerBL]} />
        <View style={[styles.corner, styles.cornerBR]} />
      </View>
      {busy ? (
        <View style={styles.busyOverlay}>
          <ActivityIndicator color="#fff" />
          <Text style={styles.overlayText}>{busyLabel}</Text>
        </View>
      ) : null}
      <View style={styles.overlay}>
        <Text style={styles.overlayText}>
          Hold steady over the barcode, or photograph the ISBN page
        </Text>
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => void handleReadPage()}
            disabled={busy || !cameraReady}
            accessibilityRole="button"
            accessibilityLabel="Read ISBN from page"
            style={styles.ghostBtn}>
            <SymbolView
              name={{
                ios: 'text.viewfinder',
                android: 'document_scanner',
                web: 'document_scanner',
              }}
              tintColor="#fff"
              size={16}
            />
            <Text style={styles.ghostBtnText}>Read page</Text>
          </Pressable>
          {galleryButton}
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          style={styles.ghostBtn}>
          <Text style={styles.ghostBtnText}>{closeLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function useCameraAvailable() {
  const [available, setAvailable] = useState(Platform.OS !== 'web');
  useEffect(() => {
    setAvailable(Platform.OS !== 'web');
  }, []);
  return available;
}

const CORNER = 22;
const CORNER_WIDTH = 3;

const styles = StyleSheet.create({
  cameraWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginBottom: 4,
  },
  dimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  dimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '42%',
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  viewfinder: {
    position: 'absolute',
    top: '22%',
    bottom: '42%',
    left: '10%',
    right: '10%',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: '#fff',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderTopLeftRadius: 4,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderTopRightRadius: 4,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderBottomLeftRadius: 4,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderBottomRightRadius: 4,
  },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 10,
    alignItems: 'center',
  },
  overlayText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  ghostBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  ghostBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  fallback: {
    ...presets.surface.card,
    padding: space.lg,
    gap: space.md,
    marginBottom: space.sm,
  },
  fallbackText: {
    ...type.footnote,
    lineHeight: 20,
  },
  closeBtn: {
    ...presets.control.base,
    ...presets.control.primary,
    paddingVertical: 10,
    paddingHorizontal: space.row,
    borderRadius: 10,
    minHeight: undefined,
  },
  secondary: {
    ...presets.control.secondary,
    backgroundColor: color.paper,
  },
  closeText: {
    ...presets.control.primaryText,
  },
  secondaryText: {
    ...presets.control.secondaryText,
  },
});
