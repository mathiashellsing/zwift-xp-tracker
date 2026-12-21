import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/api/**/*.test.js'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary', 'lcov', 'cobertura'],
      reportsDirectory: './coverage/api',
      include: ['netlify/functions/**/*.js'],
      exclude: ['**/*.test.js', '**/node_modules/**'],
    },
  },
});
