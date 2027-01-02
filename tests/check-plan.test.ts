import { existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  APPEND_ONLY,
  EPIC_ORDER,
  HUBS,
  HUB_CAP,
  PROGRAMMES,
  REGENERATED,
  RETIRED_SHIM,
  SHIM_CITATION_EXEMPT,
  checkPlan,
  compareTasks,
  loadPlan,
  main as checkPlanMain,
  renderTasksTracker,
  renderTracker,
  deviationErrors,
  figureErrors,
  shimCitationErrors,
  touchesDiff,
  validatePlan,
} from "../scripts/check-plan.mjs"
import { lintSnippets } from "../scripts/lib/plan-lint-snippets.mjs"
import { below } from "./support/random.ts"

const roots: string[] = []
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")

function capture(run: () => number) {
  const out: string[] = []
  const spies = (["log", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation((line: string) => void out.push(`${level} ${line}`)))
  try {
    return { code: run(), out }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

interface OwnSpec {
  /** `.tasks` tasks. `epic` (not written to the front matter) picks the directory; default: the id's epic. */
  tasks?: Array<Record<string, unknown>>
  /** Add a T-TRK-EXIT that depends on every other `.tasks` task (the V5 closure). Default true. */
  exit?: boolean | Record<string, unknown>
  decisions?: Array<{ id: string; status: string }>
  findings?: string[]
  /** Ids of `.tasks/FINDINGS-R2.md`, programme R2's register (T-P6-121); absent: the file is not written. */
  findingsR2?: string[]
  /** Rows of `.plan/DECISIONS-NEEDED.md`. */
  gates?: Array<{ id: string; resolved: boolean }>
}

function writeTask(dir: string, data: Record<string, unknown>) {
  mkdirSync(dir, { recursive: true })
  const yaml = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n")
  writeFileSync(path.join(dir, `${data.id}-fixture.md`), `---\n${yaml}\n---\n\n# ${data.id}\n`)
}

function writeOwnRoot(root: string, own: OwnSpec) {
  const tasksDir = path.join(root, ".tasks")
  const list = [...(own.tasks ?? [])]
  const finalExit = own.exit === false ? undefined : { id: "T-TRK-EXIT", findings: [], ...(typeof own.exit === "object" ? own.exit : {}) }
  const withExit = finalExit === undefined ? list : [...list, { ...finalExit, depends_on: (finalExit as { depends_on?: string[] }).depends_on ?? list.map((task) => task.id as string) }]
  const epics = new Set(withExit.map((task) => (task.epic as string | undefined) ?? /^T-([A-Z]+)-/.exec(task.id as string)![1]!))
  for (const epic of epics) {
    mkdirSync(path.join(tasksDir, "epics", epic), { recursive: true })
    writeFileSync(path.join(tasksDir, "epics", epic, "README.md"), `# ${epic} — Test epic\n`)
  }
  for (const { epic, ...task } of withExit) {
    const id = task.id as string
    const idEpic = /^T-([A-Z]+)-/.exec(id)![1]!
    writeTask(path.join(tasksDir, "epics", (epic as string | undefined) ?? idEpic, "tasks"), {
      title: `Task ${id}`,
      phase: idEpic,
      lane: "process",
      status: "todo",
      owner: null,
      claimed_at: null,
      size: "S",
      priority: "normal",
      depends_on: [],
      human_gate: null,
      touches: [`own/${id}.txt`],
      kpis: [],
      adrs: [],
      evidence: [],
      decision: ["D-01"],
      findings: ["T1"],
      fulfils: [],
      relates: [],
      ...task,
    })
  }
  mkdirSync(path.join(tasksDir, "decisions"), { recursive: true })
  for (const decision of own.decisions ?? [{ id: "D-01", status: "decided" }]) {
    writeFileSync(path.join(tasksDir, "decisions", `${decision.id}-fixture.md`), `---\nid: ${decision.id}\ntitle: "Fixture decision"\nstatus: ${decision.status}\n---\n`)
  }
  const register = (ids: string[]) => `| Finding | Summary |\n|---|---|\n${ids.map((id) => `| ${id} | Summary of ${id} |`).join("\n")}\n`
  writeFileSync(path.join(tasksDir, "FINDINGS.md"), register(own.findings ?? ["T1"]))
  if (own.findingsR2 !== undefined) writeFileSync(path.join(tasksDir, "FINDINGS-R2.md"), register(own.findingsR2))
  if (own.gates !== undefined) {
    const gateRows = own.gates.map((gate) => `| **${gate.id}** | Question? | none | rec | ${gate.resolved ? "**Resolved** 2026-10-01: rejected" : "Open"} |`)
    writeFileSync(path.join(root, ".plan", "DECISIONS-NEEDED.md"), `| Gate | Question | Blocks | Recommendation | Status |\n|---|---|---|---|---|\n${gateRows.join("\n")}\n`)
  }
}

function makePlan(tasks: Array<Record<string, unknown>>, own?: OwnSpec) {
  const root = mkdtempSync(path.join(tmpdir(), "effect-lean-plan-"))
  roots.push(root)
  const tasksRoot = path.join(root, ".plan", "phases", "M0-test", "tasks")
  mkdirSync(tasksRoot, { recursive: true })
  writeFileSync(path.join(root, ".plan", "phases", "M0-test", "README.md"), "# M0 — Test phase\n")
  for (const task of tasks) {
    const data = {
      title: `Task ${task.id}`,
      phase: "M0",
      lane: "process",
      status: "todo",
      owner: null,
      claimed_at: null,
      size: "S",
      priority: "normal",
      depends_on: [],
      human_gate: null,
      touches: [`files/${task.id}.txt`],
      kpis: [],
      adrs: [],
      evidence: [],
      ...task,
    }
    const filename = `${task.id}-fixture.md`
    const yaml = Object.entries(data)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .join("\n")
    writeFileSync(path.join(tasksRoot, filename), `---\n${yaml}\n---\n\n# ${task.id}\n`)
  }
  if (own !== undefined) writeOwnRoot(root, own)
  return root
}

const own = (...tasks: Array<Record<string, unknown>>): OwnSpec => ({ tasks })
const errorsOf = (root: string) => checkPlan({ root }).errors
const tasksTrackerSection = (rendered: string, heading: string) => {
  const start = rendered.indexOf(`## ${heading}`)
  const end = rendered.indexOf("\n## ", start + 1)
  return rendered.slice(start, end === -1 ? undefined : end)
}

describe("check-plan", () => {
  it("rejects a dependency cycle", () => {
    const root = makePlan([
      { id: "T-M0-01", depends_on: ["T-M0-02"] },
      { id: "T-M0-02", depends_on: ["T-M0-01"] },
    ])
    expect(checkPlan({ root }).errors).toContain("dependency cycle: T-M0-01 -> T-M0-02 -> T-M0-01")
  })

  it("rejects a missing dependency", () => {
    const root = makePlan([{ id: "T-M0-01", depends_on: ["T-M0-99"] }])
    expect(checkPlan({ root }).errors).toContainEqual(expect.stringContaining("missing dependency T-M0-99"))
  })

  it("rejects an unknown status", () => {
    const root = makePlan([{ id: "T-M0-01", status: "almost-done" }])
    expect(checkPlan({ root }).errors).toContainEqual(expect.stringContaining('invalid status "almost-done"'))
  })

  it("warns without failing when active tasks touch the same path", () => {
    const root = makePlan([
      { id: "T-M0-01", status: "in-progress", owner: "agent-a", touches: ["shared/file.ts"] },
      { id: "T-M0-02", status: "review", owner: "agent-b", touches: ["shared/file.ts"] },
    ])
    const result = checkPlan({ root })
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([expect.stringContaining("T-M0-01 and T-M0-02")])
  })

  it("writes the rendered tracker byte-identically", () => {
    const root = makePlan([{ id: "T-M0-01" }])
    const result = checkPlan({ root, write: true })
    const first = readFileSync(path.join(root, ".plan", "TRACKER.md"), "utf8")
    checkPlan({ root, write: true })
    expect(readFileSync(path.join(root, ".plan", "TRACKER.md"), "utf8")).toBe(first)
    expect(first).toBe(renderTracker(result))
  })

  it("accepts a frontier-slice id and derives its phase", () => {
    const root = makePlan([{ id: "T-M0-09" }, { id: "T-M0-09-F1", depends_on: ["T-M0-09"] }])
    expect(checkPlan({ root }).errors).toEqual([])
  })

  it.each(["T-M0-09-G1", "T-M0-09-F", "T-M0-09-F1a", "T-M0-09-f1", "T-M0-09-F1-F2"])("still rejects malformed id %s", (id) => {
    const root = makePlan([{ id }])
    expect(checkPlan({ root }).errors).toContainEqual(expect.stringContaining(`invalid id "${id}"`))
  })

  it("does not widen the priority vocabulary", () => {
    const root = makePlan([{ id: "T-M0-09-F1", priority: "high" }])
    expect(checkPlan({ root }).errors).toContainEqual(expect.stringContaining('invalid priority "high"'))
  })

  it("sorts a slice after its parent and before the next sibling, by numeric slice", () => {
    const ids = ["T-M0-10", "T-M0-09-F10", "T-M0-09-F2", "T-M0-09a", "T-M0-09", "T-M0-EXIT"]
    const order = ids.map((id) => ({ id, phase: "M0" })).sort(compareTasks).map((t) => t.id)
    expect(order).toEqual(["T-M0-09", "T-M0-09-F2", "T-M0-09-F10", "T-M0-09a", "T-M0-10", "T-M0-EXIT"])
  })
})

describe("check-plan federation: V1 schema", () => {
  it("accepts a valid .tasks root", () => {
    expect(checkPlan({ root: makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01" })) }).errors).toEqual([])
  })

  it("rejects an invalid .tasks id", () => {
    const root = makePlan([], own({ id: "T-TRK-1", epic: "TRK" }, { id: "T-ZZZ-01", epic: "TRK" }))
    const errors = errorsOf(root)
    expect(errors).toContainEqual(expect.stringContaining('invalid id "T-TRK-1"'))
    expect(errors).toContainEqual(expect.stringContaining('invalid id "T-ZZZ-01"'))
  })

  it("rejects a .tasks task whose phase is not its epic and one filed outside its epic directory", () => {
    const root = makePlan([], own({ id: "T-TRK-01", phase: "BUG" }, { id: "T-TRK-02", epic: "BUG" }))
    const errors = errorsOf(root)
    expect(errors).toContainEqual(expect.stringContaining("phase \"BUG\" must equal the id's epic TRK"))
    expect(errors).toContainEqual(expect.stringContaining("is filed outside .tasks/epics/TRK/tasks/"))
  })

  it("requires the .tasks-only fields in .tasks tasks and forbids them in .plan tasks", () => {
    const missing = makePlan([], own({ id: "T-TRK-01", fulfils: undefined }))
    expect(errorsOf(missing)).toContainEqual(expect.stringContaining("missing required field fulfils"))
    for (const field of ["decision", "findings", "fulfils", "relates"]) {
      const root = makePlan([{ id: "T-M0-01", [field]: [] }])
      expect(errorsOf(root)).toContainEqual(expect.stringContaining(`field ${field} is only valid in .tasks tasks`))
    }
  })

  it("requires a decision and a finding, except that an EXIT task may close none", () => {
    const root = makePlan([], own({ id: "T-TRK-01", decision: [], findings: [] }))
    const errors = errorsOf(root)
    expect(errors).toContainEqual(expect.stringContaining("decision must cite at least one D-NN"))
    expect(errors).toContainEqual(expect.stringContaining("findings must name at least one finding"))
    const exit = makePlan([], { tasks: [{ id: "T-TRK-01" }], exit: { findings: [] } })
    expect(errorsOf(exit)).toEqual([])
    const exitWithoutDecision = makePlan([], { tasks: [{ id: "T-TRK-01" }], exit: { findings: [], decision: [] } })
    expect(errorsOf(exitWithoutDecision)).toContainEqual(expect.stringContaining("decision must cite at least one D-NN"))
  })

  it.each([
    ["lane", { lane: "bogus" }, 'invalid lane "bogus"'],
    ["status", { status: "almost-done" }, 'invalid status "almost-done"'],
    ["size", { size: "XL" }, 'invalid size "XL"'],
    ["priority", { priority: "high" }, 'invalid priority "high"'],
    ["title", { title: "" }, "title must be a non-empty string"],
    ["array field", { touches: "not-an-array" }, "touches must be an array of strings"],
    ["findings array", { findings: "T1" }, "findings must be an array of strings"],
    ["owner of an active task", { status: "in-progress", owner: null }, "in-progress tasks must have an owner"],
    ["claimed_at of a claimed task", { status: "claimed", owner: "a", claimed_at: null }, "claimed tasks must have claimed_at"],
    ["gate of a needs-human task", { status: "needs-human", human_gate: null }, "needs-human tasks must have a human_gate"],
    ["ccr shape", { ccr: "CCR-7" }, 'invalid ccr "CCR-7"'],
    ["ccr with two digits", { ccr: "CCR-EL-99" }, 'invalid ccr "CCR-EL-99"'],
    ["ccr with four digits", { ccr: "CCR-EL-1234" }, 'invalid ccr "CCR-EL-1234"'],
    ["ccr with five digits", { ccr: "CCR-EL-12345" }, 'invalid ccr "CCR-EL-12345"'],
  ])("rejects a .tasks task with a bad %s", (_label, fields, message) => {
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", ...fields })))).toContainEqual(expect.stringContaining(message))
  })

  it("rejects a .tasks task whose file name does not start with its id", () => {
    const root = makePlan([], own({ id: "T-TRK-01" }))
    const dir = path.join(root, ".tasks", "epics", "TRK", "tasks")
    renameSync(path.join(dir, "T-TRK-01-fixture.md"), path.join(dir, "T-TRK-09-fixture.md"))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("id T-TRK-01 does not match the filename prefix"))
  })

  it("rejects an epic README without the '# <EPIC> — <title>' heading", () => {
    const root = makePlan([], own({ id: "T-TRK-01" }))
    writeFileSync(path.join(root, ".tasks", "epics", "TRK", "README.md"), "no heading here\n")
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("README h1 must be '# <EPIC> — <title>'"))
  })

  it("rejects an unknown epic directory and a README whose epic differs from its directory", () => {
    const root = makePlan([], own({ id: "T-TRK-01" }))
    mkdirSync(path.join(root, ".tasks", "epics", "ZZZ"), { recursive: true })
    writeFileSync(path.join(root, ".tasks", "epics", "ZZZ", "README.md"), "# ZZZ — Unknown\n")
    mkdirSync(path.join(root, ".tasks", "epics", "BUG"), { recursive: true })
    writeFileSync(path.join(root, ".tasks", "epics", "BUG", "README.md"), "# FLOW — Wrong\n")
    const errors = errorsOf(root)
    expect(errors).toContainEqual(expect.stringContaining("unknown epic ZZZ"))
    expect(errors).toContainEqual(expect.stringContaining("README epic FLOW does not match directory BUG"))
  })

  it("orders epics by the id regex, which the loader exports", () => {
    expect(EPIC_ORDER).toEqual([
      "TRK", "BUG", "FLOW", "REF", "BLT", "VAL", "NAME", "RUN", "PIPE", "CLAIM", "CHK", "OUT", "SRC",
      "ARC", "PAN", "VERD", "FORM", "ORCL", "CARR",
    ])
  })

  it("behaves exactly as before when .tasks is absent", () => {
    const root = makePlan([{ id: "T-M0-01" }])
    expect(loadPlan(root).hasTasksRoot).toBe(false)
    const result = checkPlan({ root, write: true })
    expect(result.errors).toEqual([])
    expect(() => readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")).toThrow()
  })
})

describe("check-plan federation: V2 unique ids and CCRs across roots", () => {
  it("rejects a duplicate id across roots", () => {
    const root = makePlan([{ id: "T-TRK-01" }], own({ id: "T-TRK-01" }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("duplicate id T-TRK-01"))
  })

  it("rejects a duplicate CCR across roots", () => {
    const root = makePlan([{ id: "T-M0-01", status: "claimed", owner: "a", claimed_at: "2026-10-01", ccr: "CCR-EL-901" }], own({ id: "T-TRK-01", ccr: "CCR-EL-901" }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("duplicate ccr CCR-EL-901 (also T-M0-01)"))
  })

  const withRegister = (root: string, text: string) => {
    mkdirSync(path.join(root, "spec"), { recursive: true })
    writeFileSync(path.join(root, "spec", "README.md"), text)
  }
  const ccrErrors = (root: string) => errorsOf(root).filter((message) => message.includes("ccr") || message.includes("CCR-EL"))

  it("accepts a reservation below the register high-water mark in every status (out-of-order merges)", () => {
    for (const status of ["todo", "claimed", "review", "done"]) {
      const root = makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-199", status, owner: "a", claimed_at: "2026-10-01" }))
      withRegister(root, "CCR-EL-201 — T-BLT-05 (registered first)\n")
      expect(ccrErrors(root)).toEqual([])
    }
  })

  it("accepts a reservation equal to a registered number whose entry names the same task", () => {
    const root = makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-199", status: "done" }))
    withRegister(root, "CCR-EL-201 — T-BLT-05 (x)\nCCR-EL-199 — T-TRK-01 (own entry)\n")
    expect(ccrErrors(root)).toEqual([])
  })

  it("rejects a reservation already registered by another task", () => {
    const root = makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-199", status: "review", owner: "a", claimed_at: "2026-10-01" }))
    withRegister(root, "CCR-EL-199 — T-CHK-12 (someone else)\n")
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("CCR-EL-199 is already registered by T-CHK-12"))
  })

  it("accepts the three-digit boundary CCR-EL-999 and rejects a four-digit reservation as malformed", () => {
    expect(ccrErrors(makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-999" })))).toEqual([])
    expect(ccrErrors(makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-1234" })))).toEqual([expect.stringContaining('invalid ccr "CCR-EL-1234"')])
  })

  it("rejects a reservation against a register that lists the number twice, naming the FIRST row's owner", () => {
    const root = makePlan([], own({ id: "T-TRK-03", ccr: "CCR-EL-199" }))
    withRegister(root, "CCR-EL-199 — T-CHK-12 (first row)\nCCR-EL-199 — T-BLT-05 (second row)\n")
    const errors = ccrErrors(root)
    expect(errors).toContainEqual(expect.stringContaining("CCR-EL-199 is already registered by T-CHK-12"))
    expect(errors.some((message) => message.includes("T-BLT-05"))).toBe(false)
  })

  it("still rejects a duplicate reservation below the high-water mark", () => {
    const root = makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-199" }, { id: "T-TRK-02", ccr: "CCR-EL-199" }))
    withRegister(root, "CCR-EL-201 — T-BLT-05 (x)\n")
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("duplicate ccr CCR-EL-199 (also T-TRK-01)"))
  })
})

describe("check-plan federation: V3 dependencies across roots", () => {
  it("resolves a .plan task depending on a .tasks task, and a .tasks task depending on a .plan task", () => {
    const missing = makePlan([{ id: "T-M0-01", depends_on: ["T-TRK-01"] }], own({ id: "T-TRK-01", depends_on: ["T-M0-02"] }))
    expect(errorsOf(missing)).toContainEqual(expect.stringContaining("missing dependency T-M0-02"))
    expect(errorsOf(missing)).not.toContainEqual(expect.stringContaining("missing dependency T-TRK-01"))
    const ok = makePlan([{ id: "T-M0-01", depends_on: ["T-TRK-01"] }, { id: "T-M0-02" }], own({ id: "T-TRK-01", depends_on: ["T-M0-02"] }))
    expect(errorsOf(ok)).toEqual([])
  })

  it("reports a cycle that runs through a .plan task", () => {
    const root = makePlan([{ id: "T-M0-01", depends_on: ["T-TRK-01"] }], own({ id: "T-TRK-01", depends_on: ["T-M0-01"] }))
    expect(errorsOf(root)).toContainEqual(expect.stringMatching(/^dependency cycle: .*T-M0-01.*T-TRK-01/))
  })

  it("rejects a done task depending on a non-done one, in both directions", () => {
    const planDone = makePlan([{ id: "T-M0-01", status: "done", depends_on: ["T-TRK-01"] }], own({ id: "T-TRK-01" }))
    expect(errorsOf(planDone)).toContainEqual(expect.stringContaining("done task depends on T-TRK-01 (todo)"))
    const ownDone = makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01", status: "done", depends_on: ["T-M0-01"] }))
    expect(errorsOf(ownDone)).toContainEqual(expect.stringContaining("done task depends on T-M0-01 (todo)"))
  })

  it("classifies a cycle by the root that owns it", () => {
    const planOnly = validatePlan(loadPlan(makePlan([{ id: "T-M0-01", depends_on: ["T-M0-02"] }, { id: "T-M0-02", depends_on: ["T-M0-01"] }], own({ id: "T-TRK-01" }))))
    expect(planOnly.planErrors).toEqual(["dependency cycle: T-M0-01 -> T-M0-02 -> T-M0-01"])
    expect(planOnly.tasksErrors).toEqual([])
    const crossing = validatePlan(loadPlan(makePlan([{ id: "T-M0-01", depends_on: ["T-TRK-01"] }], own({ id: "T-TRK-01", depends_on: ["T-M0-01"] }))))
    expect(crossing.planErrors).toEqual([])
    expect(crossing.tasksErrors).toContainEqual(expect.stringContaining("dependency cycle"))
  })

  it("splits errors and warnings by the root that owns them", () => {
    const planBroken = validatePlan(loadPlan(makePlan([{ id: "T-M0-01", depends_on: ["T-M0-99"] }], own({ id: "T-TRK-01" }))))
    expect(planBroken.planErrors).toHaveLength(1)
    expect(planBroken.tasksErrors).toEqual([])
    const ownBroken = validatePlan(loadPlan(makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01", depends_on: ["T-M0-99"] }))))
    expect(ownBroken.planErrors).toEqual([])
    expect(ownBroken.tasksErrors).toEqual([".tasks/epics/TRK/tasks/T-TRK-01-fixture.md: missing dependency T-M0-99"])
    const gated = validatePlan(loadPlan(makePlan([{ id: "T-M0-01" }], { tasks: [{ id: "T-TRK-01", human_gate: "H-14" }], gates: [{ id: "H-14", resolved: false }] })))
    expect(gated.planWarnings).toEqual([])
    expect(gated.tasksWarnings).toEqual(["T-TRK-01 waits on human gate H-14"])
  })

  it("rejects a .tasks task that depends on itself", () => {
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", depends_on: ["T-TRK-01"] })))).toContainEqual(expect.stringContaining("depends on itself"))
  })
})

describe("check-plan federation: V4 decisions", () => {
  it("rejects an unknown decision", () => {
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", decision: ["D-77"] })))).toContainEqual(expect.stringContaining("decision D-77 has no record"))
  })

  it("rejects a superseded decision on an open task and accepts it on a done one", () => {
    const decisions = [{ id: "D-01", status: "superseded" }]
    const open = makePlan([], { tasks: [{ id: "T-TRK-01" }], decisions })
    expect(errorsOf(open)).toContainEqual(expect.stringContaining("decision D-01 is superseded"))
    const done = makePlan([], { tasks: [{ id: "T-TRK-01", status: "done" }], exit: { status: "done" }, decisions })
    expect(errorsOf(done)).toEqual([])
  })

  it("rejects a decision record that is neither decided nor superseded, and a task that cites it", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01" }], decisions: [{ id: "D-01", status: "draft" }] })
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("status must be decided or superseded"))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining('decision D-01 is "draft", not decided'))
  })
})

describe("check-plan federation: V5 findings coverage", () => {
  it("rejects a finding that no task closes and a task naming an unknown finding", () => {
    const uncovered = makePlan([], { tasks: [{ id: "T-TRK-01" }], findings: ["T1", "T2"] })
    expect(errorsOf(uncovered)).toContainEqual(expect.stringContaining("finding T2 is not closed by any task"))
    const unknown = makePlan([], own({ id: "T-TRK-01", findings: ["T1", "B9"] }))
    expect(errorsOf(unknown)).toContainEqual(expect.stringContaining("unknown finding B9"))
  })

  it("does not count a dropped task as closing a finding", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01", status: "dropped" }] })
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("finding T1 is not closed by any task"))
  })

  it("requires T-TRK-EXIT, and requires it to depend on every finding-closing task", () => {
    const missingExit = makePlan([], { tasks: [{ id: "T-TRK-01" }], exit: false })
    expect(errorsOf(missingExit)).toContainEqual(expect.stringContaining("T-TRK-EXIT is missing"))
    const shortExit = makePlan([], { tasks: [{ id: "T-TRK-01" }, { id: "T-TRK-02" }], exit: { depends_on: ["T-TRK-01"] } })
    expect(errorsOf(shortExit)).toContainEqual(expect.stringContaining("T-TRK-EXIT does not (transitively) depend on T-TRK-02"))
  })

  it("requires each non-TRK epic to have an exit that depends on every task of the epic", () => {
    const noExit = makePlan([], own({ id: "T-BUG-01" }))
    expect(errorsOf(noExit)).toContainEqual(expect.stringContaining(".tasks/epics/BUG: missing T-BUG-EXIT"))
    const shortExit = makePlan([], { tasks: [{ id: "T-BUG-01" }, { id: "T-BUG-02" }, { id: "T-BUG-EXIT", findings: [], depends_on: ["T-BUG-01"] }] })
    expect(errorsOf(shortExit)).toContainEqual(expect.stringContaining("epic exit does not depend on T-BUG-02"))
  })
})

describe("T-P6-121: programmes of the .tasks root", () => {
  /** R1: T-TRK-01 closes T1, T-TRK-EXIT waits for it. R2: T-PAN-01 closes R01.1, T-PAN-EXIT and T-ARC-EXIT wait for it. */
  const twoProgrammes = (options: { task?: Record<string, unknown>; trkExit?: Record<string, unknown>; arcExit?: Record<string, unknown> | false; extra?: Array<Record<string, unknown>>; findings?: string[]; findingsR2?: string[] } = {}) =>
    makePlan([], {
      tasks: [
        { id: "T-TRK-01" },
        { id: "T-PAN-01", findings: ["R01.1"], ...options.task },
        { id: "T-PAN-EXIT", findings: [], depends_on: ["T-PAN-01"] },
        ...(options.arcExit === false ? [] : [{ id: "T-ARC-EXIT", findings: [], depends_on: ["T-PAN-EXIT"], ...options.arcExit }]),
        ...(options.extra ?? []),
      ],
      exit: { depends_on: ["T-TRK-01"], ...options.trkExit },
      findings: options.findings ?? ["T1"],
      findingsR2: options.findingsR2 ?? ["R01.1"],
    })
  const registerPath = (root: string, name: string) => path.join(root, ".tasks", name)

  it("declares the two programmes, and every epic belongs to exactly one", () => {
    expect(PROGRAMMES.map(({ id, register, exit }) => [id, register, exit])).toEqual([
      ["R1", ".tasks/FINDINGS.md", "T-TRK-EXIT"],
      ["R2", ".tasks/FINDINGS-R2.md", "T-ARC-EXIT"],
    ])
    expect(EPIC_ORDER).toEqual(PROGRAMMES.flatMap(({ epics }) => epics))
    expect(new Set(EPIC_ORDER).size).toBe(EPIC_ORDER.length)
  })

  it("accepts programme R2 beside R1, and an R id with a letter", () => {
    expect(errorsOf(twoProgrammes())).toEqual([])
    expect(errorsOf(twoProgrammes({ task: { findings: ["R01.1b"] }, findingsR2: ["R01.1b"] }))).toEqual([])
  })

  it("rejects an R finding that no task closes", () => {
    expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", "R01.2"] }))).toEqual([".tasks/FINDINGS-R2.md: finding R01.2 is not closed by any task"])
  })

  it("requires T-ARC-EXIT to depend on every task that closes an R finding", () => {
    const errors = errorsOf(twoProgrammes({ extra: [{ id: "T-ARC-01", findings: ["R01.1"] }] }))
    expect(errors).toEqual([expect.stringMatching(/T-ARC-EXIT-fixture\.md: T-ARC-EXIT does not \(transitively\) depend on T-ARC-01$/)])
  })

  it("still requires T-TRK-EXIT to depend on every T, B and C closer, and on nothing of R2", () => {
    const closers = [{ id: "T-TRK-02", findings: ["B1"] }, { id: "T-TRK-03", findings: ["C01.1"] }]
    const all = ["T-TRK-01", "T-TRK-02", "T-TRK-03"]
    const plan = (depends_on: string[]) => twoProgrammes({ extra: closers, findings: ["T1", "B1", "C01.1"], trkExit: { depends_on } })
    expect(errorsOf(plan(all))).toEqual([])
    for (const removed of all) {
      expect(errorsOf(plan(all.filter((id) => id !== removed)))).toEqual([expect.stringMatching(new RegExp(`T-TRK-EXIT does not \\(transitively\\) depend on ${removed}$`))])
    }
  })

  it("keeps a done T-TRK-EXIT valid beside open R2 closers", () => {
    const root = makePlan([], {
      tasks: [
        { id: "T-TRK-01", status: "done" },
        { id: "T-PAN-01", findings: ["R01.1"] },
        { id: "T-PAN-EXIT", findings: [], depends_on: ["T-PAN-01"] },
        { id: "T-ARC-EXIT", findings: [], depends_on: ["T-PAN-EXIT"] },
      ],
      exit: { status: "done", depends_on: ["T-TRK-01"] },
      findingsR2: ["R01.1"],
    })
    expect(errorsOf(root)).toEqual([])
  })

  it("rejects a task that closes a finding of the other programme, in both directions, and does not count it as a closer", () => {
    const r2InTrk = errorsOf(twoProgrammes({ extra: [{ id: "T-TRK-02", findings: ["T1", "R01.1"] }], trkExit: { depends_on: ["T-TRK-01", "T-TRK-02"] } }))
    expect(r2InTrk).toEqual([expect.stringContaining("finding R01.1 belongs to programme R2 (.tasks/FINDINGS-R2.md), but epic TRK is in programme R1")])
    const r1InPan = errorsOf(twoProgrammes({ findings: ["T1", "C01.1"], task: { findings: ["R01.1", "C01.1"] } }))
    expect(r1InPan).toEqual([
      expect.stringContaining("finding C01.1 belongs to programme R1 (.tasks/FINDINGS.md), but epic PAN is in programme R2"),
      ".tasks/FINDINGS.md: finding C01.1 is not closed by any task",
    ])
  })

  it("names the task's own register for an unknown finding", () => {
    expect(errorsOf(twoProgrammes({ task: { findings: ["R01.1", "R09.9"] } }))).toEqual([expect.stringContaining("unknown finding R09.9 (not in .tasks/FINDINGS-R2.md)")])
  })

  it("rejects an epic that is in no programme beside an active R2", () => {
    const root = twoProgrammes()
    mkdirSync(path.join(root, ".tasks", "epics", "HOOK"), { recursive: true })
    writeFileSync(path.join(root, ".tasks", "epics", "HOOK", "README.md"), "# HOOK — No programme\n")
    expect(errorsOf(root)).toEqual([expect.stringContaining("unknown epic HOOK (known: TRK, ")])
  })

  it("rejects an id in the wrong register, one present in two registers, and one listed twice in a register", () => {
    expect(errorsOf(twoProgrammes({ findings: ["T1", "R02.1"] }))).toEqual([".tasks/FINDINGS.md: finding R02.1 is not a programme R1 id"])
    for (const id of ["C01.1", "B1", "T2"]) {
      expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", id] }))).toEqual([`.tasks/FINDINGS-R2.md: finding ${id} is not a programme R2 id`])
    }
    expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", "T1"] }))).toContain(".tasks/FINDINGS-R2.md: finding T1 is already in .tasks/FINDINGS.md")
    expect(errorsOf(twoProgrammes({ findings: ["T1", "R01.1"] }))).toContain(".tasks/FINDINGS-R2.md: finding R01.1 is already in .tasks/FINDINGS.md")
    expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", "R01.1"] }))).toEqual([".tasks/FINDINGS-R2.md: duplicate finding R01.1"])
  })

  it("rejects a malformed R id instead of skipping its row", () => {
    for (const id of ["R1.1", "R01", "R001.1"]) {
      expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", id] }))).toEqual([`.tasks/FINDINGS-R2.md: malformed finding id ${id} (R<cc>.<n>, optional letter)`])
    }
    // a row of another shape is no finding, as before the programmes (only R ids are new)
    expect(errorsOf(twoProgrammes({ findings: ["T1", "C1.1"] }))).toEqual([])
  })

  it("asks nothing of a dormant programme, and a register and an exit of an active one", () => {
    const dormant = makePlan([], own({ id: "T-TRK-01" }))
    expect(errorsOf(dormant)).toEqual([])
    expect([...loadPlan(dormant).activeProgrammes]).toEqual(["R1"])

    const noRegister = twoProgrammes()
    rmSync(registerPath(noRegister, "FINDINGS-R2.md"))
    expect(errorsOf(noRegister)).toContain(".tasks/FINDINGS-R2.md: missing finding register")
    expect(errorsOf(twoProgrammes({ arcExit: false }))).toEqual(["T-ARC-EXIT is missing (it closes the programme)"])

    // one epic directory without a task already makes the programme active
    mkdirSync(path.join(dormant, ".tasks", "epics", "CARR"), { recursive: true })
    writeFileSync(path.join(dormant, ".tasks", "epics", "CARR", "README.md"), "# CARR — Empty\n")
    expect(errorsOf(dormant)).toEqual([".tasks/FINDINGS-R2.md: missing finding register", "T-ARC-EXIT is missing (it closes the programme)"])
  })

  it("treats R1 by the same rule: dormant without its epics, and its register required with them", () => {
    const onlyR2 = makePlan([], {
      tasks: [{ id: "T-ARC-01", findings: ["R00.1"] }, { id: "T-ARC-EXIT", findings: [], depends_on: ["T-ARC-01"] }],
      exit: false,
      findingsR2: ["R00.1"],
    })
    rmSync(registerPath(onlyR2, "FINDINGS.md"))
    expect(errorsOf(onlyR2)).toEqual([])
    const noRegister = twoProgrammes()
    rmSync(registerPath(noRegister, "FINDINGS.md"))
    expect(errorsOf(noRegister)).toContain(".tasks/FINDINGS.md: missing finding register")
  })

  it("does not hide the findings of a register whose epics are all gone", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01" }], findingsR2: ["R01.1"] })
    expect(errorsOf(root)).toEqual([".tasks/FINDINGS-R2.md: finding R01.1 is not closed by any task"])
  })

  it("requires the exit of an R2 epic to depend on every task of the epic", () => {
    const errors = errorsOf(twoProgrammes({ extra: [{ id: "T-PAN-02", findings: ["R01.1"] }], arcExit: { depends_on: ["T-PAN-EXIT", "T-PAN-02"] } }))
    expect(errors).toEqual([expect.stringContaining("epic exit does not depend on T-PAN-02")])
  })

  it("names every closer missing from a programme's exit, and accepts an exit that closes a finding itself", () => {
    const extra = [{ id: "T-ARC-01", findings: ["R01.1"] }, { id: "T-ARC-02", findings: ["R01.1"] }]
    expect(errorsOf(twoProgrammes({ extra }))).toEqual([expect.stringMatching(/T-ARC-EXIT does not \(transitively\) depend on T-ARC-01, T-ARC-02$/)])
    expect(errorsOf(twoProgrammes({ findingsR2: ["R01.1", "R00.1"], arcExit: { findings: ["R00.1"] } }))).toEqual([])
  })

  it("counts an epic directory without a README as an epic directory", () => {
    const root = makePlan([], own({ id: "T-TRK-01" }))
    mkdirSync(path.join(root, ".tasks", "epics", "PAN"), { recursive: true })
    expect(errorsOf(root)).toContain(".tasks/FINDINGS-R2.md: missing finding register")
  })

  it("accepts a C id with a letter in R1's register", () => {
    expect(errorsOf(twoProgrammes({ findings: ["T1", "C01.1a"], extra: [{ id: "T-TRK-02", findings: ["C01.1a"] }], trkExit: { depends_on: ["T-TRK-01", "T-TRK-02"] } }))).toEqual([])
  })

  it("sorts the findings of a programme by id, not by register order", () => {
    const ids = ["R02.1", "R01.10", "R01.2"]
    const coverage = tasksTrackerSection(renderTasksTracker(loadPlan(twoProgrammes({ findingsR2: ids, task: { findings: ids } }))), "5. Findings coverage")
    expect([...coverage.matchAll(/^\| (R[\d.]+) \|/gm)].map((match) => match[1])).toEqual(["R01.2", "R01.10", "R02.1"])
  })

  it("shows each epic's programme in the totals and groups the findings coverage by programme", () => {
    const rendered = renderTasksTracker(loadPlan(twoProgrammes()))
    const totals = tasksTrackerSection(rendered, "1. Totals")
    expect(totals).toContain("| Epic | Programme | `todo` |")
    expect(totals).toContain("| [TRK](epics/TRK/README.md) | R1 | 2 |")
    expect(totals).toContain("| [PAN](epics/PAN/README.md) | R2 | 2 |")
    expect(totals).toContain("| **all** | — | 5 |")
    const widths = totals.split("\n").filter((line) => line.startsWith("|")).map((line) => line.split("|").length)
    expect(new Set(widths).size).toBe(1)
    const coverage = tasksTrackerSection(rendered, "5. Findings coverage")
    const [r1, r2] = coverage.split("### Programme R2")
    expect(r1).toContain("### Programme R1: `.tasks/FINDINGS.md`, closed by T-TRK-EXIT")
    expect(r1).toContain("| T1 | Summary of T1 | T-TRK-01 (`todo`) | open |")
    expect(r1).not.toContain("| R01.1 |")
    expect(r2).toContain(": `.tasks/FINDINGS-R2.md`, closed by T-ARC-EXIT")
    expect(r2).toContain("| R01.1 | Summary of R01.1 | T-PAN-01 (`todo`) | open |")
    expect(renderTasksTracker(loadPlan(makePlan([], own({ id: "T-TRK-01" }))))).not.toContain("Programme R2")
  })
})

describe("check-plan federation: V6 fulfils and V7 relates", () => {
  const fulfilling = (planTask: Record<string, unknown>, ownTask: Record<string, unknown> = {}, extraPlan: Array<Record<string, unknown>> = []) =>
    makePlan([{ id: "T-M0-02", ...planTask }, ...extraPlan], own({ id: "T-TRK-01", fulfils: ["T-M0-02"], ...ownTask }))

  it("accepts a paired claim with the same owner", () => {
    const root = fulfilling({ status: "claimed", owner: "a", claimed_at: "2026-10-01" }, { status: "claimed", owner: "a", claimed_at: "2026-10-01" })
    expect(errorsOf(root)).toEqual([])
  })

  it("rejects an active task whose fulfils target is held by another owner", () => {
    const root = fulfilling({ status: "claimed", owner: "b", claimed_at: "2026-10-01" }, { status: "claimed", owner: "a", claimed_at: "2026-10-01" })
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("active but fulfils T-M0-02 (claimed, owner b); claim both in one commit"))
  })

  it("rejects a done task whose target is not done, a dropped target and a target that is not a .plan task", () => {
    expect(errorsOf(fulfilling({}, { status: "done" }))).toContainEqual(expect.stringContaining("done but fulfils T-M0-02 (todo)"))
    expect(errorsOf(fulfilling({ status: "dropped" }))).toContainEqual(expect.stringContaining("fulfils T-M0-02, which is dropped"))
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", fulfils: ["T-NOPE-01"] })))).toContainEqual(expect.stringContaining("fulfils T-NOPE-01, which is not a .plan task"))
  })

  it("rejects a target whose not-done prerequisite is outside the closure, and accepts it inside", () => {
    const outside = fulfilling({ depends_on: ["T-M0-03"] }, {}, [{ id: "T-M0-03" }])
    expect(errorsOf(outside)).toContainEqual(expect.stringContaining("whose prerequisite T-M0-03 (todo) is not in this task's dependency closure"))
    const inside = fulfilling({ depends_on: ["T-M0-03"] }, { depends_on: ["T-M0-03"] }, [{ id: "T-M0-03" }])
    expect(errorsOf(inside)).toEqual([])
  })

  it("warns when a todo task fulfils a target someone else holds", () => {
    const result = checkPlan({ root: fulfilling({ status: "claimed", owner: "b", claimed_at: "2026-10-01" }) })
    expect(result.errors).toEqual([])
    expect(result.warnings).toContainEqual(expect.stringContaining("T-TRK-01 fulfils T-M0-02, which b holds (claimed)"))
  })

  it("rejects an unknown relates entry and accepts a task of either root", () => {
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", relates: ["T-NOPE-01"] })))).toContainEqual(expect.stringContaining("relates to unknown task T-NOPE-01"))
    expect(errorsOf(makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01", relates: ["T-M0-01"] })))).toEqual([])
  })
})

describe("check-plan federation: V8 static serialisation of shared files", () => {
  const shared = (left: string, right: string, extra: Record<string, unknown> = {}) =>
    makePlan([], own({ id: "T-TRK-01", touches: [left] }, { id: "T-TRK-02", touches: [right], ...extra }))

  it("rejects two open .tasks tasks that touch one file without an edge, and accepts them with one", () => {
    expect(errorsOf(shared("src/a.ts", "src/a.ts"))).toContainEqual(expect.stringContaining("unordered overlap: T-TRK-01 and T-TRK-02 both touch src/a.ts"))
    expect(errorsOf(shared("src/a.ts", "src/a.ts", { depends_on: ["T-TRK-01"] }))).toEqual([])
  })

  it("compares globs against paths", () => {
    expect(errorsOf(shared("src/**", "src/deep/a.ts"))).toContainEqual(expect.stringContaining("unordered overlap"))
  })

  it("exempts an append-only path", () => {
    expect(errorsOf(shared("spec/README.md", "spec/README.md"))).toEqual([])
    expect(errorsOf(shared("packages/tsir/src/index.ts", "packages/tsir/src/index.ts"))).toEqual([])
  })

  it("exempts a regenerated glob but not a hand-written file (D-11)", () => {
    expect(errorsOf(shared("fixtures/golden/tsir/**", "fixtures/golden/tsir/a.json"))).toEqual([])
    expect(errorsOf(shared("lean/TsLeanCorpus/**", "lean/TsLeanCorpus/A.lean"))).toEqual([])
    expect(errorsOf(shared("fixtures/golden/other/a.json", "fixtures/golden/other/a.json"))).toContainEqual(expect.stringContaining("unordered overlap"))
  })

  it("exempts the generality census (D-14) but not the qadi census, which stays exclusive", () => {
    const census = ".reports/tsl/census/generality/census.json"
    expect(errorsOf(shared(census, census))).toEqual([])
    expect(errorsOf(shared(".reports/tsl/census/generality/**", census))).toEqual([])
    expect(errorsOf(shared(".reports/tsl/census/qadi.json", ".reports/tsl/census/qadi.json"))).toContainEqual(
      expect.stringContaining("unordered overlap: T-TRK-01 and T-TRK-02 both touch .reports/tsl/census/qadi.json"),
    )
  })

  it("does not exempt the DRT mutation report, which stays exclusive (D-22)", () => {
    const report = ".reports/tsl/drt/mutation.json"
    expect(errorsOf(shared(report, report))).toContainEqual(expect.stringContaining(`unordered overlap: T-TRK-01 and T-TRK-02 both touch ${report}`))
  })

  it("ignores done and dropped tasks", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: ["a"] }, { id: "T-TRK-02", touches: ["a"], status: "done" }, { id: "T-TRK-03", touches: ["a"], status: "dropped" }))
    expect(errorsOf(root).filter((error) => error.includes("unordered overlap"))).toEqual([])
  })
})

describe("check-plan federation: V9 active overlap", () => {
  const active = { status: "in-progress", owner: "a", claimed_at: "2026-10-01" }

  it("warns about two active tasks sharing a file, without failing", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: ["src/a.ts"], ...active }, { id: "T-TRK-02", touches: ["src/a.ts"], depends_on: ["T-TRK-01"], ...active, owner: "b" }))
    const result = checkPlan({ root })
    expect(result.errors).toEqual([])
    expect(result.warnings).toContainEqual("active overlap: T-TRK-01 and T-TRK-02: src/a.ts")
  })

  it("warns about an active .tasks task sharing a file with an active .plan task, but not for append-only or regenerated files", () => {
    const planActive = { status: "claimed", owner: "p", claimed_at: "2026-10-01" }
    const hand = makePlan([{ id: "T-M0-01", touches: ["src/a.ts"], ...planActive }], own({ id: "T-TRK-01", touches: ["src/a.ts"], depends_on: ["T-M0-01"], ...active }))
    expect(checkPlan({ root: hand }).warnings).toContainEqual("active overlap: T-TRK-01 and T-M0-01: src/a.ts")
    const generated = makePlan([{ id: "T-M0-01", touches: ["fixtures/golden/tsir/**", "spec/README.md"], ...planActive }], own({ id: "T-TRK-01", touches: ["fixtures/golden/tsir/a.json", "spec/README.md"], ...active }))
    expect(checkPlan({ root: generated }).warnings).toEqual([])
  })

  it("keeps an overlapping task out of the eligible-now section", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: ["src/a.ts"], ...active }, { id: "T-TRK-02", touches: ["src/a.ts"], depends_on: ["T-TRK-01"] }, { id: "T-TRK-03", touches: ["src/c.ts"] }))
    const eligibleNow = tasksTrackerSection(renderTasksTracker(loadPlan(root)), "2. Eligible now")
    expect(eligibleNow).toContain("[T-TRK-03]")
    expect(eligibleNow).not.toContain("[T-TRK-02]")
    const blocked = makePlan([], own({ id: "T-TRK-01", touches: ["src/a.ts"], ...active }, { id: "T-TRK-02", touches: ["src/a.ts"], depends_on: ["T-TRK-01"] }))
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(blocked)), "2. Eligible now")).not.toContain("[T-TRK-02]")
  })

  it("keeps a task out of the eligible set when an active .plan task touches its file, but lets a regenerated glob through", () => {
    const planActive = { status: "claimed", owner: "p", claimed_at: "2026-10-01" }
    const hand = makePlan([{ id: "T-M0-01", touches: ["src/a.ts", "fixtures/golden/tsir/**"], ...planActive }], own({ id: "T-TRK-01", touches: ["src/a.ts"] }, { id: "T-TRK-02", touches: ["fixtures/golden/tsir/a.json"] }))
    const eligibleNow = tasksTrackerSection(renderTasksTracker(loadPlan(hand)), "2. Eligible now")
    expect(eligibleNow).not.toContain("[T-TRK-01]")
    expect(eligibleNow).toContain("[T-TRK-02]")
  })
})

