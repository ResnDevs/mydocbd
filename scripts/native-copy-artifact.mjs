// Copies the built native-Android artifact into releases/ with a stable name.
// Usage: node scripts/native-copy-artifact.mjs <apk|aab|debug>
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const out = resolve(root, 'android/connected-care-native/app/build/outputs');

const map = {
  apk: [`${out}/apk/release/app-release.apk`, 'releases/Connected-Care-Native.apk'],
  aab: [`${out}/bundle/release/app-release.aab`, 'releases/Connected-Care-Native.aab'],
  debug: [`${out}/apk/debug/app-debug.apk`, 'releases/Connected-Care-Native-debug.apk'],
};

const kind = process.argv[2];
const entry = map[kind];
if (!entry) {
  console.error('usage: native-copy-artifact <apk|aab|debug>');
  process.exit(1);
}
const [src, dst] = entry;
if (!existsSync(src)) {
  console.error('missing artifact:', src);
  process.exit(1);
}
mkdirSync(resolve(root, 'releases'), { recursive: true });
copyFileSync(src, resolve(root, dst));
const mb = (statSync(resolve(root, dst)).size / 1024 / 1024).toFixed(1);
console.log(`copied → ${dst} (${mb} MB)`);
