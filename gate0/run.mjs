/**
 * Gate 0 study: compares every program of `gate0/programs` with Node, on drawn inputs and on the calls of its `*.test.ts`.
 *
 *   TZ=UTC node scripts/low.mjs -- node --experimental-strip-types gate0/run.mjs [--cases n] [--only p012,p013] [--out dir]
 *
 * Writes `<out>/result.json` and `<out>/table.txt` (default `.tmp/gate0`). Exit 0: no difference. Exit 1: a difference, or trouble. The Lean
 * workspace stays in `<out>/lean`, for the theorems.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { runDrt } from "../packages/drt/src/index.ts"
import { corpusFunctions } from "../packages/cli/src/pipeline/drt-corpus.ts"
import { extractTypeValid } from "../packages/cli/src/pipeline/extract.ts"
import { exportInner, verdictsOf, troubleOf } from "../packages/cli/src/pipeline/against-node.ts"
import { processProgramOracleAsync } from "../packages/cli/src/pipeline/oracle-build.ts"
import { ownCalls } from "../packages/cli/src/pipeline/own-calls.ts"

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, "..")
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1] }
const out = path.resolve(arg("--out", path.join(repo, ".tmp/gate0")))
const sources = path.resolve(arg("--programs", path.join(here, "programs")))
const only = arg("--only", "").split(",").filter(Boolean)
const tsconfig = path.join(sources, "tsconfig.json")
if (process.env.TZ !== "UTC") throw new Error("run it with TZ=UTC")
for (const d of ["js", "own"]) fs.rmSync(path.join(out, d), { recursive: true, force: true })
fs.mkdirSync(path.join(out, "own"), { recursive: true })
const js = path.join(out, "js")

const tsc = path.join(repo, "node_modules/.bin/tsc")
const t = (args) => { try { execFileSync(tsc, args, { cwd: repo, encoding: "utf8" }) } catch (e) { console.error(e.stdout); process.exit(2) } }
if (fs.existsSync(path.join(sources, "tsconfig.calls.json"))) t(["-p", path.join(sources, "tsconfig.calls.json"), "--pretty", "false"])
const extracted = await extractTypeValid(tsconfig, sources)
const { program, declaredValues } = extracted
t(["-p", tsconfig, "--noEmit", "false", "--outDir", js, "--rootDir", sources, "--module", "commonjs", "--moduleResolution", "bundler", "--rewriteRelativeImportExtensions", "true", "--target", "es2024", "--pretty", "false"])
fs.writeFileSync(path.join(js, "package.json"), '{"type":"commonjs"}\n')
const corpus = corpusFunctions(program.modules, js, { effects: "run", declared: declaredValues })
const own = await ownCalls({ tsconfig, sources, repository: repo, work: path.join(out, "own"), functions: corpus.functions })
const wanted = (f) => only.length === 0 || only.some((o) => f.module.startsWith(o))
const functions = exportInner(corpus.functions).filter(wanted)
const t0 = Date.now()
const oracle = await processProgramOracleAsync({ modules: program.modules, repository: repo }, path.join(out, "lean"))
if ("unavailable" in oracle) { console.error(oracle.unavailable); process.exit(2) }
console.log(`oracle ${Math.round((Date.now() - t0) / 1000)} s`)
const report = await runDrt({ functions, codec: corpus.codec, literals: corpus.literals, given: own.calls, oracle, countAnswers: true, modules: [], seed: 0x5eed4050, casesPerFunction: Number(arg("--cases", "200")), timeoutMs: Number(arg("--timeout", "400")), profile: "gate0", ...(process.argv.includes("--verbose") ? { log: (l) => console.error(l) } : {}) })
const verdicts = verdictsOf(functions, report)
const refused = program.diagnostics.filter((d) => only.length === 0 || only.some((o) => d.span.file.startsWith(o)))
const outcomes = (extracted.outcomes ?? []).filter((o) => o.decl.startsWith("v:"))
const lines = []
const byModule = Map.groupBy(verdicts, (v) => v.id.slice(2).split("#")[0])
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim()
lines.push(`commit ${commit}, node ${process.version}`)
const files = fs.readdirSync(sources, { recursive: true }).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).sort()
for (const file of files) {
  if (only.length && !only.some((o) => file.startsWith(o))) continue
  lines.push(`== ${file}`)
  for (const v of byModule.get(file) ?? []) lines.push(`   ${v.verdict.toUpperCase().padEnd(9)} ${v.id.split("#")[1]}  cases ${v.cases} returned ${v.returned} threw ${v.threw} own ${v.own?.cases ?? 0}/${v.own?.returned ?? 0} outside ${JSON.stringify(v.outside)} ${v.reason ?? ""}`.slice(0, 400))
  for (const d of refused.filter((d) => d.span.file === file)) lines.push(`   REFUSED   ${d.span.line}:${d.span.column} ${d.code} ${d.message}`.slice(0, 300))
}
const count = (k) => verdicts.filter((v) => v.verdict === k).length
lines.push(`programs ${files.length}; values ${outcomes.length}; refused by the front end ${outcomes.filter((o) => o.status === "refused").length}; equal ${count("equal")}, threw ${count("threw")}, DIFFERENT ${count("different")}, outside ${count("outside")}, not run ${count("not-run")}`)
for (const d of report.divergences) lines.push(`DIVERGENCE ${d.key} ${d.kind}\n   input ${JSON.stringify(d.minimal?.input ?? d.input)}\n   ${d.detail}\n   node ${JSON.stringify(d.minimal?.node ?? d.node)}\n   lean ${JSON.stringify(d.minimal?.lean ?? d.lean)}`.slice(0, 1500))
const trouble = troubleOf(report)
for (const x of trouble) lines.push(`TROUBLE ${x}`)
for (const u of own.unread) lines.push(`UNREAD CALLS ${u}`)
fs.writeFileSync(path.join(out, "table.txt"), lines.join("\n") + "\n")
fs.writeFileSync(path.join(out, "result.json"), JSON.stringify({ commit, verdicts, refused, outcomes, divergences: report.divergences, trouble, unread: own.unread }, null, 1))
console.log(lines.at(0)); console.log(lines.find((l) => l.startsWith("programs")))
process.exitCode = count("different") > 0 || trouble.length > 0 ? 1 : 0
