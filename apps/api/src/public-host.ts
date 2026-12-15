/**
 * Helpers so browsers on a LAN IP (or behind nginx) get a reachable Colyseus URL.
 * Loopback defaults (127.0.0.1) are rewritten to the Host the browser actually used
 * when that Host is private/local. Public HTTPS reverse-proxy deploys should set
 * Admin → Game server URL to the real public WebSocket origin instead.
 */

export function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "0:0:0:0:0:0:0:1";
}

/** RFC1918 / loopback / .local — safe to auto-rewrite loopback service URLs. */
export function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isLoopbackHostname(h)) return true;
  if (h.endsWith(".local")) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  return false;
}

export type RequestLike = {
  headers: Record<string, string | string[] | undefined>;
};

function headerValue(headers: RequestLike["headers"], name: string): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return raw;
}

/** Hostname (no port) from Host / X-Forwarded-Host. */
export function browserHostname(request: RequestLike): string | undefined {
  const fwd = headerValue(request.headers, "x-forwarded-host");
  const host = (fwd || headerValue(request.headers, "host") || "").split(",")[0]?.trim();
  if (!host) return undefined;
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    return end > 0 ? host.slice(1, end) : host;
  }
  // Strip :port for IPv4 / hostname (last colon).
  const idx = host.lastIndexOf(":");
  if (idx > -1 && host.includes(".") && /^\d+$/.test(host.slice(idx + 1))) {
    return host.slice(0, idx);
  }
  if (idx > -1 && !host.includes(".")) {
    // hostname:port without dots (rare)
    return host.slice(0, idx);
  }
  return host;
}

export function browserProto(request: RequestLike, fallback = "http"): string {
  const fwd = headerValue(request.headers, "x-forwarded-proto");
  const value = (fwd || fallback).split(",")[0]?.trim().toLowerCase();
  return value === "https" ? "https" : "http";
}

/**
 * If `configured` points at loopback and the browser is on a LAN/local host,
 * swap the hostname so phones/PCs on the LAN can reach Colyseus.
 * Leaves non-loopback URLs alone (nginx / public domains).
 */
export function browserReachableUrl(configured: string, request: RequestLike): string {
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return configured;
  }

  if (!isLoopbackHostname(url.hostname)) {
    return stripTrailingSlash(configured);
  }

  const host = browserHostname(request);
  if (!host || !isPrivateOrLocalHostname(host)) {
    return stripTrailingSlash(configured);
  }

  url.hostname = host;
  // Keep the configured service port (e.g. 2567). Use the browser scheme when
  // not behind TLS termination that expects a different public game-server URL.
  const proto = browserProto(request, url.protocol.replace(":", "") || "http");
  // Do not upgrade loopback→https automatically; LAN is plain HTTP. HTTPS
  // reverse proxies should set a non-loopback gameServerUrl in Admin settings.
  if (proto === "http") {
    url.protocol = "http:";
  }

  return stripTrailingSlash(url.toString());
}

/** Origins to allow in CSP connect-src for a game-server URL. */
export function connectSrcForGameServerUrl(configured: string): string[] {
  try {
    const url = new URL(configured);
    const httpOrigin = `${url.protocol}//${url.host}`;
    const wsProto = url.protocol === "https:" ? "wss:" : "ws:";
    const wsOrigin = `${wsProto}//${url.host}`;
    return [httpOrigin, wsOrigin];
  } catch {
    return [];
  }
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}
