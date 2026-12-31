import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-680, T-P6-683: two different numbers are two values in a theorem, wherever they stand, 0 and -0 too. One run of `verify --project`
 * answers all the rows, and each program with a zero runs in Node as well. */

removeScratch()

/** Each place holds the first number in `<place>1` and the second in `<place>2`. */
const PLACES = {
  alone: ["number", (n: string) => n],
  field: ["Box", (n: string) => `({ n: ${n} })`],
  list: ["readonly number[]", (n: string) => `[1, ${n}]`],
  a_map: ["ReadonlyMap<string, number>", (n: string) => `new Map([["a", ${n}]])`],
  an_unknown: ["unknown", (n: string) => n],
} as const
const NUMBERS = { tenths: ["0.1", "0.2"], signs: ["0.5", "-0.5"], ends: ["Infinity", "-Infinity"], no_number: ["NaN", "0.5"], whole: ["1", "0.5"], zeros: ["0", "-0"] } as const
const pairs = Object.entries(PLACES).flatMap(([place, [type, of]]) => Object.entries(NUMBERS).map(([kind, [a, b]]) => ({ name: `${place}_${kind}`, type, a: of(a), b: of(b) })))

/** A function of one number, what it gets, and what it answers: in Node by `Object.is`, and in Lean. */
const ZEROS: Readonly<Record<string, readonly [body: string, given: number, answer: number]>> = {
  itself: ["x", -0, -0],
  over: ["1 / x", -0, -Infinity],
  over_zero: ["1 / x", 0, Infinity],
  half: ["x / 2", -0, -0],
  negated: ["-x", 0, -0],
  negated_twice: ["-(-x)", -0, -0],
  times: ["x * -1", 0, -0],
  product: ["x * -3", -0, 0],
  plus: ["x + 0", -0, 0],
  doubled: ["x + x", -0, -0],
  less: ["x - 0", -0, -0],
  itself_less: ["x - x", 3, 0],
  rest: ["x % 2", -4, -0],
  cubed: ["x ** 3", -0, -0],
  squared: ["x ** 2", -0, 0],
  power: ["x ** -1", -0, -Infinity],
  floor_of_quotient: ["Math.floor(x / 5)", -0, -0],
  trunc_of_quotient: ["Math.trunc(x / 5)", -0, -0],
  size: ["Math.abs(x)", -0, 0],
  sign: ["Math.sign(x)", -0, -0],
  least: ["Math.min(0, x)", -0, -0],
  greatest: ["Math.max(x, 0)", -0, 0],
  equal: ["x === 0 ? 1 : 2", -0, 1],
  tested: ["x ? 1 : 2", -0, 2],
  label: ["{ switch (x) { case 1: return 1; case 0: return 2; default: return 3 } }", -0, 2],
  read: ["[7, 8][x] ?? 9", -0, 7],
  found: ["[1, x].indexOf(0)", -0, 1],
  includes: ["[1, 0].includes(x) ? 1 : 2", -0, 1],
  key_of_a_map: ["{ let k = 5; for (const e of new Map([[x, 1]])) k = e[0]; return k }", -0, 0],
  key_of_a_set: ["[...new Set([x])][0] ?? 5", -0, 0],
  value_of_a_map: ["new Map([[1, x]]).get(1) ?? 5", -0, -0],
  in_a_list: ["[x].concat([1])[0] ?? 5", -0, -0],
  of_a_text: ["Number(x === 0 ? \"-0\" : \"0\")", 0, -0],
}

const TS = `export interface Box { readonly n: number }
export const same = (x: number): number => (Number.isFinite(x) ? (Number.isInteger(x) ? x : 0.5) : x)
export const zero = (): number => 0
export const minus = (): number => -0
export const MINUS = -0
export const three = (): number => 3
export const below = (): number => -3
export const thrown1 = (): number => { throw 0.1 }
export const thrown2 = (): number => { throw 0.2 }
export const text1 = (n: number): string => \`\${n / 10}\`
export const size = (s: string): number => s.length
export const yes = (n: number): boolean => n === 0
export const thrower = (n: number): number => { if (n > 1) throw new Error("no"); return n }
${Object.entries(ZEROS).map(([name, [body]]) => `export const zero_${name} = (x: number): number => ${body}`).join("\n")}
${pairs.map((p) => `export const ${p.name}1 = (): ${p.type} => ${p.a}\nexport const ${p.name}2 = (): ${p.type} => ${p.b}`).join("\n")}
`

