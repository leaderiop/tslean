import { describe, expect, it } from "vitest"

import { assessFixtureTypeCheck, compareFixtureErrors, parseTscOutput } from "../scripts/check-fixture-types.mjs"

const baseline = [
  { file: "fixtures/apps/a.ts", code: "TS2322", reason: "intentional fixture debt" },
]

describe("fixture type-validity gate", () => {
  it("parses deterministic tsc error lines and ignores continuation text", () => {
    const output = [
      "fixtures/apps/b.ts(9,4): error TS7053: Element implicitly has an 'any' type.",
      "  Property 'x' does not exist.",
      "fixtures/apps/a.ts(2,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    ].join("\n")
    expect(parseTscOutput(output, "/repo")).toEqual([
      {
        file: "fixtures/apps/a.ts",
        code: "TS2322",
        line: 2,
        column: 7,
        message: "Type 'string' is not assignable to type 'number'.",
      },
      {
        file: "fixtures/apps/b.ts",
        code: "TS7053",
        line: 9,
        column: 4,
        message: "Element implicitly has an 'any' type.",
      },
    ])
  })

  it("passes when actual file/code pairs exactly match the baseline", () => {
    const result = compareFixtureErrors(
      [{ file: "fixtures/apps/a.ts", code: "TS2322", line: 1, column: 1, message: "x" }],
      baseline,
    )
    expect(result).toEqual({ outside: [], added: [], stale: [] })
  })

  it("fails on a new error", () => {
    const result = compareFixtureErrors(
      [
        { file: "fixtures/apps/a.ts", code: "TS2322", line: 1, column: 1, message: "x" },
        { file: "fixtures/apps/b.ts", code: "TS2345", line: 2, column: 1, message: "y" },
      ],
      baseline,
    )
    expect(result.added).toEqual([
      { file: "fixtures/apps/b.ts", code: "TS2345", line: 2, column: 1, message: "y" },
    ])
  })

  it("fails when a baseline entry becomes stale", () => {
    const result = compareFixtureErrors([], baseline)
    expect(result.stale).toEqual(baseline)
  })

  it("rejects diagnostics outside fixtures/apps as configuration errors", () => {
    const outside = { file: "node_modules/pkg/index.d.ts", code: "TS2322", line: 1, column: 1, message: "x" }
    const result = compareFixtureErrors([outside], [])
    expect(result.outside).toEqual([outside])
    expect(result.added).toEqual([outside])
  })

  it("fails closed on an unlocated compiler error even with an empty baseline", () => {
    const result = assessFixtureTypeCheck({
      output: "error TS5058: The specified path does not exist: 'fixtures/tsconfig.json'.\n",
      status: 1,
      baseline: [],
      root: "/repo",
    })
    expect(result.errors).toEqual([])
    expect(result.compilerFailures).toEqual([
      "error TS5058: The specified path does not exist: 'fixtures/tsconfig.json'.",
    ])
    expect(result.passed).toBe(false)
  })
})
