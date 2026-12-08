# Uslub Al-Umran · iPhone app

A native iOS shell around the employee web app (`attendance/`), with real iPhone features:

- **Native location**: `navigator.geolocation` is served by Core Location (one permission prompt, and it asks for "Precise Location" when the phone only allows approximate). Location is read **only while the check-in screen asks**, never in the background.
- **Face ID / Touch ID sign-in**: the ID number and PIN are stored in the Keychain on the phone, behind biometrics.
- **"Forgot to check out?" reminder**: a local notification 30 minutes after the day's shift ends. It is removed at check-out.
- Native haptics, a status bar that follows the app's theme, a branded splash, an offline screen, and the selfie camera without extra prompts.
- Arabic and English (follows the language chosen in the app).

The web code talks to the app through `window.UslNative` (see `ios/Uslub/WebContainer.swift → bridgeJS`). In a normal browser the same code simply skips those features.

## How it is built (no Mac needed)
`.github/workflows/ios.yml` runs on GitHub's macOS machines whenever `ios/**` changes:
1. Generates the Xcode project from `ios/project.yml` (XcodeGen) and compiles it.
2. If the App Store Connect secrets are set, it signs, uploads to App Store Connect and publishes the build on **TestFlight** (an "Employees" group with a public link).

`.github/workflows/appstore.yml` (run by hand) fills in the App Store listing (Arabic + English texts, screenshots from `store/appstore/`, category, age rating, free price) and **submits for review**.

## One-time setup (owner)
1. An **Apple Developer Program** membership.
2. In App Store Connect: **Apps → + → New App**: iOS · name «أسلوب العمران» · primary language Arabic · Bundle ID `com.uslubsa.attendance` · SKU `uslub-attendance`. The workflow registers the bundle ID the first time it runs. Run it once and it tells you when the app record is missing.
3. **Users and Access → Integrations → App Store Connect API → +**: create a key with the **Admin** role, then download the `.p8` file (only once).
4. In GitHub, go to this repository → **Settings → Secrets and variables → Actions → New repository secret**, and add:
   - `ASC_KEY_ID`: the key's ID
   - `ASC_ISSUER_ID`: the Issuer ID shown above the keys
   - `ASC_KEY_P8`: the whole contents of the `.p8` file
   - `APPLE_TEAM_ID`: Membership details → Team ID
   - `REVIEW_DEMO_ID` / `REVIEW_DEMO_PIN`: an employee account for Apple's reviewers, with "May check in from anywhere" ticked in the HR dashboard.
5. **Actions → iPhone app → Run workflow** builds and uploads to TestFlight. Then **Actions → App Store listing → Run workflow (submit)** sends it for review.
6. App Store Connect → **App Privacy**: precise location, photos, name, user ID and health (medical reports), all "linked to the user" and "app functionality", with no tracking.
