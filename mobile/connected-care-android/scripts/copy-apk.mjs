import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apk = join(root, 'android/app/build/outputs/apk/debug/app-debug.apk');
const releases = join(root, '../../releases/Connected-Care-All-Portals.apk');

mkdirSync(dirname(releases), { recursive: true });
copyFileSync(apk, releases);
console.log('Copied debug APK to releases/Connected-Care-All-Portals.apk');
