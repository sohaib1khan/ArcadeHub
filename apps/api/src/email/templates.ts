export type EmailContent = {
  subject: string;
  text: string;
  html: string;
};

function wrapHtml(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;background:#0B0D12;color:#F5F7FA;font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.5;">
  <div style="max-width:560px;margin:0 auto;padding:24px;border:2px solid #22E4FF;background:#151925;">
    <h1 style="margin:0 0 16px;font-size:24px;color:#FFE14D;">${escapeHtml(title)}</h1>
    ${body}
  </div>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function linkBlock(url: string, label: string): { text: string; html: string } {
  return {
    text: `${label}:\n${url}`,
    html: `<p style="margin:16px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;min-height:48px;padding:12px 18px;background:#22E4FF;color:#0B0D12;font-weight:700;text-decoration:none;">${escapeHtml(label)}</a></p>
<p style="margin:0;word-break:break-all;color:#C5CBE0;">Or paste this link:<br>${escapeHtml(url)}</p>`,
  };
}

export function verifyEmailTemplate(input: {
  siteName: string;
  displayName: string;
  verifyUrl: string;
}): EmailContent {
  const subject = `Verify your email for ${input.siteName}`;
  const link = linkBlock(input.verifyUrl, "Verify email");
  const text = `Hi ${input.displayName},

Confirm your email for ${input.siteName}.

${link.text}

This link expires in 24 hours.

If you did not sign up, you can ignore this message.`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p>Confirm your email for <strong>${escapeHtml(input.siteName)}</strong>.</p>
${link.html}
<p>This link expires in 24 hours.</p>
<p>If you did not sign up, you can ignore this message.</p>`,
  );
  return { subject, text, html };
}

export function adminPendingUserTemplate(input: {
  siteName: string;
  displayName: string;
  email: string;
  adminUsersUrl: string;
}): EmailContent {
  const subject = `${input.siteName}: new user awaiting approval`;
  const link = linkBlock(input.adminUsersUrl, "Review users");
  const text = `A new member is waiting for approval on ${input.siteName}.

Name: ${input.displayName}
Email: ${input.email}

${link.text}`;
  const html = wrapHtml(
    subject,
    `<p>A new member is waiting for approval on <strong>${escapeHtml(input.siteName)}</strong>.</p>
<p><strong>Name:</strong> ${escapeHtml(input.displayName)}<br>
<strong>Email:</strong> ${escapeHtml(input.email)}</p>
${link.html}`,
  );
  return { subject, text, html };
}

export function accountApprovedTemplate(input: {
  siteName: string;
  displayName: string;
  loginUrl: string;
}): EmailContent {
  const subject = `Your ${input.siteName} account is approved`;
  const link = linkBlock(input.loginUrl, "Sign in");
  const text = `Hi ${input.displayName},

Your account on ${input.siteName} was approved. You can sign in now.

${link.text}`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p>Your account on <strong>${escapeHtml(input.siteName)}</strong> was approved. You can sign in now.</p>
${link.html}`,
  );
  return { subject, text, html };
}

export function accountDeniedTemplate(input: {
  siteName: string;
  displayName: string;
}): EmailContent {
  const subject = `Your ${input.siteName} account was denied`;
  const text = `Hi ${input.displayName},

Your account request for ${input.siteName} was denied. If you think this is a mistake, contact the site owner.`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p>Your account request for <strong>${escapeHtml(input.siteName)}</strong> was denied. If you think this is a mistake, contact the site owner.</p>`,
  );
  return { subject, text, html };
}

export function passwordResetTemplate(input: {
  siteName: string;
  displayName: string;
  resetUrl: string;
}): EmailContent {
  const subject = `Reset your ${input.siteName} password`;
  const link = linkBlock(input.resetUrl, "Reset password");
  const text = `Hi ${input.displayName},

Use this link to choose a new password for ${input.siteName}.

${link.text}

This link expires in 1 hour. If you did not ask for a reset, you can ignore this message.`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p>Use this link to choose a new password for <strong>${escapeHtml(input.siteName)}</strong>.</p>
${link.html}
<p>This link expires in 1 hour. If you did not ask for a reset, you can ignore this message.</p>`,
  );
  return { subject, text, html };
}

export function passwordChangedTemplate(input: {
  siteName: string;
  displayName: string;
}): EmailContent {
  const subject = `Your ${input.siteName} password was changed`;
  const text = `Hi ${input.displayName},

Your password for ${input.siteName} was just changed. If this was not you, reset your password and contact the site owner.`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p>Your password for <strong>${escapeHtml(input.siteName)}</strong> was just changed. If this was not you, reset your password and contact the site owner.</p>`,
  );
  return { subject, text, html };
}

export function friendRequestTemplate(input: {
  siteName: string;
  displayName: string;
  fromDisplayName: string;
  friendsUrl: string;
}): EmailContent {
  const subject = `${input.fromDisplayName} sent you a friend request on ${input.siteName}`;
  const link = linkBlock(input.friendsUrl, "Open friends");
  const text = `Hi ${input.displayName},

${input.fromDisplayName} sent you a friend request on ${input.siteName}.

${link.text}`;
  const html = wrapHtml(
    subject,
    `<p>Hi ${escapeHtml(input.displayName)},</p>
<p><strong>${escapeHtml(input.fromDisplayName)}</strong> sent you a friend request on <strong>${escapeHtml(input.siteName)}</strong>.</p>
${link.html}`,
  );
  return { subject, text, html };
}

export function testEmailTemplate(input: { siteName: string }): EmailContent {
  const subject = `${input.siteName} test email`;
  const text = `This is a test email from ${input.siteName}. Email delivery is working.`;
  const html = wrapHtml(
    subject,
    `<p>This is a test email from <strong>${escapeHtml(input.siteName)}</strong>.</p>
<p>Email delivery is working.</p>`,
  );
  return { subject, text, html };
}
