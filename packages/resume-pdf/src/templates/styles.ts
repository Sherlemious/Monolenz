import { StyleSheet } from '@react-pdf/renderer';
import type { ResumeTemplateId } from '@monolenz/types/entities';
import { SANS, SERIF, pickFonts, type FontSet } from '../fonts';

type Style = ReturnType<typeof StyleSheet.create>[string];

export type StyleName =
  | 'page'
  | 'header'
  | 'name'
  | 'contact'
  | 'contactSep'
  | 'section'
  | 'sectionTitle'
  | 'entry'
  | 'row'
  | 'title'
  | 'org'
  | 'dates'
  | 'meta'
  | 'body'
  | 'bullet'
  | 'bulletMark'
  | 'bulletText'
  | 'skillLine'
  | 'link';

export interface Template {
  fonts: FontSet;
  styles: (fonts: FontSet) => Record<StyleName, Style>;
  /** Between contact details. */
  contactSeparator: string;
  /** Between the parts of the line under an entry's title. */
  separator: string;
  phoneFirst?: boolean;
  /** List honors and coursework under education. */
  educationDetails?: boolean;
}

const row: Style = { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 };
const NAVY = '#1a365d';
const TEAL = '#0f766e';

export const TEMPLATES: Record<ResumeTemplateId, Template> = {
  professional: {
    fonts: SANS,
    contactSeparator: ' · ',
    separator: '  ·  ',
    styles: (f) => ({
      page: {
        paddingVertical: 40,
        paddingHorizontal: 48,
        fontFamily: f.regular as string,
        fontSize: 10,
        color: '#111',
      },
      header: { marginBottom: 16 },
      name: { fontFamily: f.bold as string, fontSize: 20, color: NAVY, letterSpacing: 0.2 },
      contact: { marginTop: 6, fontSize: 9.5, color: '#333', lineHeight: 1.4 },
      contactSep: { color: '#888' },
      section: { marginTop: 14 },
      sectionTitle: {
        fontFamily: f.bold as string,
        fontSize: 11,
        color: NAVY,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        borderBottomWidth: 1.2,
        borderBottomColor: NAVY,
        paddingBottom: 3,
        marginBottom: 8,
      },
      entry: { marginBottom: 10 },
      row,
      title: { fontFamily: f.bold as string, fontSize: 11, flexGrow: 1, flexShrink: 1 },
      org: { fontSize: 10.5, marginTop: 2, color: '#222' },
      dates: { fontSize: 9.5, color: '#444', flexShrink: 0 },
      meta: { fontSize: 9.5, color: '#444', marginTop: 2 },
      body: { fontSize: 10, marginTop: 3, lineHeight: 1.4, color: '#222' },
      bullet: { flexDirection: 'row', gap: 6, marginTop: 2, paddingLeft: 2 },
      bulletMark: { fontSize: 10, width: 8, color: NAVY },
      bulletText: { fontSize: 10, flex: 1, lineHeight: 1.35 },
      skillLine: { fontSize: 10, marginBottom: 3, lineHeight: 1.4 },
      link: { color: NAVY, textDecoration: 'none' },
    }),
  },

  jake: {
    fonts: SERIF,
    contactSeparator: ' | ',
    separator: ' — ',
    phoneFirst: true,
    educationDetails: true,
    styles: (f) => ({
      page: {
        paddingVertical: 32,
        paddingHorizontal: 40,
        fontFamily: f.regular as string,
        fontSize: 10,
        color: '#111',
      },
      header: { marginBottom: 10, alignItems: 'center' },
      name: { fontFamily: f.bold as string, fontSize: 22, textAlign: 'center', letterSpacing: 0.4 },
      contact: { marginTop: 4, fontSize: 9, textAlign: 'center', color: '#222' },
      contactSep: { color: '#666' },
      section: { marginTop: 10 },
      sectionTitle: {
        fontFamily: f.bold as string,
        fontSize: 12,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        borderBottomWidth: 0.8,
        borderBottomColor: '#111',
        paddingBottom: 2,
        marginBottom: 6,
      },
      entry: { marginBottom: 6 },
      row: { ...row, gap: 8 },
      title: { fontFamily: f.bold as string, fontSize: 11, flexGrow: 1, flexShrink: 1 },
      org: { fontFamily: f.italic as string, fontSize: 10.5, marginTop: 1 },
      dates: { fontSize: 10, flexShrink: 0 },
      meta: { fontSize: 9.5, color: '#333', marginTop: 1 },
      body: { fontSize: 10, marginTop: 2, lineHeight: 1.35 },
      bullet: { flexDirection: 'row', gap: 6, marginTop: 1.5, paddingLeft: 4 },
      bulletMark: { fontSize: 10, width: 8 },
      bulletText: { fontSize: 10, flex: 1, lineHeight: 1.3 },
      skillLine: { fontSize: 10, marginBottom: 2, lineHeight: 1.3 },
      link: { color: '#111', textDecoration: 'none' },
    }),
  },

  modern: {
    fonts: SANS,
    contactSeparator: '   ',
    separator: ', ',
    educationDetails: true,
    styles: (f) => ({
      page: {
        paddingVertical: 38,
        paddingHorizontal: 46,
        fontFamily: f.regular as string,
        fontSize: 9.5,
        color: '#1f2933',
        borderTopWidth: 6,
        borderTopColor: TEAL,
      },
      header: { marginBottom: 12 },
      name: { fontFamily: f.bold as string, fontSize: 26, color: '#111827', letterSpacing: -0.3 },
      contact: { marginTop: 7, fontSize: 9, color: '#4b5563', lineHeight: 1.5 },
      contactSep: { color: '#9ca3af' },
      section: { marginTop: 13 },
      sectionTitle: {
        fontFamily: f.bold as string,
        fontSize: 11.5,
        color: TEAL,
        marginBottom: 6,
      },
      entry: { marginBottom: 9, paddingLeft: 10, borderLeftWidth: 1.5, borderLeftColor: '#d1e7e4' },
      row,
      title: { fontFamily: f.bold as string, fontSize: 10.5, flexGrow: 1, flexShrink: 1, color: '#111827' },
      org: { fontSize: 9.5, marginTop: 2, color: TEAL },
      dates: { fontSize: 9, color: '#6b7280', flexShrink: 0 },
      meta: { fontSize: 9, color: '#6b7280', marginTop: 2 },
      body: { fontSize: 9.5, marginTop: 3, lineHeight: 1.45 },
      bullet: { flexDirection: 'row', gap: 5, marginTop: 2 },
      bulletMark: { fontSize: 9.5, width: 7, color: TEAL },
      bulletText: { fontSize: 9.5, flex: 1, lineHeight: 1.4 },
      skillLine: { fontSize: 9.5, marginBottom: 3, lineHeight: 1.45 },
      link: { color: TEAL, textDecoration: 'none' },
    }),
  },

  executive: {
    fonts: SERIF,
    contactSeparator: '  ·  ',
    separator: ', ',
    educationDetails: true,
    styles: (f) => ({
      page: {
        paddingVertical: 48,
        paddingHorizontal: 58,
        fontFamily: f.regular as string,
        fontSize: 11,
        color: '#1c1917',
      },
      header: {
        marginBottom: 14,
        paddingBottom: 12,
        alignItems: 'center',
        borderBottomWidth: 0.6,
        borderBottomColor: '#a8a29e',
      },
      name: { fontFamily: f.regular as string, fontSize: 28, textAlign: 'center', letterSpacing: 1.2 },
      contact: { marginTop: 8, fontSize: 10, textAlign: 'center', color: '#57534e', lineHeight: 1.4 },
      contactSep: { color: '#a8a29e' },
      section: { marginTop: 16 },
      sectionTitle: {
        fontFamily: f.regular as string,
        fontSize: 12,
        letterSpacing: 2.4,
        textTransform: 'uppercase',
        textAlign: 'center',
        color: '#44403c',
        marginBottom: 10,
      },
      entry: { marginBottom: 12 },
      row,
      title: { fontFamily: f.bold as string, fontSize: 12, flexGrow: 1, flexShrink: 1 },
      org: { fontFamily: f.italic as string, fontSize: 11, marginTop: 2, color: '#44403c' },
      dates: { fontSize: 10.5, color: '#57534e', flexShrink: 0 },
      meta: { fontSize: 10, color: '#57534e', marginTop: 2 },
      body: { fontSize: 11, marginTop: 4, lineHeight: 1.45 },
      bullet: { flexDirection: 'row', gap: 6, marginTop: 3 },
      bulletMark: { fontSize: 11, width: 8, color: '#78716c' },
      bulletText: { fontSize: 11, flex: 1, lineHeight: 1.4 },
      skillLine: { fontSize: 11, marginBottom: 3, lineHeight: 1.4 },
      link: { color: '#1c1917', textDecoration: 'none' },
    }),
  },
};

export type LoadedTemplate = Omit<Template, 'styles'> & { styles: Record<StyleName, Style> };

export function loadTemplate(id: ResumeTemplateId, embeddedFonts: boolean): LoadedTemplate {
  const template = TEMPLATES[id] ?? TEMPLATES.professional;
  const styles = StyleSheet.create(template.styles(pickFonts(template.fonts, embeddedFonts)));
  return { ...template, styles };
}
