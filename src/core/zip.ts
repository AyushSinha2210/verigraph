import { concatBytes, utf8 } from './encoding';

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The header fields shared by a ZIP local entry and its central directory record. */
function entryFields(name: Uint8Array, data: Uint8Array): Uint8Array {
  const view = new DataView(new ArrayBuffer(26));
  view.setUint16(0, 20, true);
  view.setUint16(2, 0x0800, true);
  view.setUint16(8, 0x21, true);
  view.setUint32(10, crc32(data), true);
  view.setUint32(14, data.length, true);
  view.setUint32(18, data.length, true);
  view.setUint16(22, name.length, true);
  return new Uint8Array(view.buffer);
}

function u32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, true);
  return out;
}

/** Builds an uncompressed ZIP: enough to hand an auditor one file, without a dependency. */
export function createZip(files: Record<string, string>): Uint8Array {
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = utf8(path);
    const data = utf8(text);
    const fields = entryFields(name, data);
    const local = concatBytes(u32(0x04034b50), fields, name, data);
    central.push(concatBytes(u32(0x02014b50), new Uint8Array([20, 0]), fields, new Uint8Array(10), u32(offset), name));
    locals.push(local);
    offset += local.length;
  }
  const directory = concatBytes(...central);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, directory.length, true);
  end.setUint32(16, offset, true);
  return concatBytes(...locals, directory, new Uint8Array(end.buffer));
}
