import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { patientAliasPlugin } from './vite.patient-alias';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  // Lets `.env.local` (VITE_PROXY_TARGET=...) redirect the API proxy without env vars,
  // so the managed preview server can point at an API on a non-default port.
  const env = loadEnv(mode, root, '');
  const apiTarget = process.env.VITE_PROXY_TARGET || env.VITE_PROXY_TARGET || 'http://localhost:3000';
  return {
  plugins: [react(), patientAliasPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(root, '../patient-pwa/src'),
    },
    /** Patient PWA pages are aliased into this app. Dedupe shared singletons so
     *  react-i18next/i18next resolve to ONE instance across both workspaces —
     *  otherwise the patient I18nextProvider and patient components bind to
     *  different react-i18next copies and translation keys render raw. */
    dedupe: ['react', 'react-dom', 'i18next', 'react-i18next'],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    /** Fail fast if :5173 is taken — avoids silent port bump while docs/links still say 5173 */
    strictPort: true,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/health': { target: apiTarget, changeOrigin: true },
    },
  },
  build: {
    /** Android System WebView on older devices lacks newest JS — keep output compatible */
    target: 'es2018',
    rollupOptions: {
      output: {
        /**
         * Routes are lazy (see App.tsx), so without this every chunk would
         * re-bundle its own copy of React and the query client. Pulling the
         * shared libraries into stable vendor chunks means they are downloaded
         * once and then cached across every route and every deploy that does
         * not change them — which matters most on the slow connections this
         * product is actually used on.
         */
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (id.includes('react-router')) return 'vendor-router';
          if (id.includes('@tanstack')) return 'vendor-query';
          if (id.includes('i18next')) return 'vendor-i18n';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
          return 'vendor';
        },
      },
    },
    /** The per-route chunks are small now; flag anything that creeps back up. */
    chunkSizeWarningLimit: 350,
  },
  };
});
