/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Files copied from public/ that the app needs to start offline. */
const STATIC_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
];

/**
 * Generates sw.js with the list of built files to precache, so the installed
 * app opens with no signal. The version changes whenever any file changes.
 */
function serviceWorker(): Plugin {
  return {
    name: 'lakewood-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map') && file !== 'index.html');
      const hash = createHash('sha256');
      for (const file of built.sort()) {
        const chunk = bundle[file];
        hash.update(file);
        hash.update(chunk.type === 'chunk' ? chunk.code : String(chunk.source));
      }
      for (const file of STATIC_SHELL.filter((f) => f !== './' && f !== 'index.html')) {
        hash.update(readFileSync(new URL(`./public/${file}`, import.meta.url)));
      }
      const template = readFileSync(new URL('./pwa/sw.template.js', import.meta.url), 'utf8');
      hash.update(template);
      const source = template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify([...STATIC_SHELL, ...built]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works from any sub-path (e.g. GitHub Pages).
  base: './',
  plugins: [react(), serviceWorker()],
  test: {
    environment: 'node',
  },
});
