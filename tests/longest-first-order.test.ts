import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TestSequencer } from "vitest/node"
import config, { LONGEST_FIRST, longestFirst, PROJECT_DEFINITIONS } from "../vitest.config.ts"

/** T-P6-119: the longest files start first in their project, whatever their size and with no recorded duration. */

const file = (project: string, name: string): { readonly moduleId: string; readonly project: { readonly name: string } } => ({ moduleId: join(process.cwd(), name), project: { name: project } })
const namesOf = (files: readonly { readonly moduleId: string }[]): string[] => files.map((f) => f.moduleId.slice(process.cwd().length + 1))

const [LONG_UNIT, NEXT_UNIT] = LONGEST_FIRST.filter((name) => name.startsWith("packages/front/")) as [string, string]
const LONG_SPAWNING = LONGEST_FIRST.find((name) => name.startsWith("packages/cli/"))!

describe("the longest test files start first (T-P6-119)", () => {
  it("each listed file exists, once, in the spawning or the unit project", () => {
    expect(new Set(LONGEST_FIRST).size).toBe(LONGEST_FIRST.length)
    for (const name of LONGEST_FIRST) expect(existsSync(name), name).toBe(true)
    const spawning = PROJECT_DEFINITIONS.find((project) => project.name === "spawning")!.include
    expect(LONGEST_FIRST.some((name) => spawning.includes(name))).toBe(true)
    expect(LONGEST_FIRST.some((name) => !spawning.includes(name))).toBe(true)
  })

  it("moves the listed files to the head of their own project, in the list's order, and keeps every other place", () => {
    const files = [file("spawning", "b.test.ts"), file("spawning", LONG_SPAWNING), file("spawning", "a.test.ts"), file("unit", "d.test.ts"), file("unit", NEXT_UNIT), file("unit", "c.test.ts"), file("unit", LONG_UNIT)]
    expect(namesOf(longestFirst(files))).toEqual([LONG_SPAWNING, "b.test.ts", "a.test.ts", LONG_UNIT, NEXT_UNIT, "d.test.ts", "c.test.ts"])
  })

  it("the config's sequencer applies it after vitest's own order: with no recorded duration, a small listed file precedes a larger one", async () => {
    const Sequencer = config.test!.sequence!.sequencer as unknown as new (ctx: unknown) => TestSequencer
    const sizes: Record<string, number> = { [LONG_UNIT]: 1, "small.test.ts": 10, "large.test.ts": 1000 }
    const sizeOf = (key: string): { readonly size: number } => ({ size: sizes[key.slice(key.indexOf(":") + 1)]! })
    const ctx = { config: { root: process.cwd() }, cache: { getFileTestResults: () => undefined, getFileStats: sizeOf } }
    const files = ["small.test.ts", "large.test.ts", LONG_UNIT].map((name) => ({ ...file("unit", name), project: { name: "unit", config: { isolate: false, sequence: { groupOrder: 0 } } } }))
    expect(namesOf(await new Sequencer(ctx).sort(files as never))).toEqual([LONG_UNIT, "large.test.ts", "small.test.ts"])
  })
})
