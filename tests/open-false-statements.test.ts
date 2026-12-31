import { describe, expect, it } from "vitest"
import { openAmong, openFalseStatements } from "../scripts/lib/open-false-statements.mjs"

/* T-P6-320 (D-32): the open tasks that make the score not valid. */

const task = (id: string, status: string, over: object = {}) => ({ id, status, priority: "critical-path", kpis: ["TSL-S2"], depends_on: [] as string[], ...over })

describe("the open tasks about a false statement", () => {
  it("are the critical ones with TSL-S2 alone and the edges of gate 0, while they are neither done nor dropped", () => {
    const gate = task("T-P6-316", "todo", { depends_on: ["T-P6-1", "T-P6-2"] })
    const edge = { priority: "normal", kpis: [] }
    expect(openAmong([gate, task("T-P6-1", "review", edge), task("T-P6-2", "done", edge), task("T-P6-3", "needs-human"), task("T-P6-4", "dropped"), task("T-P6-5", "todo", { priority: "normal" })])).toEqual(["T-P6-1", "T-P6-3"])
  })
  it("a task that measures a phase is none, nor is one without KPIs", () => {
    expect(openAmong([task("T-P9-26", "todo", { kpis: ["TSL-C3", "TSL-S2"] }), task("T-P6-9", "todo", { kpis: null, depends_on: null })])).toEqual([])
  })
  it("the plan of this repository can be read; one without the gate is refused", () => {
    expect(openFalseStatements(".")).not.toContain("T-P6-316")
    expect(() => openFalseStatements("fixtures")).toThrow(/has no T-P6-316/)
  })
})