describe("check-plan federation: V10 in-flight .plan claims", () => {
  const planActive = { status: "in-progress", owner: "p", claimed_at: "2026-10-01" }

  it("rejects an open .tasks task that touches an in-flight .plan task's file without waiting for it", () => {
    const root = makePlan([{ id: "T-M0-01", touches: ["src/a.ts"], ...planActive }], own({ id: "T-TRK-01", touches: ["src/a.ts"] }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("touches src/a.ts of in-flight T-M0-01 (p); add it to depends_on (D-01 V10)"))
  })

  it("accepts it once the task depends on the in-flight one, or when only an exempt file is shared", () => {
    const waits = makePlan([{ id: "T-M0-01", touches: ["src/a.ts"], ...planActive }], own({ id: "T-TRK-01", touches: ["src/a.ts"], depends_on: ["T-M0-01"] }))
    expect(errorsOf(waits)).toEqual([])
    const exempt = makePlan([{ id: "T-M0-01", touches: ["spec/README.md", "fixtures/golden/tsir/**"], ...planActive }], own({ id: "T-TRK-01", touches: ["spec/README.md", "fixtures/golden/tsir/a.json"] }))
    expect(errorsOf(exempt)).toEqual([])
  })

  it("accepts waiting for the active fulfiller instead of the fulfilled .plan task", () => {
    const active = { status: "claimed", owner: "p", claimed_at: "2026-10-01" }
    const root = makePlan(
      [{ id: "T-M0-01", touches: ["src/a.ts"], ...active }],
      own({ id: "T-TRK-01", fulfils: ["T-M0-01"], touches: ["src/a.ts"], ...active }, { id: "T-TRK-02", touches: ["src/a.ts"], depends_on: ["T-TRK-01"] }),
    )
    expect(errorsOf(root)).toEqual([])
  })
})

describe("check-plan federation: human gates", () => {
  it("reads a resolved gate from DECISIONS-NEEDED.md: no warning, and the task is eligible (H-13)", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01", human_gate: "H-13" }], gates: [{ id: "H-13", resolved: true }] })
    expect(checkPlan({ root }).warnings).toEqual([])
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(root)), "2. Eligible now")).toContain("[T-TRK-01]")
  })

  it("warns about an unresolved gate and keeps the task out of the eligible section", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01", human_gate: "H-14" }], gates: [{ id: "H-14", resolved: false }] })
    expect(checkPlan({ root }).warnings).toEqual(["T-TRK-01 waits on human gate H-14"])
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(root)), "2. Eligible now")).not.toContain("[T-TRK-01]")
  })
})

