import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig } from 'vite';
import viteReact from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import {
  layerwise,
  layerwiseEmailWorker,
  layerwiseStorageWorker
} from '@layerwise/vite';

export default defineConfig({
  server: {
    host: process.env.HOSTNAME || '127.0.0.1',
    watch: {
      ignored: [
        '**/.layerwise/**',
        '**/.local/**',
        '**/.tanstack/**',
        '**/.wrangler/**',
        '**/dist/**',
        '**/pipeline/.work/**',
        '**/pipeline/.sources/**'
      ]
    }
  },
  resolve: {
    alias: [
      { find: '@tanstack/start', replacement: '@tanstack/react-start' },
      // one copy of three.js: addons and three-mesh-bvh import 'three', the app uses the WebGPU build
      { find: /^three$/, replacement: 'three/webgpu' }
    ],
    tsconfigPaths: true
  },
  plugins: [
    layerwise(),
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      auxiliaryWorkers: [layerwiseStorageWorker(), layerwiseEmailWorker()]
    }),
    tanstackStart(),
    viteReact()
  ]
});
