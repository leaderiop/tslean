// The fixture repository's vitest config (tests/mutation-incremental.test.ts runs Stryker on it). The test files are
// committed as *.test.ts.fixture, so the repository's own vitest run does not collect them; the test renames them
// to *.test.ts in its throwaway copy.
import { defineConfig } from "vitest/config"

export default defineConfig({ test: { include: ["packages/demo/test/**/*.test.ts"], setupFiles: ["vitest.setup.mjs"], watch: false } })
