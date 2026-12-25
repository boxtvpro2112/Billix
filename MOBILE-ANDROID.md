# Billix Android

This branch contains the first isolated Android/Capacitor build scaffold.

## Current architecture

- Android shell: Capacitor 7
- Existing web application: hosted at https://billix-seven.vercel.app
- Backend and authentication: existing Vercel API routes and Supabase project
- Production web files are not modified by this scaffold.

The Android shell currently opens the hosted Billix website. This is an initial integration step, not the finished mobile redesign.

## Build

Run the **Build Billix Android APK** workflow from GitHub Actions. Download the generated `billix-debug-apk` artifact and install the APK on an Android device.

## Important follow-up before release

1. Test email/password sign-in and sign-up on a real Android device.
2. Verify Cloudflare Turnstile behavior inside Android WebView.
3. Configure and test Google and LinkedIn OAuth return paths to the app.
4. Test password recovery, mandatory TOTP MFA, recovery codes, account deletion, and all API-backed security flows.
5. Replace the hosted-page shell with the approved mobile-specific onboarding, authentication, settings, and navigation design.
6. Create a signed release build only after the above tests pass.

Do not publish this debug APK as a production release.
