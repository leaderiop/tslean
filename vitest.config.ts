import { gherkinTags, gherkinWatchTriggers } from "@effect-cucumber/vitest"
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["features/**/*.steps.test.ts", "tests/**/*.test.ts", "packages/*/test/**/*.test.ts"],
    // Scenario isolation comes from WorldLive (fresh Ref per Scenario), not
    // from vitest module isolation — qadi measured this shape at 8s → 1.1s.
    fileParallelism: false,
    isolate: false,
    // threads avoids the forks-pool IPC cost (qadi-measured ~5%; safe and
    // behavior-neutral at this suite's size).
    pool: "threads",
    // gherkinTags declares every tag present in the feature files (including
    // the reserved @skip/@only) — no manual entries, they would collide.
    tags: [...gherkinTags("features/**/*.feature", { cwd: process.cwd() })],
  },
  plugins: [gherkinWatchTriggers("features/**/*.feature", { cwd: process.cwd() })],
})
