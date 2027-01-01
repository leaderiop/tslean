/**
 * End-to-end census (T-P2-12): per declaration of a project, extracted →
 * translated → Lean-typechecked, measured by running the product itself.
 *
 * Pipeline (every stage is the real CLI, nothing is re-implemented):
 *
 *   1. `ts-lean extract --project <tsconfig> --json --out <cache>/extract`
 *      — the declaration outcomes (every declaration of the project:
 *      extracted, type-only, re-export, refused with codes).
 *   2. `ts-lean verify --project <tsconfig> --workspace <cache>/workspace
 *      --namespace <Root> --report <cache>/report.json` — extract (it must
 *      type-check), translate, `lake build <Root>` in the generated Lake
 *      workspace, the audit and theorem steps. Its `tsl-report/1` gives each
 *      declaration's translation (translated / refused by the translator with
 *      codes) and the build failures, each located at its Lean position and
 *      attributed to TypeScript declarations through the source maps
 *      (`locateLean`: the declaration whose Lean text holds the error line).
 *   3. `lake build --no-build <Root>.<M>` per generated module — whether that
 *      module (and every module it imports) is built and up to date. `verify`
 *      makes the workspace anew in every run (T-P6-513), so Lean is paid for
 *      each time; {@link sameForLean} is what can spare it.
 *
 * Lean status of a translated declaration (never optimistic):
 *   - `lean-failed`: a build error is attributed to it; or its module did not
 *     build with an error the source map cannot attribute (before the first
 *     declaration, or unlocated) — then every declaration of the module; or,
 *     after a passing build, it is not in the built environment, or an audit
 *     finding (forbidden token, disallowed axiom) is located at it.
 *   - `lean-blocked`: its module was not built because a module it imports
 *     failed; or it reaches (through the TSIR references of its body or type:
 *     callees, constants, record types, transitively) a declaration that is
 *     lean-failed or lean-blocked — Lean elaborated it against a declaration
 *     that did not check, so it is not counted as checked.
 *   - `lean-checked`: Lean elaborated it (and the kernel accepted it) with no
 *     error attributed to it or to anything it reaches.
 *   - `not-reached`: it was not translated (refused earlier).
 *
 * TSL-C1 end to end: declarations whose extraction outcome is `extracted`,
 * translated and lean-checked, over every declaration outcome. Type
 * declarations (outcome `typeOnly`) are reported separately, as the front
 * census does, and never in the headline numerator.
 *
 * The canonical output carries no wall-clock stamp and no absolute path: two
 * runs over the same project and repository are byte-identical. */
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { requireEnded } from "./lib/worker-result.mjs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { decodeTsirModule, idModule } from "../packages/tsir/src/index.ts"
import { readTsirGoldens } from "../packages/cli/src/corpus.ts"
import { leanCorpusTranslation } from "../packages/cli/src/pipeline/translation.ts"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "./lib/step-record.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..")
const CLI = path.join(REPO_ROOT, "packages/cli/src/main.ts")
export const E2E_CENSUS_VERSION = "tsl-census-e2e/1"

const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

function run(command, args, cwd) {
  const r = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 })
  requireEnded(r, args.join(" "))
  return { status: r.status, stdout: r.stdout, stderr: r.stderr }
}

/** The real `ts-lean` CLI (`{ status, stdout, stderr }`). */
export const cliRun = (args) => run(process.execPath, ["--experimental-strip-types", CLI, ...args], REPO_ROOT)

/** Every declaration id a TSIR declaration's JSON mentions (callees, constant
 * references, record/type references), other than its own. */
function referencedIds(decl, known) {
  const found = new Set()
  const walk = (v) => {
    if (typeof v === "string") {
      if (v !== decl.id && known.has(v)) found.add(v)
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x)
    } else if (v !== null && typeof v === "object") {
      for (const x of Object.values(v)) walk(x)
    }
  }
  walk(decl)
  return found
}

