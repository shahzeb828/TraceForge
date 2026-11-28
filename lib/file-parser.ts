// TRACEFORGE ENGINE: DOCUMENT INPUT
// Client-side PDF.js and Mammoth extraction for PDF, DOCX, TXT, and Markdown.
/* PDF text can contain a NUL byte; stripping it is intentional. */
/* eslint-disable no-control-regex */
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function fileExtension(name: string) {
  return name.toLowerCase().split(".").pop() ?? "";
}

async function extractPdf(file: File) {
  const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await task.promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let current = "";
    let lastY: number | null = null;

    content.items.forEach((item: { str?: string; transform?: number[] }) => {
      if (!item.str || !item.transform) return;
      const y = item.transform[5] ?? 0;
      if (lastY !== null && Math.abs(y - lastY) > 3 && current.trim()) {
        lines.push(current.trim());
        current = "";
      }
      current += `${item.str} `;
      lastY = y;
    });

    if (current.trim()) lines.push(current.trim());
    pages.push(lines.join("\n"));
  }

  return pages.join("\n\n");
}

async function extractDocx(file: File) {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
}

export async function extractTextFromFile(file: File) {
  if (file.size > MAX_FILE_SIZE) throw new Error("Choose a document smaller than 10 MB.");
  const extension = fileExtension(file.name);
  if (!extension || !["pdf", "docx", "txt", "md"].includes(extension)) {
    throw new Error("Use a PDF, DOCX, TXT, or Markdown document.");
  }

  let text = "";
  if (extension === "pdf") text = await extractPdf(file);
  else if (extension === "docx") text = await extractDocx(file);
  else text = await file.text();

  text = text.replace(/\u0000/g, "").trim();
  if (text.length < 30) throw new Error("The document did not contain enough extractable text to analyze.");
  return text;
}
