// Stand-alone tracker for the `.tasks/` task root (D-01 §2, step 1).
//
// Reads `.plan` state through `scripts/check-plan.mjs#loadPlan`, validates every
// `.tasks` task against rules V1–V10 of D-01, and renders `.tasks/TRACKER.md`.
// It writes nothing else. T-TRK-01 federates these rules into
// `scripts/check-plan.mjs` and deletes this file (replace, don't layer).
//
//   node .tasks/tracker.mjs            # --check (default): exit 1 on any error or a stale TRACKER
//   node .tasks/tracker.mjs --write    # regenerate .tasks/TRACKER.md (only when there are no errors)
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import yaml from "js-yaml"
import { loadPlan } from "../scripts/check-plan.mjs"

export const EPIC_ORDER = ["TRK", "BUG", "FLOW", "REF", "BLT", "VAL", "NAME", "RUN", "PIPE", "CLAIM", "CHK", "OUT", "SRC"]
const STATUS_ORDER = ["todo", "claimed", "in-progress", "blocked", "needs-human", "review", "done", "dropped"]
const TASK_ID = new RegExp(`^T-(${EPIC_ORDER.join("|")})-(\\d{2}[a-z]?|EXIT)$`)
const DECISION_ID = /^D-\d{2}$/
const FINDING_ID = /^(?:B\d+|T\d+|C\d{2}\.\d+[a-z]?)$/
const ACTIVE = new Set(["claimed", "in-progress", "review"])
const PENDING_CCR_OK = new Set(["claimed", "in-progress", "review", "blocked", "needs-human"])
const LANES = new Set(["process", "front", "lean", "translate", "drt", "smt", "adapters", "evidence", "legacy"])
const SIZE_WEIGHT = { S: 0.5, M: 1.5, L: 4 }
const PRIORITIES = new Set(["critical-path", "normal"])
const REQUIRED_FIELDS = [
  "id", "title", "phase", "lane", "status", "owner", "claimed_at", "size", "priority", "depends_on",
  "human_gate", "touches", "kpis", "adrs", "evidence", "decision", "findings", "fulfils", "relates",
]
const ARRAY_FIELDS = ["depends_on", "touches", "kpis", "adrs", "evidence", "decision", "findings", "fulfils", "relates"]

/** PROTOCOL §8 append-only files (merged by rebasing, exempt from overlap rules), plus the
 * glossary that epic exits append to (D-01 §6). */
const APPEND_ONLY = [
  "spec/README.md", "spec/*/index.yaml", "spec/components/008-tsl-diagnostics.md", "spec/traceability.md",
  "fixtures/README.md", "lean/TsLean.lean", "lean/TsLean/Tests.lean", "lean/TsLean/Examples.lean",
  "proof/TsLeanProofs.lean", "lakefile.toml", "THIRD_PARTY_NOTICES.md", ".plan/GLOSSARY.md",
  // PROTOCOL §8 "new DoD merge-gate rows" (every new check step adds one).
  "spec/process/definitions-of-done.md",
  // D-10 §10: the export block of @ts-lean/tsir, like the Lean import blocks (T-TRK-01 adds it to PROTOCOL §8).
  "packages/tsir/src/index.ts",
]

/** D-11: deterministic outputs of in-repo generators whose staleness a `pnpm check` gate catches. Listed in
 * `touches` for visibility, exempt from overlap rules like APPEND_ONLY; the reviewer regenerates them after
 * rebasing (PROTOCOL §9, D-11 R4), in this order. The class is closed: adding a glob needs a new decision. */
