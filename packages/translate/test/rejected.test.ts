import { describe, expect, it } from "vitest"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { lean } from "./support/lean-probe.ts"

/* T-P6-428: a negative control passes only for the error it means. The texts are those of Lean 4.34.0. */
const at = (line: number, message: string, file = "<Probe>/Probe.lean", severity = "error"): string => `${file}:${line}:0: ${severity}: ${message}\n`
const guard = (line: number): string => at(line, `Expression\n  decide (f 1 = 3)\n${FALSE_GUARD}`)
const failed = (output: string, status: number | null = 1) => ({ status, output })

describe("expectRejected", () => {
  it("accepts the error that the test means, among warnings and other lines", () => {
    expectRejected(failed(guard(9)), FALSE_GUARD)
    expectRejected(failed(`${at(3, "unused variable `x`", undefined, "warning")}${guard(9)}printed\n${guard(10)}`), FALSE_GUARD, { times: 2 })
    expectRejected(failed(at(9, "Type mismatch\n  rfl", "<Other>/Other.lean")), /^Type mismatch\n {2}rfl/)
    expectRejected(failed(guard(9) + at(10, "Type mismatch")), [FALSE_GUARD, "Type mismatch"])
  })
  it.each([
    ["a module that is not there", failed(at(1, "unknown module prefix 'TsLeen'")), FALSE_GUARD],
    ["another error beside the one it means", failed(at(2, "Unknown identifier `num`") + guard(9)), FALSE_GUARD],
    ["an error that has a name beside the one it means", failed(at(2, "Unknown identifier `num`", undefined, "error(lean.unknownIdentifier)") + guard(9)), FALSE_GUARD],
    ["an error of another file", failed(guard(9) + at(2, FALSE_GUARD, "lean/TsLean/Num.lean")), FALSE_GUARD],
    ["only a warning with the text", failed(at(9, FALSE_GUARD, undefined, "warning")), FALSE_GUARD],
    ["no error at all", failed("error: something\n"), FALSE_GUARD],
    ["success", failed(guard(9), 0), FALSE_GUARD],
    ["no exit code", failed(guard(9), null), FALSE_GUARD],
    ["a guard whose index is out of bounds", failed(`${guard(9)}Error: index out of bounds\n`), FALSE_GUARD],
    ["a guard that panics", failed(`${guard(9)}PANIC at Option.get! Init.Data.Option.BasicAux:22:14: value is none\n`), FALSE_GUARD],
    ["one of two reasons", failed(guard(9)), [FALSE_GUARD, "Type mismatch"]],
  ] as const)("refuses %s", (_, outcome, reason) => {
    expect(() => expectRejected(outcome, reason)).toThrow()
  })
  it("refuses another number of errors, and says what the control was about", () => {
    expect(() => expectRejected(failed(guard(9)), FALSE_GUARD, { times: 2, about: "row 7" })).toThrow(/row 7/)
  })
  it("in the real Lean: a false guard is accepted; the same beside a misspelled import, or with a name that is not there, or with a panic, is not", { timeout: 600000 }, async () => {
    const wrong = "#guard (1 : Nat) = 2\n"
    expectRejected(await lean(`import TsLean\n#check oen\n`), "Unknown identifier `oen`", { times: 1 })
    expectRejected(await lean(`import TsLean\n${wrong}`), FALSE_GUARD, { times: 1 })
    for (const text of [`import TsLean\nimport TsLeen\n${wrong}`, `import TsLean\n#guard oen = 2\n`, `import TsLean\n#check oen\n${wrong}`, `import TsLean\n#guard (#[1, 2, 3] : Array Nat)[7]! == 3\n`, `import TsLean\n#guard (none : Option Nat).get! == 3\n`]) {
      const outcome = await lean(text)
      expect(outcome.output).toContain("error")
      expect(() => expectRejected(outcome, FALSE_GUARD)).toThrow()
    }
  })
})
