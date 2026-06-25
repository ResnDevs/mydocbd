import type { Plugin } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const patientSrc = path.resolve(root, '../patient-pwa/src');

/** Resolve `@/` imports inside patient-pwa when bundled by the web app. */
export function patientAliasPlugin(): Plugin {
  return {
    name: 'patient-alias',
    resolveId(source, importer) {
      if (!source.startsWith('@/') || !importer?.includes('patient-pwa')) return null;
      return path.resolve(patientSrc, source.slice(2));
    },
  };
}