export const REGENERATED = [
  { glob: "fixtures/golden/tsir/**", generator: "node --experimental-strip-types scripts/gen-tsir-goldens.mjs", gate: "check-step 72" },
  { glob: "lean/TsLeanCorpus/**", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  { glob: "lean/TsLeanCorpus.lean", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  {
    glob: "packages/cli/test/golden/corpus.report.digest.json",
    generator: "pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json",
    gate: "packages/cli/test/verify.test.ts",
  },
  { glob: ".plan/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10" },
  { glob: ".tasks/TRACKER.md", generator: "node .tasks/tracker.mjs --write", gate: "node .tasks/tracker.mjs" },
]

// ───────────────────────────── loading ─────────────────────────────

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join("/")
}

function parseFrontMatter(file, source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)
  if (match === null) throw new Error(`${file}: missing YAML front matter`)
  const value = yaml.load(match[1])
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${file}: front matter must be a mapping`)
  return value
}

function loadTasksRoot(root) {
  const errors = []
  const epics = new Map()
  const tasks = []
  const epicsDir = path.join(root, ".tasks", "epics")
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
    const tasksDir = path.join(epicRoot, "tasks")
    if (!existsSync(tasksDir)) continue
    for (const filename of readdirSync(tasksDir).filter((name) => name.endsWith(".md")).sort()) {
      const absolute = path.join(tasksDir, filename)
      const file = rel(root, absolute)
      try {
        tasks.push({ ...parseFrontMatter(file, readFileSync(absolute, "utf8")), file, filename, root: "tasks" })
      } catch (error) {
        errors.push(error.message)
      }
    }
  }

  const decisions = new Map()
  const decisionsDir = path.join(root, ".tasks", "decisions")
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

  const findings = new Map()
  const findingsFile = path.join(root, ".tasks", "FINDINGS.md")
  if (existsSync(findingsFile)) {
    for (const line of readFileSync(findingsFile, "utf8").split("\n")) {
      const match = /^\|\s*\*{0,2}([A-Z]\d+(?:\.\d+[a-z]?)?)\*{0,2}\s*\|\s*([^|]*)\|/.exec(line)
      if (match === null || !FINDING_ID.test(match[1])) continue
      if (findings.has(match[1])) errors.push(`.tasks/FINDINGS.md: duplicate finding ${match[1]}`)
      findings.set(match[1], match[2].trim())
    }
  } else errors.push(".tasks/FINDINGS.md: missing finding register")

  const resolvedGates = new Set()
  const gatesFile = path.join(root, ".plan", "DECISIONS-NEEDED.md")
  if (existsSync(gatesFile)) {
    for (const line of readFileSync(gatesFile, "utf8").split("\n")) {
      const match = /^\|\s*\*\*(H-\d+)\*\*\s*\|/.exec(line)
      if (match !== null && /\*\*Resolved/.test(line)) resolvedGates.add(match[1])
    }
  }
  return { epics, tasks, decisions, findings, resolvedGates, errors }
}

export function loadAll(root = process.cwd()) {
  const plan = loadPlan(root)
  const own = loadTasksRoot(root)
  return { root, plan, ...own }
}

// ───────────────────────────── helpers ─────────────────────────────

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

/** Same semantics as scripts/check-plan.mjs#pathsOverlap. */
function pathsOverlap(left, right) {
  if (left === right) return true
  const leftGlob = /[*?]/.test(left)
  const rightGlob = /[*?]/.test(right)
  if (leftGlob && globRegex(left).test(right)) return true
  if (rightGlob && globRegex(right).test(left)) return true
  const leftPrefix = left.replace(/\*\*.*$/, "")
  const rightPrefix = right.replace(/\*\*.*$/, "")
  return leftGlob && rightGlob && (leftPrefix.startsWith(rightPrefix) || rightPrefix.startsWith(leftPrefix))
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

function taskKey(id) {
  const match = TASK_ID.exec(id)
  if (match === null) return [EPIC_ORDER.length, Number.MAX_SAFE_INTEGER, id]
  const epic = EPIC_ORDER.indexOf(match[1])
  if (match[2] === "EXIT") return [epic, Number.MAX_SAFE_INTEGER, ""]
  return [epic, Number.parseInt(match[2], 10), match[2].replace(/^\d+/, "")]
}

export function compareTaskIds(a, b) {
  const [ae, an, as] = taskKey(a)
  const [be, bn, bs] = taskKey(b)
  return ae - be || an - bn || as.localeCompare(bs) || a.localeCompare(b)
}

const byId = (a, b) => compareTaskIds(a.id, b.id)
const cell = (value) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ")
const list = (values) => (values.length === 0 ? "—" : values.join(", "))
const weight = (task) => SIZE_WEIGHT[task.size] ?? 0

// ───────────────────────────── validation (V1–V10) ─────────────────────────────

export function validate(state) {
  const errors = [...state.errors]
  const warnings = []
  const planTasks = state.plan.tasks
  const planById = new Map(planTasks.map((task) => [task.id, task]))
  const own = new Map()
  const ccrOwners = new Map()
  for (const task of planTasks) if (task.ccr) ccrOwners.set(task.ccr, task.id)

  // V1 schema · V2 unique ids and CCRs
  for (const task of state.tasks) {
    const at = (message) => errors.push(`${task.file}: ${message}`)
    for (const field of REQUIRED_FIELDS) if (!Object.hasOwn(task, field)) at(`missing required field ${field}`)
    const idMatch = typeof task.id === "string" ? TASK_ID.exec(task.id) : null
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
    for (const field of ARRAY_FIELDS) {
      if (!Array.isArray(task[field]) || task[field].some((value) => typeof value !== "string")) at(`${field} must be an array of strings`)
    }
    if (ACTIVE.has(task.status) && (typeof task.owner !== "string" || task.owner.length === 0)) at(`${task.status} tasks must have an owner`)
    if (task.status === "claimed" && !(typeof task.claimed_at === "string" || task.claimed_at instanceof Date)) at("claimed tasks must have claimed_at")
    if (task.status === "needs-human" && !task.human_gate) at("needs-human tasks must have a human_gate")
    if (Array.isArray(task.decision) && task.decision.length === 0) at("decision must cite at least one D-NN")
    const isExit = typeof task.id === "string" && task.id.endsWith("-EXIT")
    if (Array.isArray(task.findings) && task.findings.length === 0 && !isExit) at("findings must name at least one finding (only EXIT tasks may be empty)")
    if (task.ccr !== undefined && task.ccr !== null) {
      const match = /^CCR-EL-(\d{3})$/.exec(task.ccr)
      if (match === null) at(`invalid ccr ${JSON.stringify(task.ccr)}`)
      else if (ccrOwners.has(task.ccr)) at(`duplicate ccr ${task.ccr} (also ${ccrOwners.get(task.ccr)})`)
      else {
        ccrOwners.set(task.ccr, task.id)
        if (Number(match[1]) <= state.plan.ccrHighWater && !state.plan.registeredCcrs.has(task.ccr) && !PENDING_CCR_OK.has(task.status)) {
          at(`${task.ccr} is not above the register high-water CCR-EL-${String(state.plan.ccrHighWater).padStart(3, "0")}`)
        }
      }
    }
  }

  const union = new Map([...planById, ...own])
  const lookup = (id) => union.get(id)

  // V3 dependencies resolve, done never depends on non-done, no cycle over the union
  for (const task of own.values()) {
    for (const dependency of task.depends_on ?? []) {
      const target = lookup(dependency)
      if (target === undefined) errors.push(`${task.file}: missing dependency ${dependency}`)
      else if (task.status === "done" && target.status !== "done") errors.push(`${task.file}: done task depends on ${dependency} (${target.status})`)
      if (dependency === task.id) errors.push(`${task.file}: depends on itself`)
    }
  }
  const cycle = findCycle(union)
  if (cycle !== undefined) errors.push(`dependency cycle: ${cycle.join(" -> ")}`)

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

  // V4 decisions resolve and are decided
  for (const task of own.values()) {
    for (const id of task.decision ?? []) {
      const decision = state.decisions.get(id)
      if (decision === undefined) errors.push(`${task.file}: decision ${id} has no record in .tasks/decisions/`)
      else if (decision.status === "superseded" && task.status !== "done") errors.push(`${task.file}: decision ${id} is superseded`)
      else if (decision.status !== "decided" && decision.status !== "superseded") errors.push(`${task.file}: decision ${id} is ${JSON.stringify(decision.status)}, not decided`)
    }
  }
  for (const decision of state.decisions.values()) {
    if (decision.status !== "decided" && decision.status !== "superseded") errors.push(`${decision.file}: status must be decided or superseded`)
  }

  // V5 findings exist; every finding is covered; T-TRK-EXIT closes over every finding-closing task
  const closers = new Map([...state.findings.keys()].map((id) => [id, []]))
  for (const task of own.values()) {
    for (const finding of task.findings ?? []) {
      if (!closers.has(finding)) errors.push(`${task.file}: unknown finding ${finding} (not in .tasks/FINDINGS.md)`)
      else if (task.status !== "dropped") closers.get(finding).push(task.id)
    }
  }
  for (const [finding, tasks] of closers) if (tasks.length === 0) errors.push(`.tasks/FINDINGS.md: finding ${finding} is not closed by any task`)
  const finalExit = own.get("T-TRK-EXIT")
  if (own.size > 0 && finalExit === undefined) errors.push("T-TRK-EXIT is missing (it closes the programme)")
  if (finalExit !== undefined) {
    const reach = closure("T-TRK-EXIT")
    const missing = [...new Set([...closers.values()].flat())].filter((id) => id !== "T-TRK-EXIT" && !reach.has(id)).sort(compareTaskIds)
    if (missing.length > 0) errors.push(`${finalExit.file}: T-TRK-EXIT does not (transitively) depend on ${missing.join(", ")}`)
  }
  for (const epic of state.epics.keys()) {
    const exit = own.get(`T-${epic}-EXIT`)
    if (epic === "TRK") continue
    if (exit === undefined) {
      if ([...own.values()].some((task) => task.phase === epic)) errors.push(`.tasks/epics/${epic}: missing T-${epic}-EXIT`)
      continue
    }
    const reach = closure(exit.id)
    const missing = [...own.values()].filter((task) => task.phase === epic && task.id !== exit.id && task.status !== "dropped" && !reach.has(task.id))
    if (missing.length > 0) errors.push(`${exit.file}: epic exit does not depend on ${missing.map((task) => task.id).sort(compareTaskIds).join(", ")}`)
  }

  // V6 fulfils · V7 relates
  for (const task of own.values()) {
    for (const target of task.fulfils ?? []) {
      const planTask = planById.get(target)
      if (planTask === undefined) {
        errors.push(`${task.file}: fulfils ${target}, which is not a .plan task`)
        continue
      }
      if (planTask.status === "dropped") errors.push(`${task.file}: fulfils ${target}, which is dropped`)
      if (ACTIVE.has(task.status) && planTask.status !== "done" && !(ACTIVE.has(planTask.status) && planTask.owner === task.owner)) {
        errors.push(`${task.file}: active but fulfils ${target} (${planTask.status}, owner ${planTask.owner ?? "—"}); claim both in one commit (D-01 §3)`)
      }
      if (task.status === "done" && planTask.status !== "done") errors.push(`${task.file}: done but fulfils ${target} (${planTask.status})`)
      if (!ACTIVE.has(task.status) && task.status !== "done" && ACTIVE.has(planTask.status)) {
        warnings.push(`${task.id} fulfils ${target}, which ${planTask.owner ?? "someone"} holds (${planTask.status}); convert the edge to depends_on (D-01 §3)`)
      }
      for (const prerequisite of planTask.depends_on ?? []) {
        const pre = planById.get(prerequisite)
        if (pre !== undefined && pre.status !== "done" && !closure(task.id).has(prerequisite)) {
          errors.push(`${task.file}: fulfils ${target}, whose prerequisite ${prerequisite} (${pre.status}) is not in this task's dependency closure`)
        }
      }
    }
    for (const related of task.relates ?? []) if (!union.has(related)) errors.push(`${task.file}: relates to unknown task ${related}`)
  }

  // V8 static serialization of shared files among non-done .tasks tasks
  const open = [...own.values()].filter((task) => task.status !== "done" && task.status !== "dropped").sort(byId)
  for (let i = 0; i < open.length; i += 1) {
    for (let j = i + 1; j < open.length; j += 1) {
      const overlaps = touchOverlaps(open[i], open[j])
      if (overlaps.length > 0 && !ordered(open[i].id, open[j].id)) {
        errors.push(`unordered overlap: ${open[i].id} and ${open[j].id} both touch ${overlaps.join(", ")}; add a depends_on edge (D-01 V8)`)
      }
    }
  }

  // V9 active overlap (warning) · V10 in-flight .plan claims must be waited for
  const activePlan = planTasks.filter((task) => ACTIVE.has(task.status))
  const activeOwn = open.filter((task) => ACTIVE.has(task.status))
  for (const task of activeOwn) {
    for (const other of [...activePlan, ...activeOwn.filter((candidate) => compareTaskIds(candidate.id, task.id) > 0)]) {
      const overlaps = touchOverlaps(task, other)
      if (overlaps.length > 0) warnings.push(`active overlap: ${task.id} and ${other.id}: ${overlaps.join(", ")}`)
    }
  }
  for (const task of open) {
    if (ACTIVE.has(task.status)) continue
    for (const inFlight of activePlan) {
      const overlaps = touchOverlaps(task, inFlight)
      // A .plan task claimed through `fulfils` is delivered by its (active) .tasks fulfiller: waiting for the fulfiller waits for it.
      const waitsForFulfiller = activeOwn.some((fulfiller) => (fulfiller.fulfils ?? []).includes(inFlight.id) && closure(task.id).has(fulfiller.id))
      if (overlaps.length > 0 && !(task.depends_on ?? []).includes(inFlight.id) && !waitsForFulfiller) {
        errors.push(`${task.file}: touches ${overlaps.join(", ")} of in-flight ${inFlight.id} (${inFlight.owner}); add it to depends_on (D-01 V10)`)
      }
    }
  }

  for (const task of own.values()) {
    if (task.human_gate && !state.resolvedGates.has(task.human_gate) && task.status === "todo") {
      warnings.push(`${task.id} waits on human gate ${task.human_gate}`)
    }
  }
  return { errors, warnings, own, union, planById, closure }
}

