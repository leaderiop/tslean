import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { checkPlan, compareTasks, renderTracker } from "../scripts/check-plan.mjs"

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function makePlan(tasks: Array<Record<string, unknown>>) {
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
  return root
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
