import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/api/**/*.test.js'],
    clearMocks: true,
    restoreMocks: true,
  },
});
