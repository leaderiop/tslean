import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import yaml from "js-yaml"
import { lintSnippets } from "./lib/plan-lint-snippets.mjs"

export const PHASE_ORDER = ["M0", "P0", "P1", "P2", "P3", "P4", "PS", "P5", "P6", "P7", "P8"]
export const STATUS_ORDER = ["todo", "claimed", "in-progress", "blocked", "needs-human", "review", "done", "dropped"]
/** The `.tasks` epics in display order (also the alternation of the `.tasks` task-id regex, D-01 V1). */
export const EPIC_ORDER = ["TRK", "BUG", "FLOW", "REF", "BLT", "VAL", "NAME", "RUN", "PIPE", "CLAIM", "CHK", "OUT", "SRC"]

/** PROTOCOL §8 append-only files (merged by rebasing, exempt from V8/V9/V10 and the eligibility overlap test).
 * `tests/check-plan.test.ts` asserts that PROTOCOL §8 names every entry; keep the two in sync. */
export const APPEND_ONLY = [
  "spec/README.md", "spec/*/index.yaml", "spec/components/008-tsl-diagnostics.md", "spec/traceability.md",
  "fixtures/README.md", "lean/TsLean.lean", "lean/TsLean/Tests.lean", "lean/TsLean/Examples.lean",
  "proof/TsLeanProofs.lean", "lakefile.toml", "THIRD_PARTY_NOTICES.md", ".plan/GLOSSARY.md",
  // PROTOCOL §8 "new DoD merge-gate rows" (every new check step adds one).
  "spec/process/definitions-of-done.md",
  // D-10 §10: the export block of @ts-lean/tsir, like the Lean import blocks.
  "packages/tsir/src/index.ts",
  // D-03 / T-BLT-09: the import block of the ES built-in catalogue's area files (`builtins/es/<area>.ts`).
  "packages/tsir/src/builtins/es/index.ts",
]

/** D-11: deterministic outputs of in-repo generators whose staleness a `pnpm check` gate catches. Listed in
 * `touches` for visibility, exempt from V8/V9/V10 and the eligibility overlap test like APPEND_ONLY, in both
 * roots; the reviewer regenerates them after rebasing (PROTOCOL §9 R4), in this order. The class is closed:
 * adding a glob needs a superseding decision (D-14 admitted the generality census, gated by check-step 88).
 * PROTOCOL §8 "Regenerated artifacts" names every glob and generator. */