describe("check-plan federation: trackers", () => {
  const planTasks = [{ id: "T-M0-01" }, { id: "T-M0-02", depends_on: ["T-M0-01"] }]

  it("renders .plan/TRACKER.md byte-identically when no .tasks task is active", () => {
    const withTasks = makePlan(planTasks, own({ id: "T-TRK-01" }, { id: "T-TRK-02", status: "done" }))
    const without = makePlan(planTasks)
    expect(renderTracker(loadPlan(withTasks))).toBe(renderTracker(loadPlan(without)))
    expect(renderTracker(loadPlan(withTasks))).not.toContain("Active in .tasks")
  })

  it("adds the Active in .tasks section when a .tasks task is claimed, in progress or in review", () => {
    for (const status of ["claimed", "in-progress", "review"]) {
      const root = makePlan(planTasks, own({ id: "T-TRK-01", status, owner: "o", claimed_at: "2026-10-01", touches: ["src/x.ts", "src/y.ts"] }))
      const rendered = renderTracker(loadPlan(root))
      const section = rendered.slice(rendered.indexOf("## Active in .tasks"))
      expect(section).toContain("| ID | Task | Status | Owner | Touches |")
      expect(section).toContain(`| [T-TRK-01](../.tasks/epics/TRK/tasks/T-TRK-01-fixture.md) | Task T-TRK-01 | \`${status}\` | o | \`src/x.ts\`, \`src/y.ts\` |`)
    }
  })

  it("does not list a blocked or todo .tasks task", () => {
    const base = renderTracker(loadPlan(makePlan(planTasks)))
    const root = makePlan(planTasks, own({ id: "T-TRK-01", status: "blocked", owner: "o" }, { id: "T-TRK-02" }))
    expect(renderTracker(loadPlan(root))).toBe(base)
  })

  it("renders the nine sections and the regenerated-artifacts section of .tasks/TRACKER.md", () => {
    const root = makePlan(planTasks, own({ id: "T-TRK-01", depends_on: ["T-M0-01"], fulfils: ["T-M0-02"] }))
    const rendered = renderTasksTracker(loadPlan(root))
    for (const heading of ["1. Totals", "2. Eligible now", "3. External waits", "4. Fulfils ledger", "5. Findings coverage", "6. Waves", "7. Critical path", "8. Epics", "9. Warnings", "10. Regenerated artifacts"]) {
      expect(rendered).toContain(`## ${heading}`)
    }
    expect(tasksTrackerSection(rendered, "3. External waits")).toContain("| T-M0-01 | `todo` | — | T-TRK-01 |")
    expect(tasksTrackerSection(rendered, "4. Fulfils ledger")).toContain("| T-M0-02 | `todo` | T-TRK-01 | `todo` |")
    expect(tasksTrackerSection(rendered, "10. Regenerated artifacts")).toContain("`fixtures/golden/tsir/**`")
    expect(tasksTrackerSection(rendered, "7. Critical path")).toContain("T-TRK-01 → T-TRK-EXIT")
    expect(tasksTrackerSection(rendered, "6. Waves")).toContain("- **W0** — T-TRK-01")
  })

  it("lists the warnings in section 9", () => {
    const root = makePlan([], { tasks: [{ id: "T-TRK-01", human_gate: "H-14" }], gates: [{ id: "H-14", resolved: false }] })
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(root)), "9. Warnings")).toContain("- T-TRK-01 waits on human gate H-14")
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(makePlan([], own({ id: "T-TRK-01" })))), "9. Warnings")).toContain("_None._")
  })

  it("lists, in section 10, the open tasks that touch a regenerated artifact", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: ["fixtures/golden/tsir/a.json"] }))
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(root)), "10. Regenerated artifacts")).toMatch(/`fixtures\/golden\/tsir\/\*\*`[^\n]*\| T-TRK-01 \|/)
  })

  it("writes both trackers byte-identically and reports neither as stale", () => {
    const root = makePlan(planTasks, own({ id: "T-TRK-01" }))
    const result = checkPlan({ root, write: true })
    expect(result.stale).toEqual([])
    expect(readFileSync(path.join(root, ".plan", "TRACKER.md"), "utf8")).toBe(renderTracker(result))
    expect(readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")).toBe(renderTasksTracker(result))
    const first = readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")
    checkPlan({ root, write: true })
    expect(readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")).toBe(first)
    expect(checkPlan({ root }).stale).toEqual([])
  })

  it("does not write a tracker while there are errors", () => {
    const root = makePlan([{ id: "T-M0-01", depends_on: ["T-M0-99"] }], own({ id: "T-TRK-01" }))
    const result = checkPlan({ root, write: true })
    expect(result.errors).not.toEqual([])
    expect(() => readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")).toThrow()
    expect(() => readFileSync(path.join(root, ".plan", "TRACKER.md"), "utf8")).toThrow()
  })

  it("detects a stale tracker per file", () => {
    const root = makePlan(planTasks, own({ id: "T-TRK-01" }))
    checkPlan({ root, write: true })
    writeFileSync(path.join(root, ".plan", "TRACKER.md"), "stale\n")
    expect(checkPlan({ root }).stale).toEqual([".plan/TRACKER.md"])
    checkPlan({ root, write: true })
    writeFileSync(path.join(root, ".tasks", "TRACKER.md"), "stale\n")
    expect(checkPlan({ root }).stale).toEqual([".tasks/TRACKER.md"])
    rmSync(path.join(root, ".tasks", "TRACKER.md"))
    expect(checkPlan({ root }).stale).toEqual([".tasks/TRACKER.md"])
  })

  describe("command line", () => {
    it("treats a stale tracker as a warning by default and as an error with --check-trackers (both files)", () => {
      const root = makePlan(planTasks, own({ id: "T-TRK-01" }))
      checkPlan({ root, write: true })
      writeFileSync(path.join(root, ".plan", "TRACKER.md"), "stale\n")
      writeFileSync(path.join(root, ".tasks", "TRACKER.md"), "stale\n")
      const lenient = capture(() => checkPlanMain([], root))
      expect(lenient.code).toBe(0)
      expect(lenient.out).toEqual([
        "warn check-plan: warning: .plan/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`",
        "warn check-plan: warning: .tasks/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`",
        "log check-plan: 4 tasks valid (2 warning(s))",
      ])
      const strict = capture(() => checkPlanMain(["--check-trackers"], root))
      expect(strict.code).toBe(1)
      expect(strict.out).toEqual([
        "error check-plan: error: .plan/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`",
        "error check-plan: error: .tasks/TRACKER.md is stale; run `node scripts/check-plan.mjs --write`",
      ])
      expect(capture(() => checkPlanMain(["--write", "--check-trackers"], root))).toEqual({ code: 0, out: ["log check-plan: 4 tasks valid"] })
    })

    it("exits 1 on a validation error and on an unknown argument", () => {
      const root = makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01", depends_on: ["T-M0-99"] }))
      expect(capture(() => checkPlanMain([], root)).code).toBe(1)
      expect(capture(() => checkPlanMain(["--wat"], root))).toEqual({ code: 1, out: ["error check-plan: unknown argument(s): --wat"] })
    })
  })
})

describe("PROTOCOL §8 and the exported lists", () => {
  const protocol = readFileSync(path.join(repoRoot, ".plan", "PROTOCOL.md"), "utf8")
  const section8 = protocol.slice(protocol.indexOf("## 8. "), protocol.indexOf("## 9. "))

  it("names every APPEND_ONLY entry in §8", () => {
    for (const entry of APPEND_ONLY) expect(section8, entry).toContain(entry)
  })

  // PROTOCOL §8 "Append-only files": the backticked tokens that name a file. Templated tokens (`<area>`, `NN-<slug>`) are
  // extension points: each is a family of NEW files, so it overlaps nothing and is not an APPEND_ONLY entry.
  const appendOnlyParagraph = section8.slice(section8.indexOf("**Append-only files**"), section8.indexOf("**Regenerated artifacts**"))
  const namedFiles = [...appendOnlyParagraph.matchAll(/`([^`\s]+)`/g)]
    .map((match) => match[1] as string)
    .filter((token) => token.includes("/") || /\.(?:md|lean|toml|yaml|ts|mjs|json)$/.test(token))
  const TEMPLATED_EXTENSION_POINTS: Record<string, string> = {
    // one file per area, each new: two areas never edit the same file (the shared edit is the import line in es/index.ts, an entry)
    "packages/tsir/src/builtins/es/<area>.ts": "a new file per area of the ES catalogue",
    // library adapters, one new file per area, auto-loaded: no shared line
    "packages/front/src/registry/<area>.ts": "a new file per library area, auto-loaded",
    // one new file per CLI command, auto-loaded
    "packages/cli/src/commands/<name>.ts": "a new file per command, auto-loaded",
    // one new module per gate, auto-discovered by name (scripts/run-check.mjs is never edited)
    "scripts/check-steps/NN-<slug>.mjs": "a new module per gate, auto-discovered",
    // one new grid file per area
    "scripts/grids/<area>.mjs": "a new file per grid area",
  }

  it("every concrete append-only path PROTOCOL §8 names is an APPEND_ONLY entry", () => {
    expect(appendOnlyParagraph.length).toBeGreaterThan(200)
    expect(namedFiles.length).toBeGreaterThan(15)
    const concrete = namedFiles.filter((token) => !token.includes("<"))
    expect(concrete).toContain("packages/tsir/src/builtins/es/index.ts")
    for (const token of concrete) expect(APPEND_ONLY, token).toContain(token)
    // the allow-list is exactly the templated tokens §8 names: no rot in either direction
    expect(namedFiles.filter((token) => token.includes("<")).sort()).toEqual(Object.keys(TEMPLATED_EXTENSION_POINTS).sort())
    for (const token of Object.keys(TEMPLATED_EXTENSION_POINTS)) expect(APPEND_ONLY, token).not.toContain(token)
  })

  it("the catalogue index is an APPEND_ONLY entry", () => {
    expect(APPEND_ONLY).toContain("packages/tsir/src/builtins/es/index.ts")
    expect(section8).toContain("packages/tsir/src/builtins/es/index.ts")
  })

  it("lists exactly the seven regenerated globs of D-11 and D-14 and names each glob and generator in §8", () => {
    expect(REGENERATED.map((entry) => entry.glob)).toEqual([
      "fixtures/golden/tsir/**",
      "lean/TsLeanCorpus/**",
      "lean/TsLeanCorpus.lean",
      "packages/cli/test/golden/corpus.report.digest.json",
      ".plan/TRACKER.md",
      ".tasks/TRACKER.md",
      ".reports/tsl/census/generality/**",
    ])
    expect(REGENERATED.at(-1)).toEqual({ glob: ".reports/tsl/census/generality/**", generator: "node scripts/tsl-census.mjs --corpus generality", gate: "check-step 88" })
    expect(section8).toContain("Regenerated artifacts")
    for (const entry of REGENERATED) {
      expect(section8, entry.glob).toContain(entry.glob)
      expect(section8, entry.generator).toContain(entry.generator)
    }
  })

  it("names the DRT mutation report in §8 as outside the regenerated class, with its generator, gate and rules M1 to M5 (D-22, D-35)", () => {
    const start = section8.indexOf("**Not in the class: the DRT mutation report**")
    expect(start).toBeGreaterThan(section8.indexOf("**Regenerated artifacts**"))
    const note = section8.slice(start, section8.indexOf("### 8.1 "))
    for (const token of ["D-22", ".reports/tsl/drt/mutation.json", "node scripts/drt-mutation.mjs --jobs 3", "check-step 86", "--check-fresh", "an ordinary **exclusive** file"]) {
      expect(note, token).toContain(token)
    }
    const rules: Record<string, readonly string[]> = {
      M1: ["exit 1, read before the report is regenerated and on a branch whose base exits 0", "exit 2 (missing or malformed) is never fresh", "`node scripts/drt-mutation.mjs --check-fresh --scope program` decides, as check-step 86 runs it", "a task that changes only shared inputs owes no run", "it must exit 0 before a phase exit and before a release"],
      M2: ["before the generator is started", "§6 step 3(c) applies: `depends_on` that task and block"],
      M3: ["The implementer commits the report of a run made on the final branch rebased onto `main`", "generator exit 0", "*each result is what the default run gives that mutant under the inputs its key names.*", "The run is repeated if a later edit changes such a key or the mutant list", "`--jobs 3` by default, up to `--jobs 6`"],
      M4: ["on the rebased tree", "the run stands while `--check-fresh` exits 0", "never a hand merge", "A merge train never runs the generator: a conflict on the report, or a red step 86, takes the branch off the train"],
      M5: [
        "Only the generator writes the report, with the default profile, seed and cases and no `--only`; it is never hand-edited",
        "passes `--out` with a scratch path",
        "the script refuses it (exit 2) for `--only`, `--seed` and a non-default `--profile` or `--cases`",
        "Check-step 86 checks on the committed file (T-TRK-45): `selection` `[]`, `profile` `pr`, the default `seed`, `casesPerFunction` 200, `errors` 0, `survived` 0, no wrong or stale equivalence claim, `totals` equal to those of its `mutants`, and the mutant ids equal to `--list`",
      ],
    }
    for (const [rule, clauses] of Object.entries(rules)) {
      const line = note.split("\n").find((l) => l.startsWith(`- **${rule}.** `))
      for (const clause of clauses) expect(line, `${rule}: ${clause}`).toContain(clause)
    }
  })

  it("says in the .tasks README regenerated row that the DRT mutation report is not in the class (D-22)", () => {
    const readme = readFileSync(path.join(repoRoot, ".tasks", "README.md"), "utf8")
    const row = readme.split("\n").find((l) => l.startsWith("| Regenerated artifacts (D-11) |"))
    for (const token of [
      "The DRT mutation report `.reports/tsl/drt/mutation.json` is **not** in it (D-22): it is exclusive",
      "commits the report of `node scripts/drt-mutation.mjs --jobs 3` on its final branch, which repeats only the stale results (D-35)",
      "passes `--out` with a scratch path",
    ]) {
      expect(row, token).toContain(token)
    }
  })

  it("has §15 (federated task roots) and reviewer duty R4 in §9", () => {
    expect(protocol).toMatch(/^## 15\. Federated task roots/m)
    expect(protocol.slice(protocol.indexOf("## 9. "), protocol.indexOf("## 10. "))).toContain("R4")
  })
})

describe("the real repository", () => {
  it("loads both roots into one valid graph", () => {
    const result = checkPlan({ root: repoRoot })
    expect(result.errors).toEqual([])
    const roots = new Set(result.tasks.map((task: { root: string }) => task.root))
    expect([...roots].sort()).toEqual(["plan", "tasks"])
    // an active programme has all of its epics; a dormant one has none (T-P6-121)
    expect(result.activeProgrammes.has("R1")).toBe(true)
    expect([...result.epics.keys()].sort()).toEqual(PROGRAMMES.filter(({ id }) => result.activeProgrammes.has(id)).flatMap(({ epics }) => epics).sort())
  })

  it("orders the .plan phase exits after the epics that restore their ADRs (D-01 §3)", () => {
    const { tasksById } = validatePlan(loadPlan(repoRoot))
    const edges: Record<string, string[]> = {
      "T-P2-EXIT": ["T-BUG-04"],
      "T-P3-EXIT": ["T-FLOW-EXIT"],
      "T-P4-EXIT": ["T-VAL-EXIT"],
      "T-PS-EXIT": ["T-RUN-EXIT", "T-CLAIM-EXIT", "T-BUG-01", "T-BUG-02"],
      "T-P5-03c": ["T-RUN-01"],
    }
    for (const [id, waitsFor] of Object.entries(edges)) {
      expect(tasksById.get(id)?.depends_on, id).toEqual(expect.arrayContaining(waitsFor))
    }
  })
})

describe("check-plan federation: reviewer-pinned mutants (T-TRK-01 review)", () => {
  const active = { status: "claimed", owner: "p", claimed_at: "2026-10-01" }

  it("rejects a duplicate CCR between two .tasks tasks", () => {
    const root = makePlan([], own({ id: "T-TRK-01", ccr: "CCR-EL-901" }, { id: "T-TRK-02", ccr: "CCR-EL-901" }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("duplicate ccr CCR-EL-901 (also T-TRK-01)"))
  })

  it("does not let a task that does not wait for the fulfiller off V10", () => {
    const root = makePlan(
      [{ id: "T-M0-01", touches: ["src/a.ts"], ...active }],
      own({ id: "T-TRK-01", fulfils: ["T-M0-01"], touches: ["src/a.ts"], ...active }, { id: "T-TRK-02", touches: ["src/a.ts"] }),
    )
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("T-TRK-02"))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining("of in-flight T-M0-01"))
  })

  it("lists a task that depends on a done .plan task as eligible, and hides one whose fulfils target is held", () => {
    const ready = makePlan([{ id: "T-M0-01", status: "done" }], own({ id: "T-TRK-01", depends_on: ["T-M0-01"] }))
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(ready)), "2. Eligible now")).toContain("[T-TRK-01]")
    const held = makePlan([{ id: "T-M0-01", touches: ["src/held.ts"], ...active }], own({ id: "T-TRK-01", fulfils: ["T-M0-01"], touches: ["src/other.ts"] }))
    expect(tasksTrackerSection(renderTasksTracker(loadPlan(held)), "2. Eligible now")).not.toContain("[T-TRK-01]")
  })
})

describe("snippet lint (T-TRK-30)", () => {
  const TICKS = "`".repeat(3)
  /** A fenced block of the given language, each line verbatim. */
  const fenced = (lines: string[], language = "sh") => [`${TICKS}${language}`, ...lines, TICKS].join("\n")
  const lint = (lines: string[], language = "sh") => lintSnippets(fenced(lines, language), "doc.md")
  const GUARD = "git switch main || { rm -f a; rmdir b; echo \"no\"; exit 1; }"

  it("accepts a clean fence: own-line comments and a guarded git switch main", () => {
    expect(lint(["# from the primary checkout", "until mkdir a 2>/dev/null; do sleep 2; done", GUARD, "# release", "rm -f a; rmdir b"])).toEqual([])
    expect(lintSnippets("", "doc.md")).toEqual([])
    expect(lintSnippets("no fence here # a trailing; `comment`\ngit switch main\n", "doc.md")).toEqual([])
  })

  describe("rule (a): comment characters", () => {
    const hazards: Array<[string, string, string]> = [
      ["backtick", "# run `date` first", "backtick"],
      ["apostrophe", "# don't paste this", "apostrophe"],
      ["double quote", '# say "hi"', "double quote"],
      ["$(", "# value $(date)", "$("],
      ["semicolon", "# one; two", "semicolon (;)"],
      ["ampersand", "# one & two", "ampersand (&)"],
      ["pipe", "# one | two", "pipe (|)"],
      ["less-than", "# one < two", "less-than (<)"],
      ["greater-than", "# one > two", "greater-than (>)"],
    ]
    for (const [label, comment, named] of hazards) {
      it(`rejects ${label} in a comment line, naming it and the 1-based line`, () => {
        const errors = lint(["echo ok", comment])
        expect(errors).toHaveLength(1)
        expect(errors[0]).toMatch(/^doc\.md:3: /)
        expect(errors[0]).toContain(named)
      })
    }

    it("reports one error per offending comment line, naming every character on it", () => {
      const errors = lint(["# a ; b < c"])
      expect(errors).toHaveLength(1)
      expect(errors[0]).toContain("semicolon (;)")
      expect(errors[0]).toContain("less-than (<)")
    })

    it("flags an indented comment, and does not flag the same characters in code", () => {
      expect(lint(["   # one; two"])).toHaveLength(1)
      expect(lint(["git status; git log", "rm -f a; rmdir b", "echo a | cat > b < c & wait", 'echo "x" \'y\' `z` $(w)'])).toEqual([])
    })
  })

  describe("rule (b): trailing comment", () => {
    it("rejects a trailing comment but not a comment-only line or a # with no space before it", () => {
      const errors = lint(["node x.mjs # note"])
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatch(/^doc\.md:2: .*trailing comment/)
      expect(lint(["# note"])).toEqual([])
      expect(lint(["    # note"])).toEqual([])
      expect(lint(["echo ${#x}", "echo a#b"])).toEqual([])
    })

    it("rejects a tab before the # and ignores blank lines", () => {
      expect(lint(["echo x\t# note"])).toHaveLength(1)
      expect(lint(["", "   ", "echo x"])).toEqual([])
    })
  })

  describe("rule (c): git switch main", () => {
    it("rejects a bare switch and a guard without a brace, accepts a braced guard with exit 1", () => {
      const bare = lint(["git switch main"])
      expect(bare).toHaveLength(1)
      expect(bare[0]).toMatch(/^doc\.md:2: git switch main must be guarded/)
      expect(lint(["git switch main || exit 1"])).toHaveLength(1)
      expect(lint(["git switch main || { rm -f a; echo no; }"])).toHaveLength(1)
      expect(lint(["git switch main || { rm -f a; exit 1; }"])).toEqual([])
      expect(lint(["  " + GUARD])).toEqual([])
    })

    it("does not match another switch, and ignores a switch outside any fence", () => {
      expect(lint(["git switch -c topic", "git switch mainline", "git switch main-old", "git switch main/x"])).toEqual([])
      expect(lintSnippets(`git switch main\n${fenced(["echo ok"])}\ngit switch main\n`, "doc.md")).toEqual([])
    })
  })

  describe("fences", () => {
    it("lints sh, bash, zsh and shell fences, not other languages", () => {
      for (const language of ["sh", "bash", "zsh", "shell"]) expect(lint(["git switch main"], language), language).toHaveLength(1)
      for (const language of ["ts", "text", "shx", ""]) expect(lint(["git switch main", "# a; b"], language), language).toEqual([])
    })

    it("lints a fence indented under a list item and closes it at an indented closing fence", () => {
      const text = ["1. step", "", `   ${TICKS}sh`, "   # a; b", `   ${TICKS}`, "   git switch main"].join("\n")
      expect(lintSnippets(text, "doc.md")).toEqual([expect.stringMatching(/^doc\.md:4: .*semicolon/)])
    })

    it("ends the scan at the closing fence and scans a later fence again", () => {
      const text = [fenced(["echo ok"]), "# a; b `c`", "git switch main", fenced(["# x < y"])].join("\n")
      expect(lintSnippets(text, "doc.md")).toEqual([expect.stringMatching(/^doc\.md:7: .*less-than/)])
    })

    it("reports an unclosed fence at its opening line", () => {
      expect(lintSnippets(`intro\n${TICKS}sh\necho ok\n`, "doc.md")).toEqual(["doc.md:2: unclosed sh fence opened at line 2"])
      expect(lintSnippets(`${TICKS}bash\necho ok`, "doc.md")).toEqual(["doc.md:1: unclosed bash fence opened at line 1"])
    })

    it("handles CRLF files", () => {
      expect(lintSnippets(fenced(["# a; b"]).replaceAll("\n", "\r\n"), "doc.md")).toHaveLength(1)
      expect(lintSnippets(fenced(["echo ok"]).replaceAll("\n", "\r\n"), "doc.md")).toEqual([])
    })
  })

  describe("wired into check-plan", () => {
    const badReadme = `# Tasks\n\n${fenced(["# one; two", "git switch main"])}\n`
    const badProtocol = `# Protocol\n\n${fenced(["echo x # note"])}\n`
    const withDocs = (readme?: string, protocol?: string) => {
      const root = makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01" }))
      if (readme !== undefined) writeFileSync(path.join(root, ".tasks", "README.md"), readme)
      if (protocol !== undefined) writeFileSync(path.join(root, ".plan", "PROTOCOL.md"), protocol)
      return root
    }

    it("returns snippetErrors with the file names, reads both files, and is [] when they are absent or clean", () => {
      expect(checkPlan({ root: withDocs() }).snippetErrors).toEqual([])
      expect(checkPlan({ root: withDocs(fenced(["echo ok"]), fenced(["echo ok"])) }).snippetErrors).toEqual([])
      const both = checkPlan({ root: withDocs(badReadme, badProtocol) })
      expect(both.snippetErrors).toEqual([
        expect.stringMatching(/^\.plan\/PROTOCOL\.md:4: .*trailing comment/),
        expect.stringMatching(/^\.tasks\/README\.md:4: .*semicolon/),
        expect.stringMatching(/^\.tasks\/README\.md:5: git switch main must be guarded/),
      ])
      expect(checkPlan({ root: withDocs(badReadme) }).snippetErrors.map((error) => error.split(":")[0])).toEqual([".tasks/README.md", ".tasks/README.md"])
    })

    it("keeps snippet errors out of errors, so the render is unchanged", () => {
      const root = withDocs(badReadme, badProtocol)
      expect(checkPlan({ root, write: true }).errors).toEqual([])
      expect(checkPlan({ root }).stale).toEqual([])
    })

    it("main exits 1 with one check-plan error line per snippet error, and still writes both trackers with --write", () => {
      const root = withDocs(badReadme, badProtocol)
      const run = capture(() => checkPlanMain(["--write"], root))
      expect(run.code).toBe(1)
      expect(run.out).toHaveLength(3)
      expect(run.out.every((line) => line.startsWith("error check-plan: error: "))).toBe(true)
      expect(run.out.join("\n")).not.toContain("tasks valid")
      const plan = loadPlan(root)
      expect(readFileSync(path.join(root, ".plan", "TRACKER.md"), "utf8")).toBe(renderTracker(plan))
      expect(readFileSync(path.join(root, ".tasks", "TRACKER.md"), "utf8")).toBe(renderTasksTracker(plan, validatePlan(plan)))
      // the same run on the clean fixture succeeds, so the exit 1 above is the snippet lint alone
      expect(capture(() => checkPlanMain(["--write"], withDocs(fenced(["echo ok"]), fenced(["echo ok"]))))).toEqual({ code: 0, out: ["log check-plan: 3 tasks valid"] })
    })

    it("main without --write also exits 1 on a snippet error", () => {
      const root = withDocs(badReadme)
      capture(() => checkPlanMain(["--write"], withDocs()))
      expect(capture(() => checkPlanMain([], root)).code).toBe(1)
      expect(capture(() => checkPlanMain(["--check-trackers"], root)).code).toBe(1)
    })
  })

  describe("review probes (T-TRK-30 review): mutants the first cases left alive", () => {
    it("is linear on a long line with no # (the old trailing-comment pattern backtracked quadratically: 32 KB took 2 s)", () => {
      const started = Date.now()
      expect(lint(["echo " + "a ".repeat(20_000)])).toEqual([])
      expect(lint(["echo " + "a".repeat(40_000)])).toEqual([])
      expect(lint(["echo " + "a ".repeat(20_000) + "# note"])).toHaveLength(1)
      expect(Date.now() - started).toBeLessThan(1500)
    })

    it("closes a fence at a closing line that ends in a carriage return (CRLF), and reports bad lines of the CRLF fence only", () => {
      const text = [`${TICKS}sh`, "echo ok", TICKS, "# a; outside", `${TICKS}sh`, "# b; inside", TICKS].join("\r\n") + "\r\n"
      expect(lintSnippets(text, "doc.md")).toEqual([expect.stringMatching(/^doc\.md:6: .*semicolon/)])
    })

    it("reports errors of two separate fences, and of one fence in order", () => {
      const text = [fenced(["# a; b"]), "prose", fenced(["echo x # y", "git switch main"])].join("\n")
      expect(lintSnippets(text, "doc.md").map((error) => error.split(":")[1])).toEqual(["2", "6", "7"])
    })

    it("keeps a fence open at a fence-like line that carries an info string (only a bare closing fence closes it)", () => {
      expect(lintSnippets([`${TICKS}sh`, `${TICKS}ts`, "# a; b", TICKS].join("\n"), "doc.md")).toEqual([expect.stringMatching(/^doc\.md:3: .*semicolon/)])
    })

    it("flags a trailing comment with no space after the # and reports a nested fence-open line as content of the open fence", () => {
      expect(lint(["echo x #note", "echo y #"])).toHaveLength(2)
      expect(lintSnippets([`${TICKS}sh`, "echo ok", `${TICKS}sh`].join("\n"), "doc.md")).toEqual(["doc.md:1: unclosed sh fence opened at line 1"])
    })

    it("requires exit 1 in the guard, not any exit", () => {
      expect(lint(['git switch main || { echo "no"; exit 2; }'])).toHaveLength(1)
      expect(lint(['git switch main || { echo "no"; exit; }'])).toHaveLength(1)
    })

    it("accepts a second # inside a comment line, and $ or ${x} (no paren) in a comment", () => {
      expect(lint(["# note # more", "# value $HOME and ${x} and $1"])).toEqual([])
      expect(lint(["# value $(date)"])).toHaveLength(1)
    })

    it("accepts ${var#prefix}, $# and ${#arr} in code, and a # inside quotes (T-TRK-32: no longer a rule (b) false positive)", () => {
      expect(lint(["echo ${var#prefix} ${var##*/} $# ${#arr[@]}", 'if [ $# -eq 0 ]; then echo ${#1}; fi'])).toEqual([])
      expect(lint(['echo "a # b"'])).toEqual([])
    })

    it("a snippet error is reported even when the plan itself has validation errors (the two checks are independent)", () => {
      const root = makePlan([{ id: "T-M0-01", depends_on: ["T-M0-99"] }], own({ id: "T-TRK-01" }))
      writeFileSync(path.join(root, ".tasks", "README.md"), fenced(["# one; two"]))
      const result = checkPlan({ root })
      expect(result.errors.length).toBeGreaterThan(0)
      expect(result.snippetErrors).toHaveLength(1)
    })
  })

  describe("the real docs", () => {
    it("PROTOCOL.md and .tasks/README.md pass the lint, with sh fences present (the guard that fails the next bad edit)", () => {
      for (const file of [".plan/PROTOCOL.md", ".tasks/README.md"]) {
        const text = readFileSync(path.join(repoRoot, file), "utf8")
        expect(text.length, file).toBeGreaterThan(1000)
        expect(text.split(`${TICKS}sh`).length - 1, file).toBeGreaterThanOrEqual(2)
        expect(lintSnippets(text, file), file).toEqual([])
      }
    })

    it("the README claim guard prints a message before it exits", () => {
      const readme = readFileSync(path.join(repoRoot, ".tasks", "README.md"), "utf8")
      const guard = readme.split("\n").filter((line) => line.startsWith("grep -q '^status: todo$'"))
      expect(guard).toHaveLength(1)
      expect(guard[0]).toMatch(/echo "not claimable: the task is not status todo[^"]*"; exit 1; \}$/)
    })
  })
})

describe("snippet lint, quoting and spellings (T-TRK-32)", () => {
  const TICKS = "`".repeat(3)
  const fenced = (lines: string[], language = "sh", mark = TICKS, close = mark) => [`${mark}${language}`, ...lines, close].join("\n")
  const lint = (lines: string[], language = "sh") => lintSnippets(fenced(lines, language), "doc.md")
  const GUARD_TAIL = "|| { rm -f a; rmdir b; echo \"no\"; exit 1; }"
  const TRAILING = "a trailing comment: put the comment on its own line above the command"
  const lineOf = (error: string) => Number(error.split(":")[1])

  describe("quoting: a # inside a quote or escaped is not a comment", () => {
    it("echo \"a # b\", echo 'a # b', printf \"%s\" \"x # y\" and an escaped \\# are not flagged", () => {
      expect(lint(['echo "a # b"'])).toEqual([])
      expect(lint(["echo 'a # b'"])).toEqual([])
      expect(lint(['printf "%s" "x # y"'])).toEqual([])
      expect(lint(["echo a \\# b"])).toEqual([])
      expect(lint(["echo a\\ #b", "echo a\\ # b"])).toEqual([])
      expect(lint(['echo \\" "x # y"', "echo \\' \"x # y\""])).toEqual([])
      expect(lint(['echo "say \\" # still inside"'])).toEqual([])
      expect(lint(["echo 'one' \"two # three\" 'four # five'"])).toEqual([])
    })

    it("a real trailing comment is still flagged: after a bare word, after a closed quote, after two closed quotes", () => {
      expect(lint(["echo ok # note"])).toEqual([`doc.md:2: ${TRAILING}`])
      expect(lint(['echo "q" # note'])).toHaveLength(1)
      expect(lint(["echo 'q' # note"])).toHaveLength(1)
      expect(lint(["echo 'a' \"b\" # c"])).toHaveLength(1)
      expect(lint(['echo "a # b" # c'])).toHaveLength(1)
    })

    it("a single quote does not honour a backslash (it closes at the next quote), a double quote does", () => {
      expect(lint(["echo 'a\\' # b"])).toHaveLength(1)
      expect(lint(['echo "a\\" # b"'])).toEqual([])
      expect(lint(['echo "a\\\\" # b'])).toHaveLength(1)
    })

    it("an unbalanced quote at the end of the line is flagged when a # follows whitespace (the stricter T-TRK-30 reading)", () => {
      expect(lint(['echo "a # b'])).toHaveLength(1)
      expect(lint(["echo 'a # b"])).toHaveLength(1)
      expect(lint(["echo it's # b"])).toHaveLength(1)
      expect(lint(["echo it's fine", 'echo "open'])).toEqual([])
    })

    it("${#x}, $#, ${v#p} and a#b are not comments (a # glued to a word)", () => {
      expect(lint(["echo ${#x} $# ${v#p} a#b", 'echo "$#" \'${#x}\''])).toEqual([])
    })

    it("a # preceded by a tab, or at the start of the code after a quote, is a comment; a # inside a later quote is not", () => {
      expect(lint(["echo x\t# note"])).toHaveLength(1)
      expect(lint(['echo "a"# b'])).toEqual([])
      expect(lint(['echo "a" "# b" # c'])).toHaveLength(1)
    })

    it("a comment line still refuses a quote whatever the quote state (rule (a) is unchanged)", () => {
      expect(lint(['# echo "a # b"'])).toHaveLength(1)
      expect(lint(["# it's"])).toHaveLength(1)
    })
  })

  describe("heredocs: the body is data", () => {
    it("a body line holding #, a quote, a backtick or git switch main is not linted, and the terminator ends the body", () => {
      const body = ["a # b", "it's \"q\" `x`", "git switch main", "# a; b", "echo x # y", ""]
      expect(lint(["cat <<EOF", ...body, "EOF", "echo after"])).toEqual([])
      expect(lint(["cat <<'EOF'", ...body, "EOF"])).toEqual([])
      expect(lint(['cat <<"EOF"', ...body, "EOF"])).toEqual([])
      expect(lint(["cat <<\\EOF", ...body, "EOF"])).toEqual([])
      expect(lint(["cat > f <<-EOF", ...body.map((line) => `\t${line}`), "\t\tEOF"])).toEqual([])
    })

    it("the line after the terminator is linted again (errors with its own line number)", () => {
      for (const open of ["cat <<EOF", "cat <<'EOF'", 'cat <<"EOF"', "cat <<-EOF"]) {
        const errors = lint([open, "a # b", "EOF", "echo x # y", "git switch main"])
        expect(errors.map(lineOf), open).toEqual([5, 6])
      }
    })

    it("<<- trims leading tabs of the terminator, plain << does not", () => {
      expect(lint(["cat <<-EOF", "\tbody # x", "\t\tEOF", "echo ok"])).toEqual([])
      expect(lint(["cat <<EOF", "\tEOF", "x # y"])).toEqual(["doc.md:2: unterminated heredoc EOF opened at line 2"])
      expect(lint(["cat <<-EOF", "  EOF", "x # y"])).toEqual(["doc.md:2: unterminated heredoc EOF opened at line 2"])
    })

    it("the terminator is the whole line: a longer word or trailing text does not end the body", () => {
      expect(lint(["cat <<EOF", "EOFX", "x # y", "EOF", "echo ok"])).toEqual([])
      expect(lint(["cat <<EOF", "EOF ", "x # y", "EOF"])).toEqual([])
      expect(lint(["cat <<EOF", "XEOF", "EOF # not a terminator", "EOF"])).toEqual([])
    })

    it("an unterminated heredoc at the closing fence is an error naming the delimiter and the opening line", () => {
      expect(lint(["echo ok", "cat <<EOF", "body"])).toEqual(["doc.md:3: unterminated heredoc EOF opened at line 3"])
      expect(lint(["cat <<'END'", "x"])).toEqual(["doc.md:2: unterminated heredoc END opened at line 2"])
      const open = lintSnippets(`${TICKS}sh\ncat <<EOF\nbody\n`, "doc.md")
      expect(open).toEqual(["doc.md:2: unterminated heredoc EOF opened at line 2", "doc.md:1: unclosed sh fence opened at line 1"])
      // the heredoc does not leak into the next fence
      expect(lintSnippets([fenced(["cat <<EOF", "x"]), fenced(["echo ok"])].join("\n"), "doc.md")).toHaveLength(1)
    })

    it("<<< (a here-string) and << inside quotes or after a comment open no heredoc", () => {
      expect(lint(['cat <<< "word"', "echo x # y"])).toHaveLength(1)
      expect(lint(['echo "<<EOF"', "echo x # y"]).map(lineOf)).toEqual([3])
      expect(lint(["echo '<<EOF'", "echo x # y"]).map(lineOf)).toEqual([3])
      expect(lint(["cat <<<EOF", "echo x # y"]).map(lineOf)).toEqual([3])
      expect(lint(["echo x # <<EOF", "echo x # y"]).map(lineOf)).toEqual([2, 3])
      expect(lint(["# cat <<EOF", "echo x # y"]).map(lineOf)).toEqual([2, 3])
      expect(lint(["echo $((1 << 2))", "echo x # y"])).toEqual([`doc.md:3: ${TRAILING}`])
      expect(lint(["echo $((1<<2))", "echo $((8 <<2))", "echo x # y"])).toEqual([`doc.md:4: ${TRAILING}`])
    })

    it("two heredocs on one line end at their own terminators in order; the opening line is linted for itself", () => {
      expect(lint(["cat <<A <<B", "a # 1", "A", "b # 2", "B", "echo x # y"]).map(lineOf)).toEqual([7])
      expect(lint(["cat <<EOF # note", "x", "EOF"]).map(lineOf)).toEqual([2])
      expect(lint(["git switch main <<EOF", "x", "EOF"]).map(lineOf)).toEqual([2])
    })

    it("a CRLF heredoc terminates", () => {
      expect(lintSnippets(fenced(["cat <<EOF", "a # b", "EOF", "echo ok"]).replaceAll("\n", "\r\n"), "doc.md")).toEqual([])
    })
  })

  describe("message when a quote or a heredoc is in play", () => {
    const HINT = "inside it, the lint could not tell"
    it("a flagged # on a line holding a quote or << carries the could-not-tell text and still says trailing comment", () => {
      for (const line of ['echo "q" # note', "echo 'q' # note", 'echo "a # b', "cat <<EOF # note", "echo x # \"b\""]) {
        const errors = lint(line.includes("<<") ? [line, "EOF"] : [line])
        expect(errors, line).toHaveLength(1)
        expect(errors[0], line).toContain(HINT)
        expect(errors[0], line).toContain("a trailing comment")
        expect(errors[0], line).toContain("put the comment on its own line above")
      }
    })

    it("a plain trailing comment keeps the T-TRK-30 message exactly", () => {
      expect(lint(["node x.mjs # note"])).toEqual([`doc.md:2: ${TRAILING}`])
      expect(lint(["echo ${v} # note"])).toEqual([`doc.md:2: ${TRAILING}`])
    })
  })

  describe("rule (c): git switch main in every spelling", () => {
    const spellings = [
      "git  switch  main",
      "git\tswitch\tmain",
      "git \t switch   main",
      "git -C x switch main",
      "git -C  ../some/dir  switch  main",
      "git -c a=b switch main",
      "git --no-pager switch main",
      "git --git-dir=.git switch main",
      "git --work-tree=. switch main",
      "git --git-dir .git --work-tree . switch main",
      "git -C x -c a=b --no-pager switch main",
      "true && git switch main",
      "true;git switch main",
      "(git switch main",
    ]
    it("is an error when unguarded", () => {
      for (const spelling of spellings) expect(lint([spelling]).map(lineOf), spelling).toEqual([2])
    })

    it("passes when guarded with the same spacing", () => {
      for (const spelling of spellings) {
        expect(lint([`${spelling} ${GUARD_TAIL}`]), spelling).toEqual([])
        expect(lint([`${spelling}  ||\t{ rm -f a; exit 1; }`]), spelling).toEqual([])
      }
    })

    it("a guard still needs || { and exit 1 on the same line, in the code and not in a quote or a comment", () => {
      expect(lint(["git  switch  main || exit 1"])).toHaveLength(1)
      expect(lint(["git -C x switch main || { rm -f a; }"])).toHaveLength(1)
      expect(lint(['git switch main || { echo "exit 1"; }'])).toHaveLength(1)
      expect(lint(["git switch main || { echo no; exit 1; } # ok"])).toHaveLength(1)
      expect(lint(["git switch main # || { exit 1; }"])).toHaveLength(2)
      expect(lint(["echo ok # git switch main"])).toHaveLength(1)
      expect(lint(["git switch main || { exit 1; } # git switch main"])).toHaveLength(1)
      expect(lint(["git switch main || { exit 10; }"])).toHaveLength(1)
      expect(lint(["git switch main || { exit1; }", "git switch main || { xexit 1; }", "git switch main || { exit 1a; }"])).toHaveLength(3)
      expect(lint(["git switch main ||{ exit 1; }"])).toHaveLength(1)
      expect(lint(["git switch main||  { exit 1; }", "git switch main;"])).toHaveLength(1)
      expect(lint(["git switch main || { echo \"a; b\"; exit 1; }"])).toEqual([])
      expect(lint(["git switch main || { echo 'it'; exit 1 }"])).toEqual([])
    })

    it("the exit 1 must come after the switch: an earlier exit 1 on the line is no guard (review T-TRK-32)", () => {
      expect(lint(["exit 1; git switch main || { echo no; }"])).toHaveLength(1)
      expect(lint(["true || { exit 1; }; git -C x switch main || { rm -f a; }"])).toHaveLength(1)
      expect(lint(["true || { exit 1; }; git switch main || { rm -f a; exit 1; }"])).toEqual([])
    })

    it("every switch of a line needs its guard, and one error is reported per line", () => {
      expect(lint([`git switch main ${GUARD_TAIL}; git -C x switch main`])).toHaveLength(1)
      expect(lint([`git switch main ${GUARD_TAIL}; git  switch  main ${GUARD_TAIL}`])).toEqual([])
    })

    it("does not match another branch, another subcommand, another command or a longer word", () => {
      expect(lint(["git switch mainline", "git switch main-x", "git switch main/x", "git switch main.y", "git switch -c main"])).toEqual([])
      expect(lint(["git -C x switch topic", "git -C switch main2", "git status main", "mygit switch main", "git-x switch main", "git switch"])).toEqual([])
      expect(lint(["git -C x git", "git -x switch main"])).toEqual([])
    })

    it("a git switch main in a comment line or inside quotes is not matched", () => {
      expect(lint(["# git switch main"])).toEqual([])
      expect(lint(["    # run git switch main by hand"])).toEqual([])
      expect(lint(['echo "run git switch main by hand"'])).toEqual([])
      expect(lint(["echo 'git switch main'"])).toEqual([])
      expect(lint(['echo "a" \'b\' "git  switch  main"'])).toEqual([])
    })

    it("an unquoted git switch main after && on the same line is matched; one in a heredoc body is not", () => {
      expect(lint(["cd x && git switch main"])).toHaveLength(1)
      expect(lint(["cat <<EOF", "git switch main", "EOF"])).toEqual([])
    })
  })

  describe("fences: every spelling", () => {
    const bad = ["echo x # y"]
    it("lints a ~~~sh fence, an info string with attributes, an uppercase or mixed-case name, a fence with a space before the name", () => {
      expect(lintSnippets(fenced(bad, "sh", "~~~"), "doc.md")).toHaveLength(1)
      expect(lintSnippets(fenced(bad, "sh title=x"), "doc.md")).toHaveLength(1)
      expect(lintSnippets(fenced(bad, 'bash {1,3} title="a b"'), "doc.md")).toHaveLength(1)
      for (const language of ["SH", "Bash", "ZSH", "Shell", "sH", " sh"]) expect(lintSnippets(fenced(bad, language), "doc.md"), language).toHaveLength(1)
      expect(lintSnippets(fenced(bad, "sh title=x", "~~~~~"), "doc.md")).toHaveLength(1)
    })

    it("names the language in lower case in the unclosed error", () => {
      expect(lintSnippets("```SH\necho ok", "doc.md")).toEqual(["doc.md:1: unclosed sh fence opened at line 1"])
      expect(lintSnippets("~~~Bash title=x\necho ok", "doc.md")).toEqual(["doc.md:1: unclosed bash fence opened at line 1"])
    })

    it("does not lint shx, sh-less names or a backtick info string", () => {
      for (const language of ["shx", "shellcheck", "ts", "text", "", "markdown", "json sh", "sh `x`"]) {
        expect(lintSnippets(fenced([...bad, "git switch main"], language), "doc.md"), language).toEqual([])
      }
    })

    it("a four-backtick outer sh fence is not closed by an inner three-backtick line, and a bad line after it still errors", () => {
      const text = ["````sh", "echo ok", "```sh", "echo inner", "```", "echo x # y", "````", "echo outside # z"].join("\n")
      expect(lintSnippets(text, "doc.md").map(lineOf)).toEqual([6])
    })

    it("is closed by at least as many fence characters, and a shorter run is content", () => {
      expect(lintSnippets(["````sh", "```", "echo x # y", "````"].join("\n"), "doc.md").map(lineOf)).toEqual([3])
      expect(lintSnippets(["```sh", "``", "echo x # y", "```"].join("\n"), "doc.md").map(lineOf)).toEqual([3])
      expect(lintSnippets(["```sh", "echo ok", "`````", "echo x # y outside"].join("\n"), "doc.md")).toEqual([])
      expect(lintSnippets(["~~~sh", "~~", "echo x # y", "~~~~", "echo x # y outside"].join("\n"), "doc.md").map(lineOf)).toEqual([3])
    })

    it("a ~~~ fence is not closed by a backtick line, and a backtick fence is not closed by ~~~", () => {
      expect(lintSnippets(["~~~sh", "echo ok", TICKS, "echo x # y", "~~~"].join("\n"), "doc.md").map(lineOf)).toEqual([4])
      expect(lintSnippets([`${TICKS}sh`, "~~~", "echo x # y", TICKS].join("\n"), "doc.md").map(lineOf)).toEqual([3])
      expect(lintSnippets(["~~~sh", "echo ok"].join("\n"), "doc.md")).toEqual(["doc.md:1: unclosed sh fence opened at line 1"])
    })

    it("a three-backtick ts fence and a four-backtick markdown fence holding an sh example are not linted", () => {
      expect(lintSnippets(fenced(["git switch main", "echo x # y"], "ts"), "doc.md")).toEqual([])
      const outer = ["````markdown", "```sh", "git switch main", "echo x # y", "```", "````"].join("\n")
      expect(lintSnippets(outer, "doc.md")).toEqual([])
      const tilde = ["~~~text", "```sh", "git switch main", "```", "~~~"].join("\n")
      expect(lintSnippets(tilde, "doc.md")).toEqual([])
    })

    it("an sh fence after a skipped fence is linted, and an unclosed non-shell fence reports nothing", () => {
      const text = [fenced(["echo x # y"], "ts"), fenced(["echo ok"], "markdown", "````"), fenced(["echo x # z"])].join("\n")
      expect(lintSnippets(text, "doc.md").map(lineOf)).toEqual([8])
      expect(lintSnippets("```ts\necho x # y\n", "doc.md")).toEqual([])
    })

    it("a run of two fence characters is not a fence (review T-TRK-32)", () => {
      expect(lintSnippets("``sh\necho x # y\n``", "doc.md")).toEqual([])
      expect(lintSnippets("~~sh\necho x # y\n~~", "doc.md")).toEqual([])
    })

    it("an inline triple-backtick span is not a fence", () => {
      expect(lintSnippets("```sh``` then echo x # y\n```ts\n", "doc.md")).toEqual([])
      expect(lintSnippets(["```sh``` opens a shell fence", fenced(["echo x # y"])].join("\n"), "doc.md").map(lineOf)).toEqual([3])
    })
  })

  describe("totality: never throws", () => {
    it("a non-string text returns one error naming the file and the type", () => {
      expect(lintSnippets(null as never, "f")).toEqual(["f: lintSnippets needs a string, got object"])
      expect(lintSnippets(undefined as never, "f")).toEqual(["f: lintSnippets needs a string, got undefined"])
      expect(lintSnippets(42 as never, "f")).toEqual(["f: lintSnippets needs a string, got number"])
      expect(lintSnippets({} as never, "f")).toEqual(["f: lintSnippets needs a string, got object"])
      expect(lintSnippets(["x"] as never, "f")).toEqual(["f: lintSnippets needs a string, got object"])
    })

    it("a non-string file is rendered with String(file) and never throws", () => {
      const text = fenced(["echo x # y"])
      expect(lintSnippets(text, 42 as never)).toEqual([`42:2: ${TRAILING}`])
      expect(lintSnippets(text, undefined as never)).toEqual([`undefined:2: ${TRAILING}`])
      expect(lintSnippets(text, Symbol("s") as never)[0]).toContain("Symbol(s)")
      expect(lintSnippets(null as never, undefined as never)).toEqual(["undefined: lintSnippets needs a string, got object"])
      const hostile = { toString: () => { throw new Error("no") } }
      expect(lintSnippets(text, hostile as never)).toHaveLength(1)
      expect(lintSnippets(null as never, hostile as never)).toHaveLength(1)
    })

    it("arbitrary text returns an array of strings (pseudo-random lines over the shell metacharacters)", () => {
      const alphabet = ["'", '"', "`", "#", "\\", "<<", "<", "-", "$", "(", ")", "{", "}", "|", ";", " ", "\t", "\r", "\n", "sh", "git", "switch", "main", "-C", "EOF", "exit 1", "||", "~~~", TICKS, "a"]
      const next = below(12345)
      for (let round = 0; round < 400; round += 1) {
        let text = ""
        for (let piece = 0; piece < 60; piece += 1) text += alphabet[next(alphabet.length)]
        const result = lintSnippets(round % 2 === 0 ? `${TICKS}sh\n${text}\n${TICKS}\n` : text, "doc.md")
        expect(Array.isArray(result)).toBe(true)
        expect(result.every((error) => typeof error === "string")).toBe(true)
      }
    })
  })

  describe("linear time: the cost of doubling the input is a ratio, not a budget", () => {
    /** Minimum of alternating runs for the sizes N and 4N; `unit` repeated N times builds one line. */
    const measure = (unit: string, cap: number) => {
      const run = (reps: number) => {
        const text = fenced([unit.repeat(reps)])
        // CPU time of this process (user + system), not wall time: on a host at a load of 100 or more a run is descheduled
        // for 100 ms or more, which wall time would count; a ratio of CPU times is still a ratio, never a budget
        const started = process.cpuUsage()
        const result = lintSnippets(text, "doc.md")
        const spent = process.cpuUsage(started)
        return { ms: (spent.user + spent.system) / 1000, result }
      }
      // N: the smallest doubling of 1000 repeats whose run takes at least 20 ms, capped at `cap` characters (100 KB, so 4N is
      // 400 KB: a size where a quadratic pattern takes seconds, and the heap effects of multi-megabyte strings stay out)
      let reps = 1000
      while (reps * unit.length < cap && run(reps).ms < 20) reps *= 2
      // Alternating runs, minimum of each. At least three; more (up to nine, or 3 s in all) only while the ratio has not held:
      // the minimum filters out a garbage-collection pause.
      let small = Infinity
      let large = Infinity
      let sample: string[] = []
      const begun = performance.now()
      for (let round = 0; round < 9; round += 1) {
        small = Math.min(small, run(reps).ms)
        const big = run(reps * 4)
        large = Math.min(large, big.ms)
        sample = big.result
        if (round >= 2 && (large < 8 * small + 50 || performance.now() - begun > 3000)) break
      }
      return { small, large, sample }
    }
    // A shape that allocates one object per few characters (a heredoc per `<<`) is capped lower: its 4N run is dominated by
    // garbage collection of the objects it must return, not by the scan.
    const HEAVY = 20_000
    const shapes: Array<[string, string, number | undefined, number?]> = [
      ["git switch main || { repeated, no exit 1", "git switch main || { ", 1],
      ["git switch main || { exit 1; } repeated", "git switch main || { exit 1; } ", 0],
      ['echo " repeated (quotes pair up)', 'echo "', 0],
      ["a followed by a blank, no #", "a ", 0],
      ["a 200 KB run with no blank and no #", "abcdefgh", 0, 200_000],
      ["a quote opened and never closed", "x '", 0],
      ["<< repeated", "<<", undefined],
      ["<<' repeated (a quoted delimiter per three characters)", "<<'", undefined, HEAVY],
      ["<< a repeated (each opens a heredoc)", "cat <<a ", undefined, HEAVY],
      ["backslash repeated", "\\", undefined],
      ["git -C git -C git repeated (option table)", "git -C ", undefined],
      ["git -C x switch repeated, no main", "git -C x switch ", 0],
      ["exit repeated with blanks", "exit   ", undefined],
      ["git switch main repeated, guard far away", "git  switch  main ; ", 1],
      ["a trailing comment repeated", "x # ", 1],
    ]
    for (const [label, unit, errors, cap = 100_000] of shapes) {
      it(`${label}: 4N takes less than 8 times N plus 50 ms`, () => {
        const { small, large, sample } = measure(unit, cap)
        if (errors !== undefined) expect(sample).toHaveLength(errors)
        expect(large).toBeLessThan(8 * small + 50)
      })
    }
  })
})

it("each row that PROTOCOL names with `-t` is there: with a row of another name vitest runs fewer, or none, and is green", () => {
  const protocol = readFileSync(path.join(repoRoot, ".plan", "PROTOCOL.md"), "utf8")
  const named = [...protocol.matchAll(/vitest run ((?:\S+\.test\.ts )+)-t "([^"]+)"/g)].map(([, files, names]) => [files!.trim().split(" "), names!] as const)
  expect(named).toContainEqual([["packages/front/test/lower-panic-fixtures.test.ts", "packages/front/test/lower-panic.test.ts"], "the sweep's list|every contained read"])
  // Beside each such command the number of rows that have to run.
  const said = [...protocol.matchAll(/vitest run (?:\S+\.test\.ts )+-t "[^"]+"`[^`]*`(\d+) passed`/g)].map(([, count]) => Number(count))
  expect(said).toHaveLength(named.length)
  for (const [at, [files, names]] of named.entries()) {
    const titles = files.map((file) => [...readFileSync(path.join(repoRoot, file), "utf8").matchAll(/^\s*it\b.*?\("([^"]+)"/gm)].map((match) => match[1]!))
    for (const name of names.split("|")) expect(titles.flat().some((title) => new RegExp(name).test(title)), name).toBe(true)
    for (const [i, of] of titles.entries()) expect(of.some((title) => new RegExp(names).test(title)), files[i]).toBe(true)
    expect(titles.flat().filter((title) => new RegExp(names).test(title)), names).toHaveLength(said[at]!)
  }
})

describe("D-19 (T-TRK-42): PROTOCOL §8.1 shared hubs and the exported list", () => {
  const protocol = readFileSync(path.join(repoRoot, ".plan", "PROTOCOL.md"), "utf8")
  const section81 = protocol.slice(protocol.indexOf("### 8.1"), protocol.indexOf("## 9. "))

  it("HUBS equals the backticked paths of §8.1's closed list, in order", () => {
    expect(section81.length).toBeGreaterThan(500)
    const listLines = section81.split("\n").filter((line) => /^`[^`]+`(?: · `[^`]+`)+\.$/.test(line.trim()))
    expect(listLines).toHaveLength(1)
    const listed = [...listLines[0]!.matchAll(/`([^`]+)`/g)].map((match) => match[1])
    expect(listed).toHaveLength(2)
    expect(HUBS).toEqual(listed)
  })

  it("HUB_CAP equals the cap §8.1 rule 1 states", () => {
    const cap = /\*\*Cap\.\*\* At most \*\*(\d+)\*\* active tasks may hold a hub shared/.exec(section81)
    expect(cap).not.toBeNull()
    expect(HUB_CAP).toBe(Number(cap![1]))
    expect(HUB_CAP).toBe(2)
  })

  it("keeps the §8.1 hubs out of APPEND_ONLY and out of the §8 append-only paragraph", () => {
    for (const hub of HUBS) expect(APPEND_ONLY, hub).not.toContain(hub)
    expect(section81).not.toContain("**Append-only files**")
    expect(section81).not.toContain("**Regenerated artifacts**")
  })
})

describe("D-19 (T-TRK-42): hub_exclusive validation", () => {
  const hub = "packages/tsir/src/builtins/forms.ts"

  it("accepts an absent, empty or valid hub_exclusive in both roots", () => {
    expect(errorsOf(makePlan([{ id: "T-M0-01", touches: [hub], hub_exclusive: [hub] }], own({ id: "T-TRK-01", touches: ["a.ts"], hub_exclusive: [] })))).toEqual([])
    expect(errorsOf(makePlan([], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: [hub] })))).toEqual([])
    // `hub_exclusive: null` (YAML `hub_exclusive:` with no value) reads as absent: the task holds no hub exclusively.
    expect(errorsOf(makePlan([{ id: "T-M0-01", touches: [hub], hub_exclusive: null }], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: null })))).toEqual([])
  })

  it("rejects a non-array, a non-hub and a hub the task does not touch, in both roots", () => {
    const planNotArray = errorsOf(makePlan([{ id: "T-M0-01", touches: [hub], hub_exclusive: hub }]))
    expect(planNotArray).toContainEqual(expect.stringContaining("T-M0-01-fixture.md: hub_exclusive must be an array of strings"))
    const ownNotArray = errorsOf(makePlan([], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: [1] })))
    expect(ownNotArray).toContainEqual(expect.stringContaining("T-TRK-01-fixture.md: hub_exclusive must be an array of strings"))
    const notHub = errorsOf(makePlan([{ id: "T-M0-01", touches: ["src/a.ts"], hub_exclusive: ["src/a.ts"] }]))
    expect(notHub).toContainEqual(expect.stringContaining('hub_exclusive lists "src/a.ts", which is not a PROTOCOL §8.1 hub'))
    const notTouched = errorsOf(makePlan([], own({ id: "T-TRK-01", touches: ["src/a.ts"], hub_exclusive: [hub] })))
    expect(notTouched).toContainEqual(expect.stringContaining(`hub_exclusive lists "${hub}", which is not in its touches`))
  })
})

describe("D-19 (T-TRK-42): V11 file-granular touches (PROTOCOL §5.1)", () => {
  const active = { status: "claimed", owner: "o", claimed_at: "2026-12-15" }
  const withDirs = (dirs: string[], root: string) => {
    for (const dir of dirs) mkdirSync(path.join(root, dir), { recursive: true })
    return checkPlan({ root })
  }

  it("warns on a todo task with a glob under packages/*/src/ and fails the same task when active", () => {
    const todo = withDirs(["packages/x/src"], makePlan([], own({ id: "T-TRK-01", touches: ["packages/x/src/**"] })))
    expect(todo.errors).toEqual([])
    expect(todo.warnings).toContainEqual(expect.stringContaining('touches glob "packages/x/src/**" in a PROTOCOL §5.1 directory (packages/*/src/)'))
    const claimed = withDirs(["packages/x/src"], makePlan([], own({ id: "T-TRK-01", touches: ["packages/x/src/**"], ...active })))
    expect(claimed.errors).toContainEqual(expect.stringContaining('touches glob "packages/x/src/**" in a PROTOCOL §5.1 directory (packages/*/src/)'))
    expect(claimed.warnings.filter((warning: string) => warning.includes("§5.1"))).toEqual([])
  })

  it("applies to .plan tasks, every active status and the other §5.1 directories", () => {
    for (const status of ["in-progress", "review"]) {
      const root = makePlan([{ id: "T-M0-01", touches: ["scripts/lib/*.mjs"], status, owner: "o", claimed_at: "2026-12-15" }])
      expect(withDirs(["scripts/lib"], root).errors).toContainEqual(expect.stringContaining('touches glob "scripts/lib/*.mjs" in a PROTOCOL §5.1 directory (scripts/)'))
    }
    const lean = withDirs(["lean/TsLean/Json"], makePlan([{ id: "T-M0-01", touches: ["lean/TsLean/Json/**"] }]))
    expect(lean.warnings).toContainEqual(expect.stringContaining("(lean/TsLean/)"))
    const proof = withDirs(["proof/TsLeanProofs"], makePlan([{ id: "T-M0-01", touches: ["proof/TsLeanProofs/*.lean"] }]))
    expect(proof.warnings).toContainEqual(expect.stringContaining("(proof/)"))
    const wide = withDirs(["packages/x/src"], makePlan([{ id: "T-M0-01", touches: ["packages/x/**"] }]))
    expect(wide.warnings).toContainEqual(expect.stringContaining('touches glob "packages/x/**"'))
    const allPackages = withDirs(["packages/x/src"], makePlan([{ id: "T-M0-01", touches: ["packages/**"] }]))
    expect(allPackages.warnings).toContainEqual(expect.stringContaining('touches glob "packages/**" in a PROTOCOL §5.1 directory (packages/*/src/)'))
    const rootGlob = checkPlan({ root: makePlan([{ id: "T-M0-01", touches: ["**/*.ts"] }]) })
    expect(rootGlob.warnings).toContainEqual(expect.stringContaining('touches glob "**/*.ts" in a PROTOCOL §5.1 directory (packages/*/src/)'))
  })

  it("reports nothing for a glob whose fixed directory does not exist (a directory the task creates)", () => {
    const result = checkPlan({ root: makePlan([], own({ id: "T-TRK-01", touches: ["packages/x/src/newdir/**"], ...active })) })
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it("reports nothing for a glob under packages/x/test/, a file path, or a non-active non-todo task", () => {
    const test = withDirs(["packages/x/test", "packages/x/src"], makePlan([], own({ id: "T-TRK-01", touches: ["packages/x/test/t-trk-01*.test.ts", "packages/x/src/a.ts"], ...active })))
    expect(test.errors).toEqual([])
    expect(test.warnings).toEqual([])
    const blocked = withDirs(["packages/x/src"], makePlan([], own({ id: "T-TRK-01", touches: ["packages/x/src/**"], status: "blocked", owner: "o" })))
    expect(blocked.errors).toEqual([])
    expect(blocked.warnings).toEqual([])
  })
})

describe("D-19 (T-TRK-42): shared hubs in eligibility, V8 and V10", () => {
  const hub = "packages/translate/src/facade.ts"
  const active = (owner: string) => ({ status: "in-progress", owner, claimed_at: "2026-12-15" })
  const eligibleNow = (root: string) => tasksTrackerSection(renderTasksTracker(loadPlan(root)), "2. Eligible now")

  it("lets a second holder share a hub but not a third (cap of 2, across both roots)", () => {
    const one = makePlan([{ id: "T-M0-01", touches: [hub, "a.ts"], ...active("p") }], own({ id: "T-TRK-01", touches: [hub, "b.ts"] }))
    expect(errorsOf(one)).toEqual([])
    expect(eligibleNow(one)).toContain("[T-TRK-01]")
    const two = makePlan([{ id: "T-M0-01", touches: [hub, "a.ts"], ...active("p") }], own({ id: "T-TRK-01", touches: [hub, "b.ts"], ...active("q") }, { id: "T-TRK-02", touches: [hub, "c.ts"] }))
    expect(errorsOf(two)).toEqual([])
    expect(eligibleNow(two)).not.toContain("[T-TRK-02]")
  })

  it("an active holder with hub_exclusive keeps every other candidate out", () => {
    // The active holder depends on the candidate (V8 orders the pair) so that only the hub rule can keep the candidate out.
    const root = makePlan([], own({ id: "T-TRK-01", touches: [hub] }, { id: "T-TRK-02", touches: [hub], hub_exclusive: [hub], depends_on: ["T-TRK-01"], ...active("p") }, { id: "T-TRK-03", touches: ["z.ts"] }))
    expect(errorsOf(root)).toEqual([])
    const section = eligibleNow(root)
    expect(section).toContain("[T-TRK-03]")
    expect(section).not.toContain("[T-TRK-01]")
    const shared = makePlan([], own({ id: "T-TRK-01", touches: [hub] }, { id: "T-TRK-02", touches: [hub], depends_on: ["T-TRK-01"], ...active("p") }))
    expect(eligibleNow(shared)).toContain("[T-TRK-01]")
  })

  it("a candidate with hub_exclusive is not eligible beside one active holder, and is eligible with none", () => {
    const held = makePlan([], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: [hub] }, { id: "T-TRK-02", touches: [hub], depends_on: ["T-TRK-01"], ...active("p") }))
    expect(errorsOf(held)).toEqual([])
    expect(eligibleNow(held)).not.toContain("[T-TRK-01]")
    const free = makePlan([{ id: "T-M0-01", touches: [hub] }], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: [hub] }))
    expect(eligibleNow(free)).toContain("[T-TRK-01]")
  })

  it("a non-hub overlap still blocks, with or without a hub beside it, and a glob over a hub is not a hub overlap", () => {
    const both = makePlan([], own({ id: "T-TRK-01", touches: [hub, "a.ts"] }, { id: "T-TRK-02", touches: [hub, "a.ts"], depends_on: ["T-TRK-01"], ...active("p") }))
    expect(errorsOf(both)).toEqual([])
    expect(eligibleNow(both)).not.toContain("[T-TRK-01]")
    const glob = makePlan([], own({ id: "T-TRK-01", touches: [hub] }, { id: "T-TRK-02", touches: ["packages/translate/src/**"], depends_on: ["T-TRK-01"], status: "in-progress", owner: "p" }))
    expect(eligibleNow(glob)).not.toContain("[T-TRK-01]")
  })

  it("names each hub's active holders as k/2 or exclusive", () => {
    const root = makePlan(
      [{ id: "T-M0-01", touches: [hub], ...active("p") }, { id: "T-M0-02", touches: ["packages/tsir/src/builtins/forms.ts"], hub_exclusive: ["packages/tsir/src/builtins/forms.ts"], ...active("r") }],
      own({ id: "T-TRK-01", touches: [hub], ...active("q") }),
    )
    const section = eligibleNow(root)
    expect(section).toContain(`- \`${hub}\`: 2/${HUB_CAP} (T-M0-01, T-TRK-01)`)
    expect(section).toContain("- `packages/tsir/src/builtins/forms.ts`: exclusive (T-M0-02)")
    expect(eligibleNow(makePlan([{ id: "T-M0-01", touches: [hub], ...active("p") }]))).toContain(`- \`packages/tsir/src/builtins/forms.ts\`: 0/${HUB_CAP}`)
  })

  it("V8: two open .tasks tasks sharing only a hub pass; a hub plus a non-hub file, or an exclusive hub, fail", () => {
    const only = makePlan([], own({ id: "T-TRK-01", touches: [hub, "a.ts"] }, { id: "T-TRK-02", touches: [hub, "b.ts"] }))
    expect(errorsOf(only)).toEqual([])
    const plus = makePlan([], own({ id: "T-TRK-01", touches: [hub, "a.ts"] }, { id: "T-TRK-02", touches: [hub, "a.ts"] }))
    expect(errorsOf(plus)).toContainEqual(expect.stringContaining("unordered overlap: T-TRK-01 and T-TRK-02 both touch a.ts"))
    const exclusive = makePlan([], own({ id: "T-TRK-01", touches: [hub], hub_exclusive: [hub] }, { id: "T-TRK-02", touches: [hub] }))
    expect(errorsOf(exclusive)).toContainEqual(expect.stringContaining(`unordered overlap: T-TRK-01 and T-TRK-02 both touch ${hub}`))
  })

  it("V10: sharing only a hub with an in-flight .plan task passes; a non-hub file or an exclusive hub fails", () => {
    const only = makePlan([{ id: "T-M0-01", touches: [hub, "a.ts"], ...active("p") }], own({ id: "T-TRK-01", touches: [hub, "b.ts"] }))
    expect(errorsOf(only)).toEqual([])
    const plus = makePlan([{ id: "T-M0-01", touches: [hub, "a.ts"], ...active("p") }], own({ id: "T-TRK-01", touches: [hub, "a.ts"] }))
    expect(errorsOf(plus)).toContainEqual(expect.stringContaining("touches a.ts of in-flight T-M0-01 (p); add it to depends_on (D-01 V10)"))
    const exclusive = makePlan([{ id: "T-M0-01", touches: [hub], hub_exclusive: [hub], ...active("p") }], own({ id: "T-TRK-01", touches: [hub] }))
    expect(errorsOf(exclusive)).toContainEqual(expect.stringContaining(`touches ${hub} of in-flight T-M0-01 (p)`))
  })

  it("V9 still warns about an active hub overlap", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: [hub], ...active("p") }, { id: "T-TRK-02", touches: [hub], ...active("q") }))
    const result = checkPlan({ root })
    expect(result.errors).toEqual([])
    expect(result.warnings).toContainEqual(`active overlap: T-TRK-01 and T-TRK-02: ${hub}`)
  })
})

