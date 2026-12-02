// Regeneration guard (ADR-EL-013, T-P2-13, T-OUT-06): the committed corpus Lean
// (`lean/TsLeanCorpus/**`, `lean/TsLeanCorpus.lean`) equals a fresh translation of
// the committed TSIR goldens, byte for byte, so a hand edit of a generated file
// (or a stale file after a translator change) fails. Until T-OUT-06 this script
// also ran the unit test of the content-hash header of the externals template
// file the three-file layout had; with that layout gone (T-OUT-01) the
// byte-compare is the whole guard.
//
// Usage: node scripts/check-regeneration.mjs

import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const corpus = spawnSync(
  process.execPath,
  ["--experimental-strip-types", "scripts/gen-corpus-lean.mjs", "--check"],
  { stdio: "inherit", cwd: root },
)
if (corpus.error !== undefined) throw corpus.error
process.exitCode = corpus.status ?? 1
