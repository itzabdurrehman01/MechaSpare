// Builds the MechaSpare website into ./www for the native app.
//
// The app needs to know where the backend is:
//   npm run build:web                    -> this PC's Wi-Fi address (real phone on the same network)
//   npm run build:web -- --emulator      -> localhost:5000 through `adb reverse` (emulator or USB phone)
//   npm run build:web -- --ios-sim       -> localhost:5000 (iOS Simulator shares the Mac's network)
//   MOBILE_API_URL=https://api.example.com/api npm run build:web   -> any server
const { execSync } = require('child_process');
const os = require('os');
const path = require('path');

const lanAddress = () => {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.') && !a.address.startsWith('172.')) return a.address;
    }
  }
  return 'localhost';
};

const api = process.env.MOBILE_API_URL
  || (['--emulator', '--usb', '--ios-sim'].some((f) => process.argv.includes(f))
    // adb reverse maps the device's localhost:5000 to this PC, which also avoids
    // Android 17's local-network permission prompt.
    ? 'http://localhost:5000/api'
    : `http://${lanAddress()}:5000/api`);

const frontend = path.resolve(__dirname, '..', '..', 'mechaspare-frontend');
const out = path.resolve(__dirname, '..', 'www');

// Push notifications only switch on when the platform is set up for them:
//   Android: android/app/google-services.json from your Firebase project
//   iPhone:  Push Notifications capability added in Xcode, then MOBILE_PUSH_IOS=true
const fs = require('fs');
const pushAndroid = fs.existsSync(path.resolve(__dirname, '..', 'android', 'app', 'google-services.json'));
const pushIos = process.env.MOBILE_PUSH_IOS === 'true';

console.log(`Building the website for the app. Backend: ${api}`);
console.log(`Push notifications: Android ${pushAndroid ? 'on' : 'off (no google-services.json)'}, iPhone ${pushIos ? 'on' : 'off (MOBILE_PUSH_IOS not set)'}`);
execSync('npx react-scripts build', {
  cwd: frontend,
  stdio: 'inherit',
  env: {
    ...process.env,
    REACT_APP_API_BASE_URL: api,
    REACT_APP_NATIVE: 'true',
    REACT_APP_PUSH_ANDROID: String(pushAndroid),
    REACT_APP_PUSH_IOS: String(pushIos),
    BUILD_PATH: out,
    GENERATE_SOURCEMAP: 'false',
    DISABLE_ESLINT_PLUGIN: 'true',
  },
});
console.log(`Done: ${out}`);
