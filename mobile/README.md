# Chaganti Real Estate — mobile app

A native Android and iOS app for agents, built with Expo (React Native, TypeScript, Expo Router).
It uses the **same FastAPI backend and MongoDB Atlas database** as the web app, so agents sign in with the same
account and see the same properties, sellers, buyers, plans, follow-ups, deals and notifications. The app never
connects to MongoDB itself: every request goes through the existing API.

```
Web frontend ──┐
               ├── FastAPI backend ── MongoDB Atlas
Mobile app ────┘
```

## Setup

```bash
cd mobile
npm install
cp .env.example .env      # then set EXPO_PUBLIC_API_BASE_URL (see below)
```

`EXPO_PUBLIC_API_BASE_URL` is the only setting. It is compiled into the app and readable by anyone who has the app,
so never put a password, database address or secret key in it.

| Where the app runs | Value |
| --- | --- |
| Production backend | `https://chaganti-real-estates-pgns.vercel.app/api/v1` (also the default when unset) |
| Android emulator → local backend | `http://10.0.2.2:8000/api/v1` |
| Phone on the same Wi-Fi → local backend | `http://<your computer's LAN IP>:8000/api/v1` |

`localhost` on a phone means the phone itself, not your computer. For a local backend reachable from a phone, start it
on all interfaces: `uvicorn app.main:app --host 0.0.0.0 --port 8000` (from `backend/`).

## Run

The app uses native modules that Expo Go does not include (keyboard handling, WebView ad engine), so it runs as a
development build.

```bash
npx expo run:android      # builds and installs the debug app on a running emulator or a USB-connected phone
npx expo start            # start Metro again later; the installed app reconnects to it
npx expo run:ios          # macOS with Xcode only
```

Checks:

```bash
npm run typecheck
npx expo-doctor
```

## Builds (EAS)

| Profile | Output | Backend |
| --- | --- | --- |
| `development` | debug APK | from `.env` |
| `preview` | installable APK for internal testing | production |
| `production` | AAB for Google Play, iOS build for the App Store | production |

```bash
npx eas-cli@latest build --profile preview --platform android
```

EAS builds need an Expo account; store publishing needs Google Play and Apple developer accounts.

## Sign-in

Mobile sign-in uses the existing login endpoint with the header `X-Client-Platform: mobile`. The backend then also
returns the session token, which the app keeps in the phone's secure storage (Android Keystore / iOS Keychain) and
sends as `Authorization: Bearer …`, with the CSRF token on changes. The web's cookie sign-in is unchanged. Logging out
revokes the session on the server and clears all cached data on the phone.

## Shared code

Calculations, measurement units, location lists, translations and the advertisement templates come from the web
app's own code, so both apps give the same numbers and the same adverts. `npm run sync` (run automatically by
`npm start`) copies them into `src/shared/generated/`. Advertisements are drawn offline by the web template engine in a
hidden, network-blocked WebView; seller details are never passed to it.

## Notifications

In-app notifications (bell, unread count, follow-up and deal reminders, plan updates) come from the backend.
Phone push notifications while the app is closed are not available yet: the backend sends web push only, and
mobile push would need an Expo push service on the backend.

## Release APK (local, signed)

- The release key is `credentials/chaganti-release.jks`, with its passwords in `credentials/keystore.properties`. Both are git-ignored. **Back them up somewhere safe.** Every future update must be signed with this same key, or phones will refuse to install it over the old version.
- Release builds use `EXPO_PUBLIC_API_BASE_URL=https://chaganti-real-estates-pgns.vercel.app/api/v1`.
- Before each new release, raise `version` and `android.versionCode` in `app.json`.
- Build with `assembleRelease`, setting `CRE_KEYSTORE_PROPS` to the properties file. The finished APK goes in `releases/`, which is also git-ignored.
