import { registerPlugin } from '@capacitor/core';
import type { FirebasePnvPlugin } from './definitions.js';

export * from './definitions.js';

export const FirebasePnv = registerPlugin<FirebasePnvPlugin>('FirebasePnv', {
  web: () => import('./web.js').then((m) => new m.FirebasePnvWeb()),
});
