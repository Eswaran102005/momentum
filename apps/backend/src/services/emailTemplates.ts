export interface RegistrationOtpEmailInput {
  fullName: string;
  otpCode: string;
  expiresInMinutes?: number;
}

export interface RenderedEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRegistrationOtpEmail(
  input: RegistrationOtpEmailInput
): RenderedEmailTemplate {
  const expiresInMinutes = input.expiresInMinutes ?? 5;
  const safeName = escapeHtml(input.fullName.trim() || 'there');
  const digits = input.otpCode.replace(/\D/g, '').slice(0, 6);
  const spacedOtp = digits.split('').join(' ');

  const subject = 'Verify your MOMENTUM account';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF7F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#20211F;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:#FAF7F4;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;background-color:#FFFFFF;border:1px solid #EAE1DC;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="background-color:#800021;padding:28px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td>
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#881144;color:#FFE4D8;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;">
                      MOMENTUM
                    </span>
                  </td>
                  <td align="right" style="color:#FFE4D8;font-size:12px;font-weight:500;">
                    Account Verification
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 6px 0;color:#FFFFFF;font-size:24px;line-height:30px;font-weight:700;">
                Verify your email address
              </h1>
              <p style="margin:0;color:#FFE4D8;font-size:14px;line-height:20px;">
                Complete your MOMENTUM registration with the six-digit code below.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px 0;font-size:15px;line-height:23px;color:#20211F;">
                Hi ${safeName},
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:23px;color:#4F4D4A;">
                Enter this verification code in MOMENTUM to confirm your email and activate your workspace.
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:#FFE4D8;border:1px solid #E5B9C5;border-radius:16px;">
                <tr>
                  <td align="center" style="padding:24px 16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#881144;margin-bottom:8px;">
                      Verification Code
                    </div>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;line-height:40px;font-weight:700;letter-spacing:6px;color:#800021;">
                      ${digits}
                    </div>
                    <div style="margin-top:10px;font-size:13px;font-weight:600;color:#C24366;">
                      Expires in ${expiresInMinutes} minutes
                    </div>
                  </td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:24px;background-color:#EAEFF7;border-left:4px solid #243A66;border-radius:8px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:20px;color:#243A66;">
                    <strong>Security notice:</strong> Never share this verification code with anyone. MOMENTUM team members will never ask for your code or password. If you did not create an account, you can safely ignore this message.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#FAF7F4;border-top:1px solid #EAE1DC;font-size:12px;line-height:18px;color:#7D7A75;">
              Sent securely by MOMENTUM &middot; Your Life, Under Control.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `MOMENTUM - ${subject}`,
    '',
    `Hi ${input.fullName.trim() || 'there'},`,
    '',
    `Your verification code is: ${spacedOtp}`,
    '',
    `This code expires in ${expiresInMinutes} minutes.`,
    'Security notice: Never share this code with anyone. MOMENTUM will never ask you for it.',
    'If you did not request this registration, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
}

