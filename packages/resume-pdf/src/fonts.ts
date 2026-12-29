import { Font } from '@react-pdf/renderer';

/**
 * PDF's built-in fonts only cover Western European text: "Łukasz", "Şule", Cyrillic,
 * Greek or Arabic come out as garbage. Text outside that range switches the whole
 * document to Noto Sans and Tajawal (Arabic), which are downloaded and embedded only then.
 */
export const FONT_FILES = [
  'NotoSans-Regular.ttf',
  'NotoSans-Bold.ttf',
  'Tajawal-Regular.ttf',
  'Tajawal-Bold.ttf',
] as const;
export type FontFile = (typeof FONT_FILES)[number];

export interface FontSet {
  regular: string | string[];
  bold: string | string[];
  italic: string | string[];
}

export const SANS: FontSet = { regular: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique' };
export const SERIF: FontSet = { regular: 'Times-Roman', bold: 'Times-Bold', italic: 'Times-Italic' };
const NOTO: FontSet = {
  regular: ['Noto', 'Tajawal'],
  bold: ['Noto Bold', 'Tajawal Bold'],
  italic: ['Noto', 'Tajawal'],
};

// Windows-1252, the encoding of the built-in fonts.
const BUILT_IN = /^[\s\x20-\x7E\u00A0-\u00FF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

export function needsEmbeddedFonts(...content: unknown[]): boolean {
  return !BUILT_IN.test(JSON.stringify(content));
}

let registered = false;

/** Tell the renderer where the font files are: a URL in the browser, a data URL on the server. */
export function registerFonts(source: (file: FontFile) => string): void {
  if (registered) return;
  registered = true;
  Font.register({ family: 'Noto', src: source('NotoSans-Regular.ttf') });
  Font.register({ family: 'Noto Bold', src: source('NotoSans-Bold.ttf') });
  Font.register({ family: 'Tajawal', src: source('Tajawal-Regular.ttf') });
  Font.register({ family: 'Tajawal Bold', src: source('Tajawal-Bold.ttf') });
}

export function pickFonts(preferred: FontSet, embedded: boolean): FontSet {
  return embedded && registered ? NOTO : preferred;
}