export const REGENERATED = [
  { glob: "fixtures/golden/tsir/**", generator: "node --experimental-strip-types scripts/gen-tsir-goldens.mjs", gate: "check-step 72" },
  { glob: "lean/TsLeanCorpus/**", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  { glob: "lean/TsLeanCorpus.lean", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  {
    glob: "packages/cli/test/golden/corpus.report.digest.json",
    generator: "pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json",
    gate: "packages/cli/test/verify.test.ts",
  },
  { glob: ".plan/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10 (`--check-trackers` on `main`)" },
  { glob: ".tasks/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10 (`--check-trackers` on `main`)" },
  { glob: ".reports/tsl/census/generality/**", generator: "node scripts/tsl-census.mjs --corpus generality", gate: "check-step 88" },
]

const TASKS_ID = new RegExp(`^T-(${EPIC_ORDER.join("|")})-(\\d{2}[a-z]?|EXIT)$`)
const DECISION_ID = /^D-\d{2}$/
const FINDING_ID = /^(?:B\d+|T\d+|C\d{2}\.\d+[a-z]?)$/
const SIZE_WEIGHT = { S: 0.5, M: 1.5, L: 4 }
/** Fields that exist only in `.tasks` tasks: required there (V1), forbidden in `.plan` tasks. */
const TASKS_ONLY_FIELDS = ["decision", "findings", "fulfils", "relates"]
const TASKS_REQUIRED_FIELDS = [
  "id", "title", "phase", "lane", "status", "owner", "claimed_at", "size", "priority", "depends_on",
  "human_gate", "touches", "kpis", "adrs", "evidence", "decision", "findings", "fulfils", "relates",
]
const TASKS_ARRAY_FIELDS = ["depends_on", "touches", "kpis", "adrs", "evidence", "decision", "findings", "fulfils", "relates"]

const ACTIVE_STATUSES = new Set(["claimed", "in-progress", "review"])
const LANES = new Set(["process", "front", "lean", "translate", "drt", "smt", "adapters", "evidence", "legacy"])
const SIZES = new Set(["S", "M", "L"])
const PRIORITIES = new Set(["critical-path", "normal"])
const ARRAY_FIELDS = ["depends_on", "touches", "kpis", "adrs", "evidence"]
const REQUIRED_FIELDS = [
  "id",
  "title",
  "phase",
  "lane",
  "status",
  "owner",
  "claimed_at",
  "size",
  "priority",
  "depends_on",
  "human_gate",
  "touches",
  "kpis",
  "adrs",
  "evidence",
]

function errorFor(task, message) {
  return `${task.file ?? task.id ?? "<task>"}: ${message}`
}

function parseFrontMatter(file, source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)
  if (match === null) throw new Error(`${file}: missing YAML front matter`)
  const value = yaml.load(match[1])
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${file}: front matter must be a mapping`)
  }
  return value
}

function phaseFromTaskId(id) {
  return typeof id === "string" ? /^T-([A-Z0-9]+)-(?:\d+[a-z]*(?:-F\d+)?|EXIT)$/.exec(id)?.[1] : undefined
}

/** Ordering key `[number, letters, slice]`. A frontier slice `T-P2-09-F2`
 * sorts right after its parent `T-P2-09` (slice 0), by numeric slice. */
function taskNumber(id) {
  if (id.endsWith("-EXIT")) return [Number.MAX_SAFE_INTEGER, "", 0]
  const match = /^T-[A-Z0-9]+-(\d+)([a-z]*)(?:-F(\d+))?$/.exec(id)
  if (match === null) return [Number.MAX_SAFE_INTEGER - 1, id, 0]
  return [Number(match[1]), match[2], match[3] === undefined ? 0 : Number(match[3])]
}

export function compareTasks(a, b) {
  const phaseDifference = PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase)
  if (phaseDifference !== 0) return phaseDifference
  const [aNumber, aSuffix, aSlice] = taskNumber(a.id)
  const [bNumber, bSuffix, bSlice] = taskNumber(b.id)
  return aNumber - bNumber || aSuffix.localeCompare(bSuffix) || aSlice - bSlice || a.id.localeCompare(b.id)
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join("/")
}

/** Everything under `.tasks/`: epics (README h1), their tasks, decisions, the finding register and the resolved gates.
 * Errors here belong to the `.tasks` root. Absent `.tasks/`: nothing is loaded and nothing is reported. */
function loadTasksRoot(root) {
  const errors = []
  const epics = new Map()
  const tasks = []
  const decisions = new Map()
  const findings = new Map()
  const resolvedGates = new Set()
  const tasksDir = path.join(root, ".tasks")
  const present = existsSync(tasksDir)

  const gatesFile = path.join(root, ".plan", "DECISIONS-NEEDED.md")
  if (existsSync(gatesFile)) {
    for (const line of readFileSync(gatesFile, "utf8").split("\n")) {
      const match = /^\|\s*\*\*(H-\d+)\*\*\s*\|/.exec(line)
      if (match !== null && /\*\*Resolved/.test(line)) resolvedGates.add(match[1])
    }
  }
  if (!present) return { present, epics, tasks, decisions, findings, resolvedGates, errors }

  const epicsDir = path.join(tasksDir, "epics")
  const directories = existsSync(epicsDir)
    ? readdirSync(epicsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
    : []
  for (const directory of directories) {
    const epicRoot = path.join(epicsDir, directory)
    try {
      const readme = readFileSync(path.join(epicRoot, "README.md"), "utf8")
      const match = /^# ([A-Z]+) — (.+)$/m.exec(readme)
      if (match === null) throw new Error("README h1 must be '# <EPIC> — <title>'")
      const [, id, title] = match
      if (id !== directory) throw new Error(`README epic ${id} does not match directory ${directory}`)
      if (!EPIC_ORDER.includes(id)) throw new Error(`unknown epic ${id} (known: ${EPIC_ORDER.join(", ")})`)
      epics.set(id, { id, title, directory })
    } catch (error) {
      errors.push(`${rel(root, epicRoot)}: ${error.message}`)
      continue
    }
    const epicTasksDir = path.join(epicRoot, "tasks")
    if (!existsSync(epicTasksDir)) continue
    for (const filename of readdirSync(epicTasksDir).filter((name) => name.endsWith(".md")).sort()) {
      const absolute = path.join(epicTasksDir, filename)
      const file = rel(root, absolute)
      try {
        tasks.push({ ...parseFrontMatter(file, readFileSync(absolute, "utf8")), file, filename, root: "tasks" })
      } catch (error) {
        errors.push(error.message)
      }
    }
  }

  const decisionsDir = path.join(tasksDir, "decisions")
  if (existsSync(decisionsDir)) {
    for (const filename of readdirSync(decisionsDir).filter((name) => /^D-\d{2}-.*\.md$/.test(name)).sort()) {
      const file = rel(root, path.join(decisionsDir, filename))
      try {
        const front = parseFrontMatter(file, readFileSync(path.join(decisionsDir, filename), "utf8"))
        if (!DECISION_ID.test(String(front.id)) || !filename.startsWith(`${front.id}-`)) {
          errors.push(`${file}: decision id ${JSON.stringify(front.id)} does not match the filename`)
          continue
        }
        if (decisions.has(front.id)) errors.push(`${file}: duplicate decision ${front.id}`)
        decisions.set(front.id, { id: front.id, status: front.status, title: front.title, human_gate: front.human_gate ?? null, file })
      } catch (error) {
        errors.push(error.message)
      }
    }
  }

  const findingsFile = path.join(tasksDir, "FINDINGS.md")
  if (existsSync(findingsFile)) {
    for (const line of readFileSync(findingsFile, "utf8").split("\n")) {
      const match = /^\|\s*\*{0,2}([A-Z]\d+(?:\.\d+[a-z]?)?)\*{0,2}\s*\|\s*([^|]*)\|/.exec(line)
      if (match === null || !FINDING_ID.test(match[1])) continue
      if (findings.has(match[1])) errors.push(`.tasks/FINDINGS.md: duplicate finding ${match[1]}`)
      findings.set(match[1], match[2].trim())
    }
  } else errors.push(".tasks/FINDINGS.md: missing finding register")
  return { present, epics, tasks, decisions, findings, resolvedGates, errors }
}

/** Loads both task roots into one plan: `.plan/phases/*` (`root: "plan"`) and `.tasks/epics/*` (`root: "tasks"`). */
export function loadPlan(root = process.cwd()) {
  const phasesRoot = path.join(root, ".plan", "phases")
  const phases = new Map()
  const planTasks = []
  const errors = []

  for (const directory of readdirSync(phasesRoot).sort()) {
    const phaseRoot = path.join(phasesRoot, directory)
    let heading
    try {
      const readme = readFileSync(path.join(phaseRoot, "README.md"), "utf8")
      const match = /^# ([A-Z0-9]+) — (.+)$/m.exec(readme)
      if (match === null) throw new Error("README h1 must be '# <ID> — <title>'")
      const [, id, title] = match
      if (phases.has(id)) throw new Error(`duplicate phase ${id}`)
      heading = `${id} — ${title}`
      phases.set(id, { id, title, heading, directory })
    } catch (error) {
      errors.push(`${path.relative(root, phaseRoot)}: ${error.message}`)
      continue
    }

    const tasksRoot = path.join(phaseRoot, "tasks")
    for (const filename of readdirSync(tasksRoot).filter((file) => file.endsWith(".md")).sort()) {
      const absoluteFile = path.join(tasksRoot, filename)
      const file = path.relative(root, absoluteFile).split(path.sep).join("/")
      try {
        const frontMatter = parseFrontMatter(file, readFileSync(absoluteFile, "utf8"))
        planTasks.push({ ...frontMatter, file, filename, phaseHeading: heading, root: "plan" })
      } catch (error) {
        errors.push(error.message)
      }
    }
  }

  // CCR reservations are order-free (T-TRK-17): the register high-water is informational only. A register entry that
  // names its task (`CCR-EL-NNN — T-ID (…`) pins that number to that task, so another task reserving it is a collision.
  let ccrHighWater = 0
  const registeredCcrs = new Set()
  const registeredCcrOwners = new Map()
  try {
    const register = readFileSync(path.join(root, "spec", "README.md"), "utf8")
    for (const match of register.matchAll(/CCR-EL-(\d+)/g)) {
      registeredCcrs.add(match[0])
      ccrHighWater = Math.max(ccrHighWater, Number(match[1]))
    }
    for (const match of register.matchAll(/(CCR-EL-\d+) — (T-[A-Z0-9]+-(?:\d+[a-z]*(?:-F\d+)?|EXIT))\b/g)) {
      if (!registeredCcrOwners.has(match[1])) registeredCcrOwners.set(match[1], match[2])
    }
  } catch (error) {
    if (error?.code !== "ENOENT") errors.push(`spec/README.md: ${error.message}`)
  }

  const own = loadTasksRoot(root)
  return {
    root,
    phases,
    epics: own.epics,
    tasks: [...planTasks, ...own.tasks],
    decisions: own.decisions,
    findings: own.findings,
    resolvedGates: own.resolvedGates,
    hasTasksRoot: own.present,
    ccrHighWater,
    registeredCcrs,
    registeredCcrOwners,
    errors,
    tasksErrors: own.errors,
  }
}

function globRegex(pattern) {
  let expression = "^"
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]
    if (character === "*" && pattern[index + 1] === "*") {
      expression += ".*"
      index += 1
    } else if (character === "*") expression += "[^/]*"
    else if (character === "?") expression += "[^/]"
    else expression += character.replace(/[|\\{}()[\]^$+?.]/g, "\\$&")
  }
  return new RegExp(`${expression}$`)
}

