export interface Zip {
  has(name: string): boolean;
  read(name: string): Promise<Blob>;
}

interface Entry {
  method: number;
  packed: number;
  size: number;
  offset: number;
}

const endSignature = 0x06054b50;
const centralSignature = 0x02014b50;
const localSignature = 0x04034b50;
const maxEndSearch = 22 + 0xffff;
const maxEntryBytes = 64 * 1024 * 1024;

export class ZipError extends Error {}

async function bytes(blob: Blob, start: number, end: number) {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function capped(name: string): TransformStream<Uint8Array, Uint8Array> {
  let total = 0;
  return new TransformStream({
    transform(chunk, out) {
      total += chunk.byteLength;
      if (total > maxEntryBytes) {
        throw new ZipError(`${name} is too large.`);
      }
      out.enqueue(chunk);
    },
  });
}

export async function openZip(file: Blob): Promise<Zip> {
  const tailStart = Math.max(0, file.size - maxEndSearch);
  const tail = await bytes(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== endSignature) end--;
  if (end < 0) throw new ZipError("This is not a zip file.");

  const count = tail.getUint16(end + 10, true);
  const dirSize = tail.getUint32(end + 12, true);
  const dirOffset = tail.getUint32(end + 16, true);
  if (count === 0xffff || dirOffset === 0xffffffff) {
    throw new ZipError("This zip is too large to open here.");
  }
  if (dirOffset + dirSize > file.size) {
    throw new ZipError("This zip is damaged.");
  }

  const dir = await bytes(file, dirOffset, dirOffset + dirSize);
  const entries = new Map<string, Entry>();
  const decoder = new TextDecoder();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (
      at + 46 > dir.byteLength ||
      dir.getUint32(at, true) !== centralSignature
    ) {
      throw new ZipError("This zip is damaged.");
    }
    const flags = dir.getUint16(at + 8, true);
    const nameLength = dir.getUint16(at + 28, true);
    const extraLength = dir.getUint16(at + 30, true);
    const commentLength = dir.getUint16(at + 32, true);
    const raw = decoder.decode(new Uint8Array(dir.buffer, at + 46, nameLength));
    const entry: Entry = {
      method: dir.getUint16(at + 10, true),
      packed: dir.getUint32(at + 20, true),
      size: dir.getUint32(at + 24, true),
      offset: dir.getUint32(at + 42, true),
    };
    at += 46 + nameLength + extraLength + commentLength;
    const name = raw.split("/").pop() ?? "";
    if (name === "" || name.startsWith(".")) continue;
    if (flags & 1) throw new ZipError("This zip is password protected.");
    if (!entries.has(name)) entries.set(name, entry);
  }

  return {
    has: (name) => entries.has(name),
    async read(name) {
      const entry = entries.get(name);
      if (!entry) throw new ZipError(`${name} is not in the zip.`);
      if (entry.offset === 0xffffffff || entry.packed === 0xffffffff) {
        throw new ZipError("This zip is too large to open.");
      }
      if (entry.size > maxEntryBytes) {
        throw new ZipError(`${name} is too large.`);
      }
      const head = await bytes(file, entry.offset, entry.offset + 30);
      if (head.getUint32(0, true) !== localSignature) {
        throw new ZipError("This zip is damaged.");
      }
      const start =
        entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const packed = file.slice(start, start + entry.packed);
      if (entry.method === 0) return packed;
      if (entry.method !== 8) {
        throw new ZipError("This zip uses a compression this app cannot open.");
      }
      if (typeof DecompressionStream === "undefined") {
        throw new ZipError("This browser cannot open compressed zips.");
      }
      return new Response(
        packed
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw"))
          .pipeThrough(capped(name)),
      ).blob();
    },
  };
}
