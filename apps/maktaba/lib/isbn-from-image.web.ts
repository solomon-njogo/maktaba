import { isbnFromBarcode, isbnFromText } from '@/lib/isbn';

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
};

type BarcodeDetectorCtor = {
  new (options?: { formats: string[] }): BarcodeDetectorLike;
};

type OcrWorker = {
  recognize: (image: string) => Promise<{ data: { text: string } }>;
};

let ocrWorker: Promise<OcrWorker> | null = null;

function barcodeDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as Window & { BarcodeDetector?: BarcodeDetectorCtor })
      .BarcodeDetector ?? null
  );
}

async function loadImage(uri: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = uri;
  await image.decode();
  return image;
}

async function isbnFromBarcodeImage(uri: string): Promise<string | null> {
  try {
    const Ctor = barcodeDetectorCtor();
    if (Ctor) {
      const image = await loadImage(uri);
      const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a'] });
      const codes = await detector.detect(image);
      for (const code of codes) {
        const isbn = isbnFromBarcode(code.rawValue);
        if (isbn) return isbn;
      }
    }
  } catch {
    // Fall through to OCR.
  }
  return null;
}

async function getOcrWorker() {
  if (!ocrWorker) {
    ocrWorker = import('tesseract.js').then((mod) => {
      const loaded = mod as unknown as {
        createWorker?: (lang: string) => Promise<OcrWorker>;
        default?: { createWorker: (lang: string) => Promise<OcrWorker> };
      };
      const createWorker =
        loaded.createWorker ?? loaded.default?.createWorker;
      if (!createWorker) {
        throw new Error('OCR unavailable');
      }
      return createWorker('eng');
    });
  }
  return ocrWorker;
}

async function isbnFromOcr(uri: string): Promise<string | null> {
  try {
    const worker = await getOcrWorker();
    const { data } = await worker.recognize(uri);
    return isbnFromText(data.text);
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