function pathsOverlap(left, right) {
  if (left === right) return true
  const leftHasGlob = /[*?]/.test(left)
  const rightHasGlob = /[*?]/.test(right)
  if (leftHasGlob && globRegex(left).test(right)) return true
  if (rightHasGlob && globRegex(right).test(left)) return true
  const leftPrefix = left.replace(/\*\*.*$/, "")
  const rightPrefix = right.replace(/\*\*.*$/, "")
  return leftHasGlob && rightHasGlob && (leftPrefix.startsWith(rightPrefix) || rightPrefix.startsWith(leftPrefix))
}

function findCycle(tasksById, sorted = false) {
  const visiting = new Set()
  const visited = new Set()
  const stack = []

  function visit(id) {
    if (visiting.has(id)) return [...stack.slice(stack.indexOf(id)), id]
    if (visited.has(id)) return undefined
    visiting.add(id)
    stack.push(id)
    for (const dependency of tasksById.get(id)?.depends_on ?? []) {
      if (!tasksById.has(dependency)) continue
      const cycle = visit(dependency)
      if (cycle !== undefined) return cycle
    }
    stack.pop()
    visiting.delete(id)
    visited.add(id)
    return undefined
  }

  for (const id of sorted ? [...tasksById.keys()].sort() : tasksById.keys()) {
    const cycle = visit(id)
    if (cycle !== undefined) return cycle
  }
  return undefined
}

const EXEMPT_RE = [...APPEND_ONLY, ...REGENERATED.map((entry) => entry.glob)].map(globRegex)
/** Append-only (PROTOCOL §8) or regenerated (D-11): never a reason to order two tasks. */
const isExempt = (file) => EXEMPT_RE.some((re) => re.test(file))

function touchOverlaps(left, right) {
  const out = []
  for (const a of left.touches ?? []) {
    if (isExempt(a)) continue
    for (const b of right.touches ?? []) {
      if (isExempt(b)) continue
      if (pathsOverlap(a, b)) out.push(a === b ? a : `${a} <> ${b}`)
    }
  }
  return out
}

function tasksKey(id) {
  const match = TASKS_ID.exec(id)
  if (match === null) return [EPIC_ORDER.length, Number.MAX_SAFE_INTEGER, id]
  const epic = EPIC_ORDER.indexOf(match[1])
  if (match[2] === "EXIT") return [epic, Number.MAX_SAFE_INTEGER, ""]
  return [epic, Number.parseInt(match[2], 10), match[2].replace(/^\d+/, "")]
}

/** Order of `.tasks` task ids: by epic (EPIC_ORDER), then number, then letter; the EXIT task last. */
export function compareTaskIds(a, b) {
  const [ae, an, as] = tasksKey(a)
  const [be, bn, bs] = tasksKey(b)
  return ae - be || an - bn || as.localeCompare(bs) || a.localeCompare(b)
}

const byId = (a, b) => compareTaskIds(a.id, b.id)
const cell = (value) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ")
const list = (values) => (values.length === 0 ? "—" : values.join(", "))
const weight = (task) => SIZE_WEIGHT[task.size] ?? 0

/** Validates both roots. `.plan` tasks keep the rules they always had; `.tasks` tasks get V1–V10 of D-01 §2; the
 * dependency graph, ids and CCRs span both roots. `errors`/`warnings` are the union; `planErrors`/`tasksErrors`
 * (and the warning pair) split them by the root that owns the finding, which the `.tasks/tracker.mjs` shim and
 * `renderTasksTracker` rely on. */
