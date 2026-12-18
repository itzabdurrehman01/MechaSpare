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

## iOS
Run `npx cap add ios` on a Mac with Xcode, then `npm run sync` and `npx cap open ios`.
