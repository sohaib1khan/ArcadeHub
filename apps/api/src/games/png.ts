/**
 * Read width/height from a PNG without pulling in an image library.
 * PNG signature + IHDR chunk layout is fixed.
 */
export function readPngSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24) return null;
  const signature = buffer.subarray(0, 8);
  const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!signature.equals(expected)) return null;

  const chunkType = buffer.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR") return null;

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!width || !height) return null;
  return { width, height };
}

/** Thumbnail must be 16:9 and at least 640×360. */
export function validateThumbnailSize(size: { width: number; height: number }): string | null {
  if (size.width < 640 || size.height < 360) {
    return `thumbnail.png must be at least 640×360 (got ${size.width}×${size.height}).`;
  }
  const ratio = size.width / size.height;
  if (Math.abs(ratio - 16 / 9) > 0.05) {
    return `thumbnail.png must be roughly 16:9 (got ${size.width}×${size.height}).`;
  }
  return null;
}
