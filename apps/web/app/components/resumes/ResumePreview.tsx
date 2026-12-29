'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import { ExternalLink, Loader2 } from 'lucide-react';
import { ResumeDocument, registerFonts } from '@monolenz/resume-pdf';
import type { ResumeHeader, ResumeTemplateId, VersionBlockDetail } from '@monolenz/types/entities';
import { Button } from '@/components/ui/button';

interface ResumePreviewProps {
  templateId: ResumeTemplateId;
  header: ResumeHeader;
  summary?: string | null;
  blocks: VersionBlockDetail[];
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
type PdfDocument = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;

// pdf.js draws the pages onto canvases ourselves. The browser's built-in PDF
// viewer can't be relied on inside a page: phones (iOS Safari, Android Chrome)
// don't render PDFs in iframes, and some browsers/settings force a download.
let pdfjsPromise: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    return lib;
  });
  return pdfjsPromise;
}

registerFonts((file) => `/fonts/${file}`);

const PAGE_GAP = 16;
const PADDING = 24;

export function ResumePreview({ templateId, header, summary, blocks }: ResumePreviewProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [doc, setDoc] = useState<PdfDocument | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // 1. Build the PDF (debounced while the user toggles entries).
  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const blob = await pdf(
          <ResumeDocument templateId={templateId} header={header} summary={summary} blocks={blocks} />
        ).toBlob();
        if (cancelled) return;
        const [lib, data] = await Promise.all([loadPdfJs(), blob.arrayBuffer()]);
        if (cancelled) return;
        const loaded = await lib.getDocument({ data: new Uint8Array(data) }).promise;
        if (cancelled) {
          void loaded.destroy();
          return;
        }
        setUrl((previous) => {
          if (previous) URL.revokeObjectURL(previous);
          return URL.createObjectURL(blob);
        });
        setDoc((previous) => {
          if (previous) void previous.destroy();
          return loaded;
        });
        setPageCount(loaded.numPages);
        setError(null);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError('Could not render preview');
          setRendering(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [templateId, header, summary, blocks]);

  // Release the last document and blob URL on unmount.
  const latest = useRef({ url, doc });
  latest.current = { url, doc };
  useEffect(
    () => () => {
      if (latest.current.url) URL.revokeObjectURL(latest.current.url);
      if (latest.current.doc) void latest.current.doc.destroy();
    },
    []
  );

  // 2. Track the available width so pages fit the panel (and re-render sharp on resize).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry) return;
      frame = requestAnimationFrame(() => setWidth(Math.floor(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  // 3. Draw every page to a canvas, then swap them in at once so there's no flicker.
  const renderToken = useRef(0);
  const drawPages = useCallback(async (document: PdfDocument, available: number) => {
    const token = ++renderToken.current;
    const target = Math.max(240, Math.min(available - PADDING * 2, 900));
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
    const canvases: HTMLCanvasElement[] = [];

    for (let n = 1; n <= document.numPages; n++) {
      const page = await document.getPage(n);
      if (token !== renderToken.current) return;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (target / base.width) * ratio });
      const canvas = window.document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
      canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
      canvas.className = 'block bg-white rounded-sm shadow-md ring-1 ring-black/5';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Resume page ${n} of ${document.numPages}`);
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      if (token !== renderToken.current) return;
      canvases.push(canvas);
    }

    pagesRef.current?.replaceChildren(...canvases);
    setRendering(false);
  }, []);

  useEffect(() => {
    if (!doc || width === 0) return;
    drawPages(doc, width).catch((err) => {
      console.error(err);
      setError('Could not render preview');
      setRendering(false);
    });
  }, [doc, width, drawPages]);

  return (
    <div className='relative flex flex-col xl:h-full'>
      <div className='sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background/80 px-4 py-2 text-xs text-muted-foreground backdrop-blur'>
        <span className='inline-flex items-center gap-2'>
          {rendering ? <Loader2 className='size-3.5 animate-spin' aria-hidden /> : null}
          {rendering ? 'Updating preview…' : `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`}
        </span>
        {url ? (
          <Button asChild variant='ghost' size='sm' className='h-7 gap-1.5 text-xs'>
            <a href={url} target='_blank' rel='noopener noreferrer'>
              <ExternalLink className='size-3.5' aria-hidden />
              Open PDF
            </a>
          </Button>
        ) : null}
      </div>

      <div ref={scrollRef} className='relative xl:flex-1 xl:min-h-0 xl:overflow-y-auto'>
        {error && !doc ? (
          <div className='flex min-h-[320px] h-full items-center justify-center p-8 text-center text-sm text-muted-foreground'>
            {error}. You can still save and download the PDF.
          </div>
        ) : (
          <>
            {!doc ? (
              <div className='mx-auto my-6 aspect-[1/1.414] w-[min(100%-3rem,640px)] animate-pulse rounded-sm bg-muted' />
            ) : null}
            <div
              ref={pagesRef}
              className='flex flex-col items-center transition-opacity duration-200'
              style={{ gap: PAGE_GAP, padding: PADDING, opacity: rendering && doc ? 0.6 : 1 }}
            />
          </>
        )}
      </div>
    </div>
  );
}
