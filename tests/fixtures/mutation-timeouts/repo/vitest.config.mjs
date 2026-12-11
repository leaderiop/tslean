// The fixture repository's vitest config (tests/mutation-timeouts.test.ts runs Stryker on it). The tests are *.spec.ts
// so the repository's own vitest run (tests/**/*.test.ts) does not collect them. The test timeout is far above
// Stryker's, so a mutant that never settles is Stryker's (time-based) Timeout, not a failing test.
import { defineConfig } from "vitest/config"

export default defineConfig({ test: { include: ["packages/demo/test/**/*.spec.ts"], watch: false, testTimeout: 600_000 } })