describe("T-TRK-43: the split packages/front/src/types.ts is an ordinary file, not a §8.1 hub", () => {
  const types = "packages/front/src/types.ts"
  const active = (owner: string) => ({ status: "in-progress", owner, claimed_at: "2026-12-17" })
  const eligibleNow = (root: string) => tasksTrackerSection(renderTasksTracker(loadPlan(root)), "2. Eligible now")

  it("is not in HUBS", () => {
    expect(HUBS).not.toContain(types)
    expect(HUBS).toHaveLength(2)
  })

  it("V8: two open .tasks tasks both listing it need a depends_on edge", () => {
    const unordered = makePlan([], own({ id: "T-TRK-01", touches: [types] }, { id: "T-TRK-02", touches: [types] }))
    expect(errorsOf(unordered)).toContainEqual(expect.stringContaining(`unordered overlap: T-TRK-01 and T-TRK-02 both touch ${types}`))
    const ordered = makePlan([], own({ id: "T-TRK-01", touches: [types] }, { id: "T-TRK-02", touches: [types], depends_on: ["T-TRK-01"] }))
    expect(errorsOf(ordered)).toEqual([])
  })

  it("V10: listing it beside an in-flight .plan task that lists it needs a wait", () => {
    const root = makePlan([{ id: "T-M0-01", touches: [types], ...active("p") }], own({ id: "T-TRK-01", touches: [types] }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining(`touches ${types} of in-flight T-M0-01 (p); add it to depends_on (D-01 V10)`))
  })

  it("one active holder keeps a candidate out of Eligible now, and the hub section does not name it", () => {
    // The active holder depends on the candidate (V8 orders the pair) so that only the overlap rule can keep it out.
    const root = makePlan([], own({ id: "T-TRK-01", touches: [types] }, { id: "T-TRK-02", touches: [types], depends_on: ["T-TRK-01"], ...active("p") }, { id: "T-TRK-03", touches: ["z.ts"] }))
    expect(errorsOf(root)).toEqual([])
    const section = eligibleNow(root)
    expect(section).toContain("[T-TRK-03]")
    expect(section).not.toContain("[T-TRK-01]")
    expect(section).not.toContain(`\`${types}\``)
    for (const hub of HUBS) expect(section).toContain(`- \`${hub}\`: `)
  })

  it("hub_exclusive may no longer list it", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: [types], hub_exclusive: [types] }))
    expect(errorsOf(root)).toContainEqual(expect.stringContaining(`hub_exclusive lists "${types}", which is not a PROTOCOL §8.1 hub`))
  })

  it("a done or dropped task keeps its historical hub_exclusive (T-P0-80), in both roots; every open status is checked", () => {
    // A dropped .tasks task also leaves its finding uncovered, so only the hub_exclusive errors are compared.
    const hubErrors = (root: string) => errorsOf(root).filter((error: string) => error.includes("hub_exclusive"))
    for (const status of ["done", "dropped"]) {
      expect(errorsOf(makePlan([{ id: "T-M0-01", touches: [types], hub_exclusive: [types], status }])), status).toEqual([])
      expect(hubErrors(makePlan([], own({ id: "T-TRK-01", touches: [types], hub_exclusive: [types], status }))), status).toEqual([])
    }
    for (const status of ["todo", "claimed", "in-progress", "blocked", "review"]) {
      const extra = status === "todo" ? {} : { owner: "o", claimed_at: "2026-12-17" }
      const root = makePlan([{ id: "T-M0-01", touches: [types], hub_exclusive: [types], status, ...extra }])
      expect(errorsOf(root), status).toContainEqual(expect.stringContaining(`hub_exclusive lists "${types}", which is not a PROTOCOL §8.1 hub`))
    }
    // A done task's list is still shape-checked.
    expect(errorsOf(makePlan([{ id: "T-M0-01", touches: [types], hub_exclusive: types, status: "done" }]))).toContainEqual(expect.stringContaining("hub_exclusive must be an array of strings"))
  })
})

