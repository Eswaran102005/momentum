import express, { Router } from 'express';
import type { IAuditLogRepository, IUserRepository } from '../repositories/types.js';
import { verifyPassword } from '../services/passwordAuth.js';

export interface LegalRouterDeps {
  userRepo: IUserRepository;
  auditRepo: IAuditLogRepository;
  supportEmail?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapPage(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — MOMENTUM</title>
  <style>
    :root { color-scheme: light; }
    body {
      margin: 0;
      padding: 32px 16px;
      background: #FAF7F4;
      color: #20211F;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
      line-height: 1.6;
    }
    main {
      max-width: 720px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #EAE1DC;
      border-radius: 20px;
      overflow: hidden;
    }
    header {
      background: #800021;
      color: #FFFFFF;
      padding: 28px 32px;
    }
    header .brand {
      display: inline-block;
      background: #881144;
      color: #FFE4D8;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    header h1 {
      margin: 0;
      font-size: 24px;
      line-height: 1.25;
    }
    header p {
      margin: 6px 0 0 0;
      color: #FFE4D8;
      font-size: 14px;
    }
    .content { padding: 28px 32px; }
    h2 { color: #800021; font-size: 18px; margin-top: 24px; }
    ul { padding-left: 20px; }
    .notice {
      background: #EAEFF7;
      border-left: 4px solid #243A66;
      padding: 12px 16px;
      border-radius: 8px;
      color: #243A66;
      margin: 16px 0;
    }
    .success {
      background: #EAF4EF;
      border-left: 4px solid #2E6F56;
      padding: 12px 16px;
      border-radius: 8px;
      color: #2E6F56;
      margin: 16px 0;
    }
    .error {
      background: #FCEBEF;
      border-left: 4px solid #B4233C;
      padding: 12px 16px;
      border-radius: 8px;
      color: #B4233C;
      margin: 16px 0;
    }
    form { display: grid; gap: 14px; margin-top: 20px; }
    label { font-size: 14px; font-weight: 600; color: #4F4D4A; display: block; margin-bottom: 4px; }
    input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid #EAE1DC;
      font-size: 15px;
    }
    button {
      background: #B4233C;
      color: #FFFFFF;
      border: 0;
      padding: 13px 18px;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
    }
    nav {
      padding: 16px 32px;
      background: #FAF7F4;
      border-top: 1px solid #EAE1DC;
      font-size: 13px;
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
    }
    a { color: #800021; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="brand">MOMENTUM</div>
      <h1>${escapeHtml(title)}</h1>
      <p>Your Life, Under Control &middot; Effective Date: December 2026</p>
    </header>
    <div class="content">${bodyHtml}</div>
    <nav>
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/delete-account">Delete Account</a>
    </nav>
  </main>
</body>
</html>`;
}

export function createLegalRouter(deps: LegalRouterDeps): Router {
  const router = Router();
  const contact = deps.supportEmail ?? 'support@momentum.app';

  router.get('/privacy', (_req, res) => {
    const html = wrapPage(
      'Privacy Policy',
      `
      <p>MOMENTUM respects your privacy and minimizes data collection. This policy describes how the MOMENTUM mobile application and backend process your information.</p>
      <h2>1. Data We Collect</h2>
      <ul>
        <li><strong>Account Information:</strong> Your full name, email address, timezone, locale, and theme preferences provided during registration and onboarding.</li>
        <li><strong>User Content:</strong> Tasks, reminders, shared space notes, and optional Smart Capture uploads (text, voice memos, photos, or PDFs you explicitly select).</li>
        <li><strong>Authentication & Security Data:</strong> Passwords and OTP verification codes are cryptographically hashed and never stored in plaintext. Session tokens are stored on your device using Android Keystore / Expo SecureStore.</li>
      </ul>
      <h2>2. How We Use Your Data</h2>
      <ul>
        <li>To authenticate your account via email verification and maintain your personal task workspace.</li>
        <li><strong>AI Processing (Opt-In):</strong> Only after you accept the AI Extraction Consent prompt and submit a Smart Capture, the selected text or file is transmitted over HTTPS to Google Gemini to propose tasks and summaries. Nothing is saved or scheduled without your review.</li>
        <li>We do not display third-party ads or sell your personal data.</li>
      </ul>
      <h2>3. Permissions Used</h2>
      <ul>
        <li><strong>Microphone (Optional):</strong> Only used when you tap Record in Smart Capture for a voice memo.</li>
        <li><strong>Camera & Photos (Optional):</strong> Only used when you tap Scan Photo or Pick Image in Smart Capture.</li>
      </ul>
      <h2>4. Account & Data Deletion</h2>
      <p>You can permanently delete your account, profile, tasks, and capture records at any time from inside the app under <strong>Profile &rarr; Privacy, AI Consent &amp; Security &rarr; Delete Account &amp; Data</strong>, or online via our <a href="/delete-account">Account Deletion Page</a>.</p>
      <h2>5. Contact</h2>
      <p>Privacy questions: <a href="mailto:${escapeHtml(contact)}">${escapeHtml(contact)}</a></p>
      `
    );
    res.status(200).type('html').send(html);
  });

  router.get('/terms', (_req, res) => {
    const html = wrapPage(
      'Terms of Service',
      `
      <p>By creating an account or using MOMENTUM, you agree to these Terms of Service.</p>
      <h2>1. Eligibility & Account Security</h2>
      <p>You must provide an accurate email address verified by one-time passcode and safeguard your password and authentication credentials.</p>
      <h2>2. User Content & Confirmation-First AI</h2>
      <p>You retain ownership of all tasks, notes, audio, images, and PDFs you upload. AI-extracted suggestions are informational proposals that wait for your confirmation before saving.</p>
      <h2>3. Acceptable Use</h2>
      <p>You agree not to abuse OTP endpoints, attempt unauthorized access, or upload unlawful material.</p>
      <h2>4. Termination</h2>
      <p>You may delete your account at any time in the app or on the <a href="/delete-account">Account Deletion Page</a>.</p>
      <h2>5. Contact</h2>
      <p>Support: <a href="mailto:${escapeHtml(contact)}">${escapeHtml(contact)}</a></p>
      `
    );
    res.status(200).type('html').send(html);
  });

  router.get('/delete-account', (_req, res) => {
    const html = wrapPage(
      'Account & Data Deletion',
      `
      <div class="notice">
        <strong>In-App Option:</strong> Open MOMENTUM &rarr; <strong>Profile</strong> &rarr; <strong>Privacy, AI Consent &amp; Security</strong> &rarr; <strong>Delete Account &amp; Data</strong>.
      </div>
      <p>If you no longer have the app installed, you can permanently delete your MOMENTUM account and associated tasks, reminders, and capture records directly below by confirming your email and password.</p>
      <p><strong>Retention summary:</strong> Account email, profile details, password hashes, tasks, and captures are deleted immediately. Minimal non-personal security audit records may be retained briefly solely for fraud prevention and legal compliance.</p>
      <form method="POST" action="/delete-account">
        <div>
          <label for="email">Account Email</label>
          <input id="email" name="email" type="email" required placeholder="you@domain.com" />
        </div>
        <div>
          <label for="password">Password</label>
          <input id="password" name="password" type="password" required minlength="6" placeholder="Enter your account password" />
        </div>
        <button type="submit">Permanently Delete My Account &amp; Data</button>
      </form>
      `
    );
    res.status(200).type('html').send(html);
  });

  router.post(
    '/delete-account',
    express.urlencoded({ extended: false }),
    async (req, res, next) => {
      try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';

        if (!email || !password) {
          res.status(400).type('html').send(
            wrapPage(
              'Account & Data Deletion',
              `<div class="error">Please enter both your email address and password.</div><p><a href="/delete-account">Try again</a></p>`
            )
          );
          return;
        }

        const authRecord = await deps.userRepo.findLocalAuthByEmail(email);
        if (!authRecord || !(await verifyPassword(password, authRecord.passwordHash))) {
          res.status(401).type('html').send(
            wrapPage(
              'Account & Data Deletion',
              `<div class="error">Incorrect email or password. No account was deleted.</div><p><a href="/delete-account">Back to deletion form</a></p>`
            )
          );
          return;
        }

        const deleted = await deps.userRepo.softDeleteUser(authRecord.user.id);
        if (deleted) {
          await deps.auditRepo.record({
            actorId: authRecord.user.id,
            action: 'user.account_deleted_web',
            resourceType: 'user',
            resourceId: authRecord.user.id,
            requestId: req.requestId,
          });
        }

        res.status(200).type('html').send(
          wrapPage(
            'Account Deleted',
            `<div class="success">Your MOMENTUM account, profile, tasks, and capture records have been permanently deleted.</div>`
          )
        );
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

