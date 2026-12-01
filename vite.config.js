import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2020',
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-firebase', test: /node_modules\/(@?firebase|@grpc)/, priority: 20 },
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