function findCycle(tasksById) {
  const visiting = new Set()
  const visited = new Set()
  const stack = []
  const visit = (id) => {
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
  for (const id of [...tasksById.keys()].sort()) {
    const cycle = visit(id)
    if (cycle !== undefined) return cycle
  }
  return undefined
}

// ───────────────────────────── derived views ─────────────────────────────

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

function eligible(state, result) {
  const { own, union } = result
  const activeAll = [...union.values()].filter((task) => ACTIVE.has(task.status))
  const out = []
  for (const task of [...own.values()].sort(byId)) {
    if (task.status !== "todo") continue
    if ((task.depends_on ?? []).some((dependency) => union.get(dependency)?.status !== "done")) continue
    if (task.human_gate && !state.resolvedGates.has(task.human_gate)) continue
    if (activeAll.some((other) => touchOverlaps(task, other).length > 0)) continue
    if ((task.fulfils ?? []).some((target) => !["todo", "done"].includes(union.get(target)?.status))) continue
    if ((task.decision ?? []).some((id) => state.decisions.get(id)?.status !== "decided")) continue
    out.push(task)
  }
  return out.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "critical-path" ? -1 : 1) || byId(a, b))
}

// ───────────────────────────── rendering ─────────────────────────────

function percentDone(tasks) {
  const live = tasks.filter((task) => task.status !== "dropped")
  const total = live.reduce((sum, task) => sum + weight(task), 0)
  const done = live.filter((task) => task.status === "done").reduce((sum, task) => sum + weight(task), 0)
  return total === 0 ? "—" : `${Math.round((100 * done) / total)} %`
}

