// The fixture repository's vitest config (tests/mutation-ledger.test.ts runs Stryker on it). The tests are *.spec.ts so the
// repository's own vitest run (tests/**/*.test.ts) does not collect them.
import { defineConfig } from "vitest/config"

export default defineConfig({ test: { include: ["packages/demo/test/**/*.spec.ts"], watch: false } })
