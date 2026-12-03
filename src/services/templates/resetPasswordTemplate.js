const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** Builds the HTML and plain-text versions of a password reset email. */
const resetPasswordTemplate = ({ resetLink, expiryMinutes = 15 }) => {
  const safeResetLink = escapeHtml(resetLink);
  const expiryText = `${expiryMinutes} minutes`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reset your password</title>
    <style>
      @media only screen and (max-width: 600px) {
        .email-shell { padding: 20px 12px !important; }
        .email-card { padding: 32px 22px !important; }
        .email-title { font-size: 27px !important; }
        .email-copy { font-size: 16px !important; }
        .kindness-card { padding: 18px !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background-color:#f3f8f4; color:#172033; font-family:Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f8f4;">
      <tr>
        <td class="email-shell" align="center" style="padding:44px 16px;">
          <table role="presentation" class="email-card" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px; background-color:#ffffff; border:1px solid #e1e9e3; border-radius:16px; padding:44px 48px;">
            <tr>
              <td align="center" style="padding:0 0 24px;">
                <div aria-hidden="true" style="width:72px; height:72px; line-height:72px; border-radius:50%; background-color:#e9f7ed; color:#118540; font-size:48px; font-weight:bold;">&hearts;</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 0 10px;">
                <h1 class="email-title" style="margin:0; color:#142033; font-size:34px; line-height:1.25;">Hello,</h1>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 0 14px;">
                <p class="email-copy" style="margin:0; color:#344054; font-size:18px; line-height:1.6;">We received a request to reset your password.</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 0 28px;">
                <p class="email-copy" style="margin:0; color:#344054; font-size:18px; line-height:1.6;">Click the button below to create a new password for your account.</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 0 24px;">
                <a href="${safeResetLink}" style="display:inline-block; min-width:220px; box-sizing:border-box; padding:17px 32px; border-radius:10px; background-color:#118540; color:#ffffff; font-size:18px; font-weight:bold; line-height:1.3; text-align:center; text-decoration:none;">Reset Password</a>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:0 0 30px;">
                <p style="margin:0; color:#475467; font-size:15px; line-height:1.6;">This link will expire in <strong style="color:#118540;">${escapeHtml(expiryText)}</strong>.</p>
              </td>
            </tr>
           
            <tr>
              <td align="center" style="padding:24px 0 0;">
                <p style="margin:0; color:#667085; font-size:13px; line-height:1.6;">If you didn’t request a password reset, you can safely ignore this email.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    "Hello,",
    "",
    "We received a request to reset your password.",
    "Click the link below to create a new password for your account:",
    resetLink,
    "",
    `This link will expire in ${expiryText}.`,
    "If you didn’t request a password reset, you can safely ignore this email.",
    "",
    "Keep the kindness going! Your support helps give clothes a new life through donations.",
  ].join("\n");

  return { html, text };
};

export default resetPasswordTemplate;
