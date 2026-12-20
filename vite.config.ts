/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mdx from '@mdx-js/rollup';
import remarkGfm from 'remark-gfm';

// One config for the dev server, the production build and Vitest.
export default defineConfig({
  plugins: [
    // Lessons are MDX (Markdown + JSX, src/content/lessons): compiled to React components before the React
    // plugin runs, so they get Fast Refresh too. remark-gfm adds footnotes (attribution) and tables.
    { enforce: 'pre', ...mdx({ remarkPlugins: [remarkGfm] }) },
    react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
  ],
  server: {
    // Web MIDI needs a secure context; http://localhost qualifies.
    host: 'localhost',
  },
  build: {
    // VexFlow (notation) is ~1 MB minified and lives in its own lazily loaded chunk (Staff loads it on
    // first use), so it doesn't slow the first page load. Raise the warning limit for that chunk.
    chunkSizeWarningLimit: 1100,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // Generator tests make hundreds of questions each. GitHub's runners are several times slower than a laptop, and the
    // default 5 s failed CI and a release on tests that were right.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/**/*.d.ts'],
      // PLAN §10a: engine >= 90%, overall >= 70%. Don't lower these without asking.
      thresholds: {
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 70,
        'src/engine/**': { lines: 90, statements: 90, functions: 90, branches: 90 },
      },
    },
  },
});
