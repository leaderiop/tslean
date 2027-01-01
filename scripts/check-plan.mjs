import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import yaml from "js-yaml"
import { lintSnippets } from "./lib/plan-lint-snippets.mjs"
import { typedFigures } from "./lib/qadi-figure.mjs"
import { OLD, RECORDS, registerText } from "./lib/spec-changes.mjs"

export const PHASE_ORDER = ["M0", "P0", "P1", "P2", "P3", "P4", "PS", "P5", "P6", "P7", "P8", "P9", "P10", "P11", "P12", "P13", "P14", "P15"]
export const STATUS_ORDER = ["todo", "claimed", "in-progress", "blocked", "needs-human", "review", "done", "dropped"]
/** The programmes of the `.tasks` root (PROTOCOL §15, T-P6-121): each has its own finding register, the grammar of its
 * finding ids, its epics and the exit task that closes it. A programme none of whose epic directories exists is dormant:
 * its register and exit are not required. */
export const PROGRAMMES = [
  {
    id: "R1",
    register: ".tasks/FINDINGS.md",
    findingId: /^(?:B\d+|T\d+|C\d{2}\.\d+[a-z]?)$/,
    exit: "T-TRK-EXIT",
    epics: ["TRK", "BUG", "FLOW", "REF", "BLT", "VAL", "NAME", "RUN", "PIPE", "CLAIM", "CHK", "OUT", "SRC"],
  },
  {
    id: "R2",
    register: ".tasks/FINDINGS-R2.md",
    findingId: /^R\d{2}\.\d+[a-z]?$/,
    exit: "T-ARC-EXIT",
    epics: ["ARC", "PAN", "VERD", "FORM", "ORCL", "CARR"],
  },
]
/** The `.tasks` epics in display order (also the alternation of the `.tasks` task-id regex, D-01 V1). */
export const EPIC_ORDER = PROGRAMMES.flatMap((programme) => programme.epics)
const programmeOfEpic = (epic) => PROGRAMMES.find((programme) => programme.epics.includes(epic))

/** PROTOCOL §8 append-only files (merged by rebasing, exempt from V8/V9/V10 and the eligibility overlap test).
 * `tests/check-plan.test.ts` asserts that PROTOCOL §8 names every entry; keep the two in sync. */
export const APPEND_ONLY = [
  "spec/README.md", "spec/changes/**", "spec/*/index.yaml", "spec/components/008-tsl-diagnostics.md", "spec/traceability.md",
  "fixtures/README.md", "fixtures/provenance/**", "lean/TsLean.lean", "lean/TsLean/Tests.lean", "lean/TsLean/Examples.lean",
  "proof/TsLeanProofs.lean", "lakefile.toml", "THIRD_PARTY_NOTICES.md", ".plan/GLOSSARY.md",
  // PROTOCOL §8 "new DoD merge-gate rows" (every new check step adds one).
  "spec/process/definitions-of-done.md",
  // D-10 §10: the export block of @ts-lean/tsir, like the Lean import blocks.
  "packages/tsir/src/index.ts",
  // D-03 / T-BLT-09: the import block of the ES built-in catalogue's area files (`builtins/es/<area>.ts`).
  "packages/tsir/src/builtins/es/index.ts",
  // The rows a fix closes: each task removes its own key only (T-P6-309).
  "packages/translate/test/fixtures/unsound-programs/expected-failures.json",
  // Recorded TSIR, one file per program named by its content, and the list of tests still to move, which only shrinks (D-33).
  "packages/translate/test/recorded/**", "tests/translate-front-free.json",
]

/** D-11: deterministic outputs of in-repo generators whose staleness a `pnpm check` gate catches. Listed in
 * `touches` for visibility, exempt from V8/V9/V10 and the eligibility overlap test like APPEND_ONLY, in both
 * roots; the reviewer regenerates them after rebasing (PROTOCOL §9 R4), in this order. The class is closed:
 * adding a glob needs a superseding decision (D-14 admitted the generality census, gated by check-step 88; D-22 kept
 * the DRT mutation report `.reports/tsl/drt/mutation.json` out: a run can take hours, so it stays exclusive. Check-step 86
 * compares the key of each result (D-35), and the task that changes an input of its own modules repeats those results).
 * PROTOCOL §8 "Regenerated artifacts" names every glob and generator. */
