import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { BoardBackground } from '@shared/types';
import { t } from '../i18n';

/** The PDF reader is large and most lessons never open a PDF: it is fetched on first use. */
export async function loadPdfjs() {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  return pdfjsLib;
}

export interface ImportedSlidePayload {
  title: string;
  background: BoardBackground;
  imageDataUrl: string;
  width: number;
  height: number;
  extractedText?: string;
}

export async function inspectPdfFile(file: File): Promise<{ numPages: number; title: string }> {
  const buf = await file.arrayBuffer();
  const pdf = await (await loadPdfjs()).getDocument({ data: buf }).promise;
  return {
    numPages: pdf.numPages,
    title: file.name.replace(/\.[^.]+$/, '') || 'PDF',
  };
}

export async function importImageFile(file: File): Promise<ImportedSlidePayload> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t('Failed to read image file.')));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(t('Invalid image file.')));
    el.src = rawUrl;
  });

  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const cleanName = file.name.replace(/\.[^.]+$/, '') || t('Image Slide');
  return {
    title: cleanName.slice(0, 28),
    background: 'white',
    imageDataUrl: cv.toDataURL('image/jpeg', 0.85),
    width: w,
    height: h,
  };
}

export async function importPdfFile(
  file: File,
  maxPages = 10,
  selectedPages?: number[]
): Promise<ImportedSlidePayload[]> {
  const buf = await file.arrayBuffer();
  const pdf = await (await loadPdfjs()).getDocument({ data: buf }).promise;
  const cleanName = file.name.replace(/\.[^.]+$/, '') || 'PDF';
  const targetPages =
    selectedPages && selectedPages.length > 0
      ? Array.from(new Set(selectedPages))
          .filter((n) => n >= 1 && n <= pdf.numPages)
          .sort((a, b) => a - b)
      : Array.from({ length: Math.min(maxPages, pdf.numPages) }, (_, i) => i + 1);

  const slides: ImportedSlidePayload[] = [];

  for (const pageNum of targetPages) {
    const page = await pdf.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const targetScale = Math.min(1440 / baseVp.width, 840 / baseVp.height, 2.0);
    const viewport = page.getViewport({ scale: Math.max(0.5, targetScale) });

    const cv = document.createElement('canvas');
    cv.width = Math.round(viewport.width);
    cv.height = Math.round(viewport.height);
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);

    await page.render({ canvas: cv, canvasContext: ctx, viewport }).promise;

    let extractedText = '';
    try {
      const content = await page.getTextContent();
      extractedText = content.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      extractedText = '';
    }

    slides.push({
      title: targetPages.length > 1 || pdf.numPages > 1 ? `${cleanName.slice(0, 18)} ${t('p. {n}', { n: String(pageNum) })}` : cleanName.slice(0, 24),
      background: 'white',
      imageDataUrl: cv.toDataURL('image/jpeg', 0.82),
      width: cv.width,
      height: cv.height,
      extractedText,
    });
  }

  return slides;
}

export async function extractPdfTextPages(
  file: File,
  selectedPages?: number[]
): Promise<{ title: string; numPages: number; pageTexts: Array<{ pageNum: number; text: string }> }> {
  const buf = await file.arrayBuffer();
  const pdf = await (await loadPdfjs()).getDocument({ data: buf }).promise;
  const cleanName = file.name.replace(/\.[^.]+$/, '') || 'PDF';
  const targetPages =
    selectedPages && selectedPages.length > 0
      ? Array.from(new Set(selectedPages))
          .filter((n) => n >= 1 && n <= pdf.numPages)
          .sort((a, b) => a - b)
      : Array.from({ length: Math.min(12, pdf.numPages) }, (_, i) => i + 1);

  const pageTexts: Array<{ pageNum: number; text: string }> = [];
  for (const pageNum of targetPages) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const text = content.items
      .map((it) => ('str' in it ? it.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      pageTexts.push({ pageNum, text });
    }
  }

  return { title: cleanName, numPages: pdf.numPages, pageTexts };
}
