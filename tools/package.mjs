// Node.js 22+. Local build: node tools/package.mjs
// Optional release metadata: node tools/package.mjs --repo GuitarPyro/sa-token-looks
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");
const archive = "sa-token-looks.zip";
const files = [
  "module.json", "main.mjs", "feature.mjs", "looks.mjs", "i18n.mjs",
  "looks.css", "lang/ru.json", "lang/en.json", "LICENSE"
];
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--repo" || args[1] !== "GuitarPyro/sa-token-looks")) {
  throw new Error("Usage: node tools/package.mjs [--repo GuitarPyro/sa-token-looks]");
}

if (!lstatSync(join(root, "lang")).isDirectory()) throw new Error("Expected a local lang directory");
const entries = new Map(files.map(name => {
  const path = join(root, name);
  if (!lstatSync(path).isFile()) throw new Error("Expected a regular file: " + name);
  const data = readFileSync(path);
  if (name.startsWith("lang/")) JSON.parse(data.toString("utf8"));
  return [name, data];
}));
const manifest = JSON.parse(entries.get("module.json").toString("utf8"));
if (manifest.id !== "sa-token-looks" || typeof manifest.version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
  throw new Error("Expected sa-token-looks and a stable x.y.z version in module.json");
}
for (const key of ["manifest", "download"]) {
  delete manifest[key];
}
if (args.length) {
  const repo = "https://github.com/" + args[1];
  manifest.url = repo;
  manifest.manifest = repo + "/releases/latest/download/module.json";
  manifest.download = repo + "/releases/download/v" + manifest.version + "/" + archive;
}
entries.set("module.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n"));

// Keep compatibility with early Node 22 releases that lack zlib.crc32.
function crc32(data) {
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

// Classic ZIP, one raw DEFLATE stream per file, fixed timestamps for repeatable builds.
function makeZip(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const path = Buffer.from(name);
    const compressed = deflateRawSync(data, {level: 9});
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);     // Extract with ZIP 2.0
    header.writeUInt16LE(0x800, 6);  // UTF-8 paths
    header.writeUInt16LE(8, 8);      // DEFLATE
    header.writeUInt16LE(0x21, 12);  // 1980-01-01
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(path.length, 26);
    local.push(header, path, compressed);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    header.copy(record, 6, 4, 30); // Shared fields through extra-field length.
    record.writeUInt32LE(offset, 42);
    central.push(record, path);
    offset += header.length + path.length + compressed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.size, 8);
  end.writeUInt16LE(entries.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

const zip = makeZip(entries);
mkdirSync(dist, {recursive: true});
if (!lstatSync(dist).isDirectory()) throw new Error("Expected a local dist directory");
writeFileSync(join(dist, archive), zip);
writeFileSync(join(dist, "module.json"), entries.get("module.json"));
console.log("Built v" + manifest.version + " in dist/ (module.json, " + archive + ")");
