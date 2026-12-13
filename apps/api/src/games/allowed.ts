import { gameAllowedExtensions } from "@arcadehub/shared";
import path from "node:path";

const allowed = new Set<string>(gameAllowedExtensions);

/** Dangerous / never-allowed extensions even if someone expands the allow-list later. */
const blocked = new Set([
  "exe",
  "dll",
  "so",
  "dylib",
  "bat",
  "cmd",
  "com",
  "msi",
  "sh",
  "bash",
  "zsh",
  "ps1",
  "php",
  "asp",
  "aspx",
  "jsp",
  "cgi",
  "py",
  "rb",
  "pl",
  "jar",
]);

export function extensionOf(entryPath: string): string {
  const base = path.posix.basename(entryPath);
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function isAllowedGameFile(entryPath: string): boolean {
  const ext = extensionOf(entryPath);
  if (!ext) return false;
  if (blocked.has(ext)) return false;
  return allowed.has(ext);
}

export function mimeForGameFile(filePath: string): string {
  switch (extensionOf(filePath)) {
    case "html":
      return "text/html; charset=utf-8";
    case "js":
    case "mjs":
      return "text/javascript; charset=utf-8";
    case "css":
      return "text/css; charset=utf-8";
    case "json":
      return "application/json; charset=utf-8";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "svg":
      return "image/svg+xml";
    case "mp3":
      return "audio/mpeg";
    case "ogg":
      return "audio/ogg";
    case "wav":
      return "audio/wav";
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "wasm":
      return "application/wasm";
    case "pck":
      return "application/octet-stream";
    case "woff2":
      return "font/woff2";
    case "ttf":
      return "font/ttf";
    case "txt":
    case "md":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}