/**
 * The census document from the measured inputs (pure; unit-tested).
 *
 * @param {object} input
 * @param {readonly {decl: string, status: string, codes: readonly string[]}[]} input.outcomes  `extract --json` outcomes
 * @param {object} input.report  the `tsl-report/1` of `verify --project`
 * @param {readonly object[]} input.tsirModules  the TSIR module documents verify translated
 * @param {readonly {module: string | null, lean: string, built: boolean, imports: readonly string[]}[]} input.leanModules
 *   every generated Lean module: one per TS module (`module`: its path), and the shared ones (`module: null`:
 *   `<Root>.External`, `<Root>.Shapes`); `lean`: its name; `built`: `lake build --no-build` exit 0;
 *   `imports`: the generated modules it imports
 * @param {object} input.header  identification fields copied to the document (project, corpus, …)
 */
export function e2eCensus({ outcomes, report, tsirModules, leanModules, header }) {
  const problems = []
  const rows = new Map(report.declarations.map((d) => [d.id, d]))
  // One row per declaration OUTCOME, as the front census counts them: an
  // overloaded function has one per signature, `export * from` one per
  // re-export (they share the id `v:<m>#reexport`).
  const outcomeById = new Map(outcomes.map((o) => [o.decl, o]))

  // Cross-check the two runs of the front end (extract --json, verify's own
  // extraction): the same refusals, and every extracted declaration in TSIR.
  for (const o of outcomes) {
    const row = rows.get(o.decl)
    if (o.status === "refused" && row?.extraction.status !== "refused") problems.push(`${o.decl}: refused by extract, not by verify`)
    if (o.status !== "refused" && row?.extraction.status === "refused" && !outcomes.some((x) => x.decl === o.decl && x.status === "refused")) problems.push(`${o.decl}: refused by verify, not by extract`)
  }
  for (const row of report.declarations) {
    if (row.extraction.status === "refused" && outcomeById.get(row.id)?.status !== "refused") problems.push(`${row.id}: refused by verify, not by extract`)
  }

  // Lean modules: built, failed (an error of its own, or nothing it imports
  // failed), blocked (an import failed and it has no error of its own).
  const buildStep = report.steps.find((s) => s.step === "build")
  const failures = buildStep?.failures ?? []
  const leanFile = (lean) => `${lean.split(".").join("/")}.lean`
  const moduleByFile = new Map(leanModules.map((m) => [leanFile(m.lean), m]))
  const ownErrors = new Map()
  const unlocated = []
  for (const f of failures) {
    const m = f.lean === null ? undefined : moduleByFile.get(f.lean.file)
    if (m === undefined) {
      unlocated.push(f)
      continue
    }
    if (!ownErrors.has(m.lean)) ownErrors.set(m.lean, [])
    ownErrors.get(m.lean).push(f)
  }
  const byLean = new Map(leanModules.map((m) => [m.lean, m]))
  // A module failed by itself: not built, and it has an error of its own or
  // every generated module it imports is built.
  const failedItself = (m) => !m.built && (ownErrors.has(m.lean) || m.imports.every((i) => byLean.get(i)?.built !== false))
  // The self-failed modules a module imports, transitively.
  const failedImports = (m) => {
    const out = new Set()
    const seen = new Set()
    const stack = [...m.imports]
    while (stack.length > 0) {
      const dep = byLean.get(stack.pop())
      if (dep === undefined || seen.has(dep.lean)) continue
      seen.add(dep.lean)
      if (failedItself(dep)) out.add(dep.lean)
      stack.push(...dep.imports)
    }
    return [...out].sort(byString)
  }
  const moduleStatus = new Map()
  for (const m of leanModules) {
    if (m.built) moduleStatus.set(m.lean, { status: "built", blockedBy: [] })
    else if (failedItself(m)) moduleStatus.set(m.lean, { status: "failed", blockedBy: [] })
    else moduleStatus.set(m.lean, { status: "blocked", blockedBy: failedImports(m) })
  }
  // A built module with an error attributed to it would be a contradiction.
  for (const [lean, errs] of ownErrors) {
    if (moduleStatus.get(lean)?.status === "built") problems.push(`${lean}: lake reports it built, verify reports ${errs.length} error(s) in it`)
  }
  // So would a failed build of a library whose every module is built: its
  // failure is nowhere, and no declaration could be given a status.
  if (buildStep?.status === "fail" && leanModules.every((m) => m.built)) problems.push(`verify reports the build failed (${buildStep.detail}), lake reports every module built`)

  // Declaration-level Lean status.
  const leanOfModule = new Map(leanModules.map((m) => [m.module, m.lean]))
  const status = new Map()
  const reason = new Map()
  const translated = report.declarations.filter((d) => d.translation.status === "translated")
  const clip = (s) => (s.length > 240 ? `${s.slice(0, 237)}...` : s)
  for (const [lean, errs] of ownErrors) {
    for (const f of errs) {
      const at = `${f.lean.file}:${f.lean.line}:${f.lean.column}: ${clip(f.message)}`
      const targets = f.ts.length > 0 ? f.ts.map((t) => t.decl) : translated.filter((d) => leanOfModule.get(d.module) === lean).map((d) => d.id)
      for (const id of targets) {
        status.set(id, "lean-failed")
        if (!reason.has(id)) reason.set(id, [])
        reason.get(id).push(f.ts.length > 0 ? at : `${at} (not attributable to one declaration: the module failed)`)
      }
    }
  }
  for (const d of translated) {
    const lean = leanOfModule.get(d.module)
    const ms = lean === undefined ? undefined : moduleStatus.get(lean)
    if (ms === undefined) {
      problems.push(`${d.id}: translated, but its module ${d.module} has no generated Lean module`)
      continue
    }
    if (status.has(d.id)) continue
    if (ms.status === "failed" && !ownErrors.has(lean)) {
      status.set(d.id, "lean-failed")
      reason.set(d.id, [`${lean} did not build and no error is located in it${unlocated.length === 0 ? "" : `: ${clip(unlocated.map((f) => f.message).join(" | "))}`}`])
    } else if (ms.status === "blocked") {
      status.set(d.id, "lean-blocked")
      reason.set(d.id, ms.blockedBy.map((b) => `imports ${b}, which did not build`))
    }
  }
  // After a passing build: a translated declaration the introspection did not
  // find in the built environment did not check, and an audit finding (a
  // forbidden token, a disallowed axiom) fails the declarations it is located
  // at; an audit finding located nowhere leaves no number to report.
  if (buildStep?.status === "pass") {
    for (const d of translated) {
      if (d.build !== "missing" || status.has(d.id)) continue
      status.set(d.id, "lean-failed")
      reason.set(d.id, [`${d.translation.lean} is not in the built environment`])
    }
  }
  for (const f of report.steps.find((s) => s.step === "audit")?.failures ?? []) {
    if (f.ts.length === 0) {
      problems.push(`the audit failed with a finding located at no declaration: ${f.message}`)
      continue
    }
    for (const t of f.ts) {
      status.set(t.decl, "lean-failed")
      if (!reason.has(t.decl)) reason.set(t.decl, [])
      reason.get(t.decl).push(`audit: ${f.lean === null ? "" : `${f.lean.file}:${f.lean.line}: `}${clip(f.message)}`)
    }
  }
  // Reach: a declaration that refers (transitively) to one that did not check.
  const known = new Set(report.declarations.map((d) => d.id))
  const refs = new Map()
  for (const mod of tsirModules) {
    for (const decl of [...(mod.functions ?? []), ...(mod.constants ?? []), ...(mod.types ?? [])]) refs.set(decl.id, referencedIds(decl, known))
  }
  const bad = (id) => status.get(id) === "lean-failed" || status.get(id) === "lean-blocked"
  let changed = true
  while (changed) {
    changed = false
    for (const d of translated) {
      if (status.has(d.id)) continue
      const hit = [...(refs.get(d.id) ?? [])].filter(bad).sort(byString)
      if (hit.length === 0) continue
      status.set(d.id, "lean-blocked")
      reason.set(d.id, hit.map((h) => `refers to ${h}, which is ${status.get(h)}`))
      changed = true
    }
  }
  for (const d of translated) if (!status.has(d.id)) status.set(d.id, "lean-checked")

  // Per declaration outcome (the census rows).
  const outcomeKey = (o) => `${o.decl}\u0000${o.status}\u0000${[...o.codes].map(String).sort(byString).join(",")}`
  const declarations = [...outcomes]
    .sort((a, b) => byString(outcomeKey(a), outcomeKey(b)))
    .map((o) => {
      const row = rows.get(o.decl)
      const translation = row === undefined
        ? (o.status === "refused" ? "not-reached" : "absent")
        : row.translation.status
      const lean = row?.translation.status === "translated" ? status.get(o.decl) : "not-reached"
      const out = {
        decl: o.decl,
        extraction: o.status,
        ...(o.status === "refused" ? { extractionCodes: [...o.codes].map(String).sort(byString) } : {}),
        translation,
        ...(row?.translation.status === "refused" ? { translationCodes: [...row.translation.codes].sort(byString) } : {}),
        lean,
        ...(reason.has(o.decl) ? { leanReason: [...new Set(reason.get(o.decl))].sort(byString) } : {}),
      }
      return out
    })
  const synthesized = report.declarations
    .filter((d) => !outcomeById.has(d.id))
    .map((d) => ({ decl: d.id, translation: d.translation.status, lean: d.translation.status === "translated" ? status.get(d.id) : "not-reached", ...(reason.has(d.id) ? { leanReason: [...new Set(reason.get(d.id))].sort(byString) } : {}) }))
    .sort((a, b) => byString(a.decl, b.decl))

  const count = (xs, p) => xs.filter(p).length
  const values = declarations.filter((d) => d.extraction === "extracted")
  const types = declarations.filter((d) => d.extraction === "typeOnly")
  const e2e = count(values, (d) => d.translation === "translated" && d.lean === "lean-checked")
  const tally = (xs, key) => {
    const m = new Map()
    for (const x of xs) for (const c of x[key] ?? []) m.set(c, (m.get(c) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || byString(a[0], b[0])).map(([code, n]) => ({ code, count: n }))
  }
  const stageOf = (xs) => ({
    total: xs.length,
    translated: count(xs, (d) => d.translation === "translated"),
    translationRefused: count(xs, (d) => d.translation === "refused"),
    translationAbsent: count(xs, (d) => d.translation === "absent" || d.translation === "missing"),
    leanChecked: count(xs, (d) => d.lean === "lean-checked"),
    leanFailed: count(xs, (d) => d.lean === "lean-failed"),
    leanBlocked: count(xs, (d) => d.lean === "lean-blocked"),
  })
  const modules = leanModules
    .filter((m) => m.module !== null)
    .map((m) => {
      const own = declarations.filter((d) => idModule(d.decl) === m.module)
      const ms = moduleStatus.get(m.lean)
      return {
        source: m.module,
        lean: m.lean,
        leanStatus: ms.status,
        ...(ms.blockedBy.length > 0 ? { blockedBy: ms.blockedBy } : {}),
        declared: own.length,
        extracted: count(own, (d) => d.extraction === "extracted"),
        translated: count(own, (d) => d.extraction === "extracted" && d.translation === "translated"),
        leanChecked: count(own, (d) => d.extraction === "extracted" && d.lean === "lean-checked"),
      }
    })
    .sort((a, b) => byString(a.source, b.source))
  return {
    census: {
      censusVersion: E2E_CENSUS_VERSION,
      ...header,
      definitions: {
        e2e: "extraction outcome `extracted` (a function or value; not a type, not a re-export), translated by the translator, and lean-checked",
        proven: "theorems of a proof library that Lean accepted on allowed axioms; without one there are none",
        e2eRate: "e2e / every declaration outcome of the project (the front census's denominator)",
        "lean-checked": "Lean elaborated the declaration and the kernel accepted it, with no build error attributed to it or to any declaration it refers to (transitively)",
        "lean-failed": "a build error is attributed to the declaration through the source map, or its module failed with an error no declaration can be given, or (after a passing build) it is missing from the built environment or an audit finding is located at it",
        "lean-blocked": "its module was not built because an imported module failed, or it refers (transitively) to a lean-failed or lean-blocked declaration",
        "not-reached": "not translated: refused by the front end or the translator, or absent from TSIR",
        audit: "the axiom audit and kernel replay (verify's audit step) run only when the whole library builds; see verify.steps",
      },
      verify: {
        verdict: report.verdict,
        // How many old files the run found and removed is about the folder it began with, not about qadi.
        steps: report.steps.map((s) => ({ step: s.step, status: s.status, detail: s.detail.replace(/, \d+ no longer generated removed$/, "") })),
      },
      summary: {
        declarations: declarations.length,
        extracted: values.length,
        typeOnly: types.length,
        reexport: count(declarations, (d) => d.extraction === "reexport"),
        refused: count(declarations, (d) => d.extraction === "refused"),
        values: stageOf(values),
        types: stageOf(types),
        e2e,
        proven: count(report.theorems ?? [], (t) => t.status === "PROVEN"),
        e2eRate: declarations.length === 0 ? 0 : Number((e2e / declarations.length).toFixed(4)),
        synthesizedTypes: stageOf(synthesized),
        leanModules: {
          total: modules.length,
          built: count(modules, (m) => m.leanStatus === "built"),
          failed: count(modules, (m) => m.leanStatus === "failed"),
          blocked: count(modules, (m) => m.leanStatus === "blocked"),
        },
        translatorCodeRanking: tally(declarations, "translationCodes"),
        frontCodeRanking: tally(declarations, "extractionCodes"),
      },
      sharedModules: leanModules.filter((m) => m.module === null).map((m) => ({ lean: m.lean, leanStatus: moduleStatus.get(m.lean).status })).sort((a, b) => byString(a.lean, b.lean)),
      modules,
      declarations,
      synthesizedTypes: synthesized,
    },
    problems,
  }
}

/** A generated Lean module's imports under `<Root>.` (not the shared ones). */
function leanImports(file, root) {
  const text = fs.readFileSync(file, "utf8")
  return [...text.matchAll(new RegExp(`^import\\s+(${root}\\.\\S+)`, "gm"))].map((m) => m[1]).sort(byString)
}

/**
 * What the answer of Lean depends on, as the inputs of a step (scripts/lib/step-record.mjs), given one extraction and its translation.
 * With the same of all this, `verify` finds the same: `front` counts by what it extracted (the outcomes, the manifest and the TSIR)
 * and `translate` by all that `translate()` returned and the source maps. `verify` reads `declarationsAt` of `translate` too, for a
 * failure or the oracle, so only a run whose verdict is `pass` may be recorded. The packages that `verify` runs count whole.
 */
export function sameForLean({ extracted, header }) {
  const asJson = (value) => JSON.stringify(value, (_, x) => (x instanceof Map ? { map: [...x] } : x instanceof Set ? { set: [...x] } : x))
  return {
    files: [
      ...TS_LEAN_FILES.filter((file) => file !== "packages/*/src"),
      ...["cli", "drt", "smt", "tsir"].map((name) => `packages/${name}/src`),
      ...TSLEAN_FILES,
      "scripts/tsl-census-e2e.mjs",
    ],
    optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL],
    tools: ["lean"],
    values: { header, extracted: createHash("sha256").update(asJson(extracted)).digest("hex") },
  }
}