export const REGENERATED = [
  { glob: "fixtures/golden/tsir/**", generator: "node --experimental-strip-types scripts/gen-tsir-goldens.mjs", gate: "check-step 72" },
  { glob: "lean/TsLeanCorpus/**", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  { glob: "lean/TsLeanCorpus.lean", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  {
    glob: "packages/cli/test/golden/corpus.report.digest.json",
    generator: "node --experimental-strip-types packages/cli/src/main.ts verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json",
    gate: "packages/cli/test/verify.test.ts",
  },
  { glob: ".plan/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10 (`--check-trackers` on `main`)" },
  { glob: ".tasks/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10 (`--check-trackers` on `main`)" },
  { glob: ".reports/tsl/census/generality/**", generator: "node scripts/tsl-census.mjs --corpus generality", gate: "check-step 88" },
]

/** PROTOCOL §8.1 shared hubs (D-19), in §8.1 order: source files that many independent features extend. The list is
 * closed (a plan commit changes it, with PROTOCOL §8.1); `tests/check-plan.test.ts` pins it to §8.1. A hub is a third
 * class beside APPEND_ONLY and REGENERATED, not an exempt file: at most HUB_CAP active tasks hold one shared, and a task
 * that lists it in `hub_exclusive` holds it alone (§8.1 rule 1). An overlap beyond the cap blocks like any other.
 * The front-end type mapper's entry file left the list on 2026-12-17 (T-TRK-43): T-P0-80 split it into per-concern
 * modules under `packages/front/src/types/`, and a task lists the module it edits. */
export const HUBS = [
  "packages/tsir/src/builtins/forms.ts",
  "packages/translate/src/facade.ts",
]
/** PROTOCOL §8.1 rule 1 (D-19): at most this many active tasks hold one hub shared. */
export const HUB_CAP = 2

/** PROTOCOL §5.1 (D-19): under these directories `touches` names files; a glob is allowed only for a directory the task
 * creates. V11 reports such a glob (warning on `todo`, error on an active task). */
const GRANULAR_DIRS = [
  { label: "packages/*/src/", re: /^packages\/[^/]+\/src\// },
  { label: "lean/TsLean/", re: /^lean\/TsLean\// },
  { label: "proof/", re: /^proof\// },
  { label: "scripts/", re: /^scripts\// },
]

const TASKS_ID = new RegExp(`^T-(${EPIC_ORDER.join("|")})-(\\d{2}[a-z]?|EXIT)$`)
const DECISION_ID = /^D-\d{2}$/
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

/** Everything under `.tasks/`: epics (README h1), their tasks, decisions, the finding registers and the resolved gates.
 * Errors here belong to the `.tasks` root. Absent `.tasks/`: nothing is loaded and nothing is reported. */
function loadTasksRoot(root) {
  const errors = []
  const epics = new Map()
  const tasks = []
  const decisions = new Map()
  /** Finding id -> `{ summary, programme }` (the programme whose register lists it). */
  const findings = new Map()
  /** Ids of the programmes with at least one epic directory. */
  const activeProgrammes = new Set()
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
  if (!present) return { present, epics, tasks, decisions, findings, activeProgrammes, resolvedGates, errors }

  const epicsDir = path.join(tasksDir, "epics")
  const directories = existsSync(epicsDir)
    ? readdirSync(epicsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
    : []
  for (const directory of directories) {
    const programme = programmeOfEpic(directory)
    if (programme !== undefined) activeProgrammes.add(programme.id)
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

  // A register that exists is read even when its programme is dormant, so its findings cannot go uncovered unseen.
  const registerOf = new Map()
  for (const programme of PROGRAMMES) {
    const { register } = programme
    const file = path.join(root, register)
    if (!existsSync(file)) {
      if (activeProgrammes.has(programme.id)) errors.push(`${register}: missing finding register`)
      continue
    }
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = /^\|\s*\*{0,2}([A-Z]\d+(?:\.\d+[a-z]?)?)\*{0,2}\s*\|\s*([^|]*)\|/.exec(line)
      if (match === null) continue
      const [, id, summary] = match
      if (!PROGRAMMES.some((candidate) => candidate.findingId.test(id))) {
        if (id.startsWith("R")) errors.push(`${register}: malformed finding id ${id} (R<cc>.<n>, optional letter)`)
        continue
      }
      const listedIn = registerOf.get(id)
      if (listedIn === register) errors.push(`${register}: duplicate finding ${id}`)
      else if (listedIn !== undefined) errors.push(`${register}: finding ${id} is already in ${listedIn}`)
      else registerOf.set(id, register)
      if (programme.findingId.test(id)) findings.set(id, { summary: summary.trim(), programme })
      else errors.push(`${register}: finding ${id} is not a programme ${programme.id} id`)
    }
  }
  return { present, epics, tasks, decisions, findings, activeProgrammes, resolvedGates, errors }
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
    const folder = path.join(root, RECORDS)
    const names = existsSync(folder) ? readdirSync(folder).sort().map((name) => RECORDS + name) : []
    const register = registerText((file) => (file === OLD && !names.includes(OLD) ? null : readFileSync(path.join(root, file), "utf8")), names)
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
    activeProgrammes: own.activeProgrammes,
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
  return splitOverlaps(left, right).all
}

/** The overlap of two tasks' `touches` (exempt files skipped), split into the §8.1 hubs both list by name (`hubs`) and
 * everything else (`other`, rendered like `touchOverlaps`). A glob that covers a hub is not a hub overlap: it is judged
 * like any other path, so it blocks. */
function splitOverlaps(left, right) {
  const all = []
  const hubs = []
  const other = []
  for (const a of left.touches ?? []) {
    if (isExempt(a)) continue
    for (const b of right.touches ?? []) {
      if (isExempt(b)) continue
      if (!pathsOverlap(a, b)) continue
      const label = a === b ? a : `${a} <> ${b}`
      all.push(label)
      if (a === b && HUBS.includes(a)) hubs.push(a)
      else other.push(label)
    }
  }
  return { all, hubs, other }
}

const exclusiveHubs = (task) => (Array.isArray(task.hub_exclusive) ? task.hub_exclusive : [])

/** V8/V10 (PROTOCOL §8.1 rule 7): the part of a static pair's overlap that orders the pair. A hub the pair may hold
 * shared, i.e. the pair fits the cap (2 <= HUB_CAP) and neither task holds it exclusively, does not; every other path
 * does. How many tasks hold a hub at once is judged at claim time, by `eligible` (§3 rule 4). */
function orderingOverlaps(left, right, overlap) {
  const beyondCap = overlap.hubs.filter((hub) => HUB_CAP < 2 || exclusiveHubs(left).includes(hub) || exclusiveHubs(right).includes(hub))
  return [...beyondCap, ...overlap.other]
}

/** The fixed directory of a glob: its path up to the last `/` before the first wildcard. */
function fixedDirectory(pattern) {
  const wildcard = pattern.search(/[*?]/)
  const head = wildcard === -1 ? pattern : pattern.slice(0, wildcard)
  const slash = head.lastIndexOf("/")
  return slash === -1 ? "" : head.slice(0, slash)
}

/** The PROTOCOL §5.1 directory class a `touches` glob reaches, or undefined. A glob inside one (`packages/x/src/**`,
 * `packages/<pkg>/src/a*.ts`) reaches it, and so does a `**` glob whose fixed directory is above one (`packages/x/**`). */
function granularClass(pattern) {
  if (!/[*?]/.test(pattern) || isExempt(pattern)) return undefined
  const inside = GRANULAR_DIRS.find((entry) => entry.re.test(pattern))
  if (inside !== undefined) return inside.label
  const dir = fixedDirectory(pattern)
  if (!pattern.slice(dir === "" ? 0 : dir.length + 1).startsWith("**")) return undefined
  const above = (root) => dir === "" || root === dir || root.startsWith(`${dir}/`)
  if (dir === "" || dir === "packages" || /^packages\/[^/]+$/.test(dir)) return "packages/*/src/"
  return GRANULAR_DIRS.find((entry) => entry.label !== "packages/*/src/" && above(entry.label.slice(0, -1)))?.label
}

function tasksKey(id) {
  const match = TASKS_ID.exec(id)
  if (match === null) return [EPIC_ORDER.length, Number.MAX_SAFE_INTEGER, id]
  const epic = EPIC_ORDER.indexOf(match[1])
  if (match[2] === "EXIT") return [epic, Number.MAX_SAFE_INTEGER, ""]
  return [epic, Number.parseInt(match[2], 10), match[2].replace(/^\d+/, "")]
}

/** The epic and programme of a `.tasks` task whose id is valid (V1). */
function programmeOfTask(task) {
  const epic = TASKS_ID.exec(task.id)[1]
  return { epic, programme: programmeOfEpic(epic) }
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
 * (and the warning pair) split them by the root that owns the finding; `renderTasksTracker` lists `tasksWarnings`. */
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
  const activeProgrammes = plan.activeProgrammes ?? new Set()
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

  // `hub_exclusive` (PROTOCOL §2, §8.1; D-19), both roots: optional; an array of §8.1 hubs the task also touches.
  // A `done` or `dropped` task's list is history: a file that has since left the closed hub list (T-TRK-43:
  // T-P0-80 held the front type mapper's entry file exclusively to split it) is not re-checked against today's HUBS.
  const checkHubExclusive = (task, report) => {
    if (task.hub_exclusive === undefined || task.hub_exclusive === null) return
    if (!Array.isArray(task.hub_exclusive) || task.hub_exclusive.some((value) => typeof value !== "string")) {
      report("hub_exclusive must be an array of strings")
      return
    }
    const closed = task.status === "done" || task.status === "dropped"
    for (const hub of task.hub_exclusive) {
      if (!HUBS.includes(hub)) {
        if (!closed) report(`hub_exclusive lists ${JSON.stringify(hub)}, which is not a PROTOCOL §8.1 hub`)
      }
      else if (!(Array.isArray(task.touches) && task.touches.includes(hub))) report(`hub_exclusive lists ${JSON.stringify(hub)}, which is not in its touches`)
    }
  }

  // V11 (PROTOCOL §5.1; D-19), both roots: a glob in a file-granular directory is a warning on a `todo` task and an
  // error on an active one, unless its fixed directory does not exist (a directory the task creates).
  const checkGranularTouches = (task, reportError, reportWarning) => {
    const active = ACTIVE_STATUSES.has(task.status)
    if (!active && task.status !== "todo") return
    if (!Array.isArray(task.touches)) return
    for (const entry of task.touches) {
      if (typeof entry !== "string") continue
      const label = granularClass(entry)
      if (label === undefined) continue
      const dir = fixedDirectory(entry)
      if (plan.root !== undefined && dir !== "" && !existsSync(path.join(plan.root, dir))) continue
      const message = `touches glob ${JSON.stringify(entry)} in a PROTOCOL §5.1 directory (${label}); list its files${active ? "" : " at claim time (touches narrowed)"} (D-19 V11)`
      if (active) reportError(message)
      else reportWarning(message)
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
    checkHubExclusive(task, (message) => planErrors.push(errorFor(task, message)))
    checkGranularTouches(task, (message) => planErrors.push(errorFor(task, message)), (message) => planWarnings.push(errorFor(task, message)))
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
    checkHubExclusive(task, at)
    checkGranularTouches(task, at, (message) => tasksWarnings.push(`${task.file}: ${message}`))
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

  // ── V5, per programme: a task closes findings of its own epic's programme; every finding is covered; the programme's
  // exit closes over every task that closes one of its findings (and is asked nothing about another programme's) ──
  const closers = new Map([...findings.keys()].map((id) => [id, []]))
  for (const task of own.values()) {
    const { epic, programme } = programmeOfTask(task)
    for (const finding of task.findings ?? []) {
      const home = findings.get(finding)?.programme
      if (home === undefined) tasksErrors.push(`${task.file}: unknown finding ${finding} (not in ${programme.register})`)
      else if (home !== programme) tasksErrors.push(`${task.file}: finding ${finding} belongs to programme ${home.id} (${home.register}), but epic ${epic} is in programme ${programme.id}`)
      else if (task.status !== "dropped") closers.get(finding).push(task.id)
    }
  }
  for (const [finding, closing] of closers) if (closing.length === 0) tasksErrors.push(`${findings.get(finding).programme.register}: finding ${finding} is not closed by any task`)
  for (const programme of PROGRAMMES) {
    const finalExit = own.get(programme.exit)
    if (finalExit === undefined) {
      if (activeProgrammes.has(programme.id)) tasksErrors.push(`${programme.exit} is missing (it closes the programme)`)
      continue
    }
    const reach = closure(programme.exit)
    const closing = [...closers].filter(([finding]) => findings.get(finding).programme === programme).flatMap(([, ids]) => ids)
    const missing = [...new Set(closing)].filter((id) => id !== programme.exit && !reach.has(id)).sort(compareTaskIds)
    if (missing.length > 0) tasksErrors.push(`${finalExit.file}: ${programme.exit} does not (transitively) depend on ${missing.join(", ")}`)
  }
  for (const epic of epics.keys()) {
    const exit = own.get(`T-${epic}-EXIT`)
    // a programme's exit is judged by V5 above
    if (programmeOfEpic(epic).exit === `T-${epic}-EXIT`) continue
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
      // PROTOCOL §8.1 rule 7: a hub the pair may hold shared needs no edge.
      const overlaps = orderingOverlaps(open[i], open[j], splitOverlaps(open[i], open[j]))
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
      // PROTOCOL §8.1 rule 7: a hub the pair may hold shared is not a wait.
      const overlaps = orderingOverlaps(task, inFlight, splitOverlaps(task, inFlight))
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

/** The active holders (both roots) of each §8.1 hub: tasks that list it by name, and whether one holds it exclusively. */
function hubHolders(activeAll) {
  return HUBS.map((hub) => {
    const holders = activeAll.filter((task) => (task.touches ?? []).includes(hub)).sort((a, b) => a.id.localeCompare(b.id))
    return { hub, holders, exclusive: holders.filter((task) => exclusiveHubs(task).includes(hub)) }
  })
}

/** PROTOCOL §3 rule 4 (D-19): no overlap with an active task outside the append-only and regenerated files, except a
 * §8.1 hub with fewer than HUB_CAP active holders that neither an active holder nor the candidate holds exclusively. */
function touchesFree(task, activeAll) {
  const hubs = new Map(hubHolders(activeAll).map((entry) => [entry.hub, entry]))
  for (const other of activeAll) {
    if (other === task) continue
    const overlap = splitOverlaps(task, other)
    if (overlap.other.length > 0) return false
    for (const hub of overlap.hubs) {
      const { holders, exclusive } = hubs.get(hub)
      if (holders.length >= HUB_CAP || exclusive.length > 0 || exclusiveHubs(task).includes(hub)) return false
    }
  }
  return true
}

function eligible(plan, result) {
  const { own, union } = result
  const activeAll = [...union.values()].filter((task) => ACTIVE_STATUSES.has(task.status))
  const out = []
  for (const task of [...own.values()].sort(byId)) {
    if (task.status !== "todo") continue
    if ((task.depends_on ?? []).some((dependency) => union.get(dependency)?.status !== "done")) continue
    if (task.human_gate && !plan.resolvedGates.has(task.human_gate)) continue
    if (!touchesFree(task, activeAll)) continue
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
    `| Epic | Programme | ${STATUS_ORDER.map((status) => `\`${status}\``).join(" | ")} | total | done (size-weighted) |`,
    `|---|---|${STATUS_ORDER.map(() => "---").join("|")}|---|---|`,
  ]
  const row = (label, programme, group) => {
    const counts = STATUS_ORDER.map((status) => group.filter((task) => task.status === status).length)
    return `| ${label} | ${programme} | ${counts.join(" | ")} | ${group.length} | ${percentDone(group)} |`
  }
  for (const epic of EPIC_ORDER) {
    const group = tasks.filter((task) => task.phase === epic)
    if (group.length === 0 && !plan.epics.has(epic)) continue
    lines.push(row(`[${epic}](epics/${epic}/README.md)`, programmeOfEpic(epic).id, group))
  }
  lines.push(row("**all**", "—", tasks))
  const sizes = ["S", "M", "L"].map((size) => `${size} = ${tasks.filter((task) => task.size === size).length}`).join(", ")
  const remaining = tasks.filter((task) => !["done", "dropped"].includes(task.status)).reduce((sum, task) => sum + weight(task), 0)
  lines.push("", `Sizes: ${sizes} · remaining effort ≈ ${remaining} agent-days (S = ½, M = 1½, L = 4).`)

  lines.push("", "## 2. Eligible now", "", "> `todo`, every dependency `done` (either root), human gate null or resolved, no touch overlap with any active task (either root) outside the append-only and regenerated files (PROTOCOL §8) and the shared hubs within their cap (§8.1: fewer than " + HUB_CAP + " active holders, none of them and not the candidate listing it in `hub_exclusive`), every `fulfils` target `todo`/`done`, every decision decided. Soundness-bearing (`critical-path`) first.", "")
  const ready = eligible(plan, result)
  if (ready.length === 0) lines.push("_None._")
  else {
    lines.push("| ID | Task | Pri | Size | Lane | Fulfils |", "|---|---|---|---|---|---|")
    for (const task of ready) lines.push(`| [${task.id}](${task.file.replace(/^\.tasks\//, "")}) | ${cell(task.title)} | ${task.priority === "critical-path" ? "soundness" : ""} | ${task.size} | ${task.lane} | ${list(task.fulfils)} |`)
  }
  lines.push("", "Shared hubs (PROTOCOL §8.1), active holders in either root:", "")
  for (const { hub, holders, exclusive } of hubHolders([...union.values()].filter((task) => ACTIVE_STATUSES.has(task.status)))) {
    const count = exclusive.length > 0 ? "exclusive" : `${holders.length}/${HUB_CAP}`
    lines.push(`- \`${hub}\`: ${count}${holders.length > 0 ? ` (${holders.map((task) => task.id).join(", ")})` : ""}`)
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

  lines.push("", "## 5. Findings coverage", "", "> A finding is closed when every task that closes it is done. Each programme has its own register and exit (PROTOCOL §15).")
  for (const programme of PROGRAMMES) {
    const registered = [...plan.findings].filter(([, finding]) => finding.programme === programme).sort(([a], [b]) => compareFindings(a, b))
    if (registered.length === 0) continue
    lines.push("", `### Programme ${programme.id}: \`${programme.register}\`, closed by ${programme.exit}`, "", "| Finding | Summary | Closed by | State |", "|---|---|---|---|")
    for (const [finding, { summary }] of registered) {
      const closing = tasks.filter((task) => (task.findings ?? []).includes(finding) && task.status !== "dropped")
      const state = closing.length === 0 ? "**uncovered**" : closing.every((task) => task.status === "done") ? "closed" : "open"
      const short = summary.length > 90 ? `${summary.slice(0, 89)}…` : summary
      lines.push(`| ${finding} | ${cell(short)} | ${closing.map((task) => `${task.id} (\`${task.status}\`)`).join(", ") || "—"} | ${state} |`)
    }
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

/** The file name of the `.tasks` tracker shim T-TRK-10 deleted. Spelled in two parts here and in the tests, so that
 * neither file is itself a citation V12 would have to exempt. */
const SHIM_NAME = ["tracker", "mjs"].join(".")
export const RETIRED_SHIM = `.tasks/${SHIM_NAME}`

/** V12 (T-TRK-10): the only text that may still name the retired shim, each entry with its reason. The list is closed:
 * decisions and tasks are named by id, never by pattern, so a new decision record that cites the shim is an error.
 * `covers` gets the file, its loaded task (undefined for any other file), whether the line is in that task's
 * `## Handoff log` section, and the line. */
export const SHIM_CITATION_EXEMPT = [
  {
    what: "the `## Handoff log` section of a task file",
    why: "append-only history (PROTOCOL §3, §12): it states what an agent ran, true at the time",
    covers: ({ inHandoffLog }) => inHandoffLog,
  },
  {
    what: "a task file whose status is done or dropped, in either root",
    why: "its acceptance lines record what was verified; rewriting them afterwards falsifies the record",
    covers: ({ task }) => task?.status === "done" || task?.status === "dropped",
  },
  {
    what: "`.tasks/reports/**`",
    why: "dated evidence of finished epics",
    covers: ({ file }) => file.startsWith(".tasks/reports/"),
  },
  {
    what: "decision records D-01, D-10, D-11 and D-12",
    why: "binding records are not edited in place (PROTOCOL §10); a correction is a new D-NN",
    covers: ({ file }) => /^\.tasks\/decisions\/D-(?:01|10|11|12)-[^/]*\.md$/.test(file),
  },
  {
    what: "the task files of T-TRK-01 and T-TRK-10",
    why: "they must name the file they replaced and deleted",
    covers: ({ task }) => task?.id === "T-TRK-01" || task?.id === "T-TRK-10",
  },
  {
    what: "the row of finding T11 in `.tasks/FINDINGS.md`",
    why: "it is the finding that the shim survived",
    covers: ({ file, line }) => file === ".tasks/FINDINGS.md" && /^\|\s*T11\s*\|/.test(line),
  },
  {
    what: "the two generated TRACKER files",
    why: "they repeat task titles and finding summaries, which V12 judges in the files they come from",
    covers: ({ file }) => file === ".plan/TRACKER.md" || file === ".tasks/TRACKER.md",
  },
]

/** The files V12 scans: the tracked ones (`git ls-files`), so another session's scratch file cannot fail the plan. A root
 * that is not itself a checkout (a test fixture, which may lie inside one) is walked instead. */
function scannedFiles(root, git) {
  if (existsSync(path.join(root, ".git"))) return git(["ls-files", "-z"]).split("\0").filter((file) => file.length > 0)
  const skipped = new Set(["node_modules", ".lake", ".tmp"])
  const walk = (dir) =>
    readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      if (skipped.has(entry.name)) return []
      return entry.isDirectory() ? walk(`${dir}${entry.name}/`) : [`${dir}${entry.name}`]
    })
  return walk("").sort()
}

/** V12 (T-TRK-10): one `path:line` error per citation of the retired shim outside SHIM_CITATION_EXEMPT. Inert while the
 * shim exists. A handoff log runs from the exact heading `## Handoff log` to the next `## ` heading.
 * `git` is injectable (`gitRunner(plan.root)` by default). */
export function shimCitationErrors(plan, { git = gitRunner(plan.root) } = {}) {
  if (existsSync(path.join(plan.root, RETIRED_SHIM))) return []
  const taskByFile = new Map(plan.tasks.map((task) => [task.file, task]))
  const errors = []
  for (const file of scannedFiles(plan.root, git)) {
    const absolute = path.join(plan.root, file)
    // a tracked file the working tree has deleted has no text to judge
    if (!statSync(absolute, { throwIfNoEntry: false })?.isFile()) continue
    const text = readFileSync(absolute, "utf8")
    if (!text.includes(SHIM_NAME)) continue
    const task = taskByFile.get(file)
    let inHandoffLog = false
    for (const [index, line] of text.split("\n").entries()) {
      if (task !== undefined && line.startsWith("## ")) inHandoffLog = line.trimEnd() === "## Handoff log"
      if (!line.includes(SHIM_NAME)) continue
      if (SHIM_CITATION_EXEMPT.some((entry) => entry.covers({ file, task, inHandoffLog, line }))) continue
      errors.push(`${file}:${index + 1}: cites the deleted ${RETIRED_SHIM}; use \`node scripts/check-plan.mjs [--write|--check-trackers]\` (V12)`)
    }
  }
  return errors
}

const DEVIATIONS = "fixtures/DEVIATIONS.md"

const OBJECTIVES = ".plan/OBJECTIVES.md"
/** T-P6-584: a number of qadi typed into the objectives is old with the next change. A plan commit passes no gate, so it is said here;
 * tests/qadi-figure-guard.test.ts says it of every live document. */
export function figureErrors(root) {
  if (!existsSync(path.join(root, OBJECTIVES))) return []
  return typedFigures(readFileSync(path.join(root, OBJECTIVES), "utf8")).map(({ line, figure }) =>
    `${OBJECTIVES}:${line}: ${JSON.stringify(figure)} is a typed number of qadi: name .reports/tsl/census/qadi-e2e.json, or write the number into the handoff of the task`)
}

/** T-P6-439: the verify report reads the fixtures that deviate from their origin in one file. A row that stands elsewhere
 * under `fixtures/`, or one in that file that the report would pass over, would leave the assumption out of the report. */
export function deviationErrors(root, { git = gitRunner(root) } = {}) {
  if (!existsSync(path.join(root, "fixtures/README.md"))) return []
  if (!existsSync(path.join(root, DEVIATIONS))) return [`${DEVIATIONS} is missing: the verify report reads the fixtures that deviate from their origin there`]
  const errors = []
  for (const file of scannedFiles(root, git).filter((name) => name.startsWith("fixtures/") && name.endsWith(".md") && existsSync(path.join(root, name)))) {
    for (const [index, line] of readFileSync(path.join(root, file), "utf8").split("\n").entries()) {
      const marked = line.includes("**Deviates from")
      if (file !== DEVIATIONS) {
        if (marked) errors.push(`${file}:${index + 1}: a fixture that deviates has its row in ${DEVIATIONS}, which the verify report reads`)
        continue
      }
      // Markdown shows a line without the first `|` as a row too; the report reads none.
      const row = /^\s*\|/.test(line) ? !/^\| Module \||^\|[-| ]+$/.test(line) : marked && line.includes("|")
      if (!row) continue
      const module = marked ? /^\|\s*`([^`]+\.ts)`\s*\|/.exec(line)?.[1] : undefined
      if (module === undefined) errors.push(`${file}:${index + 1}: the verify report passes over this row: it starts with | and one module (a path ending in .ts in backticks), and it says **Deviates from**`)
      else if (path.posix.normalize(module) !== module || !existsSync(path.join(root, "fixtures", module))) errors.push(`${file}:${index + 1}: there is no fixtures/${module}: the module is named by its path under fixtures/, or no theorem gets the assumption`)
    }
  }
  return errors
}

/** Loads, validates and (with `write`) regenerates both trackers. A stale tracker is reported in `stale`
 * (relative paths) and never in `errors`: the caller decides (see `main`). Snippet-lint errors (T-TRK-30) are reported
 * in `snippetErrors`, retired-shim citations (V12) in `citationErrors` and deviations of fixtures that the report would
 * miss (T-P6-439) in `fixtureErrors`, not in `errors`: `errors` gate the render, and a doc edit must never stop a claim
 * from writing the trackers. `main` exits 1 on each. */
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
  return { ...plan, ...validation, stale, snippetErrors, citationErrors: shimCitationErrors(plan), fixtureErrors: [...deviationErrors(root), ...figureErrors(root)] }
}

/** The git runner `--touches-diff` reads through: `git <args>` in `root`, stdout as a string; throws on a non-zero exit. */
export function gitRunner(root) {
  return (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] })
}

/** The paths a `touches-diff` never counts (PROTOCOL §5, §7): the two TRACKERs. The task's own file is added per task. */
const TOUCHES_DIFF_IGNORED = [".plan/TRACKER.md", ".tasks/TRACKER.md"]
const VITEST_CONFIG = "vitest.config.ts"

/** `source` with the body of `export const SPAWNING_TESTS = [ … ]` removed (up to the first line that is only `]`). */
function withoutSpawningTests(source) {
  return source.replace(/(export const SPAWNING_TESTS\b[^\n]*\[)[\s\S]*?\n\][^\n]*/, "$1]")
}

/** PROTOCOL §8: a `vitest.config.ts` change that only adds or removes `SPAWNING_TESTS` entries counts as inside. The
 * file is compared at the merge base and at HEAD with that array's body removed; a side git cannot show is a change. */
function spawningTestsOnly(git, from) {
  try {
    const base = git(["merge-base", from, "HEAD"]).trim()
    const before = git(["show", `${base}:${VITEST_CONFIG}`])
    const after = git(["show", `HEAD:${VITEST_CONFIG}`])
    return /export const SPAWNING_TESTS\b/.test(after) && withoutSpawningTests(before) === withoutSpawningTests(after)
  } catch {
    return false
  }
}

/** `--touches-diff <id>` (PROTOCOL §7, D-19): every path of `git diff --name-only main...HEAD` must match a `touches`
 * entry of the task file **as it is on `main`** (`git show main:<task-file>`): a branch-side `touches` edit is void
 * (§6 step 3). The TRACKERs, the task's own file and a `SPAWNING_TESTS`-only `vitest.config.ts` change are ignored.
 * `--above <commit>` behind the ids counts the change from that commit: scripts/gate.mjs gives it for a round that stands on that of the other landing place (T-P6-841), and the merge never does.
 * The cases of a slice (PROTOCOL §16) are given together, `ids`: a path has to be inside the touches of one of them.
 * `git` is injectable (`gitRunner(root)` by default). Returns `{ code, outside, changed, message }`: code 0 when every
 * path is inside, 1 when one is not, 2 for an unknown id or a task file `main` does not have. */
export function touchesDiff(ids, { root = process.cwd(), git = gitRunner(root), above = "main" } = {}) {
  const { tasks } = loadPlan(root)
  const touches = []
  const ignored = new Set(TOUCHES_DIFF_IGNORED)
  for (const id of [ids].flat()) {
    const task = tasks.find((candidate) => candidate.id === id)
    if (task === undefined) return { code: 2, outside: [], changed: [], message: `unknown task id ${id}` }
    ignored.add(task.file)
    try {
      const onMain = parseFrontMatter(`main:${task.file}`, git(["show", `main:${task.file}`]))
      if (Array.isArray(onMain.touches)) touches.push(...onMain.touches.filter((entry) => typeof entry === "string"))
    } catch (error) {
      return { code: 2, outside: [], changed: [], message: `${id}: cannot read ${task.file} on main (${String(error?.message ?? error).split("\n")[0]})` }
    }
  }
  const named = [ids].flat().join(", ")
  const changed = git(["diff", "--name-only", "--no-renames", `${above}...HEAD`]).split("\n").filter((line) => line.length > 0)
  const matchers = touches.map((entry) => (/[*?]/.test(entry) ? (file) => globRegex(entry).test(file) : (file) => file === entry))
  const inside = (file) => matchers.some((matches) => matches(file))
  const outside = changed.filter((file) => !ignored.has(file) && !inside(file) && !(file === VITEST_CONFIG && spawningTestsOnly(git, above)))
  const message = outside.length === 0 ? `${named}: ${changed.length} changed path(s), all inside its touches on main` : `${named}: ${outside.length} path(s) outside its touches on main`
  return { code: outside.length === 0 ? 0 : 1, outside, changed, message }
}

export function main(argv = process.argv.slice(2), root = process.cwd(), { git } = {}) {
  const diffAt = argv.indexOf("--touches-diff")
  if (diffAt !== -1) {
    const at = argv.indexOf("--above")
    const above = at === -1 ? "main" : argv[at + 1]
    const ids = at === -1 ? argv.slice(diffAt + 1) : argv.slice(diffAt + 1, at)
    if (diffAt !== 0 || (at !== -1 && (at !== argv.length - 2 || above.startsWith("-"))) || ids.length === 0 || ids.some((id) => id.startsWith("--"))) {
      console.error("check-plan: usage: node scripts/check-plan.mjs --touches-diff <task-id>... [--above <commit>] (no other argument)")
      return 1
    }
    const result = touchesDiff(ids, { root, git: git ?? gitRunner(root), above })
    if (result.code === 2) {
      console.error(`check-plan: touches-diff: ${result.message}`)
      return 2
    }
    for (const file of result.outside) console.error(`check-plan: error: touches-diff: ${file} is outside the touches of ${ids.join(", ")} on main`)
    if (result.code === 0) console.log(`check-plan: touches-diff: ${result.message}`)
    return result.code
  }
  const unknown = argv.filter((argument) => argument !== "--write" && argument !== "--check-trackers")
  if (unknown.length > 0) {
    console.error(`check-plan: unknown argument(s): ${unknown.join(" ")}`)
    return 1
  }
  const strictTrackers = argv.includes("--check-trackers")
  const result = checkPlan({ root, write: argv.includes("--write") })
  const staleMessages = result.stale.map((file) => `${file} is stale; run \`node scripts/check-plan.mjs --write\``)
  const warnings = [...result.warnings, ...(strictTrackers ? [] : staleMessages)]
  const errors = [...result.errors, ...(strictTrackers ? staleMessages : []), ...result.snippetErrors, ...result.citationErrors, ...result.fixtureErrors]
  for (const warning of warnings) console.warn(`check-plan: warning: ${warning}`)
  for (const error of errors) console.error(`check-plan: error: ${error}`)
  if (errors.length > 0) return 1
  console.log(`check-plan: ${result.tasks.length} tasks valid${warnings.length > 0 ? ` (${warnings.length} warning(s))` : ""}`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
