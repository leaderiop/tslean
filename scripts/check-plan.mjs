import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import yaml from "js-yaml"

export const PHASE_ORDER = ["M0", "P0", "P1", "P2", "P3", "P4", "PS", "P5", "P6", "P7", "P8"]
export const STATUS_ORDER = ["todo", "claimed", "in-progress", "blocked", "needs-human", "review", "done", "dropped"]

const ACTIVE_STATUSES = new Set(["claimed", "in-progress", "review"])
const PENDING_CCR_OK = new Set(["claimed", "in-progress", "review", "blocked", "needs-human"])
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

export function loadPlan(root = process.cwd()) {
  const phasesRoot = path.join(root, ".plan", "phases")
  const phases = new Map()
  const tasks = []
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
        tasks.push({ ...frontMatter, file, filename, phaseHeading: heading })
      } catch (error) {
        errors.push(error.message)
      }
    }
  }

  let ccrHighWater = 0
  const registeredCcrs = new Set()
  try {
    const register = readFileSync(path.join(root, "spec", "README.md"), "utf8")
    for (const match of register.matchAll(/CCR-EL-(\d+)/g)) {
      registeredCcrs.add(match[0])
      ccrHighWater = Math.max(ccrHighWater, Number(match[1]))
    }
  } catch (error) {
    if (error?.code !== "ENOENT") errors.push(`spec/README.md: ${error.message}`)
  }

  return { root, phases, tasks, ccrHighWater, registeredCcrs, errors }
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

function findCycle(tasksById) {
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

  for (const id of tasksById.keys()) {
    const cycle = visit(id)
    if (cycle !== undefined) return cycle
  }
  return undefined
}