export function validatePlan(plan) {
  const planErrors = [...(plan.errors ?? [])]
  const tasksErrors = [...(plan.tasksErrors ?? [])]
  const planWarnings = []
  const tasksWarnings = []
  const planTasks = plan.tasks.filter((task) => task.root !== "tasks")
  const ownTasks = plan.tasks.filter((task) => task.root === "tasks")
  const planById = new Map()
  const own = new Map()
  const ccrOwners = new Map()
  const decisions = plan.decisions ?? new Map()
  const findings = plan.findings ?? new Map()
  const resolvedGates = plan.resolvedGates ?? new Set()
  const epics = plan.epics ?? new Map()

  // A reservation must be well formed, unique across both roots, and not already registered by ANOTHER task. It need not
  // exceed the register high-water: independent tasks reserve concurrently and merge in any order (T-TRK-17).
  const checkCcr = (task, report) => {
    if (task.ccr === undefined || task.ccr === null) return
    if (!/^CCR-EL-\d{3}$/.test(task.ccr)) report(`invalid ccr ${JSON.stringify(task.ccr)}`)
    else if (ccrOwners.has(task.ccr)) report(`duplicate ccr ${task.ccr} (also ${ccrOwners.get(task.ccr)})`)
    else {
      ccrOwners.set(task.ccr, task.id)
      const registeredBy = plan.registeredCcrOwners?.get(task.ccr)
      if (registeredBy !== undefined && registeredBy !== task.id) report(`${task.ccr} is already registered by ${registeredBy}`)
    }
  }

  // ── `.plan` tasks: schema, ids, CCRs (unchanged rules) ──
  for (const task of planTasks) {
    for (const field of REQUIRED_FIELDS) {
      if (!Object.hasOwn(task, field)) planErrors.push(errorFor(task, `missing required field ${field}`))
    }
    for (const field of TASKS_ONLY_FIELDS) {
      if (Object.hasOwn(task, field)) planErrors.push(errorFor(task, `field ${field} is only valid in .tasks tasks (D-01 V1)`))
    }
    if (typeof task.id !== "string" || !/^T-[A-Z0-9]+-(?:\d+[a-z]*(?:-F\d+)?|EXIT)$/.test(task.id)) {
      planErrors.push(errorFor(task, `invalid id ${JSON.stringify(task.id)}`))
    } else {
      if (!task.filename.startsWith(`${task.id}-`)) planErrors.push(errorFor(task, `id ${task.id} does not match filename prefix`))
      if (planById.has(task.id)) planErrors.push(errorFor(task, `duplicate id ${task.id}`))
      else planById.set(task.id, task)
      const idPhase = phaseFromTaskId(task.id)
      if (task.phase !== idPhase) planErrors.push(errorFor(task, `phase ${JSON.stringify(task.phase)} does not match id ${task.id}`))
    }
    if (typeof task.title !== "string" || task.title.length === 0) planErrors.push(errorFor(task, "title must be a non-empty string"))
    if (!PHASE_ORDER.includes(task.phase)) planErrors.push(errorFor(task, `invalid phase ${JSON.stringify(task.phase)}`))
    if (!LANES.has(task.lane)) planErrors.push(errorFor(task, `invalid lane ${JSON.stringify(task.lane)}`))
    if (!STATUS_ORDER.includes(task.status)) planErrors.push(errorFor(task, `invalid status ${JSON.stringify(task.status)}`))
    if (!SIZES.has(task.size)) planErrors.push(errorFor(task, `invalid size ${JSON.stringify(task.size)}`))
    if (!PRIORITIES.has(task.priority)) planErrors.push(errorFor(task, `invalid priority ${JSON.stringify(task.priority)}`))
    for (const field of ARRAY_FIELDS) {
      if (!Array.isArray(task[field]) || task[field].some((value) => typeof value !== "string")) {
        planErrors.push(errorFor(task, `${field} must be an array of strings`))
      }
    }
    if (ACTIVE_STATUSES.has(task.status) && (typeof task.owner !== "string" || task.owner.length === 0)) {
      planErrors.push(errorFor(task, `${task.status} tasks must have an owner`))
    }
    if (task.status === "claimed" && !(typeof task.claimed_at === "string" || task.claimed_at instanceof Date)) {
      planErrors.push(errorFor(task, "claimed tasks must have claimed_at"))
    }
    if (task.status === "needs-human" && (typeof task.human_gate !== "string" || task.human_gate.length === 0)) {
      planErrors.push(errorFor(task, "needs-human tasks must have a human_gate"))
    }
    checkCcr(task, (message) => planErrors.push(errorFor(task, message)))
  }

  // ── `.tasks` tasks: V1 schema · V2 unique ids and CCRs ──
  for (const task of ownTasks) {
    const at = (message) => tasksErrors.push(`${task.file}: ${message}`)
    for (const field of TASKS_REQUIRED_FIELDS) if (!Object.hasOwn(task, field)) at(`missing required field ${field}`)
    const idMatch = typeof task.id === "string" ? TASKS_ID.exec(task.id) : null
    if (idMatch === null) at(`invalid id ${JSON.stringify(task.id)}`)
    else {
      if (!task.filename.startsWith(`${task.id}-`)) at(`id ${task.id} does not match the filename prefix`)
      if (task.phase !== idMatch[1]) at(`phase ${JSON.stringify(task.phase)} must equal the id's epic ${idMatch[1]}`)
      if (!task.file.startsWith(`.tasks/epics/${idMatch[1]}/tasks/`)) at(`task ${task.id} is filed outside .tasks/epics/${idMatch[1]}/tasks/`)
      if (own.has(task.id) || planById.has(task.id)) at(`duplicate id ${task.id}`)
      else own.set(task.id, task)
    }
    if (typeof task.title !== "string" || task.title.length === 0) at("title must be a non-empty string")
    if (!LANES.has(task.lane)) at(`invalid lane ${JSON.stringify(task.lane)}`)
    if (!STATUS_ORDER.includes(task.status)) at(`invalid status ${JSON.stringify(task.status)}`)
    if (!Object.hasOwn(SIZE_WEIGHT, task.size)) at(`invalid size ${JSON.stringify(task.size)}`)
    if (!PRIORITIES.has(task.priority)) at(`invalid priority ${JSON.stringify(task.priority)}`)
    for (const field of TASKS_ARRAY_FIELDS) {
      if (!Array.isArray(task[field]) || task[field].some((value) => typeof value !== "string")) at(`${field} must be an array of strings`)
    }
    if (ACTIVE_STATUSES.has(task.status) && (typeof task.owner !== "string" || task.owner.length === 0)) at(`${task.status} tasks must have an owner`)
    if (task.status === "claimed" && !(typeof task.claimed_at === "string" || task.claimed_at instanceof Date)) at("claimed tasks must have claimed_at")
    if (task.status === "needs-human" && !task.human_gate) at("needs-human tasks must have a human_gate")
    if (Array.isArray(task.decision) && task.decision.length === 0) at("decision must cite at least one D-NN")
    const isExit = typeof task.id === "string" && task.id.endsWith("-EXIT")
    if (Array.isArray(task.findings) && task.findings.length === 0 && !isExit) at("findings must name at least one finding (only EXIT tasks may be empty)")
    checkCcr(task, at)
  }

  const union = new Map([...planById, ...own])
  const lookup = (id) => union.get(id)

  // ── V3 dependencies resolve across roots, done never depends on non-done, one cycle check over the union ──
  for (const task of planTasks) {
    if (!Array.isArray(task.depends_on)) continue
    for (const dependency of task.depends_on) {
      const dependencyTask = lookup(dependency)
      if (dependencyTask === undefined) planErrors.push(errorFor(task, `missing dependency ${dependency}`))
      else if (task.status === "done" && dependencyTask.status !== "done") {
        planErrors.push(errorFor(task, `done task depends on ${dependency} (${dependencyTask.status})`))
      }
    }
  }
  for (const task of own.values()) {
    for (const dependency of task.depends_on ?? []) {
      const target = lookup(dependency)
      if (target === undefined) tasksErrors.push(`${task.file}: missing dependency ${dependency}`)
      else if (task.status === "done" && target.status !== "done") tasksErrors.push(`${task.file}: done task depends on ${dependency} (${target.status})`)
      if (dependency === task.id) tasksErrors.push(`${task.file}: depends on itself`)
    }
  }
  const planCycle = findCycle(planById)
  if (planCycle !== undefined) planErrors.push(`dependency cycle: ${planCycle.join(" -> ")}`)
  else {
    const cycle = findCycle(union, true)
    if (cycle !== undefined) tasksErrors.push(`dependency cycle: ${cycle.join(" -> ")}`)
  }

  const closureMemo = new Map()
  const closure = (id, trail = new Set()) => {
    if (closureMemo.has(id)) return closureMemo.get(id)
    if (trail.has(id)) return new Set()
    trail.add(id)
    const out = new Set()
    for (const dependency of lookup(id)?.depends_on ?? []) {
      if (!union.has(dependency)) continue
      out.add(dependency)
      for (const inner of closure(dependency, trail)) out.add(inner)
    }
    trail.delete(id)
    closureMemo.set(id, out)
    return out
  }
  const ordered = (a, b) => closure(a).has(b) || closure(b).has(a)

  // ── V4 decisions resolve and are decided ──
  for (const task of own.values()) {
    for (const id of task.decision ?? []) {
      const decision = decisions.get(id)
      if (decision === undefined) tasksErrors.push(`${task.file}: decision ${id} has no record in .tasks/decisions/`)
      else if (decision.status === "superseded" && task.status !== "done") tasksErrors.push(`${task.file}: decision ${id} is superseded`)
      else if (decision.status !== "decided" && decision.status !== "superseded") tasksErrors.push(`${task.file}: decision ${id} is ${JSON.stringify(decision.status)}, not decided`)
    }
  }
  for (const decision of decisions.values()) {
    if (decision.status !== "decided" && decision.status !== "superseded") tasksErrors.push(`${decision.file}: status must be decided or superseded`)
  }

  // ── V5 findings exist; every finding is covered; T-TRK-EXIT closes over every finding-closing task ──
  const closers = new Map([...findings.keys()].map((id) => [id, []]))
  for (const task of own.values()) {
    for (const finding of task.findings ?? []) {
      if (!closers.has(finding)) tasksErrors.push(`${task.file}: unknown finding ${finding} (not in .tasks/FINDINGS.md)`)
      else if (task.status !== "dropped") closers.get(finding).push(task.id)
    }
  }
  for (const [finding, closing] of closers) if (closing.length === 0) tasksErrors.push(`.tasks/FINDINGS.md: finding ${finding} is not closed by any task`)
  const finalExit = own.get("T-TRK-EXIT")
  if (own.size > 0 && finalExit === undefined) tasksErrors.push("T-TRK-EXIT is missing (it closes the programme)")
  if (finalExit !== undefined) {
    const reach = closure("T-TRK-EXIT")
    const missing = [...new Set([...closers.values()].flat())].filter((id) => id !== "T-TRK-EXIT" && !reach.has(id)).sort(compareTaskIds)
    if (missing.length > 0) tasksErrors.push(`${finalExit.file}: T-TRK-EXIT does not (transitively) depend on ${missing.join(", ")}`)
  }
  for (const epic of epics.keys()) {
    const exit = own.get(`T-${epic}-EXIT`)
    if (epic === "TRK") continue
    if (exit === undefined) {
      if ([...own.values()].some((task) => task.phase === epic)) tasksErrors.push(`.tasks/epics/${epic}: missing T-${epic}-EXIT`)
      continue
    }
    const reach = closure(exit.id)
    const missing = [...own.values()].filter((task) => task.phase === epic && task.id !== exit.id && task.status !== "dropped" && !reach.has(task.id))
    if (missing.length > 0) tasksErrors.push(`${exit.file}: epic exit does not depend on ${missing.map((task) => task.id).sort(compareTaskIds).join(", ")}`)
  }

  // ── V6 fulfils · V7 relates ──
  for (const task of own.values()) {
    for (const target of task.fulfils ?? []) {
      const planTask = planById.get(target)
      if (planTask === undefined) {
        tasksErrors.push(`${task.file}: fulfils ${target}, which is not a .plan task`)
        continue
      }
      if (planTask.status === "dropped") tasksErrors.push(`${task.file}: fulfils ${target}, which is dropped`)
      if (ACTIVE_STATUSES.has(task.status) && planTask.status !== "done" && !(ACTIVE_STATUSES.has(planTask.status) && planTask.owner === task.owner)) {
        tasksErrors.push(`${task.file}: active but fulfils ${target} (${planTask.status}, owner ${planTask.owner ?? "—"}); claim both in one commit (D-01 §3)`)
      }
      if (task.status === "done" && planTask.status !== "done") tasksErrors.push(`${task.file}: done but fulfils ${target} (${planTask.status})`)
      if (!ACTIVE_STATUSES.has(task.status) && task.status !== "done" && ACTIVE_STATUSES.has(planTask.status)) {
        tasksWarnings.push(`${task.id} fulfils ${target}, which ${planTask.owner ?? "someone"} holds (${planTask.status}); convert the edge to depends_on (D-01 §3)`)
      }
      for (const prerequisite of planTask.depends_on ?? []) {
        const pre = planById.get(prerequisite)
        if (pre !== undefined && pre.status !== "done" && !closure(task.id).has(prerequisite)) {
          tasksErrors.push(`${task.file}: fulfils ${target}, whose prerequisite ${prerequisite} (${pre.status}) is not in this task's dependency closure`)
        }
      }
    }
    for (const related of task.relates ?? []) if (!union.has(related)) tasksErrors.push(`${task.file}: relates to unknown task ${related}`)
  }

  // ── V8 static serialization of shared files among non-done `.tasks` tasks ──
  const open = [...own.values()].filter((task) => task.status !== "done" && task.status !== "dropped").sort(byId)
  for (let i = 0; i < open.length; i += 1) {
    for (let j = i + 1; j < open.length; j += 1) {
      const overlaps = touchOverlaps(open[i], open[j])
      if (overlaps.length > 0 && !ordered(open[i].id, open[j].id)) {
        tasksErrors.push(`unordered overlap: ${open[i].id} and ${open[j].id} both touch ${overlaps.join(", ")}; add a depends_on edge (D-01 V8)`)
      }
    }
  }

  // ── V9 active overlap (warning) · V10 in-flight `.plan` claims must be waited for ──
  const activePlan = planTasks.filter((task) => ACTIVE_STATUSES.has(task.status))
  const activeOwn = open.filter((task) => ACTIVE_STATUSES.has(task.status))
  for (const task of activeOwn) {
    for (const other of [...activePlan, ...activeOwn.filter((candidate) => compareTaskIds(candidate.id, task.id) > 0)]) {
      const overlaps = touchOverlaps(task, other)
      if (overlaps.length > 0) tasksWarnings.push(`active overlap: ${task.id} and ${other.id}: ${overlaps.join(", ")}`)
    }
  }
  for (const task of open) {
    if (ACTIVE_STATUSES.has(task.status)) continue
    for (const inFlight of activePlan) {
      const overlaps = touchOverlaps(task, inFlight)
      // A .plan task claimed through `fulfils` is delivered by its (active) .tasks fulfiller: waiting for the fulfiller waits for it.
      const waitsForFulfiller = activeOwn.some((fulfiller) => (fulfiller.fulfils ?? []).includes(inFlight.id) && closure(task.id).has(fulfiller.id))
      if (overlaps.length > 0 && !(task.depends_on ?? []).includes(inFlight.id) && !waitsForFulfiller) {
        tasksErrors.push(`${task.file}: touches ${overlaps.join(", ")} of in-flight ${inFlight.id} (${inFlight.owner}); add it to depends_on (D-01 V10)`)
      }
    }
  }

  for (const task of own.values()) {
    if (task.human_gate && !resolvedGates.has(task.human_gate) && task.status === "todo") {
      tasksWarnings.push(`${task.id} waits on human gate ${task.human_gate}`)
    }
  }

  // ── `.plan` pairs: active touch overlap (warning), as always ──
  const activePlanTouching = planTasks.filter((task) => ACTIVE_STATUSES.has(task.status) && Array.isArray(task.touches))
  for (let leftIndex = 0; leftIndex < activePlanTouching.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < activePlanTouching.length; rightIndex += 1) {
      const left = activePlanTouching[leftIndex]
      const right = activePlanTouching[rightIndex]
      const overlaps = []
      for (const leftPath of left.touches) {
        for (const rightPath of right.touches) {
          if (pathsOverlap(leftPath, rightPath)) overlaps.push(`${leftPath} <> ${rightPath}`)
        }
      }
      if (overlaps.length > 0) planWarnings.push(`active touch overlap: ${left.id} and ${right.id}: ${overlaps.join(", ")}`)
    }
  }

  return {
    errors: [...planErrors, ...tasksErrors],
    warnings: [...planWarnings, ...tasksWarnings],
    tasksById: union,
    planErrors,
    tasksErrors,
    planWarnings,
    tasksWarnings,
    own,
    union,
    planById,
    closure,
  }
}

