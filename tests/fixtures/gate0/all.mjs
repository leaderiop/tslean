/** Gate 0, the programs and theorems of the adversarial study, for the commit that is checked out:
 *    TZ=UTC node scripts/low.mjs -- node --experimental-strip-types tests/fixtures/gate0/all.mjs [--part programs4,t06] [--shard 1/3] [--list]
 *  with the Node of `.node-version`. Units: each set of programs against Node (some in other time zones too); each theorem project, verified, with what Node
 *  answers; the theorems of real packages, and 1,000 drawn calls for each; `steady`, a library call repeated; `powers`, the exact powers.
 *  What is expected stands in rows.mjs. Exit 0: all of it holds. 1: a line with RED. Output under `.tmp/gate0-all`, a folder for each unit, so shards can run
 *  beside each other. `--list` shows the units and their seconds, with any Node.
 *  No check of main and no gate of a landing runs it: T-P6-316 does, and who repairs a row of OPEN runs its project. */
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import * as rows from "./rows.mjs"
import { notThere } from "./rows-exist.mjs"
const { EXCEPTIONS, NAMED, OPEN, REFUSED, TURNED_DOWN } = rows
const here = import.meta.dirname
const repo = path.resolve(here, "../../..")
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] }
const parts = arg("--part")?.split(",")
const [shard, shards] = (arg("--shard") ?? "1/1").split("/").map(Number)
if (!(shard >= 1 && shard <= shards)) throw new Error("--shard is <number>/<of how many>")
const out = path.join(repo, ".tmp/gate0-all")
const env = { ...process.env, TMPDIR: path.join(out, "tmp"), PATH: `${path.dirname(process.execPath)}:${process.env.PATH}` }
const strip = ["--experimental-strip-types", "--disable-warning=ExperimentalWarning"]
const ZONED = { programsP: ["America/New_York"], programsZ: ["America/New_York", "Asia/Kathmandu"] }
const configOf = (name) => path.join(repo, "fixtures/generality", name, "tsconfig.ts-lean.json")
const REAL = { "compare-versions": configOf("compare-versions@497a7e0"), "std-semver": configOf("std-semver@f834d02"), tempo: configOf("tempo@e80e7f2"), packages: path.join(here, "programsP/tsconfig.json") }
/** Seconds of a unit, to share them out; 15 where none is written. */
const SECONDS = JSON.parse(fs.readFileSync(path.join(here, "seconds.json"), "utf8"))

let red = 0
const say = (ok, text) => { if (!ok) red++; console.log(`${ok ? "ok " : "RED"} ${text}`) }
const run = (name, argv) => {
  fs.rmSync(path.join(out, name), { recursive: true, force: true })
  const r = spawnSync(process.execPath, [...strip, ...argv], { cwd: repo, env, encoding: "utf8", maxBuffer: 1 << 28 })
  fs.writeFileSync(path.join(out, `${name}.log`), r.stdout + r.stderr)
  return { status: r.status, log: r.stdout + r.stderr }
}
const last = (r) => r.log.trim().split("\n").at(-1)
const slug = (set, zone) => zone === undefined ? set : `${set}-${zone.replace("/", "-")}`

/** The verdicts of a set, by declaration. */
const compared = (set, zone) => {
  const name = slug(set, zone)
  const r = run(name, [path.join(here, "run.mjs"), "--programs", path.join(here, set), "--out", path.join(out, name), ...(zone === undefined ? [] : ["--zone", zone])])
  const file = path.join(out, name, "result.json")
  const result = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined
  return { r, name, result }
}
const programs = (set, zone) => {
  const { r, name, result } = compared(set, zone)
  if (result === undefined) return say(false, `${name}: no result; ${last(r)}`)
  const differ = result.verdicts.filter((v) => v.verdict === "different").map((v) => v.id)
  const excused = EXCEPTIONS.filter((e) => e.set === set)
  for (const e of excused) say(differ.includes(e.decl), differ.includes(e.decl) ? `${name}: ${e.decl} differs, as the list of exceptions says` : `${name}: ${e.decl} no longer differs: take it out of EXCEPTIONS`)
  const rest = differ.filter((id) => !excused.some((e) => e.decl === id))
  say(rest.length === 0 && result.trouble.length === 0 && result.verdicts.length + result.refused.length > 0, `${name}: ${last(r)}${rest.length === 0 ? "" : `; different: ${rest.join(" ")}`}${result.trouble.length === 0 ? "" : `; trouble: ${JSON.stringify(result.trouble).slice(0, 300)}`}`)
}

