#!/usr/bin/env node
// Writes lean/TsLeanJudge.lean, the text of packages/cli/src/lean/judge-library.ts, builds it, and writes the hash of the compiled file beside
// that of the text in packages/cli/src/lean/judge-built.ts. packages/cli/test/lean-judge-build.test.ts builds it again and holds both; where
// they do not fit, `ts-lean verify` reads the text and is slower. In the same way packages/cli/src/lean/repository-built.ts has the hash of each
// module of TsLean and of its compiled file (packages/cli/test/lean-own-library.test.ts).
//
//   node scripts/gen-judge.mjs           writes the three files
//   node scripts/gen-judge.mjs --check   writes none, and ends with 1 where one of them is not what it would write
//
// The build is in a temporary folder, with the settings of the repository, so no compiled file of the repository is touched.
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { ownBuilt, processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { JUDGE, judgeBuilt } from "../packages/cli/src/lean/judge.ts"

const repo = fileURLToPath(new URL("..", import.meta.url))
const check = process.argv.includes("--check")

/** The compiled file of the text, and the hashes of TsLean, from a new build. */
function compiled() {
  const dir = mkdtempSync(join(tmpdir(), "tsl-gen-judge-"))
  try {
    for (const name of ["lakefile.toml", "lake-manifest.json", "lean-toolchain"]) cpSync(join(repo, name), join(dir, name))
    mkdirSync(join(dir, "lean"))
    for (const name of ["TsLean.lean", "TsLean"]) cpSync(join(repo, "lean", name), join(dir, "lean", name), { recursive: true })
    writeFileSync(join(dir, "lean", `${JUDGE.module}.lean`), JUDGE.text)
    const run = processToolchain(resolveLake()).build(dir, [JUDGE.module, "TsLean"])
    if (run.exit !== 0) throw new Error([...run.diagnostics.map((d) => `${d.file}:${d.line}: ${d.message}`), ...run.lines].join("\n"))
    const built = join(dir, ".lake/build/lib/lean")
    const modules = globSync(["TsLean.olean", "TsLean/**/*.olean"], { cwd: built }).map((file) => file.slice(0, -".olean".length).replaceAll(/[\\/]/g, "."))
    return { judge: readFileSync(join(built, `${JUDGE.module}.olean`)), own: ownBuilt(dir, modules) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const { judge, own } = compiled()
const { lean, text, olean } = judgeBuilt(repo, judge)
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
  "packages/cli/src/lean/repository-built.ts": `import type { OwnBuilt } from "./own-library.ts"

/** Each module of \`TsLean\` with the SHA-256 of its source and of what this Lean makes of it. Written by \`node scripts/gen-judge.mjs\`. */
export const OWN_BUILT: OwnBuilt = {
  lean: ${JSON.stringify(own.lean)},
  modules: {
${Object.entries(own.modules).map(([name, { source, olean: made }]) => `    ${JSON.stringify(name)}: { source: ${JSON.stringify(source)}, olean: ${JSON.stringify(made)} },\n`).join("")}  },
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
} else console.log(`gen-judge: lean/${JUDGE.module}.lean is its text, and the committed hashes, those of TsLean too, are those of a new build`)