// ───────────────────────────── derived views of the `.tasks` root ─────────────────────────────

function waves(own) {
  const memo = new Map()
  const wave = (id, trail = new Set()) => {
    if (memo.has(id)) return memo.get(id)
    if (trail.has(id)) return 0
    trail.add(id)
    const deps = (own.get(id)?.depends_on ?? []).filter((dependency) => own.has(dependency))
    const value = deps.length === 0 ? 0 : 1 + Math.max(...deps.map((dependency) => wave(dependency, trail)))
    trail.delete(id)
    memo.set(id, value)
    return value
  }
  for (const id of own.keys()) wave(id)
  return memo
}

/** Longest remaining path by size weight over the open `.tasks` subgraph. */
function criticalPath(own) {
  const open = new Map([...own].filter(([, task]) => task.status !== "done" && task.status !== "dropped"))
  const memo = new Map()
  const best = (id, trail = new Set()) => {
    if (memo.has(id)) return memo.get(id)
    if (trail.has(id)) return { total: 0, path: [] }
    trail.add(id)
    let tail = { total: 0, path: [] }
    for (const dependency of [...(open.get(id)?.depends_on ?? [])].sort(compareTaskIds)) {
      if (!open.has(dependency)) continue
      const candidate = best(dependency, trail)
      if (candidate.total > tail.total) tail = candidate
    }
    trail.delete(id)
    const result = { total: tail.total + weight(open.get(id)), path: [...tail.path, id] }
    memo.set(id, result)
    return result
  }
  let top = { total: 0, path: [] }
  for (const id of [...open.keys()].sort(compareTaskIds)) {
    const candidate = best(id)
    if (candidate.total > top.total) top = candidate
  }
  return top
}

