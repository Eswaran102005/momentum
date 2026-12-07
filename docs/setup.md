# MOMENTUM — Environment & Local Setup Guide

## 1. Prerequisites

- **Node.js** `>= 20` (tested on `v24.20.0`)
- **npm** `>= 10` (tested on `v11.19.0`)
- **MongoDB**: Local MongoDB (`127.0.0.1:27017`) or a **MongoDB Atlas** cluster URI
- **Firebase Project**: With **Authentication -> Email/Password** enabled
- **Android Testing**:
  - Physical Android device with **Expo Go** (fastest for Milestone 1), OR
  - **Android Studio + Android SDK + Java 17+** (`ANDROID_HOME` configured) for local emulator / native builds, OR
  - **EAS Build** (`eas build -p android`) for cloud Android APK/AAB builds.

---

## 2. Backend Configuration (`apps/backend/.env`)

Copy `apps/backend/.env.example` to `apps/backend/.env`:

```bash
cp apps/backend/.env.example apps/backend/.env
```

Required variables:
- `MONGODB_URI`: MongoDB Atlas connection string (`mongodb+srv://...`) or local MongoDB (`mongodb://127.0.0.1:27017/momentum`).
- `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_PROJECT_ID` with `GOOGLE_APPLICATION_CREDENTIALS`): Service account JSON from Firebase Console -> Project Settings -> Service Accounts.
  - **Never commit service account JSON or `.env` files.**
- `CORS_ORIGINS`: Comma-separated allowed origins (e.g. `http://localhost:8081,http://localhost:5173`).

---

## 3. Mobile Configuration (`apps/mobile/.env`)

Copy `apps/mobile/.env.example` to `apps/mobile/.env`:

```bash
cp apps/mobile/.env.example apps/mobile/.env
```

Required variables:
- `EXPO_PUBLIC_API_URL`:
  - iOS Simulator / Web: `http://localhost:4000/api/v1`
  - Android Emulator: `http://10.0.2.2:4000/api/v1`
  - Physical Android Device (same Wi-Fi): `http://<YOUR_MAC_LAN_IP>:4000/api/v1`
- `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`:
  - Obtain from Firebase Console -> Project Settings -> Your Apps -> Web/SDK config.

---

## 4. Verification Commands

```bash
# 1. Build shared package
npm run build --workspace=@momentum/shared

# 2. Typecheck all workspaces
npm run typecheck

# 3. Lint all workspaces
npm run lint

# 4. Run unit and integration tests
npm test

# 5. Check backend health once running
curl http://localhost:4000/api/v1/health
curl http://localhost:4000/api/v1/health/ready
```

