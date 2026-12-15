const android = document.querySelector('#publicAndroid');
const link = document.querySelector('#publicAndroidLink');
try {
  const res = await fetch('/version.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('manifest unavailable');
  const release = await res.json();
  const version = release.versionName;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('invalid version');
  const expected = 'https://github.com/DAVIFS22/clipforge-app/releases/download/v' + version + '/ClipForge-' + version + '.apk';
  if (release.downloadAvailable !== true || release.apkUrl !== expected || !/^[a-f0-9]{64}$/.test(release.sha256 || '')) throw new Error('public APK unavailable');
  link.href = expected;
  link.textContent = 'Baixar Android ' + version;
  android.hidden = false;
  document.querySelector('#customerPlatforms [data-platform="android"]')?.setAttribute('hidden', '');
} catch {
  // The account-based downloads below are still available if the public release is withdrawn.
}
