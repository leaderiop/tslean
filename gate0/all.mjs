/** Everything of the study in one command, for the commit that is checked out:
 *    TZ=UTC node scripts/low.mjs -- node --experimental-strip-types gate0/all.mjs [--part programs4,t06] [--cases n]
 *  with the Node of `.node-version`. 1. Each set of programs is compared with Node (run.mjs). 2. Each theorem project with proofs is verified, and its
 *  node.test.ts prints what Node answers. 3. `real`: the theorems of real packages, and 1,000 drawn calls for each. 4. `steady`: a library call repeated gives the same.
 *  Exit 0: no difference, and no theorem of FALSE is PROVEN. 1: otherwise. Output under `.tmp/gate0-all`. */
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
const here = import.meta.dirname
const repo = path.dirname(here)
const want = fs.readFileSync(path.join(repo, ".node-version"), "utf8").trim()
if (process.versions.node !== want) throw new Error(`run it with Node ${want}, this is ${process.versions.node}`)
if (process.env.TZ !== "UTC") throw new Error("run it with TZ=UTC")
const args = process.argv.slice(2)
const at = args.indexOf("--part")
const parts = at < 0 ? undefined : args.splice(at, 2)[1].split(",")
const wanted = (name) => parts === undefined || parts.some((p) => name === p || name.startsWith(`${p}-`))
const out = path.join(repo, ".tmp/gate0-all")
fs.mkdirSync(path.join(out, "tmp"), { recursive: true })
const env = { ...process.env, TMPDIR: path.join(out, "tmp"), PATH: `${path.dirname(process.execPath)}:${process.env.PATH}` }
/** Theorems that Node shows to be false and that no named assumption excludes. Each is an open finding as long as it is PROVEN. */
const FALSE = {
  "t01-kind-of-a-record": ["isList_never", "kind_always"],
  "t06-library-objects-from-a-caller": ["absent_always", "absentM_always", "isListM_never", "steady_epoch"],
  "t13-offset-with-seconds": ["not_whole", "seconds_stay"],
  "t15-a-value-that-holds-itself": ["last_ends"],
  "t20-a-cycle-through-a-package": ["s_is_6"],
}
/** Sets that read the local time, and the zones they run in besides UTC. */
const ZONED = { programsZ: ["America/New_York", "Asia/Kathmandu"] }
/** Packages of fixtures/generality with theorems in gate0/real. */
const REAL = { "compare-versions": "compare-versions@497a7e0", "std-semver": "std-semver@f834d02", tempo: "tempo@e80e7f2" }
let bad = false
const strip = "--experimental-strip-types"
const run = (name, argv) => {
  fs.rmSync(path.join(out, name), { recursive: true, force: true })
  const r = spawnSync(process.execPath, [strip, ...argv], { cwd: repo, env, encoding: "utf8", maxBuffer: 1 << 28 })
  fs.writeFileSync(path.join(out, `${name}.log`), r.stdout + r.stderr)
  return { status: r.status, log: r.stdout + r.stderr }
}
for (const set of fs.readdirSync(here).filter((d) => d.startsWith("programs") && wanted(d)).sort()) {
  const r = run(set, [path.join(here, "run.mjs"), "--programs", path.join(here, set), "--out", path.join(out, set), ...args])
  console.log(`${set}: exit ${r.status}; ${r.log.trim().split("\n").at(-1)}`)
  if (r.status !== 0) bad = true
  for (const zone of ZONED[set] ?? []) {
    const z = run(`${set}-${zone.replace("/", "-")}`, [path.join(here, "run.mjs"), "--programs", path.join(here, set), "--out", path.join(out, `${set}-${zone.replace("/", "-")}`), "--zone", zone, ...args])
    console.log(`${set} in ${zone}: exit ${z.status}; ${z.log.trim().split("\n").at(-1)}`)
    if (z.status !== 0) bad = true
  }
}
for (const t of fs.readdirSync(path.join(here, "theorems")).filter(wanted).sort()) {
  const dir = path.join(here, "theorems", t)
  if (!fs.existsSync(path.join(dir, "proofs/P.lean"))) continue
  const r = run(t, ["packages/cli/src/main.ts", "verify", "--project", path.join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", path.join(dir, "proofs"), "--report", path.join(out, t, "report.json")])
  const proven = new Set([...r.log.matchAll(/^ {4}P\.(\S+): PROVEN/gm)].map((m) => m[1]))
  const open = (FALSE[t] ?? []).filter((n) => proven.has(n))
  if (open.length > 0) bad = true
  console.log(`${t}: verify exit ${r.status}; ${proven.size} PROVEN; PROVEN and false in Node: ${open.join(" ") || "none"}`)
  const test = ["node.test.ts", "node.test.mjs"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f)) ?? path.join(dir, "node.test.ts")
  if (fs.existsSync(test)) console.log(execFileSync(process.execPath, [strip, "--disable-warning=ExperimentalWarning", test], { cwd: repo, env, encoding: "utf8" }).trim().replace(/^/gm, "  Node: "))
}
if (wanted("real")) {
  for (const [name, fixture] of Object.entries(REAL)) {
    const r = run(`real-${name}`, ["packages/cli/src/main.ts", "verify", "--project", path.join(repo, "fixtures/generality", fixture, "tsconfig.ts-lean.json"), "--proofs", "P", "--proof-dir", path.join(here, "real", name, "proofs"), "--report", path.join(out, `real-${name}`, "report.json")])
    console.log(`real ${name}: verify exit ${r.status}; ${new Set([...r.log.matchAll(/^ {4}P\.(\S+): PROVEN/gm)].map((m) => m[1])).size} PROVEN`)
    if (r.status !== 0) bad = true
  }
  const r = run("real-check", [path.join(here, "real/check.mjs")])
  console.log(`real in Node: exit ${r.status}; ${r.log.trim().split("\n").at(-1)}`)
  if (r.status !== 0) bad = true
}
if (wanted("steady")) {
  const r = run("steady", [path.join(here, "externals/steady.mjs")])
  console.log(`steady: exit ${r.status}; ${r.log.trim().split("\n").at(-1)}`)
  if (r.status !== 0) bad = true
}
process.exit(bad ? 1 : 0)
