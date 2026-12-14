module.exports = {
  testEnvironment: 'node',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: { module: 'commonjs', esModuleInterop: true, types: ['jest', 'node'] } }] },
  testMatch: ['**/tests/**/*.test.ts'],
};
