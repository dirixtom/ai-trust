// Minimal ZIP writer. Node 18+, no dependencies: deflate via node:zlib, CRC-32 by table (zlib.crc32 is Node 22+).
import { deflateRawSync } from "node:zlib";

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A fixed timestamp, 1980-01-01 00:00, so the same files always give the same bytes.
const DOS_TIME = 0;
const DOS_DATE = (1 << 5) | 1;
const UTF8 = 1 << 11;

// entries: [{ name, data }] in order. A name ending in "/" is a folder and takes data null.
// Names use forward slashes. Returns the whole archive as one Buffer.
export function zipFiles(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const dir = name.endsWith("/");
    const raw = dir ? Buffer.alloc(0) : data;
    const deflated = dir ? raw : deflateRawSync(raw);
    const store = dir || deflated.length >= raw.length;
    const body = store ? raw : deflated;
    const fields = {
      method: store ? 0 : 8,
      crc: crc32(raw),
      size: body.length,
      rawSize: raw.length,
      name: Buffer.from(name, "utf8"),
    };

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    writeCommon(local, 4, fields);
    locals.push(local, fields.name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // made by: Unix, spec 2.0
    writeCommon(central, 6, fields);
    // 32 comment length, 34 disk number, 36 internal attributes: all 0
    const mode = dir ? 0o40755 : 0o100644;
    central.writeUInt32LE(((mode << 16) | (dir ? 0x10 : 0)) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, fields.name);

    offset += local.length + fields.name.length + body.length;
  }

  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

// The fields local and central headers share, from version needed to extra length.
function writeCommon(buf, at, { method, crc, size, rawSize, name }) {
  buf.writeUInt16LE(20, at);
  buf.writeUInt16LE(UTF8, at + 2);
  buf.writeUInt16LE(method, at + 4);
  buf.writeUInt16LE(DOS_TIME, at + 6);
  buf.writeUInt16LE(DOS_DATE, at + 8);
  buf.writeUInt32LE(crc, at + 10);
  buf.writeUInt32LE(size, at + 14);
  buf.writeUInt32LE(rawSize, at + 18);
  buf.writeUInt16LE(name.length, at + 22);
  buf.writeUInt16LE(0, at + 24);
}
