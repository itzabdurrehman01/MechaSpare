// Builds a debug APK you can install on any Android phone.
// Output: android/app/build/outputs/apk/debug/app-debug.apk
//
// Needs JDK 21 or newer (Capacitor 9). Set JAVA_HOME to it, or MOBILE_JAVA_HOME.
// Java can't open its internal sockets when the temp path is long or has spaces
// (e.g. C:\Users\Some Name\...), so Gradle gets a short temp folder inside this project.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const tmp = path.join(root, '.gtmp');
fs.mkdirSync(tmp, { recursive: true });

const env = {
  ...process.env,
  TEMP: tmp,
  TMP: tmp,
  GRADLE_OPTS: `${process.env.GRADLE_OPTS || ''} -Djava.io.tmpdir=${tmp} -Djdk.net.unixdomain.tmpdir=${tmp}`.trim(),
};
if (process.env.MOBILE_JAVA_HOME) env.JAVA_HOME = process.env.MOBILE_JAVA_HOME;

const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
execSync(`${gradlew} assembleDebug`, { cwd: androidDir, stdio: 'inherit', env });
console.log(`\nAPK ready: ${path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')}`);
