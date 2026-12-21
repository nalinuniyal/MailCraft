// Self-host Monaco (no CDN): copies the AMD build into public/monaco/vs.
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
const src = path.join(process.cwd(), "node_modules", "monaco-editor", "min", "vs");
const dest = path.join(process.cwd(), "public", "monaco", "vs");
if (existsSync(dest)) rmSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`monaco copied to ${path.relative(process.cwd(), dest)}`);

// Self-host the PDF.js worker too (design import reads PDFs in the browser).
const pdfWorker = path.join(process.cwd(), "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
if (existsSync(pdfWorker)) {
  const pdfDest = path.join(process.cwd(), "public", "pdfjs");
  if (existsSync(pdfDest)) rmSync(pdfDest, { recursive: true });
  cpSync(pdfWorker, path.join(pdfDest, "pdf.worker.min.mjs"));
  console.log("pdf.js worker copied to public/pdfjs");
}
