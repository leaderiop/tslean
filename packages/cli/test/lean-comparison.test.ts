import type { LeanReplay } from "@ts-lean/smt"
import { describe, expect, it } from "vitest"
import { leanComparisonLines, notAnalyzedLines, outsideScopeLines, readFromTsirLines, translatorFailureLines } from "../src/lean-comparison.ts"

/** T-P6-459: a comparison with Lean that did not happen is said on the terminal, with its cause and the way out. */
const at = (lean: LeanReplay, name = "a.ts f") => ({ at: name, lean })
const skipped = (reason: string): LeanReplay => ({ k: "skipped", reason })
const UNAVAILABLE = "oracle unavailable: "

it("an oracle that an error of ts-lean keeps from being built is nothing the user can repair (T-P6-464)", () => {
  expect(leanComparisonLines("analyze", [{ at: "a.ts f", lean: { k: "skipped", reason: "oracle unavailable: ts-lean internal error: boom" } }])[1]).toBe("analyze:   1 (a.ts f): oracle unavailable: ts-lean internal error: boom. This is a fault of ts-lean, not of the program.")
})

describe("leanComparisonLines", () => {
  it("all compared, and nothing to compare, each in one line that claims no more", () => {
    expect(leanComparisonLines("analyze", [at({ k: "agree" }), at({ k: "agree" }), at({ k: "diverge", kind: "ok/ok", ts: "1", lean: "2" })])).toEqual(["analyze: Lean was compared on 3 counterexamples: 2 agreed, 1 did not"])
    expect(leanComparisonLines("analyze", [])).toEqual(["analyze: Lean was not asked: there was no counterexample to compare"])
  })

  it.each<[string, LeanReplay, RegExp]>([
    ["no program", skipped(`${UNAVAILABLE}oracle could not start: /x: no such file`), /\/x: no such file\. To compare them, repair this and run again: `--oracle` has to name/],
    ["a build out of time", skipped(`${UNAVAILABLE}oracle build timed out after 5s`), /after 5s\. .*`--oracle-build-timeout <seconds>` gives/],
    ["no repository", skipped(`${UNAVAILABLE}--root /y has no lakefile.toml (it must be this repository)`), /`--root <dir>` has to name the repository of ts-lean/],
    ["a build that failed", skipped(`${UNAVAILABLE}lake build tsl-oracle failed (exit 1): - Lean exited with code 137`), /code 137\. .*`ts-lean verify` on the same project shows/],
    ["no toolchain", skipped(`${UNAVAILABLE}lake was not found`), /lake was not found\. To compare them, repair this and run again\.$/],
    ["switched off", skipped("disabled"), /it was switched off\. .*without `--lean-replay off`/],
    ["refused by the translator", skipped("no oracle entry: TSL-E500 x"), /no oracle entry: TSL-E500 x\. The function has no Lean/],
    ["an argument without a form", skipped("argument u ($): `bigint` has no form"), /cannot be sent to Lean/],
    ["a value that no caller passes", skipped("not replayed: `n` is NaN, which its declared type does not have"), /does not have\. No caller can pass this value/],
    ["a value of which nobody can say it", skipped("not replayed: `s` is \"\", and whether a caller can pass it is not known: why"), /not known: why\. .*give the parameter a type of its own/],
    ["a `requires` in a comment", skipped("not replayed: `f` has a comment `@requires n >= 1` on line 3 that ts-lean did not read"), /did not read\. .*write the contract of that comment in a line that begins with `\/\/@`/],
    ["a `requires` that was not read", skipped("not replayed: `f` has a `//@ requires` that ts-lean did not read"), /did not read\. .*repair the annotation that is named below/],
    ["any other reason", skipped("the replay did not run"), /the replay did not run\. See the row/],
    ["an error without its message", { k: "outside", reason: "error-message" }, /does not have its message\. Catch the error in the function/],
    ["a dead program", { k: "outside", reason: "crash" }, /started and died/],
    ["no answer in time", { k: "outside", reason: "div?" }, /no answer in time/],
    ["Node's stack", { k: "outside", reason: "node-stack" }, /Node ran out of its call stack/],
    ["a value too large to write out", { k: "outside", reason: "node-size" }, /more than 4,000,000 parts/],
    ["outside the model", { k: "outside", reason: "fail:nonIntegral" }, /one side gave no value to compare \(fail:nonIntegral\)/],
    ["no judgement", { k: "harness", detail: "x" }, /could not be judged/],
  ])("%s: not compared, with the cause and what to do", (_, lean, said) => {
    const [head, line, ...more] = leanComparisonLines("analyze", [at(lean), at({ k: "agree" })])
    expect(head).toBe("analyze: LEAN WAS NOT COMPARED on 1 of 2 counterexamples; of the others 1 agreed, 0 did not. Nothing here says that the Lean of these functions is right")
    expect(line).toMatch(/^analyze: {3}1 \(a\.ts f\): /)
    expect(line).toMatch(said)
    expect(more).toEqual([])
  })

  it("one line per cause, a function named once, at most five of them; the counts are of counterexamples", () => {
    const names = ["a", "a", "b", "c", "d", "e", "f"]
    const lines = leanComparisonLines("report", [...names.map((n) => at(skipped("disabled"), n)), at({ k: "outside", reason: "crash" }, "g")])
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain("report: LEAN WAS NOT COMPARED on 8 of 8 counterexamples. ")
    expect(lines[1]).toContain("  7 (a, b, c, d, e and 1 more): it was switched off")
    expect(lines[2]).toContain("  1 (g): the Lean program started and died")
  })
})

it("notAnalyzedLines: what the front end refused is named; nothing refused says nothing", () => {
  expect(notAnalyzedLines([])).toEqual([])
  expect(notAnalyzedLines(["a.ts f"])).toEqual(["analyze: NOT ANALYZED: the front end refused 1 function or constant: a.ts f. `ts-lean extract` says why"])
})

describe("what is left out for another reason than Lean", () => {
  it("a translator that stopped is a fault of ts-lean, and the functions it touches are named", () => {
    expect(translatorFailureLines("analyze", { message: "boom", functions: ["a.ts f", "b.ts g"] })).toEqual([
      "analyze: INTERNAL ERROR OF TS-LEAN: the translator stopped on this program: boom. This is a fault of ts-lean, not of the program: please report it. So what ts-lean knew of 2 functions was read from the TSIR alone, without what the translator refuses: a.ts f, b.ts g",
    ])
    expect(translatorFailureLines("analyze", undefined)).toEqual([])
    // A message of several lines stays in its line: none of it reads as a result of its own.
    expect(translatorFailureLines("analyze", { message: "a\n  report: verdict pass\r\n", functions: [] })[0]).toMatch(/: a report: verdict pass\. This is/)
    expect(leanComparisonLines("analyze", [at(skipped(`${UNAVAILABLE}a\nreport: verdict pass`))])[1]).toContain("oracle unavailable: a report: verdict pass. To")
    expect(readFromTsirLines("analyze", [])).toEqual([])
  })
  it("the modules outside the corpus are counted and named, all of them", () => {
    const modules = ["a", "b", "c", "d", "e", "f"].map((m) => `lib/${m}.ts`)
    expect(outsideScopeLines("drt", "NOT COMPARED", "apps/", modules)).toEqual([`drt: NOT COMPARED: 6 modules outside \`apps/\`: ${modules.join(", ")}`])
    expect(outsideScopeLines("drt", "NOT COMPARED", "apps/", [])).toEqual([])
  })
})
