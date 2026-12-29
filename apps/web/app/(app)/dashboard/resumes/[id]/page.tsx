'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Reorder } from 'framer-motion';
import { ArrowLeft, Briefcase, Download, GripVertical, Mail, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { ResumeDetail, ResumeHeader, ResumeTemplateId, VersionBlockDetail } from '@monolenz/types/entities';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { createResumeApi } from '@/lib/api/resumes';
import { createProfileApi } from '@/lib/api/profile';
import { ApiError } from '@/lib/api/common';
import {
  formatBlockType,
  getBlockSubtitle,
  getBlockTitle,
  triggerBlobDownload,
} from '@/app/components/resumes/blockLabels';
import { JobMatchDialog } from '@/app/components/resumes/JobMatchDialog';
import { ShareResumeDialog } from '@/app/components/resumes/ShareResumeDialog';
import { TailorResumeDialog } from '@/app/components/resumes/TailorResumeDialog';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toastApiError } from '@/lib/api/toast';
import { useBilling } from '@/lib/hooks/useBilling';
import { TEMPLATES, isProTemplate } from '@/lib/resume/templates';

const ResumePreview = dynamic(() => import('@/app/components/resumes/ResumePreview').then((mod) => mod.ResumePreview), {
  ssr: false,
  loading: () => <div className='min-h-[480px] h-full bg-muted animate-pulse' />,
});

