# MechaSpare mobile app

The Android (and iOS) app is the MechaSpare website packaged with
[Capacitor](https://capacitorjs.com). Every screen and feature is the same code
as the website in `../mechaspare-frontend`, so the two never drift apart.
App-only extras live in `../mechaspare-frontend/src/native.js` (Android back
button, status bar colour).

## Requirements
- Node 20+, Android Studio / Android SDK (API 37), **JDK 21 or newer**
- The backend running (`../start-all.bat`)

## Build and install

| Where the app runs | Command |
| --- | --- |
| Android emulator, or a phone plugged in by USB | `npm run run:emulator` (uses `adb reverse`, backend at `localhost:5000`) |
| A phone on the same Wi-Fi as this PC | `npm run sync` then `npm run apk` (backend at this PC's Wi-Fi address) |
| A server on the internet | `set MOBILE_API_URL=https://your-api.example.com/api` then `npm run sync` and `npm run apk` |

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.
Copy it to the phone and open it to install (allow "install unknown apps").

If Gradle picks an old Java, point it at JDK 21+:
`set MOBILE_JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-25...` before `npm run apk`.

`npm run android` opens the project in Android Studio.

## Phone on Wi-Fi checklist
- Phone and PC on the same network.
- Windows Firewall must allow incoming connections to port 5000 (the backend).
- On Android 17+, allow "local network" access when the app asks.

## iOS (iPhone / iPad)

The Xcode project is in `ios/App` and uses the same website build as Android.
Apple only allows building on a **Mac with Xcode 16 or newer**:

```bash
npm install              # in this folder (and npm install in ../mechaspare-frontend)
npm run run:ios-sim      # iOS Simulator, backend on the same Mac at localhost:5000
npm run ios              # build for a real iPhone on your Wi-Fi and open Xcode
```

In Xcode pick your Apple ID team under *Signing & Capabilities*, plug in the iPhone and press Run.
For the App Store / TestFlight use *Product > Archive* (needs an Apple Developer account).

iOS extras: swipe from the left edge to go back, notch/home-indicator safe areas,
location and local-network permission prompts, branded icon and splash.

Plain-HTTP backends on your local network are allowed for development
(`NSAllowsLocalNetworking` in `ios/App/App/Info.plist`). For a release, point the app at an
HTTPS backend (`MOBILE_API_URL=https://...`) and remove those App Transport Security keys.

### Building without a Mac
The GitHub Actions workflow `.github/workflows/mobile-build.yml` builds both apps in the
cloud on every push that touches the website or app (or manually from the *Actions* tab):
an Android APK and an iOS Simulator build, downloadable as artifacts.

## Signed builds

Android only updates an installed app when the new one is signed with the same key.
Make the key once, on your own computer (needs Git for Windows and the GitHub CLI, signed in):

```powershell
powershell -ExecutionPolicy Bypass -File mechaspare-mobile\scripts\make-signing-key.ps1
```

It saves the key and its password in `Documents\MechaSpare signing key` and gives a copy to
GitHub Actions as repository secrets. **Keep that folder safe and private, and copy it to a USB
drive.** If it's lost, people have to uninstall the app before they can update.
From then on *Mobile build* makes signed builds with a rising version number.

## Telling people about an update

Installed apps offer an update when the download on the GitHub release is newer than they are.
Put the build number (the *Mobile build* run number) in the download's label when you publish it:

```powershell
gh release upload android-v1.0 "MechaSpare-android.apk#MechaSpare for Android (build 42)" --clobber
```

## Push notifications

The apps use the same notifications as the website. They stay off until each
platform is set up, so the apps build and run fine without any of this.

**Android**
1. Create a Firebase project and add an Android app with package `com.mechaspare.app`.
2. Download `google-services.json` into `android/app/` (it is git-ignored).
3. In Firebase → Project settings → Service accounts, generate a private key and
   set `FCM_SERVICE_ACCOUNT` to that file on the backend.
4. `npm run sync` and rebuild. The build prints `Push notifications: Android on`.

For the apps built on GitHub, save the same file as a repository secret (run it in Git Bash):

```bash
gh secret set GOOGLE_SERVICES_JSON < google-services.json
```

On a host without files, such as Railway, paste the whole private key JSON into the
`FCM_SERVICE_ACCOUNT` variable instead of a path.

**iPhone**
1. In Xcode, App target → Signing & Capabilities → + Capability → Push Notifications.
2. In your Apple Developer account, create an APNs key (.p8) and set `APNS_KEY`,
   `APNS_KEY_ID` and `APNS_TEAM_ID` on the backend (`APNS_SANDBOX=true` for Xcode builds).
3. Build the web part with `MOBILE_PUSH_IOS=true npm run build:web`, then `npx cap sync ios`.

People then turn notifications on in Settings → Notifications inside the app.

