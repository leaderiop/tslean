#!/usr/bin/env node
// Turns the pilot's raw run outputs (gitignored, under <raw dir>) into the committed canonical figures (T-P2-99).
//
//   node analyse.mjs <raw dir> <out dir>
//
// <raw dir>: capture.json (capture.mjs, cold), counts.json (build-seed.mjs), plan-model.json (plan-model.mjs, optional),
// runs/<id>.{json,samples,cpu.start,cpu.stat,log} (run-scoped.sh).
// <out dir>: runs.json (one row per phase run), reversals.json (Phase A kills Phase C reverses), counts-translate.json.
// Canonical JSON: sorted keys, two-space indent, numbers rounded; no absolute path. Wall and CPU are clock readings
// of the measured runs, recorded once; re-running this script over the same raw files gives byte-identical output.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const [raw, out] = process.argv.slice(2)
if (!out) throw new Error("usage: analyse.mjs <raw dir> <out dir>")

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]))
}
const canonical = (value) => JSON.stringify(sortKeys(value), null, 2) + "\n"
const r1 = (x) => Math.round(x * 10) / 10
const r3 = (x) => Math.round(x * 1000) / 1000
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

// Run metadata: which phase, which file, why.
const RUNS = {
  "phaseB-lean-tokens": { phase: "B", file: "packages/translate/src/lean-tokens.ts", what: "every only-static mutant of the file, ignoreStatic off (all tests, static activation, full reload)" },
  "phaseA-scope": { phase: "A", file: "packages/translate/src/scope.ts", what: "every mutant of the file, ignoreStatic on (the iterate profile)" },
  "phaseC-scope": { phase: "C", file: "packages/translate/src/scope.ts", what: "every hybrid mutant Phase A reported Killed or Timeout, ignoreStatic off (all tests, static activation, full reload)" },
  "phaseA-sample": { phase: "A", file: "translate (sample)", what: "120 mutants drawn from all 14,686 iterate Run plans of translate (first 120 by sha256(\"T-P2-99\" + key)), ignoreStatic on" },
  "phaseC-sample": { phase: "C", file: "translate (sample)", what: "every hybrid of the Phase A sample that Phase A reported Killed or Timeout, ignoreStatic off" },
}

