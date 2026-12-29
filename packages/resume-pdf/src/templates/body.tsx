import { Link, Text, View } from '@react-pdf/renderer';
import type { ResumeHeader, VersionBlockDetail } from '@monolenz/types/entities';
import {
  asString,
  asStringArray,
  dataOf,
  displayUrl,
  formatDateRange,
  formatMonthYear,
  groupBlocksByType,
  languageLine,
  skillLines,
} from '../format';
import type { LoadedTemplate } from './styles';

type Data = Record<string, unknown>;

interface Entry {
  title: string;
  dates: string;
  /** Joined into the line under the title. */
  details: string[];
  description?: string;
  tools?: string[];
  bullets?: string[];
}

/** Entries that do not fit on one page have to be allowed to break. */
const MAX_UNBROKEN_LENGTH = 1800;

function toEntry(type: string, data: Data, template: LoadedTemplate): Entry | null {
  const period = formatDateRange(data.start_date, data.end_date, data.is_current ?? data.is_ongoing);
  switch (type) {
    case 'work_experience':
      return {
        title: asString(data.position_title),
        dates: period,
        details: [asString(data.company_name), asString(data.location)],
        description: asString(data.description),
        bullets: asStringArray(data.achievements),
      };
    case 'education': {
      const scale = asString(data.gpa_scale);
      return {
        title: asString(data.institution_name),
        dates: period,
        details: [
          [asString(data.degree_name), asString(data.field_of_study)].filter(Boolean).join(', '),
          asString(data.location),
          asString(data.gpa) ? `GPA ${asString(data.gpa)}${scale ? ` / ${scale}` : ''}` : '',
        ],
        bullets: template.educationDetails
          ? [...asStringArray(data.honors), ...asStringArray(data.relevant_coursework)]
          : [],
      };
    }
    case 'project':
      return {
        title: asString(data.name),
        dates: period,
        details: [],
        description: asString(data.description),
        tools: asStringArray(data.technologies),
        bullets: asStringArray(data.highlights),
      };
    case 'certification':
      return {
        title: asString(data.name),
        dates: formatMonthYear(data.issue_date),
        details: [asString(data.issuing_organization)],
      };
    case 'volunteer':
      return {
        title: asString(data.role),
        dates: period,
        details: [asString(data.organization_name), asString(data.cause)],
        description: asString(data.description),
        bullets: asStringArray(data.highlights),
      };
    case 'award':
      return {
        title: asString(data.title),
        dates: formatMonthYear(data.date_received),
        details: [asString(data.issuer)],
        description: asString(data.description),
      };
    default:
      return null;
  }
}

export function ContactLine({ header, template }: { header: ResumeHeader; template: LoadedTemplate }) {
  const { styles } = template;
  const phone = header.phone ? [{ text: header.phone, href: undefined as string | undefined }] : [];
  const location = header.location ? [{ text: header.location, href: undefined }] : [];
  const email = header.email ? [{ text: header.email, href: `mailto:${header.email}` }] : [];
  const parts = [
    ...(template.phoneFirst ? [...phone, ...email, ...location] : [...location, ...email, ...phone]),
    ...header.links.map((link) => ({ text: displayUrl(link.url), href: link.url })),
  ];

  return (
    <Text style={styles.contact}>
      {parts.map((part, index) => (
        <Text key={index}>
          {index > 0 ? <Text style={styles.contactSep}>{template.contactSeparator}</Text> : null}
          {part.href ? (
            <Link src={part.href} style={styles.link}>
              {part.text}
            </Link>
          ) : (
            part.text
          )}
        </Text>
      ))}
    </Text>
  );
}

function EntryView({ entry, template }: { entry: Entry; template: LoadedTemplate }) {
  const { styles } = template;
  const details = entry.details.filter(Boolean).join(template.separator);
  const bullets = entry.bullets ?? [];
  const length = (entry.description?.length ?? 0) + bullets.join('').length + bullets.length * 60;

  return (
    <View style={styles.entry} wrap={length > MAX_UNBROKEN_LENGTH}>
      <View style={styles.row} wrap={false}>
        <Text style={styles.title}>{entry.title}</Text>
        <Text style={styles.dates}>{entry.dates}</Text>
      </View>
      {details ? <Text style={styles.org}>{details}</Text> : null}
      {entry.description ? <Text style={styles.body}>{entry.description}</Text> : null}
      {entry.tools?.length ? <Text style={styles.meta}>{entry.tools.join(', ')}</Text> : null}
      {bullets.map((bullet, index) => (
        <View key={index} style={styles.bullet} wrap={false}>
          <Text style={styles.bulletMark}>•</Text>
          <Text style={styles.bulletText}>{bullet}</Text>
        </View>
      ))}
    </View>
  );
}

function SectionBody({
  type,
  blocks,
  template,
}: {
  type: string;
  blocks: VersionBlockDetail[];
  template: LoadedTemplate;
}) {
  if (type === 'skill') {
    return skillLines(blocks).map((line) => (
      <Text key={line} style={template.styles.skillLine}>
        {line}
      </Text>
    ));
  }
  if (type === 'language') return <Text style={template.styles.body}>{languageLine(blocks)}</Text>;
  return blocks.map((block) => {
    const entry = toEntry(type, dataOf(block), template);
    return entry ? <EntryView key={block.id} entry={entry} template={template} /> : null;
  });
}

export function ResumeBody({
  header,
  summary,
  blocks,
  template,
}: {
  header: ResumeHeader;
  summary?: string | null;
  blocks: VersionBlockDetail[];
  template: LoadedTemplate;
}) {
  const { styles } = template;
  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.name}>{header.display_name}</Text>
        <ContactLine header={header} template={template} />
      </View>
      {summary?.trim() ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <Text style={styles.body}>{summary.trim()}</Text>
        </View>
      ) : null}
      {groupBlocksByType(blocks).map((section) => (
        <View key={section.type} style={styles.section}>
          {/* Keep a heading with what follows it instead of alone at the bottom of a page. */}
          <Text style={styles.sectionTitle} minPresenceAhead={60}>
            {section.label}
          </Text>
          <SectionBody type={section.type} blocks={section.blocks} template={template} />
        </View>
      ))}
    </View>
  );
}
