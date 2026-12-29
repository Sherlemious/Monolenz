/** Read one file out of a zip archive (.docx is one). Enough of the format for what word processors write. */
async function readZipEntry(archive: Uint8Array, name: string, maxBytes: number): Promise<Uint8Array | null> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  let end = archive.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;

  let offset = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(offset, true) !== 0x02014b50) return null;
    const nameLength = view.getUint16(offset + 28, true);
    const entryName = new TextDecoder().decode(archive.subarray(offset + 46, offset + 46 + nameLength));
    if (entryName === name) {
      const method = view.getUint16(offset + 10, true);
      const size = view.getUint32(offset + 20, true);
      const local = view.getUint32(offset + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = archive.slice(start, start + size);
      if (method === 0) return packed;
      if (method !== 8) return null;
      return inflate(packed, maxBytes);
    }
    offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return null;
}

/** A tiny file can unpack to gigabytes, so stop at a limit. */
async function inflate(packed: Uint8Array<ArrayBuffer>, maxBytes: number): Promise<Uint8Array> {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > maxBytes) {
      await reader.cancel();
      throw new Error('This document is too large to read.');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) {
    result.set(chunk, position);
    position += chunk.length;
  }
  return result;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text of a Word document, one line per paragraph. */
export async function docxToText(data: ArrayBuffer): Promise<string> {
  const file = await readZipEntry(new Uint8Array(data), 'word/document.xml', 20 * 1024 * 1024);
  if (!file) throw new Error('This does not look like a Word document (.docx).');
  return new TextDecoder()
    .decode(file)
    .replace(/<w:(tab|br|cr)\b[^>]*>/g, ' ')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:(instrText|delText)\b[^>]*>[^<]*<\/w:\1>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) =>
      name ? (ENTITIES[name] ?? whole) : String.fromCodePoint(parseInt(hex ?? decimal, hex ? 16 : 10))
    )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