function eligible(plan, result) {
  const { own, union } = result
  const activeAll = [...union.values()].filter((task) => ACTIVE_STATUSES.has(task.status))
  const out = []
  for (const task of [...own.values()].sort(byId)) {
    if (task.status !== "todo") continue
    if ((task.depends_on ?? []).some((dependency) => union.get(dependency)?.status !== "done")) continue
    if (task.human_gate && !plan.resolvedGates.has(task.human_gate)) continue
    if (activeAll.some((other) => touchOverlaps(task, other).length > 0)) continue
    if ((task.fulfils ?? []).some((target) => !["todo", "done"].includes(union.get(target)?.status))) continue
    if ((task.decision ?? []).some((id) => plan.decisions.get(id)?.status !== "decided")) continue
    out.push(task)
  }
  return out.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "critical-path" ? -1 : 1) || byId(a, b))
}

function percentDone(tasks) {
  const live = tasks.filter((task) => task.status !== "dropped")
  const total = live.reduce((sum, task) => sum + weight(task), 0)
  const done = live.filter((task) => task.status === "done").reduce((sum, task) => sum + weight(task), 0)
  return total === 0 ? "—" : `${Math.round((100 * done) / total)} %`
}

function compareFindings(a, b) {
  const key = (id) => {
    const match = /^([A-Z])(\d+)(?:\.(\d+)([a-z]?))?$/.exec(id)
    const order = { T: 0, B: 1, C: 2 }[match?.[1]] ?? 3
    return [order, Number(match?.[2] ?? 0), Number(match?.[3] ?? 0), match?.[4] ?? ""]
  }
  const [a1, a2, a3, a4] = key(a)
  const [b1, b2, b3, b4] = key(b)
  return a1 - b1 || a2 - b2 || a3 - b3 || a4.localeCompare(b4)
}