/** What `extract` gave and its translation, or `null` when it cannot be translated (then only `verify` says what happens). */
function translated(outcomes, dir, namespace) {
  try {
    const { manifest, modules } = readTsirGoldens(dir)
    return { outcomes, manifest, modules, ...leanCorpusTranslation(manifest, modules, { prefix: "", root: namespace }) }
  } catch {
    return null
  }
}

/**
 * Run the end-to-end census on a project (the real CLI) and return the census
 * document. `cacheDir` holds the extract output, the generated workspace and the verify report. `known`, when given, is
 * asked after the extraction whether Lean's answer for it is known already;
 * then `verify` does not run and there is no document. `runCli` runs the CLI
 * (the real one; a test substitutes a failing run). Throws when lake is missing
 * or cannot run: a module that could not be asked about is not a measured "not built".
 */
export async function measureE2e({ tsconfig, cacheDir, namespace, header, runCli = cliRun, known = null }) {
  const toolchain = processToolchain(resolveLake())
  const { translate } = await import(pathToFileURL(path.join(REPO_ROOT, "packages/translate/src/index.ts")).href)
  fs.mkdirSync(cacheDir, { recursive: true })
  const log = []
  const extract = runCli(["extract", "--project", tsconfig, "--json", "--out", path.join(cacheDir, "extract")])
  if (extract.status === 2) return { census: null, problems: [`extract refused the project (exit 2): ${extract.stderr.trim()}`], log }
  // The JSON document precedes the summary line.
  const jsonEnd = extract.stdout.lastIndexOf("\nextract: ")
  const { outcomes } = JSON.parse(extract.stdout.slice(0, jsonEnd))
  log.push(extract.stdout.slice(jsonEnd + 1).trim())
  if (known !== null) {
    const extracted = translated(outcomes, path.join(cacheDir, "extract"), namespace)
    if (extracted !== null && known(sameForLean({ extracted, header }))) return { census: null, problems: [], log, known: true }
  }
  const workspace = path.join(cacheDir, "workspace")
  const reportFile = path.join(cacheDir, "report.json")
  // The cache keeps the previous run's report: never read it as this run's
  // (verify writes no report on an internal error or a crash, and exits 1).
  fs.rmSync(reportFile, { force: true })
  const verify = runCli(["verify", "--gate", "--project", tsconfig, "--workspace", workspace, "--namespace", namespace, "--report", reportFile])
  log.push(...verify.stdout.trim().split("\n"))
  if (verify.status === 2) return { census: null, problems: [`verify refused the project (exit 2): ${verify.stdout.trim()} ${verify.stderr.trim()}`], log }
  if (verify.status === 4) return { census: null, problems: [`verify met an error of ts-lean (exit 4): ${verify.stderr.trim()}`], log }
  if ((verify.status !== 0 && verify.status !== 1) || !fs.existsSync(reportFile)) return { census: null, problems: [`verify wrote no report (exit ${verify.status}): ${verify.stderr.trim()}`], log }
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"))
  const tsirDir = path.join(workspace, "tsir")
  const manifest = JSON.parse(fs.readFileSync(path.join(tsirDir, "manifest.json"), "utf8"))
  const tsirModules = manifest.modules.map((m) => decodeTsirModule(manifest.schemaVersion, JSON.parse(fs.readFileSync(path.join(tsirDir, `${m.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`), "utf8"))))
  // Every Lean module name is the translation's: the modules' (`modules`) and the two shared ones every module file imports.
  const translation = translate(tsirModules, { root: namespace })
  const shared = translation.modules.size === 0 ? [] : translation.modules.values().next().value.imports.slice(2, 4)
  const leanModules = [...shared.map((lean) => ({ m: null, lean })), ...manifest.modules.map((m) => ({ m, lean: translation.modules.get(m).lean }))].map(({ m, lean }) => {
    const file = path.join(workspace, `${lean.split(".").join("/")}.lean`)
    const built = toolchain.build(workspace, ["--no-build", lean]).exit === 0
    return { module: m, lean, built, imports: fs.existsSync(file) ? leanImports(file, namespace) : [] }
  })
  const { census, problems } = e2eCensus({ outcomes, report, tsirModules, leanModules, header })
  return { census, problems, log }
}
