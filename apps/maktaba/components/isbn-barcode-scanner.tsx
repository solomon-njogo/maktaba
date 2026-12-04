import { useEffect, useRef, useState } from 'react';
import {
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

import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
  PAPER,
} from '@/constants/MaktabaPalette';
import { isbnFromBarcode } from '@/lib/isbn';

type Props = {
  onScan: (isbn: string) => void;
  onClose: () => void;
  onInvalid?: () => void;
  /** Label for the secondary escape to manual entry / leave scanner. */
  closeLabel?: string;
};

export function IsbnBarcodeScanner({
  onScan,
  onClose,
  onInvalid,
  closeLabel = 'Type ISBN instead',
}: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const locked = useRef(false);
  const cameraHeight = Math.min(Math.max(windowHeight * 0.52, 280), 460);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  function handleBarcode(result: BarcodeScanningResult) {
    if (locked.current) return;
    const isbn = isbnFromBarcode(result.data?.trim() ?? '');
    if (!isbn) {
      onInvalid?.();
      return;
    }
    locked.current = true;
    onScan(isbn);
  }

  if (Platform.OS === 'web') {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          Camera scan is available on iOS and Android. Paste an ISBN instead.
        </Text>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeText}>{closeLabel}</Text>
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
          Camera access is needed to scan ISBNs.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          style={styles.closeBtn}>
          <Text style={styles.closeText}>Allow camera</Text>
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
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
        }}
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
      <View style={styles.overlay}>
        <Text style={styles.overlayText}>Hold steady over the barcode</Text>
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
    height: '28%',
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  viewfinder: {
    position: 'absolute',
    top: '22%',
    bottom: '28%',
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
  ghostBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  ghostBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  fallback: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    gap: 12,
    marginBottom: 8,
  },
  fallbackText: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 20,
  },
  closeBtn: {
    backgroundColor: ACCENT,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  secondary: {
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
  },
  closeText: {
    color: ON_ACCENT,
    fontWeight: '600',
    fontSize: 15,
  },
  secondaryText: {
    color: INK,
  },
});