export function validatePlan(plan) {
  const errors = [...(plan.errors ?? [])]
  const warnings = []
  const tasksById = new Map()
  const ccrOwners = new Map()

  for (const task of plan.tasks) {
    for (const field of REQUIRED_FIELDS) {
      if (!Object.hasOwn(task, field)) errors.push(errorFor(task, `missing required field ${field}`))
    }
    if (typeof task.id !== "string" || !/^T-[A-Z0-9]+-(?:\d+[a-z]*(?:-F\d+)?|EXIT)$/.test(task.id)) {
      errors.push(errorFor(task, `invalid id ${JSON.stringify(task.id)}`))
    } else {
      if (!task.filename.startsWith(`${task.id}-`)) errors.push(errorFor(task, `id ${task.id} does not match filename prefix`))
      if (tasksById.has(task.id)) errors.push(errorFor(task, `duplicate id ${task.id}`))
      else tasksById.set(task.id, task)
      const idPhase = phaseFromTaskId(task.id)
      if (task.phase !== idPhase) errors.push(errorFor(task, `phase ${JSON.stringify(task.phase)} does not match id ${task.id}`))
    }
    if (typeof task.title !== "string" || task.title.length === 0) errors.push(errorFor(task, "title must be a non-empty string"))
    if (!PHASE_ORDER.includes(task.phase)) errors.push(errorFor(task, `invalid phase ${JSON.stringify(task.phase)}`))
    if (!LANES.has(task.lane)) errors.push(errorFor(task, `invalid lane ${JSON.stringify(task.lane)}`))
    if (!STATUS_ORDER.includes(task.status)) errors.push(errorFor(task, `invalid status ${JSON.stringify(task.status)}`))
    if (!SIZES.has(task.size)) errors.push(errorFor(task, `invalid size ${JSON.stringify(task.size)}`))
    if (!PRIORITIES.has(task.priority)) errors.push(errorFor(task, `invalid priority ${JSON.stringify(task.priority)}`))
    for (const field of ARRAY_FIELDS) {
      if (!Array.isArray(task[field]) || task[field].some((value) => typeof value !== "string")) {
        errors.push(errorFor(task, `${field} must be an array of strings`))
      }
    }
    if (ACTIVE_STATUSES.has(task.status) && (typeof task.owner !== "string" || task.owner.length === 0)) {
      errors.push(errorFor(task, `${task.status} tasks must have an owner`))
    }
    if (task.status === "claimed" && !(typeof task.claimed_at === "string" || task.claimed_at instanceof Date)) {
      errors.push(errorFor(task, "claimed tasks must have claimed_at"))
    }
    if (task.status === "needs-human" && (typeof task.human_gate !== "string" || task.human_gate.length === 0)) {
      errors.push(errorFor(task, "needs-human tasks must have a human_gate"))
    }
    if (task.ccr !== undefined && task.ccr !== null) {
      const match = /^CCR-EL-(\d{3})$/.exec(task.ccr)
      if (match === null) errors.push(errorFor(task, `invalid ccr ${JSON.stringify(task.ccr)}`))
      else if (ccrOwners.has(task.ccr)) errors.push(errorFor(task, `duplicate ccr ${task.ccr} (also ${ccrOwners.get(task.ccr)})`))
      else {
        ccrOwners.set(task.ccr, task.id)
        const number = Number(match[1])
        if (number <= plan.ccrHighWater && !plan.registeredCcrs.has(task.ccr) && !PENDING_CCR_OK.has(task.status)) {
          errors.push(errorFor(task, `${task.ccr} is not higher than register high-water CCR-EL-${String(plan.ccrHighWater).padStart(3, "0")}`))
        }
      }
    }
  }

  for (const task of plan.tasks) {
    if (!Array.isArray(task.depends_on)) continue
    for (const dependency of task.depends_on) {
      const dependencyTask = tasksById.get(dependency)
      if (dependencyTask === undefined) errors.push(errorFor(task, `missing dependency ${dependency}`))
      else if (task.status === "done" && dependencyTask.status !== "done") {
        errors.push(errorFor(task, `done task depends on ${dependency} (${dependencyTask.status})`))
      }
    }
  }

  const cycle = findCycle(tasksById)
  if (cycle !== undefined) errors.push(`dependency cycle: ${cycle.join(" -> ")}`)

  const activeTasks = plan.tasks.filter((task) => ACTIVE_STATUSES.has(task.status) && Array.isArray(task.touches))
  for (let leftIndex = 0; leftIndex < activeTasks.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < activeTasks.length; rightIndex += 1) {
      const left = activeTasks[leftIndex]
      const right = activeTasks[rightIndex]
      const overlaps = []
      for (const leftPath of left.touches) {
        for (const rightPath of right.touches) {
          if (pathsOverlap(leftPath, rightPath)) overlaps.push(`${leftPath} <> ${rightPath}`)
        }
      }
      if (overlaps.length > 0) warnings.push(`active touch overlap: ${left.id} and ${right.id}: ${overlaps.join(", ")}`)
    }
  }

  return { errors, warnings, tasksById }
}

function trackerCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ")
}

export function renderTracker(plan) {
  const tasks = [...plan.tasks].sort(compareTasks)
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
  return `${lines.join("\n")}\n`
}

export function checkPlan({ root = process.cwd(), write = false } = {}) {
  const plan = loadPlan(root)
  const validation = validatePlan(plan)
  if (write && validation.errors.length === 0) {
    writeFileSync(path.join(root, ".plan", "TRACKER.md"), renderTracker(plan))
  }
  return { ...plan, ...validation }
}

export function main(argv = process.argv.slice(2)) {
  const unknown = argv.filter((argument) => argument !== "--write")
  if (unknown.length > 0) {
    console.error(`check-plan: unknown argument(s): ${unknown.join(" ")}`)
    return 1
  }
  const result = checkPlan({ write: argv.includes("--write") })
  for (const warning of result.warnings) console.warn(`check-plan: warning: ${warning}`)
  for (const error of result.errors) console.error(`check-plan: error: ${error}`)
  if (result.errors.length > 0) return 1
  console.log(`check-plan: ${result.tasks.length} tasks valid${result.warnings.length > 0 ? ` (${result.warnings.length} warning(s))` : ""}`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