const ANSI = /\x1b\[[0-9;]*m/g
function logTimes(logFile, dayEpoch) {
  const lines = readFileSync(logFile, "utf8").replace(ANSI, "").split("\n")
  const at = (re) => {
    const line = lines.find((l) => re.test(l))
    if (!line) return null
    const [h, m, s] = line.slice(0, 8).split(":").map(Number)
    return dayEpoch + h * 3600 + m * 60 + s
  }
  const net = lines.map((l) => /Initial test run succeeded\. Ran (\d+) tests .*\(net ([\d.]+) ms/.exec(l)).find(Boolean)
  return { dryStart: at(/DryRunExecutor.*Starting initial test run/), dryEnd: at(/Initial test run succeeded/), dryTests: net ? Number(net[1]) : null, dryNetS: net ? Number(net[2]) / 1000 : null }
}

// The class of each mutant (static flag and runtime coverage) from the cold capture at the same commit.
const classOf = new Map(JSON.parse(readFileSync(path.join(raw, "capture.json"), "utf8")).plans.map((p) => [p.key, p.static ? (p.covered > 0 ? "hybrid" : "onlyStatic") : p.covered > 0 ? "runtime" : "uncovered"]))
const planModelPath = path.join(raw, "plan-model.json")
const planModel = existsSync(planModelPath) ? JSON.parse(readFileSync(planModelPath, "utf8")) : null
const rows = []
const reversals = []
for (const [id, meta] of Object.entries(RUNS)) {
  const base = path.join(raw, "runs", id)
  if (!existsSync(`${base}.json`)) continue
  const run = JSON.parse(readFileSync(`${base}.json`, "utf8"))
  const startEpoch = Date.parse(run.samples[0].t) / 1000
  const endEpoch = Date.parse(run.samples.at(-1).t) / 1000
  const local = new Date(run.samples[0].t)
  const dayEpoch = startEpoch - (local.getHours() * 3600 + local.getMinutes() * 60 + local.getSeconds())
  const { dryStart, dryEnd, dryTests, dryNetS } = logTimes(`${base}.log`, dayEpoch)
  const usage = (file) => Number(/usage_usec (\d+)/.exec(readFileSync(file, "utf8"))[1]) / 1e6
  const startAbs = usage(`${base}.cpu.start`)
  const cpuTotal = usage(`${base}.cpu.stat`) - startAbs
  const samples = existsSync(`${base}.samples`)
    ? readFileSync(`${base}.samples`, "utf8").trim().split("\n").map((l) => l.split(" ").map(Number)).map(([t, u, load]) => ({ t, cpu: u / 1e6 - startAbs, load }))
    : []
  // CPU at the end of the dry run: the last 30-s sample at or before it; null when sampling began after it.
  const before = samples.filter((s) => s.t <= dryEnd)
  const cpuAtDryEnd = before.length > 0 && dryEnd - before.at(-1).t <= 30 ? before.at(-1).cpu : null
  const model = planModel?.targets?.[id]
  const statuses = {}
  for (const key of run.executed) {
    const res = run.results[key]
    let status = res?.status ?? "missing"
    if (status === "Timeout") status = res.statusReason === "Hit limit reached" ? "Timeout (hit limit)" : "Timeout (time-based)"
    statuses[status] = (statuses[status] ?? 0) + 1
  }
  const n = run.executed.length
  const hybrids = run.executed.filter((k) => classOf.get(k) === "hybrid")
  const byClass = {}
  for (const k of run.executed) byClass[classOf.get(k)] = (byClass[classOf.get(k)] ?? 0) + 1
  const mutantWall = endEpoch - dryEnd
  const loads = [...run.samples.map((s) => s.load1), ...samples.map((s) => s.load)]
  rows.push({
    id,
    ...meta,
    concurrency: run.concurrency,
    ignoreStatic: run.reportIgnoreStatic,
    dryRun: run.dryRun,
    targets: run.targets.length,
    executed: n,
    extra: run.extra.length,
    missing: run.missing.length,
    statuses,
    wallS: r1(endEpoch - startEpoch),
    setupS: r1(dryStart - startEpoch),
    dryRunS: r1(dryEnd - dryStart),
    dryRunTests: dryTests,
    dryRunNetS: dryNetS === null ? null : r1(dryNetS),
    classes: byClass,
    hybridsExecuted: hybrids.length,
    hybridDetected: hybrids.filter((k) => run.results[k]?.status === "Killed" || run.results[k]?.status === "Timeout").length,
    mutantPhaseWallS: r1(mutantWall),
    cpuS: r1(cpuTotal),
    cpuMutantPhaseS: cpuAtDryEnd === null ? null : r1(cpuTotal - cpuAtDryEnd),
    cpuDryRunS: cpuAtDryEnd === null ? null : r1(cpuAtDryEnd),
    perMutant: {
      wallS: r1(mutantWall / n),
      workerS: r1((mutantWall * run.concurrency) / n),
      cpuS: cpuAtDryEnd === null ? null : r1((cpuTotal - cpuAtDryEnd) / n),
    },
    modelNetS: model?.modelNetS ?? null,
    measuredOverModel: model ? r3((mutantWall * run.concurrency) / model.modelNetS) : null,
    load1: { min: r1(Math.min(...loads)), median: r1(median(loads)), max: r1(Math.max(...loads)), samples: loads.length },
  })
}

// A run whose CPU sampling began after its dry run (phaseB-lean-tokens: the sampler was attached from outside)
// gets the median dry-run CPU of the runs that sampled it, marked as estimated.
const dryCpus = rows.map((r) => r.cpuDryRunS).filter((x) => x !== null)
for (const row of rows) {
  if (row.cpuMutantPhaseS !== null || dryCpus.length === 0) continue
  const est = median(dryCpus)
  row.cpuDryRunS = r1(est)
  row.cpuDryRunEstimated = true
  row.cpuMutantPhaseS = r1(row.cpuS - est)
  row.perMutant.cpuS = r1((row.cpuS - est) / row.executed)
}

// Phase C reversals: a hybrid Phase A reported Killed or Timeout that Phase C does not detect (Killed, or a Timeout
// that hit Stryker's hit limit). One entry per mutant key, with every (Phase A run, Phase C run) pair it reversed in.
const load = (id) => (existsSync(path.join(raw, "runs", `${id}.json`)) ? JSON.parse(readFileSync(path.join(raw, "runs", `${id}.json`), "utf8")) : null)
const detected = (r) => r?.status === "Killed" || (r?.status === "Timeout" && r.statusReason === "Hit limit reached")
const byKey = new Map()
for (const [aId, cId] of [["phaseA-scope", "phaseC-scope"], ["phaseA-sample", "phaseC-sample"]]) {
  const A = load(aId)
  const C = load(cId)
  if (A === null || C === null) continue
  for (const key of C.targets) {
    const ra = A.results[key]
    const rc = C.results[key]
    if (detected(rc)) continue
    const entry = byKey.get(key) ?? { key, observed: [] }
    entry.observed.push({ phaseARun: aId, phaseA: ra?.status ?? null, phaseAReason: ra?.statusReason ?? null, phaseCRun: cId, phaseC: rc?.status ?? "not executed", phaseCReason: rc?.statusReason ?? null, phaseCTestsCompleted: rc?.testsCompleted ?? null })
    byKey.set(key, entry)
  }
}
reversals.push(...[...byKey.values()].sort((x, y) => (x.key < y.key ? -1 : 1)))

writeFileSync(path.join(out, "runs.json"), canonical({ format: "tsl-mutation-pilot-runs/1", runs: rows }))
writeFileSync(path.join(out, "reversals.json"), canonical({ format: "tsl-mutation-pilot-reversals/1", reversals }))
const counts = JSON.parse(readFileSync(path.join(raw, "counts.json"), "utf8"))
writeFileSync(path.join(out, "counts-translate.json"), canonical({ format: "tsl-mutation-pilot-counts/1", ...counts }))
console.log(`analyse: ${rows.length} runs, ${reversals.length} reversals`)
