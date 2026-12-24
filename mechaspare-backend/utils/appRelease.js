// utils/appRelease.js
// The newest Android app people can download. Its build number is in the
// download's label on GitHub, e.g. "MechaSpare for Android (build 42)".
const RELEASE = 'https://api.github.com/repos/itzabdurrehman01/MechaSpare/releases/tags/android-v1.0';
const FRESH_FOR = 60 * 60_000;

let cached = null;
let checkedAt = 0;

const readBuild = (release) => {
  const apk = (release?.assets || []).find((a) => a.name?.endsWith('.apk'));
  const build = Number(/build (\d+)/i.exec(apk?.label || '')?.[1]);
  return build ? { build, url: apk.browser_download_url } : null;
};

/** { build, url } or null when it isn't known. Never throws. */
const latestApp = async () => {
  if (Date.now() - checkedAt < FRESH_FOR) return cached;
  checkedAt = Date.now(); // also after a failure, so GitHub isn't asked on every visit
  try {
    const res = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(5000) });
    if (res.ok) cached = readBuild(await res.json());
  } catch { /* keep what we had */ }
  return cached;
};

module.exports = { latestApp, readBuild };