describe("D-19 (T-TRK-42): --touches-diff <id> against the task file on main", () => {
  const taskFile = ".tasks/epics/TRK/tasks/T-TRK-01-fixture.md"
  const frontMatter = (touches: string[]) => `---\nid: "T-TRK-01"\ntouches: ${JSON.stringify(touches)}\n---\n`
  const configWith = (entries: string[], tail = "") =>
    `import x from "y"\nexport const SPAWNING_TESTS = [\n${entries.map((entry) => `  "${entry}",`).join("\n")}\n]\nexport default 1${tail}\n`

  function fakeGit(responses: Record<string, string>) {
    const calls: string[] = []
    const git = (args: string[]) => {
      const key = args.join(" ")
      calls.push(key)
      if (!(key in responses)) throw new Error(`fatal: unexpected git ${key}`)
      return responses[key]!
    }
    return { git, calls }
  }

  const setup = (branchTouches: string[], mainTouches: string[], changed: string[], extra: Record<string, string> = {}) => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: branchTouches }))
    return {
      root,
      ...fakeGit({
        [`show main:${taskFile}`]: frontMatter(mainTouches),
        "diff --name-only --no-renames main...HEAD": changed.map((file) => `${file}\n`).join(""),
        "merge-base main HEAD": "abc123\n",
        ...extra,
      }),
    }
  }

  it("exits 0 when every changed path is inside the touches on main (paths and globs)", () => {
    const { root, git } = setup(["src/a.ts", "test/t-trk-01*.test.ts"], ["src/a.ts", "test/t-trk-01*.test.ts"], ["src/a.ts", "test/t-trk-01-x.test.ts"])
    const result = touchesDiff("T-TRK-01", { root, git })
    expect(result).toMatchObject({ code: 0, outside: [] })
    const cli = capture(() => checkPlanMain(["--touches-diff", "T-TRK-01"], root, { git }))
    expect(cli.code).toBe(0)
    expect(cli.out).toEqual(["log check-plan: touches-diff: T-TRK-01: 2 changed path(s), all inside its touches on main"])
  })

  it("exits 1 and prints each path outside", () => {
    const { root, git } = setup(["src/a.ts"], ["src/a.ts"], ["src/a.ts", "src/b.ts"])
    expect(touchesDiff("T-TRK-01", { root, git })).toMatchObject({ code: 1, outside: ["src/b.ts"] })
    const cli = capture(() => checkPlanMain(["--touches-diff", "T-TRK-01"], root, { git }))
    expect(cli.code).toBe(1)
    expect(cli.out).toEqual(["error check-plan: error: touches-diff: src/b.ts is outside the touches of T-TRK-01 on main"])
  })

  it("takes the cases of a slice together (PROTOCOL §16): inside the touches of one of them, both task files ignored", () => {
    const root = makePlan([], own({ id: "T-TRK-01", touches: ["x"] }, { id: "T-TRK-02", touches: ["x"] }))
    const second = ".tasks/epics/TRK/tasks/T-TRK-02-fixture.md"
    const { git } = fakeGit({
      [`show main:${taskFile}`]: frontMatter(["src/a.ts"]),
      [`show main:${second}`]: frontMatter(["src/b.ts"]),
      "diff --name-only --no-renames main...HEAD": `src/a.ts\nsrc/b.ts\n${taskFile}\n${second}\n`,
    })
    expect(touchesDiff(["T-TRK-01", "T-TRK-02"], { root, git })).toMatchObject({ code: 0, outside: [] })
    expect(touchesDiff("T-TRK-01", { root, git })).toMatchObject({ code: 1, outside: ["src/b.ts", second] })
    expect(touchesDiff(["T-TRK-01", "T-TRK-77"], { root, git }).code).toBe(2)
    const cli = capture(() => checkPlanMain(["--touches-diff", "T-TRK-01", "T-TRK-02"], root, { git }))
    expect(cli).toEqual({ code: 0, out: ["log check-plan: touches-diff: T-TRK-01, T-TRK-02: 4 changed path(s), all inside its touches on main"] })
  })

  it("counts the change from the commit of `--above`, and the touches stay those on main (T-P6-841)", () => {
    const { root, git } = setup(["src/a.ts"], ["src/a.ts"], ["src/a.ts", "src/other.ts"], { "diff --name-only --no-renames base1...HEAD": "src/a.ts\n" })
    expect(touchesDiff("T-TRK-01", { root, git, above: "base1" })).toMatchObject({ code: 0, changed: ["src/a.ts"] })
    const run = (...argv: string[]) => capture(() => checkPlanMain(["--touches-diff", ...argv], root, { git })).code
    expect([run("T-TRK-01", "--above", "base1"), run("T-TRK-01")]).toEqual([0, 1])
    for (const wrong of [["T-TRK-01", "--above"], ["--above", "base1"], ["T-TRK-01", "--above", "--write"], ["T-TRK-01", "--above", "base1", "T-TRK-02"]]) expect(run(...wrong), wrong.join(" ")).toBe(1)
  })

  it("what the other round changed in vitest.config.ts does not count against this one: also the list of tests is compared from the commit of `--above` (T-P6-841)", () => {
    const more = "\nexport const more = 2"
    const { root, git } = setup(["src/a.ts"], ["src/a.ts"], ["vitest.config.ts"], {
      "diff --name-only --no-renames base1...HEAD": "vitest.config.ts\n",
      "merge-base base1 HEAD": "base1\n",
      "show abc123:vitest.config.ts": configWith(["a.test.ts"]),
      "show base1:vitest.config.ts": configWith(["a.test.ts"], more),
      "show HEAD:vitest.config.ts": configWith(["a.test.ts", "b.test.ts"], more),
    })
    expect(touchesDiff("T-TRK-01", { root, git, above: "base1" })).toMatchObject({ code: 0, outside: [] })
    expect(touchesDiff("T-TRK-01", { root, git })).toMatchObject({ code: 1, outside: ["vitest.config.ts"] })
  })

  it("ignores a branch-side touches edit: only the task file on main counts", () => {
    const { root, git, calls } = setup(["src/a.ts", "src/b.ts"], ["src/a.ts"], ["src/a.ts", "src/b.ts"])
    expect(touchesDiff("T-TRK-01", { root, git })).toMatchObject({ code: 1, outside: ["src/b.ts"] })
    expect(calls).toContain(`show main:${taskFile}`)
  })

  it("ignores both TRACKERs, the task's own file and a SPAWNING_TESTS-only vitest.config.ts change", () => {
    const { root, git } = setup(["src/a.ts"], ["src/a.ts"], [".plan/TRACKER.md", ".tasks/TRACKER.md", taskFile, "vitest.config.ts", "src/a.ts"], {
      "show abc123:vitest.config.ts": configWith(["a.test.ts"]),
      "show HEAD:vitest.config.ts": configWith(["a.test.ts", "t-trk-01.test.ts"]),
    })
    expect(touchesDiff("T-TRK-01", { root, git })).toMatchObject({ code: 0, outside: [] })
  })

  it("reports any other vitest.config.ts change, and one it cannot read on both sides", () => {
    const other = setup(["src/a.ts"], ["src/a.ts"], ["vitest.config.ts"], {
      "show abc123:vitest.config.ts": configWith(["a.test.ts"]),
      "show HEAD:vitest.config.ts": configWith(["a.test.ts", "b.test.ts"], "\nexport const more = 2"),
    })
    expect(touchesDiff("T-TRK-01", { root: other.root, git: other.git })).toMatchObject({ code: 1, outside: ["vitest.config.ts"] })
    const added = setup(["src/a.ts"], ["src/a.ts"], ["vitest.config.ts"], { "show HEAD:vitest.config.ts": configWith([]) })
    expect(touchesDiff("T-TRK-01", { root: added.root, git: added.git })).toMatchObject({ code: 1, outside: ["vitest.config.ts"] })
    const listed = setup(["vitest.config.ts"], ["vitest.config.ts"], ["vitest.config.ts"])
    expect(touchesDiff("T-TRK-01", { root: listed.root, git: listed.git })).toMatchObject({ code: 0, outside: [] })
  })

  it("reports a vitest.config.ts change to an array after SPAWNING_TESTS (the strip stops at SPAWNING_TESTS' own closing line)", () => {
    const tail = (entries: string[]) => `\nexport const OTHER = [\n${entries.map((entry) => `  "${entry}",`).join("\n")}\n] as const\n`
    const later = setup(["src/a.ts"], ["src/a.ts"], ["vitest.config.ts"], {
      "show abc123:vitest.config.ts": configWith(["a.test.ts"], tail(["x"])),
      "show HEAD:vitest.config.ts": configWith(["a.test.ts"], tail(["x", "y"])),
    })
    expect(touchesDiff("T-TRK-01", { root: later.root, git: later.git })).toMatchObject({ code: 1, outside: ["vitest.config.ts"] })
  })

  it("exits 2 for an unknown id or a task file missing on main, and rejects a missing id argument", () => {
    const { root, git } = setup(["src/a.ts"], ["src/a.ts"], [])
    expect(touchesDiff("T-TRK-77", { root, git }).code).toBe(2)
    const cli = capture(() => checkPlanMain(["--touches-diff", "T-TRK-77"], root, { git }))
    expect(cli).toEqual({ code: 2, out: ["error check-plan: touches-diff: unknown task id T-TRK-77"] })
    const notOnMain = fakeGit({}).git
    expect(touchesDiff("T-TRK-01", { root, git: notOnMain }).code).toBe(2)
    expect(capture(() => checkPlanMain(["--touches-diff"], root, { git })).code).toBe(1)
    expect(capture(() => checkPlanMain(["--touches-diff", "T-TRK-01", "--write"], root, { git })).code).toBe(1)
  })
})

