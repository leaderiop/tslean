import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { expect } from "vitest"
import { validateReport } from "../../src/commands/verify.ts"
import { premisesText } from "../../src/theorem-words.ts"
import { runInStore, tempDir, testStore, tsProject } from "./verify-run.ts"
import type { Report } from "./verify-run.ts"
import { jsonFrom } from "../../../../tests/support/command-file.ts"

/* What `proven-needs-every-step.test.ts` and `proven-needs-extraction.test.ts` share (T-P6-635, one file until T-P6-735). */

/** `annotation` stands above `double`. The others reach it by a call, by another name for it, by a function that is
 * given it; `other` does not. */
export const program = (annotation = ""): string => `${annotation}export function double(n: number): number {
  return n * 2
}
export function quad(n: number): number {
  return double(double(n))
}
const twice = double
export function renamed(n: number): number {
  return twice(n)
}
export function given(xs: readonly number[]): number[] {
  return xs.map(double)
}
export function other(n: number): number {
  return n + 1
}
`
const HEAD = "import TsLeanProject.Index\n\nnamespace P\nopen TsLean TsLeanProject.Index\n"
export const GOOD = `
theorem double_two : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl
theorem quad_two : quad (ε := Empty) (JsNum.int 2) = pure (JsNum.int 8) := by rfl
theorem renamed_two : renamed (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl
theorem given_two : given (ε := Empty) [JsNum.int 2] = pure [JsNum.int 4] := by rfl
theorem other_two : other (ε := Empty) (JsNum.int 2) = pure (JsNum.int 3) := by rfl
theorem plain : (1 : Nat) + 1 = 2 := rfl
/-- Says nothing of \`double\`: only the proof uses it. -/
theorem by_the_way : (1 : Nat) + 1 = 2 := (fun _ => rfl : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) → (1 : Nat) + 1 = 2) double_two
theorem by_a_lemma : (2 : Nat) = 2 ∧ True := ⟨by_the_way ▸ rfl, trivial⟩
`
export const ALL = ["double_two", "quad_two", "renamed_two", "given_two", "other_two", "plain", "by_the_way", "by_a_lemma"]

export interface Said {
  readonly code: number
  readonly text: string
  readonly report: Report
  /** The level and the reason of each theorem of P. */
  readonly level: Readonly<Record<string, readonly [string, string | undefined]>>
}

/** The runs of one test file. Most rows are about one program: its library is built once and kept for the file, which removes it at its end. The
 * proofs are built, and both libraries are audited, in each row. */
export function everyStepRuns(): (source: string, proofs: string) => Said {
  let kept: string | undefined
  return (source, proofs) => verify((kept ??= testStore("tsl-every-step-store-")), source, proofs)
}

/** Runs the command, and holds the three places against each other: the screen, the report and the digest. */
function verify(store: string, source: string, proofs: string): Said {
  const project = tsProject({ "index.ts": source })
  const at = join(project, "proofs")
  mkdirSync(at)
  writeFileSync(join(at, "P.lean"), `${HEAD}${proofs}\nend P\n`)
  const out = tempDir("tsl-every-step-")
  const run = runInStore(store, ["--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "r.json"), "--digest", join(out, "d.json"), "--proofs", "P", "--proof-dir", at])
  const text = run.stdout + run.stderr
  const report = jsonFrom<Report>(run, join(out, "r.json"))
  const digest = jsonFrom<{ readonly theorems: Record<string, string>; readonly reasons?: Record<string, string> }>(run, join(out, "d.json"))
  expect(validateReport(report), text).toEqual([])
  const theorems = report.theorems as readonly (Report["theorems"][number] & { readonly reason?: string })[]
  const level: Record<string, readonly [string, string | undefined]> = {}
  for (const t of theorems) {
    level[t.name.slice(2)] = [t.status, t.reason]
    expect(text).toContain(`    ${t.name}: ${t.status}${t.reason === undefined ? "" : ` (${t.reason})`}${premisesText(t.hypotheses)} · rests on`)
    expect([digest.theorems[t.name], digest.reasons?.[t.name]]).toEqual([t.status, t.reason])
  }
  // Every other line that counts them says the same number.
  const proven = theorems.filter((t) => t.status === "PROVEN").length
  if (theorems.length > 0) expect(text).toContain(`${theorems.length} theorems in P, ${proven} PROVEN`)
  expect(text).toContain(`${theorems.length} theorems: ${proven} PROVEN`)
  expect([run.code, report.verdict]).toEqual(report.steps.every((s) => s.status === "pass") ? [0, "pass"] : [1, "fail"])
  return { code: run.code, text, report, level }
}
export const failed = (said: Said): string[] => said.report.steps.filter((s) => s.status !== "pass").map((s) => `${s.step} ${s.status}`)
export const levels = (said: Said): Record<string, string> => Object.fromEntries(Object.entries(said.level).map(([name, [status]]) => [name, status]))
export const each = (names: readonly string[], level: string): Record<string, string> => Object.fromEntries(names.map((name) => [name, level]))
