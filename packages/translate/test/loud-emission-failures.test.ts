import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P0-36: four constructs that extracted and then failed to elaborate in Lean (parameter assignment, a thrown string
 * literal, a zero-parameter callback handed to an opaque external, a return inside a try body), plus the catch handler
 * that assigns (the T-P0-41 review's fifth shape). Each now elaborates with the real Lean compiler, and every function
 * the model can run is `#guard`-evaluated to what Node prints for the same fixture
 * (`node --experimental-strip-types`, recorded in the T-P0-36 handoff). `ones` calls an opaque external (no facade
 * form accepts a zero-parameter `flatMap` callback), so it is type-checked only. */

const REL = "packages/front/test/fixtures/loud-emission-failures/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

const S = `def s (x : String) : TsLean.JsString := TsLean.JsString.ofUtf16 x
def n (k : Int) : TsLean.JsNum := TsLean.JsNum.int k
def boom : Unit → TsLean.JsResult TsLean.TslValue TsLean.JsNum := fun () => throwJs (TsLean.Oracle.encStr (s "x"))
def four : Unit → TsLean.JsResult TsLean.TslValue TsLean.JsNum := fun () => pure (n 4)`

const thrown = (call: string, json: string): string =>
  `#guard (match (${call}).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`

/** A run that returns \`value\` (a function whose thrown type is the universal value has no decidable equality on its
 * fault, so the result is matched, not compared). */
const ok = (call: string, value: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${value} | _ => false)`

const GUARDS = `
-- Item 1: a parameter assigned in the body (incr(1) = 2, incr(-3) = -2; bump: += in a loop, then ++).
#guard (incr (ε := Empty) (n 1)).run = some (.ok (n 2))
#guard (incr (ε := Empty) (n (-3))).run = some (.ok (n (-2)))
#guard (bump (ε := Empty) (n 0)).run = some (.ok (n 4))
#guard (bump (ε := Empty) (n 10)).run = some (.ok (n 14))
-- Item 2: throw "neg" throws the string "neg"; otherwise the argument.
${thrown("neg (n (-1))", '"neg"')}
${ok("neg (n 2)", "(n 2)")}
${ok("neg (n 0)", "(n 0)")}
-- Item 3: type-checks against the external's signature (opaque, not evaluated).
#check (ones : List TsLean.JsNum → TsLean.JsResult TsLean.TslValue (List TsLean.JsNum))
-- Item 4: return inside try (tryRet(5) = 1, tryRet(0) = 2; tryRetThrown(5) = -1 through the catch, (-2) = -2).
#guard (tryRet (ε := Empty) (n 5)).run = some (.ok (n 1))
#guard (tryRet (ε := Empty) (n 0)).run = some (.ok (n 2))
${ok("tryRetThrown (n 5)", "(n (-1))")}
${ok("tryRetThrown (n (-2))", "(n (-2))")}
-- Item 4, catch returns: (() => 4) gives 5; a throwing callback gives -1.
${ok("catchOnlyReturns four", "(n 5)")}
${ok("catchOnlyReturns boom", "(n (-1))")}
-- The fifth shape, a catch handler that assigns: (() => 4) gives 4; a throwing callback gives -1.
${ok("catchAssign four", "(n 4)")}
${ok("catchAssign boom", "(n (-1))")}
`

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid("packages/front/test/fixtures/loud-emission-failures/tsconfig.json", { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The generated `External.lean` of the fixture's program, without its import line. */
const externalsOf = (mod: TsirModule): string => {
  const files = translate([mod]).files
  return Object.entries(files)
    .filter(([path]) => path.endsWith("/External.lean"))
    .map(([, text]) => text.split("\n").filter((l) => !l.startsWith("import ")).join("\n"))
    .join("\n")
}

describe("constructs that once extracted and then failed to elaborate (T-P0-36)", () => {
  it("emits each construct in the shape that elaborates", async () => {
    const mod = await fixture()
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted")).toEqual([])
    const body = moduleText(mod).join("\n")
    // Item 1: a mutable shadow of the parameter.
    expect(body).toMatch(/def incr [^\n]*\n {2}do\n {4}let mut x := x\n/)
    // Item 2: the thrown string is wrapped as the universal value.
    expect(body).toContain('throwJs (TsLean.Oracle.encStr (TsLean.JsString.ofUtf16 "neg"))')
    // Item 3: the lambda is a function of Unit, and the external's parameter is too.
    expect(body).toMatch(/let callback_(\d+) ← TsLean\.External\.called xs \(fun \(\) => do[\s\S]*?External\.ext_es_Array_prototype_flatMap_[0-9a-f]{8} xs callback_\1\n/)
    expect(externalsOf(mod)).toMatch(/\(p1 : \(Unit → TsLean\.JsResult ε TsLean\.JsNum\)\)/)
    // Item 4: the try's returns travel as loop control.
    expect(body).toContain("TsLean.Loop.Ctl.ret")
  })

  it("type-checks with the real Lean compiler and evaluates to the Node results", { timeout: 400000 }, async () => {
    const mod = await fixture()
    const body = moduleText(mod).join("\n")
    const text = `${HEADER([mod])}\n${externalsOf(mod)}\n${body}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
