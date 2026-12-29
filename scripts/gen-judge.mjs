#!/usr/bin/env node
// Writes lean/TsLeanJudge.lean, the text of packages/cli/src/lean/judge-library.ts, builds it, and writes the hash of the compiled file beside
// that of the text in packages/cli/src/lean/judge-built.ts. packages/cli/test/lean-judge-build.test.ts builds it again and holds both; where
// they do not fit, `ts-lean verify` reads the text and is slower.
//
//   node scripts/gen-judge.mjs
import { readFileSync, rmSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { JUDGE, judgeBuilt } from "../packages/cli/src/lean/judge.ts"

const repo = fileURLToPath(new URL("..", import.meta.url))
const olean = `${repo}.lake/build/lib/lean/${JUDGE.module}.olean`
writeFileSync(`${repo}lean/${JUDGE.module}.lean`, JUDGE.text)
// Lake would keep a changed file.
rmSync(olean, { force: true })
const run = processToolchain(resolveLake()).build(repo, [JUDGE.module])
if (run.exit !== 0) {
  console.error([...run.diagnostics.map((d) => `${d.file}:${d.line}: ${d.message}`), ...run.lines].join("\n"))
  process.exit(1)
}
const { lean, text, olean: made } = judgeBuilt(repo, readFileSync(olean))
writeFileSync(`${repo}packages/cli/src/lean/judge-built.ts`, `/** Of which text and which Lean \`lean/TsLeanJudge.lean\` was compiled, and the SHA-256 of the file. The name of the Lake package is in
 * its bytes, so another name is another hash. Written by \`node scripts/gen-judge.mjs\`. */
export const JUDGE_BUILT = {
  lean: ${JSON.stringify(lean)},
  text: ${JSON.stringify(text)},
  olean: ${JSON.stringify(made)},
}
`)
