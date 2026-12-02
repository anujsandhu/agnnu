import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { handleDashboardRequest } from './project-intelligence/scripts/serve-dashboard.mjs';

const analyzeBundle = process.env.ANALYZE === '1';

function projectIntelligenceDevPlugin() {
  return {
    name: 'agnnu-project-intelligence-dev-only',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const handled = await handleDashboardRequest(req, res);
          if (!handled) next();
        } catch (err) {
          next(err);
        }
      });
    }
  };
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const gradleBuild = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8');
const buildCode = Number(gradleBuild.match(/versionCode\s+(\d+)/)?.[1] || 2);

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '2.1.0'),
    __APP_BUILD__: JSON.stringify(buildCode)
  },
  plugins: [
    react(),
    tailwindcss(),
    projectIntelligenceDevPlugin(),
    ...(analyzeBundle
      ? [
          visualizer({
            filename: 'project-intelligence/reports/bundle-stats.html',
            gzipSize: true,
            brotliSize: false
          })
        ]
      : [])
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-firestore', test: /node_modules\/(@firebase\/firestore|@grpc)/, priority: 24 },
            { name: 'vendor-firebase-core', test: /node_modules\/(@?firebase)/, priority: 20 },
            { name: 'vendor-motion', test: /node_modules\/framer-motion/, priority: 18 },
            { name: 'vendor-icons', test: /node_modules\/(@phosphor-icons|lucide-react)/, priority: 15 },
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler)/, priority: 12 }
          ]
        }
      }
    }
  },
  server: {
    host: true,
    port: 4173
  },
  preview: {
    host: true,
    port: 4173
  }
});
