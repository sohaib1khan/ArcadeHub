import {
  gameManifestSchema,
  type GameManifest,
  type GameUploadReport,
} from "@arcadehub/shared";
import AdmZip from "adm-zip";
import path from "node:path";
import { isAllowedGameFile } from "./allowed.js";
import { readPngSize, validateThumbnailSize } from "./png.js";

export type ValidatedGameZip = {
  report: GameUploadReport;
  manifest: GameManifest;
  zip: AdmZip;
  /** Paths inside the zip, normalized to posix relative form. */
  entries: string[];
};

/**
 * Inspect a game zip before writing anything to disk.
 * Rejects zip-slip, symlinks, bad types, and invalid manifests.
 */
export function validateGameZip(zipBuffer: Buffer): ValidatedGameZip {
  const errors: string[] = [];
  const warnings: string[] = [];
  let filesChecked = 0;
  let manifest: GameManifest | undefined;
  let zip: AdmZip;

  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    return {
      report: {
        ok: false,
        errors: ["Could not read zip file. Upload a valid .zip package."],
        warnings: [],
        filesChecked: 0,
      },
      manifest: undefined as unknown as GameManifest,
      zip: new AdmZip(),
      entries: [],
    };
  }

  const entries = zip.getEntries();
  const names: string[] = [];

  for (const entry of entries) {
    const rawName = entry.entryName.replace(/\\/g, "/");
    // Skip macOS junk quietly.
    if (rawName.startsWith("__MACOSX/") || rawName.endsWith(".DS_Store")) {
      continue;
    }

    filesChecked += 1;

    if (rawName.startsWith("/") || /^[A-Za-z]:/.test(rawName)) {
      errors.push(`Absolute paths are not allowed: ${rawName}`);
      continue;
    }

    const normalized = path.posix.normalize(rawName);
    if (normalized.startsWith("../") || normalized === ".." || normalized.includes("/../")) {
      errors.push(`Path traversal is not allowed: ${rawName}`);
      continue;
    }

    // adm-zip exposes attr; symlink bit on unix is 0o120000 in high bits.
    const attr = entry.header?.attr ?? 0;
    const mode = (attr >>> 16) & 0xffff;
    if ((mode & 0xf000) === 0xa000) {
      errors.push(`Symlinks are not allowed: ${rawName}`);
      continue;
    }

    if (entry.isDirectory) {
      names.push(normalized.endsWith("/") ? normalized.slice(0, -1) : normalized);
      continue;
    }

    if (!isAllowedGameFile(normalized)) {
      errors.push(`File type not allowed: ${rawName}`);
      continue;
    }

    // Reject obvious executables by unix execute bit on regular files.
    if (mode & 0o111) {
      errors.push(`Executable files are not allowed: ${rawName}`);
      continue;
    }

    names.push(normalized);
  }

  const fileSet = new Set(names.filter((n) => !n.endsWith("/")));

  if (!fileSet.has("manifest.json")) {
    errors.push("manifest.json is required at the zip root.");
  }
  if (!fileSet.has("index.html")) {
    errors.push("index.html is required at the zip root.");
  }
  if (!fileSet.has("thumbnail.png")) {
    errors.push("thumbnail.png is required at the zip root.");
  }

  const manifestEntry = zip.getEntry("manifest.json");
  if (manifestEntry && !manifestEntry.isDirectory) {
    try {
      const raw = JSON.parse(manifestEntry.getData().toString("utf8")) as unknown;
      const parsed = gameManifestSchema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push(`manifest.json: ${issue.path.join(".") || "(root)"} — ${issue.message}`);
        }
      } else {
        manifest = parsed.data;
      }
    } catch {
      errors.push("manifest.json is not valid JSON.");
    }
  }

  const thumbEntry = zip.getEntry("thumbnail.png");
  if (thumbEntry && !thumbEntry.isDirectory) {
    const size = readPngSize(thumbEntry.getData());
    if (!size) {
      errors.push("thumbnail.png must be a valid PNG file.");
    } else {
      const thumbError = validateThumbnailSize(size);
      if (thumbError) errors.push(thumbError);
    }
  }

  const hasDemoMp4 = fileSet.has("demo.mp4");
  const hasDemoWebm = fileSet.has("demo.webm");
  if (hasDemoMp4 && hasDemoWebm) {
    warnings.push("Both demo.mp4 and demo.webm found; demo.webm will be preferred.");
  }

  const ok = errors.length === 0 && Boolean(manifest);
  return {
    report: {
      ok,
      errors,
      warnings,
      filesChecked,
      manifest,
    },
    manifest: manifest as GameManifest,
    zip,
    entries: [...fileSet],
  };
}