export default function ResumeComposerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const client = useApiClient();
  const resumeApi = useMemo(() => createResumeApi(client), [client]);
  const profileApi = useMemo(() => createProfileApi(client), [client]);

  const [resume, setResume] = useState<ResumeDetail | null>(null);
  const [catalog, setCatalog] = useState<VersionBlockDetail[]>([]);
  const [latestIds, setLatestIds] = useState<Set<number>>(new Set());
  const billing = useBilling(client);
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [templateId, setTemplateId] = useState<ResumeTemplateId>('professional');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [detail, latest] = await Promise.all([resumeApi.get(params.id), profileApi.getLatestVersion('me')]);
        if (cancelled) return;
        const latestBlocks = latest?.blocks ?? [];
        const byId = new Map<number, VersionBlockDetail>();
        for (const block of latestBlocks) byId.set(block.id, block);
        for (const block of detail.blocks) {
          if (!byId.has(block.id)) byId.set(block.id, block);
        }
        setCatalog(Array.from(byId.values()));
        setLatestIds(new Set(latestBlocks.map((block) => block.id)));
        setResume(detail);
        setName(detail.name);
        setSummary(detail.summary ?? '');
        setTemplateId(detail.template_id);
        setSelectedIds(detail.blocks.map((block) => block.id));
      } catch (err) {
        if (err instanceof ApiError && err.is404()) {
          toast.error('Resume not found');
          router.replace('/dashboard/resumes');
          return;
        }
        toast.error('Could not load resume');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [params.id, resumeApi, profileApi, router]);

  const catalogById = useMemo(() => new Map(catalog.map((block) => [block.id, block])), [catalog]);
  const selectedBlocks = useMemo(
    () => selectedIds.map((id) => catalogById.get(id)).filter((block): block is VersionBlockDetail => Boolean(block)),
    [selectedIds, catalogById]
  );
  const unselected = useMemo(() => catalog.filter((block) => !selectedIds.includes(block.id)), [catalog, selectedIds]);
  const missingDisplayName = !resume?.header.display_name || resume.header.display_name === resume.header.username;

  const header = useMemo<ResumeHeader | null>(
    () => (resume ? { ...resume.header, display_name: resume.header.display_name || resume.header.username } : null),
    [resume]
  );

  const locked =
    billing?.limits.proTemplates === false && isProTemplate(templateId) && resume?.template_id !== templateId;

  const toggleBlock = useCallback((id: number, included: boolean) => {
    setSelectedIds((current) => {
      if (included) return current.includes(id) ? current : [...current, id];
      return current.filter((item) => item !== id);
    });
  }, []);

  const save = () =>
    resumeApi.update(params.id, {
      name: name.trim() || 'Untitled resume',
      template_id: templateId,
      block_ids: selectedIds,
      summary: summary.trim() || null,
    });

  async function handleSave() {
    if (selectedIds.length === 0) {
      toast.error('Select at least one entry');
      return;
    }
    setSaving(true);
    try {
      const updated = await save();
      setResume(updated);
      setName(updated.name);
      toast.success('Resume saved');
    } catch (err) {
      toastApiError(err, 'Could not save resume');
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload() {
    if (selectedIds.length === 0) {
      toast.error('Select at least one entry');
      return;
    }
    setDownloading(true);
    try {
      setResume(await save());
      const { blob, filename } = await resumeApi.downloadPdf(params.id);
      triggerBlobDownload(blob, filename);
    } catch (err) {
      toastApiError(err, 'Could not download PDF');
    } finally {
      setDownloading(false);
    }
  }

  if (loading || !resume || !header) {
    return (
      <div className='h-full flex items-center justify-center text-sm text-muted-foreground'>Loading composer…</div>
    );
  }

  return (
    <div className='h-full flex flex-col min-h-0'>
      <PageHeader
        title={name.trim() || 'Untitled resume'}
        description='Choose entries, pick a template, then download a PDF'
        actions={
          <div className='flex flex-wrap items-center gap-2 lg:justify-end'>
            <Button variant='ghost' asChild>
              <Link href='/dashboard/resumes'>
                <ArrowLeft className='size-4' />
                All resumes
              </Link>
            </Button>
            <Button variant='outline' onClick={handleSave} disabled={saving}>
              <Save className='size-4' />
              {saving ? 'Saving…' : 'Save'}
            </Button>
            <ShareResumeDialog
              resumeId={resume.id}
              slug={resume.share_slug ?? null}
              resumeApi={resumeApi}
              onChange={(share_slug) => setResume((current) => (current ? { ...current, share_slug } : current))}
            />
            <Button onClick={handleDownload} disabled={downloading || selectedIds.length === 0}>
              <Download className='size-4' />
              {downloading ? 'Exporting…' : 'Download PDF'}
            </Button>
          </div>
        }
      />

      <div className='flex-1 min-h-0 overflow-y-auto xl:overflow-hidden grid grid-cols-1 xl:grid-cols-[minmax(320px,420px)_1fr]'>
        <aside className='border-b xl:border-b-0 xl:border-r xl:overflow-y-auto p-5 space-y-6'>
          <div className='space-y-1.5'>
            <Label htmlFor='resume-name'>Resume name</Label>
            <Input id='resume-name' value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />
          </div>

          <div>
            <p className='font-mono text-[10px] uppercase tracking-[0.1em] font-medium text-fg-subtle mb-2'>Template</p>
            <div className='grid grid-cols-2 gap-2'>
              {TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type='button'
                  aria-pressed={templateId === template.id}
                  onClick={() => setTemplateId(template.id)}
                  className={cn(
                    'text-left rounded-lg border p-3 transition-colors',
                    templateId === template.id ? 'border-primary bg-primary/5' : 'border-border hover:border-ring'
                  )}
                >
                  <div className='flex items-center gap-1.5 text-sm font-semibold'>
                    {template.label}
                    {billing?.enabled && isProTemplate(template.id) && <Badge variant='accent'>Pro</Badge>}
                  </div>
                  <div className='text-[11px] text-muted-foreground mt-0.5'>{template.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {locked ? (
            <p className='rounded-lg border bg-secondary px-3 py-2 text-xs'>
              You can preview this template. Saving and downloading with it is part of Pro.{' '}
              <Link href='/dashboard/settings#plan' className='underline'>
                See plans
              </Link>
            </p>
          ) : null}

          <div className='space-y-1.5'>
            <Label htmlFor='resume-summary'>Summary (optional)</Label>
            <Textarea
              id='resume-summary'
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={1500}
              placeholder='Two or three sentences on who you are and what you are looking for.'
              className='min-h-[88px]'
            />
          </div>

          <section aria-labelledby='apply-heading'>
            <h2
              id='apply-heading'
              className='mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider'
            >
              For a specific job
            </h2>
            <div className='flex flex-wrap gap-2'>
              <JobMatchDialog summary={summary} blocks={selectedBlocks} catalog={catalog} />
              {billing?.ai_available && (
                <>
                  <TailorResumeDialog
                    resumeId={resume.id}
                    templateId={templateId}
                    blocks={resume.blocks}
                    resumeApi={resumeApi}
                  />
                  <Button variant='outline' asChild>
                    <Link href={`/dashboard/letters?resume=${resume.id}`}>
                      <Mail className='size-4' />
                      Write a cover letter
                    </Link>
                  </Button>
                </>
              )}
              <Button variant='outline' asChild>
                <Link href={`/dashboard/applications?resume=${resume.id}`}>
                  <Briefcase className='size-4' />
                  Track application
                </Link>
              </Button>
            </div>
          </section>

          {missingDisplayName ? (
            <p className='text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2'>
              Add a display name in your profile so the PDF header is not just your username.{' '}
              <Link href='/dashboard/profile/edit' className='underline'>
                Edit profile
              </Link>
            </p>
          ) : null}

          <section>
            <h2 className='text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3'>
              Included ({selectedBlocks.length})
            </h2>
            {selectedBlocks.length === 0 ? (
              <p className='text-sm text-muted-foreground'>Select entries below to include them.</p>
            ) : (
              <Reorder.Group axis='y' values={selectedIds} onReorder={setSelectedIds} className='space-y-2'>
                {selectedIds.map((id) => {
                  const block = catalogById.get(id);
                  if (!block) return null;
                  return (
                    <Reorder.Item key={id} value={id} className='list-none'>
                      <BlockRow
                        block={block}
                        included
                        frozen={!latestIds.has(id)}
                        onToggle={() => toggleBlock(id, false)}
                      />
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            )}
          </section>

          {unselected.length > 0 ? (
            <section>
              <h2 className='text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3'>Available</h2>
              <div className='space-y-2'>
                {unselected.map((block) => (
                  <BlockRow
                    key={block.id}
                    block={block}
                    included={false}
                    onToggle={() => toggleBlock(block.id, true)}
                  />
                ))}
              </div>
            </section>
          ) : catalog.length === 0 ? (
            <EmptyBlocks />
          ) : null}
        </aside>

        <div className='min-h-[480px] xl:min-h-0 xl:overflow-hidden bg-muted/40'>
          {selectedBlocks.length === 0 ? (
            <div className='h-full flex items-center justify-center text-sm text-muted-foreground p-8 text-center'>
              Select at least one entry to preview the PDF.
            </div>
          ) : (
            <ResumePreview templateId={templateId} header={header} summary={summary} blocks={selectedBlocks} />
          )}
        </div>
      </div>
    </div>
  );
}

function BlockRow({
  block,
  included,
  frozen,
  onToggle,
}: {
  block: VersionBlockDetail;
  included: boolean;
  frozen?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className='flex items-start gap-2 rounded-lg border border-border bg-card p-2.5'>
      {included ? (
        <GripVertical className='size-4 mt-1 text-muted-foreground shrink-0 cursor-grab' />
      ) : (
        <span className='size-4 shrink-0' />
      )}
      <label className='flex-1 min-w-0 flex items-start gap-2 cursor-pointer'>
        <input type='checkbox' className='mt-1' checked={included} onChange={onToggle} />
        <span className='min-w-0'>
          <span className='block text-sm font-medium truncate'>{getBlockTitle(block)}</span>
          <span className='block text-[11px] text-muted-foreground truncate'>
            {formatBlockType(String(block.block_type))}
            {getBlockSubtitle(block) ? ` · ${getBlockSubtitle(block)}` : ''}
            {frozen ? ' · earlier version' : ''}
          </span>
        </span>
      </label>
    </div>
  );
}

function EmptyBlocks() {
  return (
    <p className='text-sm text-muted-foreground'>
      No profile entries yet.{' '}
      <Link href='/dashboard/profile/edit' className='underline'>
        Add content
      </Link>
      .
    </p>
  );
}
