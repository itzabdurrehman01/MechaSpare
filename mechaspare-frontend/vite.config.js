// Vite builds and serves the website (it replaced Create React App).
// Settings keep their REACT_APP_* names and are read as process.env.REACT_APP_*.
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const KNOWN = ['API_BASE_URL', 'GA_ID', 'MAP_TILES', 'NATIVE', 'PUSH_ANDROID', 'PUSH_IOS', 'SENTRY_DSN', 'SENTRY_TRACES_SAMPLE_RATE', 'VERSION'];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  // Unset settings become undefined, so the code's own defaults apply.
  const define = Object.fromEntries([...new Set([...KNOWN.map((k) => `REACT_APP_${k}`), ...Object.keys(env)])]
    .map((k) => [`process.env.${k}`, env[k] === undefined ? 'undefined' : JSON.stringify(env[k])]));

  return {
    define,
    plugins: [react({ include: /\.(js|jsx)$/ })],
    // The source uses JSX in .js files.
    esbuild: { loader: 'jsx', include: /src\/.*\.jsx?$/, exclude: [] },
    optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
    server: { port: 3000, strictPort: true, host: true },
    preview: { port: 3000, strictPort: true },
    build: {
      outDir: process.env.BUILD_PATH || 'build',
      emptyOutDir: true,
      assetsDir: 'static', // cached for a year by nginx.conf
      sourcemap: false,
      chunkSizeWarningLimit: 1200, // the 3D scene is one lazy-loaded chunk
    },
    test: { environment: 'jsdom', globals: true, setupFiles: './src/setupTests.js' },
  };
});