/** `.tasks/TRACKER.md`: D-01 §2 sections 1–9 and §10 "Regenerated artifacts" (D-11). Links are relative to `.tasks/`. */
export function renderTasksTracker(plan, result = validatePlan(plan)) {
  const { own, union, planById } = result
  const tasks = [...own.values()].sort(byId)
  const waveOf = waves(own)
  const critical = criticalPath(own)
  const onCritical = new Set(critical.path)
  const lines = [
    "# .tasks tracker",
    "",
    "> **Generated view** of `.tasks/epics/*/tasks/*.md` front matter (the source of truth, PROTOCOL §2). Regenerate with `node scripts/check-plan.mjs --write` (it writes both trackers); `node scripts/check-plan.mjs --check-trackers` exits 1 on any error or a stale file. Rules: D-01 §2 (V1–V10) and D-11 (regenerated artifacts, §10).",
    "",
    "## 1. Totals",
    "",
    `| Epic | ${STATUS_ORDER.map((status) => `\`${status}\``).join(" | ")} | total | done (size-weighted) |`,
    `|---|${STATUS_ORDER.map(() => "---").join("|")}|---|---|`,
  ]
  const row = (label, group) => {
    const counts = STATUS_ORDER.map((status) => group.filter((task) => task.status === status).length)
    return `| ${label} | ${counts.join(" | ")} | ${group.length} | ${percentDone(group)} |`
  }
  for (const epic of EPIC_ORDER) {
    const group = tasks.filter((task) => task.phase === epic)
    if (group.length === 0 && !plan.epics.has(epic)) continue
    lines.push(row(`[${epic}](epics/${epic}/README.md)`, group))
  }
  lines.push(row("**all**", tasks))
  const sizes = ["S", "M", "L"].map((size) => `${size} = ${tasks.filter((task) => task.size === size).length}`).join(", ")
  const remaining = tasks.filter((task) => !["done", "dropped"].includes(task.status)).reduce((sum, task) => sum + weight(task), 0)
  lines.push("", `Sizes: ${sizes} · remaining effort ≈ ${remaining} agent-days (S = ½, M = 1½, L = 4).`)

  lines.push("", "## 2. Eligible now", "", "> `todo`, every dependency `done` (either root), human gate null or resolved, no touch overlap with any active task (either root), every `fulfils` target `todo`/`done`, every decision decided. Soundness-bearing (`critical-path`) first.", "")
  const ready = eligible(plan, result)
  if (ready.length === 0) lines.push("_None._")
  else {
    lines.push("| ID | Task | Pri | Size | Lane | Fulfils |", "|---|---|---|---|---|---|")
    for (const task of ready) lines.push(`| [${task.id}](${task.file.replace(/^\.tasks\//, "")}) | ${cell(task.title)} | ${task.priority === "critical-path" ? "soundness" : ""} | ${task.size} | ${task.lane} | ${list(task.fulfils)} |`)
  }

  lines.push("", "## 3. External waits", "", "> `.plan` tasks that `.tasks` work depends on and that are not done.", "")
  const waits = new Map()
  for (const task of tasks) {
    for (const dependency of task.depends_on ?? []) {
      const planTask = planById.get(dependency)
      if (planTask === undefined || planTask.status === "done") continue
      if (!waits.has(dependency)) waits.set(dependency, [])
      waits.get(dependency).push(task.id)
    }
  }
  if (waits.size === 0) lines.push("_None._")
  else {
    lines.push("| .plan task | Status | Owner | Waiting |", "|---|---|---|---|")
    for (const [id, waiting] of [...waits].sort(([a], [b]) => a.localeCompare(b))) {
      const planTask = planById.get(id)
      lines.push(`| ${id} | \`${planTask.status}\` | ${planTask.owner ?? "—"} | ${waiting.sort(compareTaskIds).join(", ")} |`)
    }
  }

  lines.push("", "## 4. Fulfils ledger", "", "> A `.tasks` task that delivers a `.plan` task's acceptance; both are claimed and merged together (D-01 §3).", "")
  const ledger = tasks.flatMap((task) => (task.fulfils ?? []).map((target) => [target, task]))
  if (ledger.length === 0) lines.push("_None._")
  else {
    lines.push("| .plan task | .plan status | Fulfilled by | .tasks status |", "|---|---|---|---|")
    for (const [target, task] of ledger.sort(([a], [b]) => a.localeCompare(b))) lines.push(`| ${target} | \`${planById.get(target)?.status ?? "missing"}\` | ${task.id} | \`${task.status}\` |`)
  }

  lines.push("", "## 5. Findings coverage", "", "> A finding is closed when every task that closes it is done.", "", "| Finding | Summary | Closed by | State |", "|---|---|---|---|")
  for (const [finding, summary] of [...plan.findings].sort(([a], [b]) => compareFindings(a, b))) {
    const closing = tasks.filter((task) => (task.findings ?? []).includes(finding) && task.status !== "dropped")
    const state = closing.length === 0 ? "**uncovered**" : closing.every((task) => task.status === "done") ? "closed" : "open"
    const short = summary.length > 90 ? `${summary.slice(0, 89)}…` : summary
    lines.push(`| ${finding} | ${cell(short)} | ${closing.map((task) => `${task.id} (\`${task.status}\`)`).join(", ") || "—"} | ${state} |`)
  }

  lines.push("", "## 6. Waves", "", "> wave(t) = 0 without `.tasks` dependencies, else 1 + the highest wave among them. `.plan` dependencies appear under External waits.", "")
  const maxWave = Math.max(0, ...waveOf.values())
  for (let wave = 0; wave <= maxWave; wave += 1) {
    const members = tasks.filter((task) => waveOf.get(task.id) === wave)
    if (members.length > 0) lines.push(`- **W${wave}** — ${members.map((task) => `${task.id}${task.status === "done" ? " ✓" : ""}`).join(", ")}`)
  }

  lines.push("", "## 7. Critical path", "", `> Longest open chain by size weight: **${critical.total} agent-days** (★ in the tables).`, "", critical.path.length === 0 ? "_None open._" : critical.path.join(" → "))

  lines.push("", "## 8. Epics")
  for (const epic of EPIC_ORDER) {
    const group = tasks.filter((task) => task.phase === epic)
    const meta = plan.epics.get(epic)
    if (meta === undefined && group.length === 0) continue
    lines.push("", `### ${meta ? `[${epic} — ${meta.title}](epics/${epic}/README.md)` : epic}`, "", "| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |", "|---|---|---|---|---|---|---|---|---|---|---|")
    for (const task of group) {
      const id = `[${task.id}](${task.file.replace(/^\.tasks\//, "")})${onCritical.has(task.id) ? " ★" : ""}`
      lines.push(`| ${id} | ${cell(task.title)} | \`${task.status}\` | ${task.owner ?? "—"} | ${task.size} | ${task.priority === "critical-path" ? "soundness" : ""} | W${waveOf.get(task.id)} | ${list(task.depends_on ?? [])} | ${list(task.decision ?? [])} | ${list(task.findings ?? [])} | ${list(task.fulfils ?? [])} |`)
    }
  }

  lines.push("", "## 9. Warnings", "")
  if (result.tasksWarnings.length === 0) lines.push("_None._")
  else for (const warning of result.tasksWarnings) lines.push(`- ${cell(warning)}`)

  lines.push(
    "",
    "## 10. Regenerated artifacts",
    "",
    "> D-11: exempt from the ordering rules; written only by their generator. After rebasing, the reviewer re-runs the generators of every artifact the task lists, in this order, and checks the digest's claims part against the rebased `main` (D-11 R3/R4).",
    "",
    "| Artifact | Generator | Gate | Open tasks listing it |",
    "|---|---|---|---|",
  )
  for (const entry of REGENERATED) {
    const re = globRegex(entry.glob)
    const listing = tasks.filter((task) => !["done", "dropped"].includes(task.status) && (task.touches ?? []).some((file) => file === entry.glob || re.test(file)))
    lines.push(`| \`${entry.glob}\` | \`${cell(entry.generator)}\` | ${entry.gate} | ${list(listing.map((task) => task.id))} |`)
  }
  return `${lines.join("\n")}\n`
}

// ───────────────────────────── `.plan` tracker ─────────────────────────────

function trackerCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ")
}

