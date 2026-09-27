// Regeneration guard (ADR-EL-013, T-P2-07): unit-level verification that
// generated files carry a content-hash header and that hand edits are
// detected while template refreshes leave user-owned files untouched.
//
// The corpus-level gate — regenerating the corpus Lean into a temp dir,
// asserting byte equality with the committed generated files, and building
// TsLeanProofs against the regenerated output — is wired by T-P2-13 once the
// corpus TSIR exists (T-P2-09).
//
// Usage: node scripts/check-regeneration.mjs

import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const vitest = spawnSync(
  "pnpm",
  ["vitest", "run", "packages/translate/test/guard.test.ts"],
  { stdio: "inherit", cwd: root, shell: process.platform === "win32" },
)
if (vitest.error !== undefined) throw vitest.error
process.exitCode = vitest.status ?? 1
