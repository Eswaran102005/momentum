# MOMENTUM — Google Play Store Pre-Submission Compliance Audit

**App:** MOMENTUM (`com.eswaran.momentumtasks`)  
**Target Version:** `1.0.0` (`versionCode: 1`)  
**Audit Date:** 2026-12-04  
**Compliance Standard:** Google Play Developer Program Policies + `app-store-compliance` (`v2.5.6`)

---

## 1. Automated Code & Config Scan Summary

Baseline run via `app-store-compliance-guard.sh` on `apps/mobile` detected `critical=0`, `high=5`, `medium=2`.

### Remediations Applied in Codebase

| Pattern / Area | Severity | Root Cause Found | Fix Implemented | File(s) |
|---|---|---|---|---|
| `ANDROID-R8-OPTIMIZATION-MISSING` | HIGH | `android/app/build.gradle` defaulted `enableMinifyInReleaseBuilds` and `enableShrinkResources` to `false`. | Defaulted both R8 minification (`minifyEnabled`) and resource shrinking (`shrinkResources`) to `true` in release builds. | [build.gradle](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/android/app/build.gradle) |
| `ANDROID-OVERLAY-TAPJACKING` | HIGH | Generated `AndroidManifest.xml` retained `android.permission.SYSTEM_ALERT_WINDOW`. | Removed `SYSTEM_ALERT_WINDOW` from `AndroidManifest.xml` and kept `blockedPermissions` in `app.json`. | [AndroidManifest.xml](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/android/app/src/main/AndroidManifest.xml) |
| `GOOGLE-MISSING-PRIVACY-POLICY` | HIGH | App lacked external Privacy Policy, Terms of Service, and Web Account Deletion URLs required by Google Play. | Implemented `GET /privacy`, `GET /terms`, `GET /delete-account`, and `POST /delete-account` in backend and linked them in `Privacy & Data Control`. | [legal.ts](file:///Users/macbook/Desktop/playstore%20app/apps/backend/src/routes/legal.ts), [privacy.tsx](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/src/app/settings/privacy.tsx) |
| Placeholder / Unfinished UI Copy | CRITICAL (Manual) | `Subscription & Plan` screen stated *"arrives in Milestone 5"* and *"Google Play Billing (M5)"*. | Replaced roadmap copy with accurate active free-plan feature disclosure. | [subscription.tsx](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/src/app/settings/subscription.tsx) |
| Release Keystore Support | BLOCKER (Manual) | `build.gradle` `release` build used `debug.keystore` unconditionally. | Added `signingConfigs.release` property support + `eas.json` `production` (`app-bundle`). | [build.gradle](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/android/app/build.gradle), [eas.json](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/eas.json) |
| Versioning & Privacy Manifest | MEDIUM | `app.json` was `0.1.0` without `versionCode` or iOS privacy manifest declarations. | Bumped `version` to `1.0.0`, added `versionCode: 1`, added `ios.privacyManifests`, and added `extra` legal paths. | [app.json](file:///Users/macbook/Desktop/playstore%20app/apps/mobile/app.json) |

---

## 2. Google Play Data Safety Declaration Matrix

Declare these exact items in Google Play Console (**App content → Data safety**) to prevent `GOOGLE-DATASAFETY-MISMATCH`:

| Data Category | Data Type | Collected | Shared | Purpose | Notes |
|---|---|---|---|---|---|
| Personal info | Name | Yes | No | Account management, App functionality | `displayName` / `fullName` stored in MongoDB. |
| Personal info | Email address | Yes | No | Account management, Fraud prevention | Verified via 6-digit OTP email; never shared with third-party ad networks. |
| User content | Files, docs, audio, photos (Optional) | Yes (user-initiated) | Yes (Google Gemini API on explicit consent) | App functionality (Smart Capture AI extraction) | Sent only when user accepts AI Consent and triggers Smart Capture. |
| App activity | Tasks, reminders & preferences | Yes | No | App functionality | Synced across devices with MongoDB Atlas. |
| Security practices | Data encrypted in transit | Yes (HTTPS/TLS required in production) | — | — | Deploy backend behind TLS (`https://api.<domain>`) before building Play release AAB. |
| Security practices | Account & data deletion | Yes | — | — | Available both in-app (`Profile → Privacy → Delete Account & Data`) and online (`/delete-account`). |
| Ads / Tracking | Third-party advertising / analytics | **No** | **No** | — | Zero ad SDKs or cross-app tracking SDKs included. |

---

## 3. Android Permissions Audit

| Permission | Declared In | Core Feature | Optional / Justified |
|---|---|---|---|
| `INTERNET` | Auto / `AndroidManifest.xml` | API communication & sync | Required |
| `RECORD_AUDIO` (`expo-audio`) | `app.json` plugin | Smart Capture Voice Memo | Optional; runtime prompt when tapping Record |
| `CAMERA` (`expo-image-picker`) | `app.json` plugin | Smart Capture Scan Photo | Optional; runtime prompt when tapping Scan Photo |
| `VIBRATE` | `AndroidManifest.xml` | Haptics / UI feedback | Standard low-risk permission |
| `SYSTEM_ALERT_WINDOW` | **Removed** | Unused | Blocked via `app.json` and removed from `AndroidManifest.xml` |
| `READ_MEDIA_IMAGES` / `READ_MEDIA_VIDEO` | **Blocked** | Android Photo Picker used instead | Blocked via `app.json` (scoped Photo Picker needs no broad media permission) |

---

## 4. Remaining Manual Pre-Submission Release Gate (Must Complete Before Submitting to Play Console)

1. **Deploy Production Backend Over HTTPS:**
   - Replace `EXPO_PUBLIC_API_URL=http://10.234.155.7:4000/api/v1` in production EAS environment (`eas secret:create` or `eas.json` env) with your live TLS backend URL (`https://api.<yourdomain>.com/api/v1`). Android releases block cleartext HTTP traffic by default.
   - Verify `https://api.<yourdomain>.com/privacy`, `/terms`, and `/delete-account` load cleanly over HTTPS and paste those URLs into Play Console **Store listing** & **Data safety**.
   - Configure production Gmail/SMTP or dedicated transactional SMTP provider credentials on the production backend server.
2. **Generate Production Upload Key / Build Signed AAB:**
   - Run `eas build --platform android --profile production` (recommended — EAS manages Play App Signing upload keystore automatically), or provide a release upload keystore via `MOMENTUM_UPLOAD_STORE_FILE` / `MOMENTUM_UPLOAD_STORE_PASSWORD` in Gradle.
   - Never upload an APK/AAB signed with `debug.keystore`.
3. **Create a Reviewer Demo Account (If Providing Non-OTP Reviewer Access):**
   - Provide a pre-verified demo email and password in Play Console **App access → All or some functionality is restricted**, along with exact tap paths for Sign In, Home Dashboard swipe actions, Smart Capture AI extraction, and Profile → Delete Account.
4. **Play Console Legal & Testing Gates:**
   - Complete **IARC Content Rating**, **Target Audience**, and **EEA/UK Trader Status** declarations in Play Console.
   - If publishing from a personal Google Play developer account created after Nov 2023, complete the **12-tester / 14-day closed testing** track before applying for Production access.
   - Replace any unused Expo template starter assets inside `apps/mobile/assets/images/` (`react-logo*.png`, `tutorial-web.png`) if desired before creating store listing screenshots (`apps/mobile` runtime screens use `icon.png`, `adaptiveIcon`, and Lucide icons).
   - Capture store screenshots directly from the `1.0.0` release build showing Home, Smart Capture, Inbox, Plan, and Profile in active use.