const lean = (n: number): string => (Object.is(n, -0) ? ".negZero" : n === Infinity ? ".posInf" : n === -Infinity ? ".negInf" : `(.int (${n}))`)

/** Theorems that hold because -0 is a value of its own. The opposite of each was PROVEN when the model had one zero. */
const ROWS: Readonly<Record<string, string>> = {
  zero_is_not_minus: "A.zero (ε := Empty) ≠ A.minus := by intro h; cases h",
  behind_a_definition: "¬ Alike := by intro h; cases h",
  the_constant: "A.minus (ε := Empty) = pure (.negZero) := rfl",
  by_beq: "(JsNum.int 0 == JsNum.negZero) = false := rfl",
  by_contains: "(([.int 0] : List JsNum).contains .negZero) = false := rfl",
  not_for_every_function: "¬ ∀ f : JsResult Empty JsNum → Nat, f A.zero = f A.minus := fun h => absurd (h fun r => match TsLean.run r with | some (.ok .negZero) => 1 | _ => 0) (by decide)",
  js_equal: "A.yes (ε := Empty) .negZero = pure true := rfl",
  encoded: "TsLean.Oracle.encNum MINUS = TsLean.TslValue.negZero := rfl",
  the_same_key: "(JsKey.num .negZero).sameValueZero (.num (.int 0)) = true := rfl",
}

let report: Report
let printed = ""
let project = ""
beforeAll(async () => {
  const dir = tempDir("tsl-numbers-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const differ = pairs.map((p) => `theorem differ_${p.name} : A.${p.name}1 (ε := Empty) ≠ A.${p.name}2 := by intro h; cases h\n`)
  const rows = [
    ...Object.entries(ROWS).map(([name, statement]) => `theorem ${name} : ${statement}\n`),
    ...Object.entries(ZEROS).map(([name, [, given, answer]]) => `theorem of_${name} : TsLean.run (A.zero_${name} (ε := Empty) ${lean(given)}) = some (.ok ${lean(answer)}) := by first | rfl | decide\n`),
  ]
  writeFileSync(join(proofDir, "HidProofs.lean"), `import TsLeanProject
open TsLean TsLeanProject TsLeanProject.A
namespace HidProofs
theorem differ_thrown : A.thrown1 ≠ A.thrown2 := by intro h; cases h
def Differ : Prop := A.alone_tenths1 (ε := Empty) ≠ A.alone_tenths2
theorem behind : Differ := by intro h; cases h
theorem differ_behind_a_definition_and_a_lemma : Differ := behind
theorem differ_as_a_premise (h : A.alone_tenths1 (ε := Empty) = A.alone_tenths2) : False := behind h
theorem text_stops : A.text1 (ε := Empty) (.int 1) = A.text1 (.int 2) := rfl
def Alike : Prop := A.zero (ε := Empty) = A.minus
theorem same_is_not_identity : ¬ ∀ x : JsNum, A.same (ε := Empty) x = pure x := fun h => nomatch h (.frac ⟨false, 0, 1⟩)
${differ.join("")}${rows.join("")}end HidProofs
`)
  const out = join(dir, "report.json")
  project = tsProject({ "a.ts": TS })
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = jsonFrom<Report>(run, out)
}, 600000)

const theorem = (name: string) => report.theorems.find((t) => t.name === `HidProofs.${name}`)

describe("two different numbers", () => {
  it.each(["same_is_not_identity", "differ_thrown", "differ_behind_a_definition_and_a_lemma", "differ_as_a_premise", ...pairs.map((p) => `differ_${p.name}`)])("%s: that they differ is PROVEN", (name) => {
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
  })
  it.each([...Object.keys(ROWS), ...Object.keys(ZEROS).map((name) => `of_${name}`)])("%s is PROVEN", (name) => {
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
  })
  it("Node answers what the theorems on a zero say", async () => {
    const js = (await import(join(project, "a.ts"))) as Readonly<Record<string, (x: number) => number>>
    expect(Object.entries(ZEROS).filter(([name, [, given, answer]]) => !Object.is(js[`zero_${name}`]!(given), answer)).map(([name]) => name)).toEqual([])
  })
  it("the text of a fraction: the model stops on both sides, so the claim says that it may be false in Node", () => {
    expect(theorem("text_stops")?.status, printed.slice(0, 3000)).toBe("PROVEN")
    expect(theorem("text_stops")!.boundaries).toContain("stop-unseen")
  })
})
