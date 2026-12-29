import { docxToText } from './docx';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_FILES = '.pdf,.docx,.txt,.md,.json';

async function pdfToText(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  const document = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  try {
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(document.numPages, 15); n++) {
      const { items } = await (await document.getPage(n)).getTextContent();
      pages.push(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join(''));
    }
    return pages
      .join('\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
  } finally {
    void document.destroy();
  }
}

export type FileContent = { kind: 'json'; resume: Record<string, unknown> } | { kind: 'text'; text: string };

/** Turn the chosen file into text in the browser, so the file itself is never uploaded. */
export async function readResumeFile(file: File): Promise<FileContent> {
  if (file.size > MAX_FILE_BYTES) throw new Error('Choose a file smaller than 10 MB.');
  const extension = file.name.toLowerCase().split('.').pop();

  if (extension === 'json') {
    try {
      const resume: unknown = JSON.parse(await file.text());
      if (resume && typeof resume === 'object' && !Array.isArray(resume)) {
        return { kind: 'json', resume: resume as Record<string, unknown> };
      }
    } catch {
      // Reported below.
    }
    throw new Error('This file is not in JSON Resume format.');
  }

  let text: string;
  if (extension === 'pdf') {
    text = await pdfToText(await file.arrayBuffer()).catch(() => {
      throw new Error('We could not open this PDF. If it has a password, remove it first.');
    });
    if (text.length < 100) throw new Error('This PDF contains pictures of text, which we cannot read. Paste the text.');
  } else if (extension === 'docx') {
    text = await docxToText(await file.arrayBuffer());
  } else if (extension === 'txt' || extension === 'md') {
    text = await file.text();
  } else {
    throw new Error('Choose a PDF, Word (.docx), text or JSON Resume file.');
  }
  return { kind: 'text', text };
}
