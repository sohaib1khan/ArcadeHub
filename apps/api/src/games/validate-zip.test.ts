import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import AdmZip from "adm-zip";
import { readPngSize, validateThumbnailSize } from "./png.js";
import { validateGameZip } from "./validate-zip.js";

/** Build a solid-color 640×360 PNG so thumbnail checks stay self-contained. */
function makeThumbnailPng(): Buffer {
  const width = 640;
  const height = 360;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
    return Buffer.concat([len, typeBuf, data, crc]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) {
    const i = 1 + x * 3;
    row[i] = 0x22;
    row[i + 1] = 0xe4;
    row[i + 2] = 0xff;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => Buffer.from(row)));
  const idat = deflateSync(raw);

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function baseManifest() {
  return {
    slug: "hello-game",
    name: "Hello Game",
    version: "1.0.0",
    description: "Sample",
    category: "arcade",
    players: { min: 1, max: 1 },
    multiplayer: "none",
    supportsTouch: true,
    orientation: "any",
    controls: [],
    hasAI: false,
    sdkVersion: "1",
  };
}

function goodZip(): Buffer {
  const zip = new AdmZip();
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(baseManifest()), "utf8"));
  zip.addFile("index.html", Buffer.from("<!doctype html><title>Hi</title>", "utf8"));
  zip.addFile("thumbnail.png", makeThumbnailPng());
  return zip.toBuffer();
}

test("accepts a valid hello-game zip", () => {
  const result = validateGameZip(goodZip());
  assert.equal(result.report.ok, true);
  assert.equal(result.manifest.slug, "hello-game");
});

test("rejects zip slip paths", () => {
  const zip = new AdmZip();
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(baseManifest()), "utf8"));
  zip.addFile("index.html", Buffer.from("<html></html>", "utf8"));
  zip.addFile("thumbnail.png", makeThumbnailPng());
  // adm-zip sanitizes addFile names, so rewrite the entry name to keep "../".
  const entry = zip.addFile("safe.js", Buffer.from("alert(1)", "utf8"));
  entry.entryName = "../evil.js";
  const result = validateGameZip(zip.toBuffer());
  assert.equal(result.report.ok, false);
  assert.ok(result.report.errors.some((e) => /traversal|Absolute|not allowed/i.test(e)));
});

test("rejects disallowed file types", () => {
  const zip = new AdmZip();
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(baseManifest()), "utf8"));
  zip.addFile("index.html", Buffer.from("<html></html>", "utf8"));
  zip.addFile("thumbnail.png", makeThumbnailPng());
  zip.addFile("payload.exe", Buffer.from("MZ", "utf8"));
  const result = validateGameZip(zip.toBuffer());
  assert.equal(result.report.ok, false);
  assert.ok(result.report.errors.some((e) => /payload\.exe/i.test(e)));
});

test("png size helper validates 16:9 thumbnails", () => {
  const png = makeThumbnailPng();
  const size = readPngSize(png);
  assert.ok(size);
  assert.equal(validateThumbnailSize(size), null);
});
