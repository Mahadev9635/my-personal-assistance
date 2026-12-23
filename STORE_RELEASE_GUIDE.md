# FRIEND AI — Windows, Android, iOS, Play Store & App Store Release Guide

**Official Creator & Developer:** Nishant Agnihotri  
**App ID:** `com.nishantagnihotri.friendai`

> **Important Note:** Store submissions require your own verified developer accounts (Google Play Console, Apple Developer Program, Microsoft Partner Center) plus signing keys and store review approval. Everything inside this repo is now **install-ready (PWA)** and **store-packaging ready (`capacitor.config.json` + icons + manifest)**.

---

## Step 1 — Publish Your Live HTTPS URL First

All mobile & desktop store wrappers need a live, public HTTPS URL (and backend APIs running).
1. Click **Publish** in the workspace (or deploy to your VPS / Cloud Run / Streamlit Cloud for `app.py`).
2. Keep your live URL ready (example: `https://your-friend-ai-domain.com`).

---

## Step 2 — Instant Install Right Now (No Store Fees)

Users can install FRIEND AI directly today as a standalone app:

- **Windows (Chrome / Edge):** Open your live URL → click **Install App** in the top header (or browser address bar install icon).
- **Android (Chrome):** Open your live URL → tap **Install App** in the top header.
- **iOS (iPhone / iPad Safari):** Open your live URL → tap **Install on iOS** → **Share → Add to Home Screen**.

---

## Step 3 — Google Play Store (Android `.aab`)

### Option A: Capacitor (Recommended for native store app)
Run locally on your computer with Node.js and Android Studio:
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Inside Android Studio:
1. For API calls (`/api/*`), set `"server": { "url": "https://your-live-friend-ai-url" }` in `capacitor.config.json` before `npx cap sync android` so the Android app connects to your live HTTPS backend.
2. Go to **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**.
3. Create a Google Play Console account ($25 one-time), create app **FRIEND AI**, upload your `.aab`, add screenshots, privacy policy URL, and submit for review.

### Option B: PWABuilder / Bubblewrap (TWA)
1. Paste your live published HTTPS URL at `https://www.pwabuilder.com/`.
2. Choose **Android → Package for Stores** to generate a signed `.aab`.
3. Upload the generated SHA-256 fingerprint into `public/.well-known/assetlinks.json` (template included at `public/.well-known/assetlinks.json.example`) so the address bar is hidden.

---

## Step 4 — Apple App Store (iOS `.ipa`)

Apple requires a **Mac with Xcode** and an **Apple Developer Program** account ($99/year).
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
```
Inside Xcode:
1. Set your live backend URL in `capacitor.config.json` (`server.url`) so `/api/*` routes work on iPhone/iPad.
2. Select your Apple Developer **Team**, confirm Bundle ID `com.nishantagnihotri.friendai`, and choose **Product → Archive**.
3. Upload via **Distribute App → App Store Connect**, test in **TestFlight**, add iOS screenshots & privacy details, and submit for App Review.

*(Note: For Apple App Store approval, ensure every button works honestly and provide a clear Privacy Policy URL + demo account instructions if login is enabled.)*

---

## Step 5 — Microsoft Store (Windows `.msix`)

1. Open `https://www.pwabuilder.com/` and paste your live HTTPS URL.
2. Choose **Windows → Package for Stores** to generate a signed `.msix` bundle using your Microsoft Partner Center publisher details.
3. Upload the `.msix` package to Microsoft Partner Center and submit for certification.

---

## Security Checklist Before Store Submission

- Never commit `.env`, `.streamlit/secrets.toml`, Android keystores (`.jks`), or Apple signing certificates to GitHub.
- Verify `OWNER_ADMIN_EMAIL` / `OWNER_ADMIN_PASSCODE` is configured strictly in server environment variables so public store users open **Standard User Mode** only.
- Confirm your Privacy Policy explains microphone/camera permissions (used only when user taps Voice Input or attaches a CCTV webcam).
