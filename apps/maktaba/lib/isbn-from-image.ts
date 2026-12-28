import { scanFromURLAsync } from 'expo-camera';

import { isbnFromBarcode, isbnFromText } from '@/lib/isbn';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

async function isbnFromBarcodeImage(uri: string): Promise<string | null> {
  try {
    const results = await scanFromURLAsync(uri, [...BARCODE_TYPES]);
    for (const result of results) {
      const isbn = isbnFromBarcode(result.data ?? '');
      if (isbn) return isbn;
    }
  } catch {
    // iOS still-image scanning is QR-only; OCR covers printed ISBNs.
  }
  return null;
}

async function isbnFromOcr(uri: string): Promise<string | null> {
  try {
    const { isSupported, recognizeText } = await import('expo-mlkit-ocr');
    if (!isSupported()) return null;
    const result = await recognizeText(uri);
    const fromPage = isbnFromText(result.text);
    if (fromPage) return fromPage;
    const lines = result.blocks.flatMap((block) => [
      block.text,
      ...block.lines.map((line) => line.text),
    ]);
    return isbnFromText(lines.join('\n'));
  } catch {
    return null;
  }
}

/** Read an ISBN from a photo of a barcode or a printed ISBN page. */
export async function isbnFromImageUri(uri: string): Promise<string | null> {
  return (await isbnFromBarcodeImage(uri)) ?? (await isbnFromOcr(uri));
}

export async function pickIsbnImageUri(): Promise<string | null> {
  const ImagePicker = await import('expo-image-picker');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets?.[0]?.uri) return null;
  return result.assets[0].uri;
}