/** `.plan/TRACKER.md`. Only `.plan` tasks are rows. A section "Active in .tasks" is added when a `.tasks` task is
 * claimed, in progress or in review (so `.plan` agents see `.tasks` claims touching their files). */
export function renderTracker(plan) {
  const tasks = plan.tasks.filter((task) => task.root !== "tasks").sort(compareTasks)
  const statusCounts = new Map(STATUS_ORDER.map((status) => [status, 0]))
  const sizeCounts = new Map(["S", "M", "L"].map((size) => [size, 0]))
  for (const task of tasks) {
    statusCounts.set(task.status, (statusCounts.get(task.status) ?? 0) + 1)
    sizeCounts.set(task.size, (sizeCounts.get(task.size) ?? 0) + 1)
  }

  const lines = [
    "# Tracker",
    "",
    "> **Generated view.** The source of truth is each task's front matter (PROTOCOL §2). Regenerate with `node scripts/check-plan.mjs --write` once T-M0-12 lands; until then, update rows by hand in the same commit as the front-matter change.",
    "",
    "## Summary",
    "",
    "| Status | Count |",
    "|---|---|",
    ...STATUS_ORDER.map((status) => `| \`${status}\` | ${statusCounts.get(status)} |`),
    `| **total** | **${tasks.length}** |`,
    "",
    `Sizes: S = ${sizeCounts.get("S")}, M = ${sizeCounts.get("M")}, L = ${sizeCounts.get("L")} (S ≤ ½ day · M 1–2 days · L 3–5 days of focused agent work).`,
  ]

  for (const phaseId of PHASE_ORDER) {
    const phase = plan.phases.get(phaseId)
    if (phase === undefined) continue
    lines.push(
      "",
      `## ${phase.heading}`,
      "",
      "| ID | Task | Lane | Size | Pri | Depends on | Gate | Status | Owner |",
      "|---|---|---|---|---|---|---|---|---|",
    )
    for (const task of tasks.filter((candidate) => candidate.phase === phaseId)) {
      const link = task.file.replace(/^\.plan\//, "")
      const dependencies = task.depends_on.length === 0 ? "—" : task.depends_on.join(", ")
      const priority = task.priority === "critical-path" ? "★" : ""
      const gate = task.human_gate ?? ""
      const owner = task.owner ?? "—"
      lines.push(
        `| [${task.id}](${link}) | ${trackerCell(task.title)} | ${task.lane} | ${task.size} | ${priority} | ${dependencies} | ${gate} | \`${task.status}\` | ${owner} |`,
      )
    }
  }
  const activeOwn = plan.tasks.filter((task) => task.root === "tasks" && ACTIVE_STATUSES.has(task.status)).sort(byId)
  if (activeOwn.length > 0) {
    lines.push(
      "",
      "## Active in .tasks",
      "",
      "> `.tasks` tasks (federated root, D-01) that are claimed, in progress or in review. Check their `touches` before claiming; the full view is [`.tasks/TRACKER.md`](../.tasks/TRACKER.md).",
      "",
      "| ID | Task | Status | Owner | Touches |",
      "|---|---|---|---|---|",
    )
    for (const task of activeOwn) {
      const touches = Array.isArray(task.touches) && task.touches.length > 0 ? task.touches.map((file) => `\`${file}\``).join(", ") : "—"
      lines.push(`| [${task.id}](../${task.file}) | ${trackerCell(task.title)} | \`${task.status}\` | ${task.owner ?? "—"} | ${trackerCell(touches)} |`)
    }
  }
  return `${lines.join("\n")}\n`
}


/** The two files whose `sh` fences the snippet lint covers (T-TRK-30); one missing under a fixture root is skipped. */
export const SNIPPET_FILES = [".plan/PROTOCOL.md", ".tasks/README.md"]

/** Loads, validates and (with `write`) regenerates both trackers. A stale tracker is reported in `stale`
 * (relative paths) and never in `errors`: the caller decides (see `main`). Snippet-lint errors (T-TRK-30) are reported
 * in `snippetErrors`, not in `errors`: `errors` feed `.tasks/tracker.mjs` and gate the render, and a doc edit must
 * never stop a claim from writing the trackers. */
export function checkPlan({ root = process.cwd(), write = false } = {}) {
  const plan = loadPlan(root)
  const validation = validatePlan(plan)
  const stale = []
  if (validation.errors.length === 0) {
    const outputs = [[".plan/TRACKER.md", () => renderTracker(plan)]]
    if (plan.hasTasksRoot) outputs.push([".tasks/TRACKER.md", () => renderTasksTracker(plan, validation)])
    for (const [file, render] of outputs) {
      const absolute = path.join(root, file)
      const rendered = render()
      if (write) writeFileSync(absolute, rendered)
      else if (!existsSync(absolute) || readFileSync(absolute, "utf8") !== rendered) stale.push(file)
    }
  }
  const snippetErrors = []
  for (const file of SNIPPET_FILES) {
    const absolute = path.join(root, file)
    if (existsSync(absolute)) snippetErrors.push(...lintSnippets(readFileSync(absolute, "utf8"), file))
  }
  return { ...plan, ...validation, stale, snippetErrors }
}

export function main(argv = process.argv.slice(2), root = process.cwd()) {
  const unknown = argv.filter((argument) => argument !== "--write" && argument !== "--check-trackers")
  if (unknown.length > 0) {
    console.error(`check-plan: unknown argument(s): ${unknown.join(" ")}`)
    return 1
  }
  const strictTrackers = argv.includes("--check-trackers")
  const result = checkPlan({ root, write: argv.includes("--write") })
  const staleMessages = result.stale.map((file) => `${file} is stale; run \`node scripts/check-plan.mjs --write\``)
  const warnings = [...result.warnings, ...(strictTrackers ? [] : staleMessages)]
  const errors = [...result.errors, ...(strictTrackers ? staleMessages : []), ...result.snippetErrors]
  for (const warning of warnings) console.warn(`check-plan: warning: ${warning}`)
  for (const error of errors) console.error(`check-plan: error: ${error}`)
  if (errors.length > 0) return 1
  console.log(`check-plan: ${result.tasks.length} tasks valid${warnings.length > 0 ? ` (${warnings.length} warning(s))` : ""}`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
