import { Document, Page, Text, View } from '@react-pdf/renderer';
import type { LetterPdfInput, ResumePdfInput } from './types';
import { needsEmbeddedFonts } from './fonts';
import { ContactLine, ResumeBody } from './templates/body';
import { loadTemplate } from './templates/styles';

export function ResumeDocument({ templateId, header, summary, blocks }: ResumePdfInput) {
  const template = loadTemplate(templateId, needsEmbeddedFonts(header, summary, blocks));
  return (
    <Document title={`${header.display_name} Resume`} author={header.display_name} subject='Resume' creator='Monolenz'>
      <Page size='LETTER' style={template.styles.page}>
        <ResumeBody header={header} summary={summary} blocks={blocks} template={template} />
      </Page>
    </Document>
  );
}

export function LetterDocument({ header, title, body }: LetterPdfInput) {
  const template = loadTemplate('professional', needsEmbeddedFonts(header, body));
  const { styles } = template;
  return (
    <Document title={title} author={header.display_name} subject='Cover letter' creator='Monolenz'>
      <Page size='LETTER' style={styles.page}>
        <View style={[styles.header, { marginBottom: 28 }]}>
          <Text style={styles.name}>{header.display_name}</Text>
          <ContactLine header={header} template={template} />
        </View>
        {body
          .split(/\n\s*\n/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean)
          .map((paragraph, index) => (
            <Text key={index} style={{ fontSize: 11, lineHeight: 1.55, marginBottom: 11 }}>
              {paragraph}
            </Text>
          ))}
      </Page>
    </Document>
  );
}
