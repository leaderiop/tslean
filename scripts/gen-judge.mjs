#!/usr/bin/env node
// Writes lean/TsLeanJudge.lean, the text of packages/cli/src/lean/judge-library.ts, builds it, and writes the hash of the compiled file beside
// that of the text in packages/cli/src/lean/judge-built.ts. packages/cli/test/lean-judge-build.test.ts builds it again and holds both; where
// they do not fit, `ts-lean verify` reads the text and is slower.
//
//   node scripts/gen-judge.mjs           writes both
//   node scripts/gen-judge.mjs --check   writes neither, and ends with 1 where one of them is not what it would write
//
// The build is in a temporary folder, with the settings of the repository, so no compiled file of the repository is touched.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { JUDGE, judgeBuilt } from "../packages/cli/src/lean/judge.ts"

const repo = fileURLToPath(new URL("..", import.meta.url))
const check = process.argv.includes("--check")

/** The compiled file of the text, from a new build. */
function compiled() {
  const dir = mkdtempSync(join(tmpdir(), "tsl-gen-judge-"))
  try {
    for (const name of ["lakefile.toml", "lake-manifest.json", "lean-toolchain"]) cpSync(join(repo, name), join(dir, name))
    mkdirSync(join(dir, "lean"))
    writeFileSync(join(dir, "lean", `${JUDGE.module}.lean`), JUDGE.text)
    const run = processToolchain(resolveLake()).build(dir, [JUDGE.module])
    if (run.exit !== 0) throw new Error([...run.diagnostics.map((d) => `${d.file}:${d.line}: ${d.message}`), ...run.lines].join("\n"))
    return readFileSync(join(dir, ".lake/build/lib/lean", `${JUDGE.module}.olean`))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const { lean, text, olean } = judgeBuilt(repo, compiled())
const files = {
  [`lean/${JUDGE.module}.lean`]: JUDGE.text,
  "packages/cli/src/lean/judge-built.ts": `/** Of which text and which Lean \`lean/TsLeanJudge.lean\` was compiled, and the SHA-256 of the file. The name of the Lake package is in
 * its bytes, so another name is another hash. Written by \`node scripts/gen-judge.mjs\`. */
export const JUDGE_BUILT = {
  lean: ${JSON.stringify(lean)},
  text: ${JSON.stringify(text)},
  olean: ${JSON.stringify(olean)},
}
`,
}
const committed = (name) => {
  try {
    return readFileSync(join(repo, name), "utf8")
  } catch {
    return null
  }
}
const stale = Object.keys(files).filter((name) => committed(name) !== files[name])
if (!check) for (const name of stale) writeFileSync(join(repo, name), files[name])
else if (stale.length > 0) {
  console.error(`gen-judge: ${stale.join(" and ")}: not what node scripts/gen-judge.mjs writes; run it`)
  process.exitCode = 1
} else console.log(`gen-judge: lean/${JUDGE.module}.lean is its text, and the committed hash is that of a new build`)
