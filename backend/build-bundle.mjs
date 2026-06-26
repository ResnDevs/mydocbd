// Bundles the Fastify API into a single ESM file for Vercel.
// Workspace packages (@connected-care/*) point at TS source, which plain Node can't
// resolve at runtime — so we inline them here. Everything else in node_modules
// (fastify, @prisma/client, …) stays external and ships in the function's node_modules.
import { build } from 'esbuild';

await build({
  entryPoints: ['apps/api/src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: 'apps/api/dist/index.js',
  // Some external CJS deps call require(); provide it in the ESM output.
  banner: { js: "import{createRequire as ___cr}from'module';const require=___cr(import.meta.url);" },
  plugins: [
    {
      name: 'inline-workspace-external-node-modules',
      setup(b) {
        // Bare specifiers only (relative/absolute imports are bundled normally).
        b.onResolve({ filter: /^[^./]/ }, (args) => {
          if (args.path.startsWith('@connected-care/')) return undefined; // inline workspace src
          return { path: args.path, external: true }; // keep node_modules + builtins external
        });
      },
    },
  ],
});
console.log('API bundled → apps/api/dist/index.js');
