import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';

import { ACCENT, BORDER, CARD, INK, MUTED, PAPER } from '@/constants/MaktabaPalette';
import { isbnFromBarcode } from '@/lib/isbn';

type Props = {
  onScan: (isbn: string) => void;
  onClose: () => void;
  onInvalid?: () => void;
};

export function IsbnBarcodeScanner({ onScan, onClose, onInvalid }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const locked = useRef(false);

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
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>Checking camera permission…</Text>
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
          <Text style={[styles.closeText, styles.secondaryText]}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.cameraWrap}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
        }}
        onBarcodeScanned={handleBarcode}
      />
      <View style={styles.overlay}>
        <Text style={styles.overlayText}>Align the ISBN barcode</Text>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeText}>Cancel</Text>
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

const styles = StyleSheet.create({
  cameraWrap: {
    height: 320,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#000',
    marginBottom: 8,
  },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    gap: 10,
  },
  overlayText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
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
    color: CARD,
    fontWeight: '600',
    fontSize: 15,
  },
  secondaryText: {
    color: INK,
  },
});