const refusedIn = (report, id) => {
  const d = report.declarations.find((x) => x.id === id)
  return d !== undefined && (d.extraction.status === "refused" || d.translation?.status === "refused") ? [...d.extraction.codes, ...(d.translation?.codes ?? [])].join(" ") || "refused" : undefined
}
const openRow = (row, report, theorem) => {
  const title = `${row.project}: ${row.id} ${row.theorem}`
  const refused = refusedIn(report, row.decl)
  if (refused !== undefined) return say(true, `${title}: refused (${refused})`)
  if (theorem?.status === "PROVEN") {
    const texts = report.assumptions.filter((a) => theorem.assumptions.includes(a.id)).map((a) => a.statement)
    return say(texts.some((t) => row.words.test(t)), texts.some((t) => row.words.test(t)) ? `${title}: named` : `${title}: PROVEN, false in Node, and nothing at the theorem says why`)
  }
  if (row.value === undefined) return say(false, `${title}: neither refused nor named, and not PROVEN: say in rows.mjs what the model answers now`)
  const { result } = compared(row.value.set, row.value.zone)
  const v = result?.verdicts.find((x) => x.id === row.value.decl)
  const right = v?.verdict === "equal" && v.returned > 0
  say(right, `${title}: ${right ? "the model gives Node's value" : `not PROVEN, and the comparison says ${v?.verdict ?? "nothing"} of ${row.value.decl}`}`)
}
const project = (name) => {
  const dir = path.join(here, "theorems", name)
  if (fs.existsSync(path.join(dir, "prepare.mjs"))) { const p = run(`${name}-prepare`, [path.join(dir, "prepare.mjs")]); if (p.status !== 0) return say(false, `${name}: prepare.mjs: ${last(p)}`) }
  const file = path.join(out, name, "report.json")
  const r = run(name, ["packages/cli/src/main.ts", "verify", "--project", path.join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", path.join(dir, "proofs"), "--report", file])
  const report = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined
  if (report === undefined) return say(false, `${name}: no report; ${last(r)}`)
  const proven = report.theorems.filter((t) => t.status === "PROVEN")
  const of = (theorem) => report.theorems.find((t) => t.name === `P.${theorem}`)
  const open = OPEN.filter((x) => x.project === name)
  for (const row of open) openRow(row, report, of(row.theorem))
  for (const row of NAMED.filter((x) => x.project === name)) {
    const t = of(row.theorem)
    const named = t?.status === "PROVEN" && [...t.assumptions, ...t.boundaries].some((id) => row.by.test(id))
    if (t?.status === "PROVEN") { if (!named) say(false, `${name}: ${row.theorem} is PROVEN and false in Node, and ${row.by} is not at the theorem any more`) } else say(false, `${name}: ${row.theorem} is not PROVEN any more: if what it speaks of is refused, move the row to REFUSED`)
  }
  for (const row of REFUSED.filter((x) => x.project === name)) if (refusedIn(report, row.decl) === undefined) say(false, `${name}: ${row.decl} is accepted`)
  const down = TURNED_DOWN[name]
  if (down !== undefined) say(proven.length === 0 && report.verdict === "fail", `${name}: ${proven.length} PROVEN; ${down}`)
  else say(report.verdict === "pass" && proven.length > 0 || open.length > 0, `${name}: verify says ${report.verdict}; ${proven.length} PROVEN, ${NAMED.filter((x) => x.project === name).length} of them false in Node and named`)
  const test = ["node.spec.ts", "node.spec.mjs"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f))
  if (test === undefined) return
  const n = run(`${name}-node`, [test])
  console.log(n.log.trim().replace(/^/gm, "      Node: "))
  if (n.status !== 0) say(false, `${name}: ${path.basename(test)} ended with ${n.status}`)
}
const real = (name) => {
  const file = path.join(out, `real-${name}`, "report.json")
  const r = run(`real-${name}`, ["packages/cli/src/main.ts", "verify", "--project", REAL[name], "--proofs", "P", "--proof-dir", path.join(here, "real", name, "proofs"), "--report", file])
  const report = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined
  say(r.status === 0 && report?.verdict === "pass", `real ${name}: ${report === undefined ? last(r) : `verify says ${report.verdict}; ${report.theorems.filter((t) => t.status === "PROVEN").length} PROVEN`}`)
}
const script = (name, file) => { const r = run(name, [path.join(here, file)]); say(r.status === 0, `${name}: ${last(r)}`) }

const units = []
for (const set of fs.readdirSync(here).filter((d) => d.startsWith("programs")).sort()) for (const zone of [undefined, ...(ZONED[set] ?? [])]) units.push({ name: slug(set, zone), group: set, go: () => programs(set, zone) })
const projects = fs.readdirSync(path.join(here, "theorems")).sort()
for (const t of projects) units.push({ name: t, group: t, go: () => project(t) })
for (const name of Object.keys(REAL)) units.push({ name: `real-${name}`, group: "real", go: () => real(name) })
units.push({ name: "real-check", group: "real", go: () => script("real-check", "real/check.mjs") }, { name: "steady", group: "steady", go: () => script("steady", "externals/steady.mjs") }, { name: "powers", group: "powers", go: () => script("powers", "externals/powers.mjs") })
const wrong = notThere(rows)
if (wrong.length > 0) throw new Error(`rows.mjs: ${wrong.join("; ")}`)
const chosen = units.filter((u) => parts === undefined || parts.some((p) => u.group === p || u.group.startsWith(`${p}-`) || u.name === p))
if (chosen.length === 0) throw new Error("--part names nothing")
// the longest first, each to the shard that has the least
const load = Array.from({ length: shards }, () => 0)
const seconds = (u) => SECONDS[u.name] ?? 15
const mine = [...chosen].sort((a, b) => seconds(b) - seconds(a) || (a.name < b.name ? -1 : 1)).filter((u) => { const i = load.indexOf(Math.min(...load)); load[i] += seconds(u); return i === shard - 1 })
if (process.argv.includes("--list")) { for (const u of mine) console.log(seconds(u), u.name); process.exit(0) }
const want = fs.readFileSync(path.join(repo, ".node-version"), "utf8").trim()
if (process.versions.node !== want) throw new Error(`run it with Node ${want}, this is ${process.versions.node}`)
if (process.env.TZ !== "UTC") throw new Error("run it with TZ=UTC")
fs.mkdirSync(path.join(out, "tmp"), { recursive: true })
const took = {}
const start = Date.now()
for (const u of mine) { const t = Date.now(); u.go(); took[u.name] = Math.round((Date.now() - t) / 1000) }
fs.writeFileSync(path.join(out, `seconds-${shard}-of-${shards}.json`), JSON.stringify(took, null, 1))
console.log(`gate0 shard ${shard}/${shards}: ${mine.length} units, ${red} RED, ${Math.round((Date.now() - start) / 1000)} s, Node ${process.version}`)
process.exit(red > 0 ? 1 : 0)