export function renderTracker(state, result) {
  const { own, union, planById } = result
  const tasks = [...own.values()].sort(byId)
  const waveOf = waves(own)
  const critical = criticalPath(own)
  const onCritical = new Set(critical.path)
  const lines = [
    "# .tasks tracker",
    "",
    "> **Generated view** of `.tasks/epics/*/tasks/*.md` front matter (the source of truth, PROTOCOL §2). Regenerate with `node .tasks/tracker.mjs --write`; `node .tasks/tracker.mjs` (check mode) exits 1 on any error or a stale file. Rules: D-01 §2 (V1–V10) and D-11 (regenerated artifacts, §10). T-TRK-01 folds this into `scripts/check-plan.mjs`.",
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
    if (group.length === 0 && !state.epics.has(epic)) continue
    lines.push(row(`[${epic}](epics/${epic}/README.md)`, group))
  }
  lines.push(row("**all**", tasks))
  const sizes = ["S", "M", "L"].map((size) => `${size} = ${tasks.filter((task) => task.size === size).length}`).join(", ")
  const remaining = tasks.filter((task) => !["done", "dropped"].includes(task.status)).reduce((sum, task) => sum + weight(task), 0)
  lines.push("", `Sizes: ${sizes} · remaining effort ≈ ${remaining} agent-days (S = ½, M = 1½, L = 4).`)

  lines.push("", "## 2. Eligible now", "", "> `todo`, every dependency `done` (either root), human gate null or resolved, no touch overlap with any active task (either root), every `fulfils` target `todo`/`done`, every decision decided. Soundness-bearing (`critical-path`) first.", "")
  const ready = eligible(state, result)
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
  for (const [finding, summary] of [...state.findings].sort(([a], [b]) => compareFindings(a, b))) {
    const closing = tasks.filter((task) => (task.findings ?? []).includes(finding) && task.status !== "dropped")
    const state_ = closing.length === 0 ? "**uncovered**" : closing.every((task) => task.status === "done") ? "closed" : "open"
    const short = summary.length > 90 ? `${summary.slice(0, 89)}…` : summary
    lines.push(`| ${finding} | ${cell(short)} | ${closing.map((task) => `${task.id} (\`${task.status}\`)`).join(", ") || "—"} | ${state_} |`)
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
    const meta = state.epics.get(epic)
    if (meta === undefined && group.length === 0) continue
    lines.push("", `### ${meta ? `[${epic} — ${meta.title}](epics/${epic}/README.md)` : epic}`, "", "| ID | Task | Status | Owner | Size | Pri | Wave | Depends on | Decision | Findings | Fulfils |", "|---|---|---|---|---|---|---|---|---|---|---|")
    for (const task of group) {
      const id = `[${task.id}](${task.file.replace(/^\.tasks\//, "")})${onCritical.has(task.id) ? " ★" : ""}`
      lines.push(`| ${id} | ${cell(task.title)} | \`${task.status}\` | ${task.owner ?? "—"} | ${task.size} | ${task.priority === "critical-path" ? "soundness" : ""} | W${waveOf.get(task.id)} | ${list(task.depends_on ?? [])} | ${list(task.decision ?? [])} | ${list(task.findings ?? [])} | ${list(task.fulfils ?? [])} |`)
    }
  }

  lines.push("", "## 9. Warnings", "")
  if (result.warnings.length === 0) lines.push("_None._")
  else for (const warning of result.warnings) lines.push(`- ${cell(warning)}`)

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

// ───────────────────────────── CLI ─────────────────────────────

export function run({ root = process.cwd(), write = false } = {}) {
  const state = loadAll(root)
  const result = validate(state)
  const trackerFile = path.join(root, ".tasks", "TRACKER.md")
  const rendered = result.errors.length === 0 ? renderTracker(state, result) : undefined
  let stale = false
  if (rendered !== undefined) {
    if (write) writeFileSync(trackerFile, rendered)
    else stale = !existsSync(trackerFile) || readFileSync(trackerFile, "utf8") !== rendered
  }
  return { state, result, stale }
}

export function main(argv = process.argv.slice(2)) {
  const unknown = argv.filter((argument) => argument !== "--write" && argument !== "--check")
  if (unknown.length > 0) {
    console.error(`tracker: unknown argument(s): ${unknown.join(" ")}`)
    return 1
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const { state, result, stale } = run({ root, write: argv.includes("--write") })
  for (const warning of result.warnings) console.warn(`tracker: warning: ${warning}`)
  for (const error of result.errors) console.error(`tracker: error: ${error}`)
  if (result.errors.length > 0) return 1
  if (stale) {
    console.error("tracker: error: .tasks/TRACKER.md is stale; run `node .tasks/tracker.mjs --write`")
    return 1
  }
  console.log(`tracker: ${state.tasks.length} tasks, ${state.findings.size} findings, ${state.decisions.size} decisions valid${result.warnings.length > 0 ? ` (${result.warnings.length} warning(s))` : ""}`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
