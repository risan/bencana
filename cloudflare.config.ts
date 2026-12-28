import { defineConfig } from 'cf/config';

// Static files only, without a Worker script. Workers Builds deploys main with `npx cf deploy ./dist`.
export default defineConfig({
  worker: {
    name: 'bencana',
    compatibilityDate: '2026-12-01',
    domains: ['bencana.risanb.com'],
    workersDev: false,
    assets: { notFoundHandling: '404-page' },
  },
});
