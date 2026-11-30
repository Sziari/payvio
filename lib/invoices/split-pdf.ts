import { PDFDocument } from "pdf-lib";

export async function pdfPageCount(bytes: Uint8Array): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

/** A new PDF with only pages first..last (1-based, inclusive). Null if the range is bad or the PDF can't be read. */
export async function extractPages(bytes: Uint8Array, first: number, last: number): Promise<Uint8Array | null> {
  try {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const count = src.getPageCount();
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > count) return null;
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, Array.from({ length: last - first + 1 }, (_, i) => first - 1 + i));
    pages.forEach((p) => out.addPage(p));
    return await out.save();
  } catch {
    return null;
  }
}
