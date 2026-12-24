/**
 * Lectura de códigos EAN sobre cuadros de video. ZXing (JS) es el lector principal, así que
 * funciona también en Safari/iOS; si el navegador trae `BarcodeDetector`, se prueba antes.
 */

type NativeDetector = { detect(source: HTMLCanvasElement): Promise<{ rawValue: string }[]> };
type NativeDetectorCtor = {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
};

/** Recuadro guía, en fracciones del visor. La UI lo dibuja con los mismos números. */
export const SCAN_BOX = { width: 0.84, height: 0.42 };

/**
 * Parte del cuadro (en píxeles reales del video) que corresponde a `box` dentro de un visor de
 * `viewW × viewH` que muestra el video con `object-fit: cover`.
 */
export function cropFor(videoW: number, videoH: number, viewW: number, viewH: number, box: { width: number; height: number }) {
  const scale = Math.max(viewW / videoW, viewH / videoH); // píxeles de pantalla por píxel de video
  const width = Math.min(videoW, Math.round((viewW * box.width) / scale));
  const height = Math.min(videoH, Math.round((viewH * box.height) / scale));
  return { x: Math.round((videoW - width) / 2), y: Math.round((videoH - height) / 2), width, height };
}

export async function createEanDecoder(): Promise<(canvas: HTMLCanvasElement) => Promise<string | null>> {
  const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"),
    import("@zxing/library"),
  ]);
  const zxing = new BrowserMultiFormatOneDReader(
    new Map<number, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]],
      [DecodeHintType.TRY_HARDER, true],
    ]),
  );

  let native: NativeDetector | null = null;
  try {
    const Detector = (window as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
    if (Detector && (await Detector.getSupportedFormats()).includes("ean_13")) {
      native = new Detector({ formats: ["ean_13", "ean_8"] });
    }
  } catch {
    native = null;
  }

  return async (canvas) => {
    if (native) {
      try {
        const [hit] = await native.detect(canvas);
        if (hit) return hit.rawValue;
      } catch {
        native = null; // implementación rota: queda ZXing
      }
    }
    try {
      return zxing.decodeFromCanvas(canvas).getText();
    } catch {
      return null; // sin código en este cuadro
    }
  };
}