describe("V12 (T-TRK-10): citations of the retired .tasks tracker shim", () => {
  // Never spelled in this file: V12 scans it. RETIRED_SHIM is `.tasks/` plus the bare name.
  const SHIM = path.basename(RETIRED_SHIM)
  const CITE = `run \`node ${RETIRED_SHIM}\` here`
  const TRK = ".tasks/epics/TRK/tasks"
  const M0 = ".plan/phases/M0-test/tasks"

  /** A valid two-root plan plus `files` (relative path -> text; a task file's text is appended to its front matter). */
  const planWith = (files: Record<string, string>, tasks: Array<Record<string, unknown>> = [{ id: "T-TRK-02" }], planTask: Record<string, unknown> = {}) => {
    const root = makePlan([{ id: "T-M0-01", ...planTask }], own(...tasks))
    for (const [file, text] of Object.entries(files)) {
      const absolute = path.join(root, file)
      mkdirSync(path.dirname(absolute), { recursive: true })
      writeFileSync(absolute, existsSync(absolute) ? readFileSync(absolute, "utf8") + text : text)
    }
    return root
  }
  /** The reported `path:line` of each citation. */
  const cited = (root: string) => checkPlan({ root }).citationErrors.map((error: string) => /^[^:]+:\d+/.exec(error)![0])
  const lineOf = (root: string, file: string, needle: string) => readFileSync(path.join(root, file), "utf8").split("\n").findIndex((line) => line.includes(needle)) + 1

  it("names the retired file, and every exempt entry says what it covers and why", () => {
    expect(RETIRED_SHIM.split(".")).toEqual(["", "tasks/tracker", "mjs"])
    expect(SHIM_CITATION_EXEMPT).toHaveLength(7)
    for (const entry of SHIM_CITATION_EXEMPT) {
      expect(entry.what.length).toBeGreaterThan(10)
      expect(entry.why.length).toBeGreaterThan(20)
    }
  })

  it("is off while the shim exists and on once it is gone", () => {
    const root = planWith({ [RETIRED_SHIM]: "export {}\n", "scripts/a.mjs": `// ${CITE}\n` })
    expect(cited(root)).toEqual([])
    rmSync(path.join(root, RETIRED_SHIM))
    expect(cited(root)).toEqual(["scripts/a.mjs:1"])
  })

  it("reports each citing line of a live file, in either spelling", () => {
    const root = planWith({ ".plan/PROTOCOL.md": `# P\n${CITE}\n\nthe old ${SHIM} file\n`, ".tasks/README.md": `${CITE}\n`, ".tasks/templates/TASK.md": `${CITE}\n`, ".tasks/epics/TRK/README.md": `${CITE}\n` })
    expect(cited(root)).toEqual([".plan/PROTOCOL.md:2", ".plan/PROTOCOL.md:4", ".tasks/README.md:1", ".tasks/epics/TRK/README.md:2", ".tasks/templates/TASK.md:1"])
  })

  it("reports a todo task's acceptance in both roots, and not a done or dropped task's", () => {
    const own02 = `${TRK}/T-TRK-02-fixture.md`
    const plan01 = `${M0}/T-M0-01-fixture.md`
    const files = { [own02]: `- [ ] ${CITE}\n`, [plan01]: `- [ ] ${CITE}\n` }
    const open = planWith(files)
    expect(cited(open)).toEqual([`${plan01}:${lineOf(open, plan01, SHIM)}`, `${own02}:${lineOf(open, own02, SHIM)}`])
    for (const status of ["done", "dropped"]) expect(cited(planWith(files, [{ id: "T-TRK-02", status }], { status })), status).toEqual([])
  })

  it("reads the status from the front matter, not from the body", () => {
    const file = `${TRK}/T-TRK-02-fixture.md`
    const root = planWith({ [file]: `status: done\n${CITE}\n` })
    expect(cited(root)).toEqual([`${file}:${lineOf(root, file, SHIM)}`])
  })

  it("exempts the Handoff log section only: not the text before it, nor a later section", () => {
    const file = `${TRK}/T-TRK-02-fixture.md`
    const inLog = planWith({ [file]: `\n## Handoff log\n<!-- append-only -->\n### entry\n${CITE}\n### entry 2\n# a shell comment\n${CITE}\n` })
    expect(cited(inLog)).toEqual([])
    const after = planWith({ [file]: `\nBEFORE ${CITE}\n## Handoff log\n${CITE}\n## Handoff log notes\nAFTER ${CITE}\n` })
    expect(cited(after)).toEqual([`${file}:${lineOf(after, file, "BEFORE")}`, `${file}:${lineOf(after, file, "AFTER")}`])
    const other = planWith({ [file]: `\n## Handoff log\n${CITE}\n## Notes\nAFTER ${CITE}\n` })
    expect(cited(other)).toEqual([`${file}:${lineOf(other, file, "AFTER")}`])
  })

  it("does not honour a Handoff log heading outside a task file", () => {
    expect(cited(planWith({ "docs/x.md": `## Handoff log\n${CITE}\n` }))).toEqual(["docs/x.md:2"])
  })

  it("exempts reports and the four named decision records, and no other decision", () => {
    const files = Object.fromEntries(["D-01", "D-02", "D-10", "D-11", "D-12", "D-13"].map((id) => [`.tasks/decisions/${id}-fixture.md`, `${CITE}\n`]))
    const root = makePlan([{ id: "T-M0-01" }], { tasks: [{ id: "T-TRK-02" }], decisions: ["D-01", "D-02", "D-10", "D-11", "D-12", "D-13"].map((id) => ({ id, status: "decided" })) })
    for (const [file, text] of Object.entries(files)) writeFileSync(path.join(root, file), readFileSync(path.join(root, file), "utf8") + text)
    mkdirSync(path.join(root, ".tasks", "reports"))
    writeFileSync(path.join(root, ".tasks", "reports", "TRK-exit.md"), CITE)
    writeFileSync(path.join(root, ".tasks", "reports-notes.md"), CITE)
    expect(cited(root)).toEqual([".tasks/decisions/D-02-fixture.md:6", ".tasks/decisions/D-13-fixture.md:6", ".tasks/reports-notes.md:1"])
  })

  it("exempts the task files of T-TRK-01 and T-TRK-10 while they are open, and T11's own row but not another", () => {
    const tasks = ["T-TRK-01", "T-TRK-02", "T-TRK-10"].map((id) => ({ id }))
    const root = planWith(Object.fromEntries(tasks.map(({ id }) => [`${TRK}/${id}-fixture.md`, `${CITE}\n`])), tasks)
    expect(cited(root)).toEqual([`${TRK}/T-TRK-02-fixture.md:${lineOf(root, `${TRK}/T-TRK-02-fixture.md`, SHIM)}`])
    const rows = planWith({ "FINDINGS.md": `| T11 | ${CITE} |\n`, ".tasks/FINDINGS.md": `| T11 | ${CITE} |\n| T12 | see T11: ${CITE} |\n` }, [{ id: "T-TRK-02", findings: ["T1", "T11", "T12"] }])
    expect(cited(rows)).toEqual([".tasks/FINDINGS.md:5", "FINDINGS.md:1"])
  })

  it("skips the generated trackers: a citing title is judged in its task file", () => {
    const root = planWith({}, [{ id: "T-TRK-02", title: `Delete ${SHIM}`, status: "claimed", owner: "o", claimed_at: "2026-10-01" }])
    expect(checkPlan({ root, write: true }).errors).toEqual([])
    for (const file of [".plan/TRACKER.md", ".tasks/TRACKER.md"]) expect(readFileSync(path.join(root, file), "utf8"), file).toContain(SHIM)
    expect(cited(root)).toEqual([`${TRK}/T-TRK-02-fixture.md:${lineOf(root, `${TRK}/T-TRK-02-fixture.md`, SHIM)}`])
  })

  it("scans the tracked files of a checkout, not its untracked or deleted ones; a plain directory is walked without its caches", () => {
    const root = planWith({ "tracked.md": CITE, "gone.md": CITE, "node_modules/p/x.md": CITE, ".lake/x.md": CITE, ".tmp/x.md": CITE })
    expect(cited(root)).toEqual(["gone.md:1", "tracked.md:1"])
    // a linked worktree's `.git` is a file; the real `git ls-files` runs in the real-repository test below
    writeFileSync(path.join(root, ".git"), "gitdir: elsewhere\n")
    writeFileSync(path.join(root, "untracked.md"), CITE)
    rmSync(path.join(root, "gone.md"))
    const calls: string[][] = []
    const git = (args: string[]) => {
      calls.push(args)
      return "gone.md\0tracked.md\0"
    }
    const errors = shimCitationErrors(loadPlan(root), { git })
    expect(calls).toEqual([["ls-files", "-z"]])
    expect(errors.map((error: string) => error.split(": ")[0])).toEqual(["tracked.md:1"])
  })

  it("main exits 1 with one error line per citation, and still writes both trackers with --write", () => {
    const root = planWith({ "docs/x.md": `${CITE}\n` })
    expect(capture(() => checkPlanMain(["--write"], root))).toEqual({
      code: 1,
      out: [`error check-plan: error: docs/x.md:1: cites the deleted ${RETIRED_SHIM}; use \`node scripts/check-plan.mjs [--write|--check-trackers]\` (V12)`],
    })
    expect(checkPlan({ root })).toMatchObject({ errors: [], stale: [] })
    rmSync(path.join(root, "docs", "x.md"))
    expect(capture(() => checkPlanMain(["--check-trackers"], root)).code).toBe(0)
  })

  it("the real repository: the shim is gone and no live text cites it", () => {
    expect(existsSync(path.join(repoRoot, RETIRED_SHIM))).toBe(false)
    expect(checkPlan({ root: repoRoot }).citationErrors).toEqual([])
  })
})

