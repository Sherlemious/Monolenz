import type { VersionBlockDetail } from '@monolenz/types/entities';

/**
 * Names that job posts and resumes both spell out. Matching is literal, so this
 * only reports what is written down; it does not judge how good a fit someone is.
 */
const KNOWN_TERMS = `
JavaScript|TypeScript|Python|Java|Kotlin|Swift|C++|C#|Go|Golang|Rust|Ruby|PHP|Scala|R|MATLAB|Dart|Perl|Bash|SQL|HTML|CSS|Sass
React|React Native|Angular|Vue|Svelte|Next.js|Node.js|Express|Django|Flask|FastAPI|Spring|Spring Boot|Rails|Laravel|.NET|ASP.NET|Flutter|Tailwind|GraphQL|REST|gRPC
PostgreSQL|Postgres|MySQL|MongoDB|Redis|Elasticsearch|Oracle|SQL Server|Snowflake|BigQuery|Redshift|Databricks|Kafka|RabbitMQ|Spark|Hadoop|Airflow|dbt
AWS|Azure|GCP|Google Cloud|Cloudflare|Docker|Kubernetes|Terraform|Ansible|Jenkins|GitHub Actions|GitLab|Git|Linux|Prometheus|Grafana|Datadog
Machine Learning|Deep Learning|NLP|Computer Vision|PyTorch|TensorFlow|scikit-learn|Pandas|NumPy|LLM|Data Science|Data Analysis|Data Engineering|Statistics|A/B Testing
Tableau|Power BI|Looker|Excel|Google Sheets|Google Analytics|SEO|SEM|Google Ads|HubSpot|Salesforce|CRM|SAP|ERP|QuickBooks|Jira|Confluence|Notion|Zendesk
Figma|Sketch|Adobe XD|Photoshop|Illustrator|InDesign|After Effects|Premiere Pro|UX|UI|User Research|Wireframing|Prototyping|Design Systems|Accessibility
Agile|Scrum|Kanban|CI/CD|DevOps|Microservices|Unit Testing|Selenium|Cypress|Playwright|Jest|Security|GDPR|ISO 27001|SOC 2
Project Management|Product Management|Stakeholder Management|Budgeting|Forecasting|Financial Modeling|Accounting|IFRS|GAAP|Auditing|Procurement|Supply Chain|Logistics|Lean|Six Sigma
Copywriting|Content Marketing|Social Media|Email Marketing|Branding|Public Relations|Market Research|Negotiation|Account Management|Business Development|Customer Success|Customer Service
Recruiting|Onboarding|Payroll|Leadership|Mentoring|Coaching|Public Speaking|Teaching|Curriculum Development|Research|Patient Care|Nursing|First Aid|AutoCAD|SolidWorks|Revit
English|German|French|Spanish|Italian|Portuguese|Dutch|Polish|Turkish|Arabic|Mandarin|Japanese|Russian
`
  .trim()
  .split(/[|\n]/);

/** Names that are also everyday words: these count only with the capital letter. */
const ORDINARY_WORDS = new Set(
  'Swift Rust Dart Express Spring Rails Flask Spark Excel Looker Notion Sketch Lean Oracle Jest Cypress Bash'.split(' ')
);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole words only, and "Java" must not match "JavaScript", nor "C" match "C++". */
function mentions(text: string, term: string): boolean {
  const flags = term.length <= 2 || ORDINARY_WORDS.has(term) ? 'u' : 'iu';
  return new RegExp(`(?<![\\p{L}\\p{N}+#&])${escape(term)}(?![\\p{L}\\p{N}+#&])`, flags).test(text);
}

function wordsOf(block: VersionBlockDetail): string {
  const collect = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(collect) : [];
  return Object.values(block.data as unknown as Record<string, unknown>)
    .flatMap(collect)
    .join('\n');
}

function ownTerms(blocks: VersionBlockDetail[]): string[] {
  return blocks.flatMap((block) => {
    const data = block.data as unknown as Record<string, unknown>;
    const names = Array.isArray(data.technologies) ? data.technologies : [];
    if (String(block.block_type) === 'skill') names.push(data.name);
    if (String(block.block_type) === 'language') names.push(data.language);
    return names.filter((name): name is string => typeof name === 'string' && name.trim().length > 1);
  });
}

export interface JobMatch {
  /** The job names it and this resume does too. */
  covered: string[];
  /** The profile has it, this resume leaves it out. */
  addable: string[];
  /** The job names it and the profile does not. */
  missing: string[];
}

export function matchJob(
  jobDescription: string,
  resume: { summary?: string | null; blocks: VersionBlockDetail[] },
  profile: VersionBlockDetail[]
): JobMatch {
  const terms = new Map<string, string>();
  for (const term of [...ownTerms([...resume.blocks, ...profile]), ...KNOWN_TERMS]) {
    const name = term.trim();
    if (!terms.has(name.toLowerCase())) terms.set(name.toLowerCase(), name);
  }

  const inResume = [resume.summary ?? '', ...resume.blocks.map(wordsOf)].join('\n');
  const inProfile = profile.map(wordsOf).join('\n');
  const result: JobMatch = { covered: [], addable: [], missing: [] };
  for (const term of terms.values()) {
    if (!mentions(jobDescription, term)) continue;
    if (mentions(inResume, term)) result.covered.push(term);
    else if (mentions(inProfile, term)) result.addable.push(term);
    else result.missing.push(term);
  }
  return result;
}
