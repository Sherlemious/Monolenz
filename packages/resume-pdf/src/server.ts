import { createElement, type ReactElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { LetterDocument, ResumeDocument } from './document';
import { FONT_FILES, needsEmbeddedFonts, registerFonts, type FontFile } from './fonts';
import type { LetterPdfInput, ResumePdfInput } from './types';

export type { LetterPdfInput, ResumePdfInput } from './types';
export type { FontFile } from './fonts';

/** Returns the file as base64. */
type FontLoader = (file: FontFile) => Promise<string>;
let loadFont: FontLoader | undefined;
let loading: Promise<void> | undefined;

/** Where this server keeps the files of apps/web/public/fonts. Read only when a document needs them. */
export function setFontLoader(loader: FontLoader): void {
  loadFont = loader;
}

function ensureFonts(): Promise<void> {
  const load = loadFont;
  if (!load) return Promise.resolve();
  loading ??= Promise.all(
    FONT_FILES.map(async (file) => [file, `data:font/ttf;base64,${await load(file)}`] as const)
  ).then(
    (files) => registerFonts((file) => new Map(files).get(file)!),
    (error) => {
      loading = undefined; // Let the next request try again.
      throw error;
    }
  );
  return loading;
}

async function render(element: ReactElement, content: unknown): Promise<Uint8Array> {
  if (needsEmbeddedFonts(content)) await ensureFonts();
  const rendered = await renderToBuffer(element as never);
  return rendered instanceof Uint8Array ? rendered : new Uint8Array(rendered);
}

export function renderResumePdf(input: ResumePdfInput): Promise<Uint8Array> {
  return render(createElement(ResumeDocument, input), [input.header, input.summary, input.blocks]);
}

export function renderLetterPdf(input: LetterPdfInput): Promise<Uint8Array> {
  return render(createElement(LetterDocument, input), [input.header, input.body]);
}
