#!/usr/bin/env node
// The audit-cycle projection (T-P2-99 instruction 3): Phase A + B + C for tsir, front and translate, in machine-hours
// and in wall-days at one runner slot (one Stryker run at the committed concurrency 4), at 1-minute loads 20 to 70.
//
//   node project.mjs <figures dir>
//
// Reads <figures dir>/runs.json, counts-translate.json, plan-model.json (analyse.mjs, plan-model.mjs) and writes
// <figures dir>/projection.json. Every input that is not measured by this pilot is in INPUTS with its source; every
// modelling choice is in ASSUMPTIONS. Canonical JSON, no clock: byte-identical on the same inputs.
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const dir = process.argv[2]
if (!dir) throw new Error("usage: project.mjs <figures dir>")
const read = (f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]))
}
const r1 = (x) => Math.round(x * 10) / 10
const r2 = (x) => Math.round(x * 100) / 100

const runs = Object.fromEntries(read("runs.json").runs.map((r) => [r.id, r]))
const counts = read("counts-translate.json")
const model = read("plan-model.json")

/** Figures this pilot did not measure, with their source. */
const INPUTS = {
  cores: { value: 32, source: "nproc on the shared machine (PROTOCOL §14)" },
  slotConcurrency: { value: 4, source: "stryker.config.mjs concurrency (TSL_STRYKER_CONCURRENCY default)" },
  stalenessTargetDays: { value: 7, source: "D-15 Decision 12 (target 7 days)" },
  tsirFullRun: { wallS: 3094, mutants: 8098, load1: "26 to 45", source: "T-P2-111 cold full tsir run at c0e7fe51 ('Done in 51 minutes and 34 seconds', concurrency 4, ignoreStatic off)" },
  frontStatic: { value: 23125, source: "T-P2-103 whole-package front plan under the committed isolate:false config (static flag 23,125 of 26,955)" },
  frontMutants: { value: 26955, source: "T-P2-103 whole-package front plan" },
  frontDryRunNetS: { value: 882, source: "T-P2-102 front dry run, 7,419 tests, net 882 s (isolated)" },
  frontDryRunWallS: { value: 1266, source: "T-P2-103 front dry run under the committed shared config, 1,266 s at load 22 to 43" },
  frontNonStaticWorkerH: { value: 6.5, source: "T-P2-102 row 8b (covering tests of the 3,830 non-static front mutants, survivor bound)" },
}

const ASSUMPTIONS = [
  "Translate counts are measured at 8dcbb31b (counts-translate.json, plan-model.json); tsir and front counts come from INPUTS.",
  "Profile table as committed today (IGNORE_STATIC = [translate]): tsir and front run without ignoreStatic, so their iterate run already activates every static and hybrid mutant fully; their Phases B and C are empty and the audit cycle is one full run. Translate is the only package with three phases.",
  "Worker-seconds = mutant-phase wall time x concurrency (one worker = one Stryker test-runner slot); machine-hours = worker-seconds / 3600. CPU-hours are the cgroup CPU of the whole process tree (Stryker, runners, vitest, tsgo), measured per phase.",
  "Translate Phase A: the uniform 120-mutant sample's measured worker-seconds per mutant times the 14,686 iterate Run plans (central); alternative: the sample's measured/model ratio times the plan's modelled net time (542 h).",
  "Translate Phase B: the lean-tokens.ts per-mutant cost for all 662 only-static mutants (215 of its 224 survived and ran the whole suite; a killed static mutant still ran 342 to 2,600 of 2,619 tests). It is close to the full-suite cost, so it is an upper-side figure.",
  "Translate Phase C: targets = translate hybrids x the share of hybrids Phase A detected (pooled scope.ts + sample). Central cost per target: the Phase C sample; low: scope.ts's Phase C; high: the Phase B per-mutant cost (every target runs the whole suite before it fails).",
  "Front: no complete front mutation run exists (T-P2-102 Finding 1: the committed config could not finish a dry run before T-P2-103; 45 sandbox-failing tests still need the skip file). A static front mutant runs all front tests; its cost = front dry-run net x k, with k = translate's measured static per-mutant worker-seconds / translate's dry-run net (Phase B: survivor-like; Phase C sample: kill-early). T-P2-103 saw none of 80 static front mutants finish within 10 minutes at load 45, which is consistent with the high k.",
  "Fixed cost per phase run = setup + dry run wall (measured per translate phase; front: T-P2-103 dry run; tsir: inside the measured run).",
  "Load: wall time scales by f(L) = max(1, L / 32) at 1-minute load L (fair CPU share on 32 cores once the machine is oversubscribed). The pilot's runs were made at load 2 to 27 (median 4 to 10), where f = 1. This is a model, not a measurement at 20 to 70; memory, I/O and load-induced timeouts are not in it.",
  "One runner slot runs the phases and packages one after another; nothing is sampled, dropped or skipped (D-15 Decision 13).",
]

const B = runs["phaseB-lean-tokens"]
const Asamp = runs["phaseA-sample"]
const Ascope = runs["phaseA-scope"]
const Csamp = runs["phaseC-sample"]
const Cscope = runs["phaseC-scope"]
const t = counts.totals
const iterateRun = model.totals.run
const hybridDetected = (Asamp.hybridDetected + Ascope.hybridDetected) / (Asamp.hybridsExecuted + Ascope.hybridsExecuted)
const cpuPerWorker = (run) => run.cpuMutantPhaseS / (run.mutantPhaseWallS * run.concurrency)
const fixed = (run) => run.setupS + run.dryRunS

