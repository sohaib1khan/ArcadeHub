import { apiErrorSchema } from "@arcadehub/shared";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ApiOptions = {
  method?: string;
  body?: unknown;
  csrfToken?: string | null;
  formData?: FormData;
};

/**
 * Call the ArcadeHub API.
 * Cookies are sent automatically. State-changing calls need the CSRF token
 * from /api/auth/me (or from the last login/setup response).
 */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  if (options.csrfToken) {
    headers["X-CSRF-Token"] = options.csrfToken;
  }

  const response = await fetch(path, {
    method: options.method ?? (options.body || options.formData ? "POST" : "GET"),
    credentials: "same-origin",
    headers,
    body,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = { error: "bad_json", message: text };
    }
  }

  if (!response.ok) {
    const error = apiErrorSchema.safeParse(parsed);
    throw new ApiRequestError(
      response.status,
      error.success ? error.data.error : "request_failed",
      error.success ? (error.data.message ?? "Request failed.") : "Request failed.",
      error.success ? error.data.details : undefined,
    );
  }

  return parsed as T;
}
