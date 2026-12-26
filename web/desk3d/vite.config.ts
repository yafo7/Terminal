import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  build: {
    rolldownOptions: {
      input: ['index.html','library.html'].map(path=>fileURLToPath(new URL(path,import.meta.url)))
    }
  }
});
