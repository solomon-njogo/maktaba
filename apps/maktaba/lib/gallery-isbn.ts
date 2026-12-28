import * as CameraModule from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import { isbnFromBarcode, isLookupReadyIsbn } from './isbn';

export type GalleryIsbnResult =
  | { status: 'found'; isbn: string; imageUri: string }
  | { status: 'not-found'; imageUri: string; reason: string }
  | { status: 'cancelled' }
  | { status: 'permission-denied' };

function extractIsbnFromText(text?: string | null): string | null {
  if (!text) return null;
  const matches = text.match(/(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]/g);
  if (!matches) return null;
  for (const candidate of matches) {
    const isbn = isbnFromBarcode(candidate);
    if (isbn && isLookupReadyIsbn(isbn)) return isbn;
  }
  return null;
}

/**
 * Picks an image from the device gallery and attempts to extract an ISBN barcode
 * using expo-camera's static image scanner when available, with a graceful fallback
 * if no barcode or OCR text is detected.
 */
export async function pickImageAndExtractIsbn(): Promise<GalleryIsbnResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { status: 'permission-denied' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.9,
  });

  if (picked.canceled || !picked.assets?.length) {
    return { status: 'cancelled' };
  }

  const asset = picked.assets[0];
  const imageUri = asset.uri;

  // 1. Try expo-camera's scanFromURLAsync if available on this platform/SDK
  const maybeScanner = CameraModule as unknown as {
    scanFromURLAsync?: (
      url: string,
      barcodeTypes?: string[]
    ) => Promise<Array<{ data?: string }>>;
  };

  if (typeof maybeScanner.scanFromURLAsync === 'function') {
    try {
      const results = await maybeScanner.scanFromURLAsync(imageUri, [
        'ean13',
        'ean8',
        'upc_a',
        'upc_e',
      ]);
      for (const item of results ?? []) {
        const isbn = isbnFromBarcode(item.data?.trim() ?? '');
        if (isbn) {
          return { status: 'found', isbn, imageUri };
        }
      }
    } catch {
      // Fall through to filename / manual fallback
    }
  }

  // 2. Fallback: check filename if it contains an ISBN
  const fromName = extractIsbnFromText(asset.fileName);
  if (fromName) {
    return { status: 'found', isbn: fromName, imageUri };
  }

  return {
    status: 'not-found',
    imageUri,
    reason:
      'No ISBN barcode was detected in that photo. You can type the ISBN or enter the book details manually.',
  };
}

export async function pickCoverImageFromGallery(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [2, 3],
    quality: 0.85,
  });

  if (picked.canceled || !picked.assets?.length) return null;
  return picked.assets[0].uri;
}
