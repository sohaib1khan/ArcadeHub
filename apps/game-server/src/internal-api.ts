import type { MatchResultRequest } from "@arcadehub/shared";
import { internalApiUrl, internalKeyHeader } from "./auth.js";

export async function reportMatchResult(body: MatchResultRequest): Promise<void> {
  const key = await internalKeyHeader();
  const response = await fetch(`${internalApiUrl().replace(/\/$/, "")}/api/internal/match-result`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Key": key,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`match-result failed: ${response.status} ${text}`);
  }
}