const translate = {
  A: {
    mutants: iterateRun,
    workerS: { central: iterateRun * Asamp.perMutant.workerS, ratio: model.totals.modelNetS * Asamp.measuredOverModel, low: iterateRun * Ascope.perMutant.workerS },
    cpuPerWorker: cpuPerWorker(Asamp),
    fixedS: fixed(Asamp),
  },
  B: { mutants: t.onlyStatic, workerS: { central: t.onlyStatic * B.perMutant.workerS }, cpuPerWorker: cpuPerWorker(B), fixedS: fixed(B) },
  C: {
    mutants: Math.round(t.hybrid * hybridDetected),
    workerS: { central: Math.round(t.hybrid * hybridDetected) * Csamp.perMutant.workerS, low: Math.round(t.hybrid * hybridDetected) * Cscope.perMutant.workerS, high: Math.round(t.hybrid * hybridDetected) * B.perMutant.workerS },
    cpuPerWorker: cpuPerWorker(Csamp),
    fixedS: fixed(Csamp),
  },
}
const kHigh = B.perMutant.workerS / (B.dryRunNetS ?? model.dryRun.netS)
const kLow = Csamp.perMutant.workerS / (Csamp.dryRunNetS ?? model.dryRun.netS)
const front = {
  A: {
    mutants: INPUTS.frontMutants.value,
    workerS: {
      central: INPUTS.frontStatic.value * INPUTS.frontDryRunNetS.value * kHigh + INPUTS.frontNonStaticWorkerH.value * 3600,
      low: INPUTS.frontStatic.value * INPUTS.frontDryRunNetS.value * kLow + INPUTS.frontNonStaticWorkerH.value * 3600,
    },
    k: { high: r2(kHigh), low: r2(kLow) },
    cpuPerWorker: cpuPerWorker(B),
    fixedS: INPUTS.frontDryRunWallS.value,
  },
}
const tsir = { A: { mutants: INPUTS.tsirFullRun.mutants, workerS: { central: INPUTS.tsirFullRun.wallS * INPUTS.slotConcurrency.value }, cpuPerWorker: null, fixedS: 0 } }

const LOADS = [20, 30, 40, 50, 60, 70]
const f = (L) => Math.max(1, L / INPUTS.cores.value)
function phaseFigures(p) {
  const out = { mutants: p.mutants, machineH: {}, cpuH: {}, wallDaysAtLoad: {} }
  for (const [variant, ws] of Object.entries(p.workerS)) {
    out.machineH[variant] = r1(ws / 3600)
    if (p.cpuPerWorker !== null) out.cpuH[variant] = r1((ws * p.cpuPerWorker) / 3600)
    out.wallDaysAtLoad[variant] = Object.fromEntries(LOADS.map((L) => [L, r2(((ws / INPUTS.slotConcurrency.value + p.fixedS) * f(L)) / 86400)]))
  }
  if (p.k) out.k = p.k
  return out
}
const packages = { translate, front, tsir }
const projection = {}
const cycle = {}
for (const [pkg, phases] of Object.entries(packages)) {
  projection[pkg] = Object.fromEntries(Object.entries(phases).map(([ph, p]) => [ph, phaseFigures(p)]))
}
// Cycle totals: central (every phase central) and the bracket (low / high where a phase has them).
for (const variant of ["low", "central", "high"]) {
  const pick = (p) => p.workerS[variant] ?? p.workerS.central
  let ws = 0
  let fx = 0
  const perPkg = {}
  for (const [pkg, phases] of Object.entries(packages)) {
    let pws = 0
    let pfx = 0
    for (const p of Object.values(phases)) {
      pws += pick(p)
      pfx += p.fixedS
    }
    perPkg[pkg] = { machineH: r1(pws / 3600), wallDaysAtLoad: Object.fromEntries(LOADS.map((L) => [L, r2(((pws / INPUTS.slotConcurrency.value + pfx) * f(L)) / 86400)])) }
    ws += pws
    fx += pfx
  }
  cycle[variant] = { machineH: r1(ws / 3600), wallDaysAtLoad: Object.fromEntries(LOADS.map((L) => [L, r2(((ws / INPUTS.slotConcurrency.value + fx) * f(L)) / 86400)])), perPackage: perPkg }
}
const fits = Object.fromEntries(Object.entries(cycle).map(([v, c]) => [v, Object.fromEntries(LOADS.map((L) => [L, c.wallDaysAtLoad[L] <= INPUTS.stalenessTargetDays.value]))]))
writeFileSync(
  path.join(dir, "projection.json"),
  JSON.stringify(sortKeys({ format: "tsl-mutation-pilot-projection/1", inputs: INPUTS, assumptions: ASSUMPTIONS, loadFactor: Object.fromEntries(LOADS.map((L) => [L, r2(f(L))])), hybridDetectedShare: r2(hybridDetected), packages: projection, cycle, fitsStalenessTarget: fits }), null, 2) + "\n",
)
console.log(`projection: cycle central ${cycle.central.machineH} machine-h, ${cycle.central.wallDaysAtLoad[20]} to ${cycle.central.wallDaysAtLoad[70]} wall-days at load 20 to 70`)
