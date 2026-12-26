import { deflateRawSync } from "node:zlib";

export interface FixtureFile {
  name: string;
  data: string | Uint8Array;
  deflate?: boolean;
  declaredSize?: number;
}

export function buildZip(files: readonly FixtureFile[]): Blob {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();
  for (const file of files) {
    const raw =
      typeof file.data === "string" ? encoder.encode(file.data) : file.data;
    const packed = file.deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = encoder.encode(file.name);
    const method = file.deflate ? 8 : 0;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, method, true);
    local.setUint32(18, packed.length, true);
    const declared = file.declaredSize ?? raw.length;
    local.setUint32(22, declared, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, packed);

    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 20, true);
    head.setUint16(10, method, true);
    head.setUint32(20, packed.length, true);
    head.setUint32(24, declared, true);
    head.setUint16(28, name.length, true);
    head.setUint32(42, offset, true);
    central.push(new Uint8Array(head.buffer), name);
    offset += 30 + name.length + packed.length;
  }
  const size = central.reduce((sum, p) => sum + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([
    ...parts,
    ...central,
    new Uint8Array(end.buffer),
  ] as BlobPart[]);
}
