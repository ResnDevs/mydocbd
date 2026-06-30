import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const aab = join(root, 'android/app/build/outputs/bundle/release/app-release.aab');
const releases = join(root, '../../releases/Connected-Care-All-Portals.aab');

mkdirSync(dirname(releases), { recursive: true });
copyFileSync(aab, releases);
console.log('Copied release AAB to releases/Connected-Care-All-Portals.aab');
