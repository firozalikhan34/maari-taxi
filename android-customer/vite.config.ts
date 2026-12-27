import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import fs from 'node:fs';

const projectRoot = path.resolve(import.meta.dirname);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, 'VITE_');
  const apiBase = env.VITE_API_BASE_URL || 'https://maarigadi.com/api/';
  if (!['http:', 'https:'].includes(new URL(apiBase).protocol)) {
    throw new Error('VITE_API_BASE_URL must be an absolute API URL for Android.');
  }
  const firebaseKeys = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID'];
  const providedFirebaseKeys = firebaseKeys.filter((key) => Boolean(env[key]?.trim()));
  const firebaseReady = providedFirebaseKeys.length === firebaseKeys.length;
  if (providedFirebaseKeys.length > 0 && !firebaseReady) {
    throw new Error(`Android Firebase config is incomplete: missing ${firebaseKeys.filter((key) => !env[key]?.trim()).join(', ')}.`);
  }
  const authHost = firebaseReady ? new URL(`https://${env.VITE_FIREBASE_AUTH_DOMAIN}`).hostname : 'appassets.androidplatform.net';
  if (firebaseReady && ![`${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`, `${env.VITE_FIREBASE_PROJECT_ID}.web.app`].includes(authHost)) {
    throw new Error('Android Firebase authDomain must match this Firebase project Hosting domain.');
  }
  return {
    root: projectRoot,
    publicDir: path.resolve(projectRoot, '../public'),
    plugins: [react(), tailwindcss(), {
      name: 'android-origin-config',
      writeBundle() {
        fs.writeFileSync(path.resolve(projectRoot, 'app/src/main/assets/web/android-origin.json'), JSON.stringify({ host: authHost }));
      },
    }],
    define: {
      'import.meta.env.VITE_CUSTOMER_ANDROID': JSON.stringify('true'),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBase),
    },
    build: { outDir: path.resolve(projectRoot, 'app/src/main/assets/web'), emptyOutDir: true },
    server: { fs: { allow: [path.resolve(projectRoot, '..')] } },
  };
});
