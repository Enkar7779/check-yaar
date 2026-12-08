import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const STATIC_ASSETS = [
  'style.css',
  'hooks.js',
  'date-utils.js',
  'database.js',
  'app.js',
];

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'copy-vanilla-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          for (const file of STATIC_ASSETS) {
            const srcFile = path.resolve(__dirname, file);
            const destFile = path.resolve(distDir, file);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, destFile);
            }
          }
        },
      },
    ],
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
