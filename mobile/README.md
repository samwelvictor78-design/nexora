# NEXORA Android app

The Android client is planned as an Expo React Native app connected to the same `server` API as the website. This first delivery establishes the shared API and web MVP. The Android client is intentionally a separate next build step so it can be tested on a real Android device before producing an APK.

Suggested setup once implemented:
- Expo SDK
- React Native
- Secure token storage (`expo-secure-store`)
- API base URL pointing to the deployed NEXORA API