describe("the fixtures that deviate from their origin (T-P6-439)", () => {
  const DEVIATIONS = "fixtures/DEVIATIONS.md"
  const HEAD = "# Deviations\n\nA row says **Deviates from**.\n\n| Module | Gate | What differs |\n| --- | --- | --- |\n"
  const ROW = "| `apps/a.ts` | gate H-1 | **Deviates from qadi**: reworked |\n"
  const planWith = (files: Record<string, string>) => {
    const root = makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01" }))
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
    return root
  }
  const wrong = (files: Record<string, string>) => deviationErrors(planWith(files))
  const PLAIN = { "fixtures/README.md": "| `apps/a.ts` | app | changed against qadi |\n", "fixtures/apps/a.ts": "", [DEVIATIONS]: HEAD + ROW }

  it("one file holds them; a repository without fixtures has none", () => {
    expect(wrong(PLAIN)).toEqual([])
    expect(wrong({})).toEqual([])
  })

  it("the file is missing: refused", () => {
    expect(wrong({ "fixtures/README.md": "x\n" })).toEqual([expect.stringMatching(/^fixtures\/DEVIATIONS\.md is missing: /)])
  })

  it("a row in another file under fixtures/ is refused with its line, in a folder too; the same words elsewhere are not", () => {
    const elsewhere = wrong({ ...PLAIN, "fixtures/README.md": `| a |\n${ROW}`, "fixtures/apps/NOTES.md": ROW, "docs/x.md": ROW, "spec/x.md": ROW, "fixtures/apps/x.ts": `// ${ROW}` })
    expect(elsewhere).toEqual([expect.stringMatching(/^fixtures\/README\.md:2: .*DEVIATIONS\.md/), expect.stringMatching(/^fixtures\/apps\/NOTES\.md:1: /)])
  })

  it.each([
    ["without the words", "| `apps/a.ts` | gate H-1 | differs from qadi |\n"],
    ["whose module is not in backticks", "| apps/a.ts | gate H-1 | **Deviates from qadi** |\n"],
    ["about a folder", "| `apps/**` | gate H-1 | **Deviates from qadi** |\n"],
    ["with two modules", "| `apps/a.ts`, `apps/b.ts` | gate H-1 | **Deviates from qadi** |\n"],
    ["that is indented", ` ${ROW}`],
    ["without the first pipe", ROW.slice(2)],
  ])("a row %s is refused: the report would pass over it", (_, row) => {
    expect(wrong({ ...PLAIN, [DEVIATIONS]: HEAD + ROW + row })).toEqual([expect.stringMatching(/^fixtures\/DEVIATIONS\.md:8: the verify report passes over this row/)])
  })

  it.each(["apps/nowhere.ts", "fixtures/apps/a.ts", "./apps/a.ts"])("a row about %s, which is no module, is refused: the report would name it and no theorem would have it", (module) => {
    const row = ROW.replace("apps/a.ts", module)
    expect(wrong({ ...PLAIN, [DEVIATIONS]: HEAD + ROW + row })).toEqual([expect.stringMatching(new RegExp(`^fixtures/DEVIATIONS\\.md:8: there is no fixtures/${module}: `))])
  })

  it("main exits 1 with the error and still writes both trackers", () => {
    const run = capture(() => checkPlanMain(["--write"], planWith({ "fixtures/README.md": ROW, [DEVIATIONS]: HEAD })))
    expect(run.code).toBe(1)
    expect(run.out).toEqual([expect.stringMatching(/^error check-plan: error: fixtures\/README\.md:1: /)])
  })
})

describe("a number of qadi typed into the objectives (T-P6-584)", () => {
  const withObjectives = (text: string) => {
    const root = makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01" }))
    writeFileSync(path.join(root, ".plan/OBJECTIVES.md"), text)
    return root
  }

  it("is refused with its line, and main exits 1; a finding without one passes, and so does a plan without the file", () => {
    const typed = withObjectives("# O9\n- qadi: 112 of 986 today\n")
    expect(figureErrors(typed)).toEqual([expect.stringMatching(/^\.plan\/OBJECTIVES\.md:2: "112 of 986" is a typed number of qadi: /)])
    const run = capture(() => checkPlanMain(["--write"], typed))
    expect(run.code).toBe(1)
    expect(run.out).toEqual([expect.stringContaining("is a typed number of qadi")])
    expect(figureErrors(withObjectives("- twelve declarations of qadi are lost\n"))).toEqual([])
    expect(figureErrors(makePlan([{ id: "T-M0-01" }], own({ id: "T-TRK-01" })))).toEqual([])
  })
})
