import { FAKE_RESEND_API_KEY, settingKeys } from "@arcadehub/shared";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { redactSecrets } from "../redact.js";
import { getSecretSetting, getSetting, getSiteName } from "../settings.js";
import type { EmailContent } from "./templates.js";

export type SendEmailInput = {
  to: string;
  content: EmailContent;
};

/**
 * Send mail through Resend, or write to /data/email-outbox when the API key is
 * the documented fake value re_test_FAKE (local testing only).
 * Never logs the API key or the full message body with tokens if we can avoid it.
 */
export async function sendEmail(config: AppConfig, input: SendEmailInput): Promise<void> {
  const apiKey = await getSecretSetting(settingKeys.resendApiKey);
  const fromEmail = await getSetting(settingKeys.resendFromEmail);
  const fromName = (await getSetting(settingKeys.resendFromName)) ?? (await getSiteName());

  if (!apiKey || !fromEmail) {
    throw new HttpError(
      503,
      "email_not_configured",
      "Email is not configured. Set the Resend API key and from-address in Admin → Settings.",
    );
  }

  const from = `${fromName} <${fromEmail}>`;

  if (apiKey === FAKE_RESEND_API_KEY || apiKey.startsWith(`${FAKE_RESEND_API_KEY}_`)) {
    const dir = path.join(config.dataDir, "email-outbox");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${safeFilePart(input.to)}.json`);
    await writeFile(
      file,
      JSON.stringify(
        {
          to: input.to,
          from,
          subject: input.content.subject,
          text: input.content.text,
          html: input.content.html,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    return;
  }

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from,
    to: input.to,
    subject: input.content.subject,
    text: input.content.text,
    html: input.content.html,
  });

  if (result.error) {
    const message = redactSecrets(result.error.message || "Email send failed.");
    throw new HttpError(502, "email_failed", message);
  }
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
}
