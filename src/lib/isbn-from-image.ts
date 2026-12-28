import { isbnFromBarcode, isbnFromText } from "@/lib/isbn"

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>
}

type BarcodeDetectorCtor = {
  new (options?: { formats: string[] }): BarcodeDetectorLike
}

type OcrWorker = {
  recognize: (image: Blob) => Promise<{ data: { text: string } }>
}

let ocrWorker: Promise<OcrWorker> | null = null

function barcodeDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === "undefined") return null
  return (
    (window as Window & { BarcodeDetector?: BarcodeDetectorCtor })
      .BarcodeDetector ?? null
  )
}

async function fileToImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = "async"
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function isbnFromBarcodeImage(file: Blob): Promise<string | null> {
  try {
    const Ctor = barcodeDetectorCtor()
    if (Ctor) {
      const image = await fileToImage(file)
      const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a"] })
      const codes = await detector.detect(image)
      for (const code of codes) {
        const isbn = isbnFromBarcode(code.rawValue)
        if (isbn) return isbn
      }
    }
  } catch {
    // Try ZXing next.
  }

  const url = URL.createObjectURL(file)
  try {
    const { BrowserMultiFormatReader } = await import("@zxing/browser")
    const reader = new BrowserMultiFormatReader()
    const result = await reader.decodeFromImageUrl(url)
    return isbnFromBarcode(result.getText())
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function getOcrWorker() {
  if (!ocrWorker) {
    ocrWorker = import("tesseract.js").then((mod) => {
      const loaded = mod as unknown as {
        createWorker?: (lang: string) => Promise<OcrWorker>
        default?: { createWorker: (lang: string) => Promise<OcrWorker> }
      }
      const createWorker = loaded.createWorker ?? loaded.default?.createWorker
      if (!createWorker) {
        throw new Error("OCR unavailable")
      }
      return createWorker("eng")
    })
  }
  return ocrWorker
}

async function isbnFromOcr(file: Blob): Promise<string | null> {
  try {
    const worker = await getOcrWorker()
    const { data } = await worker.recognize(file)
    return isbnFromText(data.text)
  } catch {
    return null
  }
}

/** Read an ISBN from a photo of a barcode or a printed ISBN page. */
export async function isbnFromImageFile(file: Blob): Promise<string | null> {
  return (await isbnFromBarcodeImage(file)) ?? (await isbnFromOcr(file))
}

export async function captureVideoFrame(
  video: HTMLVideoElement
): Promise<Blob | null> {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null
  const width = video.videoWidth
  const height = video.videoHeight
  if (!width || !height) return null
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return null
  context.drawImage(video, 0, 0, width, height)
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92)
  })
}
