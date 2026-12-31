import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { conditionalBinding, ifThen } from "../src/emission.ts"
import { decided, ident, leanIf, raw } from "../src/leandoc.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm, resultGuard, throwGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-399: whatever TypeScript tests, Lean is given a `Bool`. A conditional spread gave it the value itself (`if x.o then`, an
 * `Option` where Lean expects a `Prop`), and an `if` whose type Lean knows late read the truth of a number as a `Prop`. Each row runs a
 * function of the fixture in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/every-test-is-a-boolean"
const REL = `${DIR}/input.ts`

type Row = readonly [fn: string, arg: number]
const upTo = (name: string, last: number): readonly Row[] => Array.from({ length: last + 1 }, (_, i): Row => [name, i])
const ROWS: readonly Row[] = [
  // Each place against each kind of value: the number is that of the value in the fixture.
  ...upTo("ofNumber", 5), ...upTo("ofText", 2), ...upTo("ofBoolean", 1), ...upTo("ofBit", 1), ...upTo("ofLetter", 1),
  ...upTo("ofNumberOrAbsent", 6), ...upTo("ofNumberOrNull", 6), ...upTo("ofTextOrAbsent", 3), ...upTo("ofBooleanOrNil", 3),
  ...upTo("ofTextOrNumber", 8), ...upTo("ofTextOrNumberOrNil", 10), ...upTo("ofObject", 0), ...upTo("ofObjectOrText", 3),
  ...upTo("ofTaggedOrNull", 2), ...upTo("ofList", 1), ...upTo("ofDateOrNull", 1),
  ...upTo("optional", 3), ...upTo("several", 3), ...upTo("joined", 3), ...upTo("late", 2), ...upTo("claims", 4), ...upTo("values", 2), ...upTo("constants", 0),
  ["thrown", 0], ["thrown", 3], ["thrown", -1],
]

const sourcesBelow = (root: string, dir = ""): readonly string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? sourcesBelow(root, join(dir, f.name)) : f.name.endsWith(".ts") ? [join(dir, f.name)] : []))

const fixture = async (): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === REL)!

type Outcome = { readonly value: unknown } | { readonly thrown: unknown }

function guard(mod: TsirModule, text: string, name: string, arg: number, node: Outcome): string {
  const { params, result, throws } = mod.functions.find((f) => f.name === name)!
  const errors = new RegExp(`\\bdef ${name} \\{ε`).test(text) ? "(ε := Empty) " : ""
  const call = `${name} ${errors}${leanTerm(arg, params[0]!.type, mod)}`
  return "thrown" in node ? throwGuard(call, node.thrown, throws, mod) : resultGuard(call, node.value, result, mod)
}

describe("every test of the language is a boolean in Lean (T-P6-399)", () => {
  it("every row agrees with Node in the real Lean compiler, and the other answer does not", { timeout: 600000 }, async () => {
    const mod = await fixture()
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (arg: number) => unknown>
    const answers = ROWS.map(([name, arg]): Outcome => {
      try {
        return { value: node[name]!(arg) }
      } catch (thrown) {
        return { thrown }
      }
    })
    expect(answers.filter((a) => "thrown" in a)).toHaveLength(1)
    const text = moduleText(mod).join("\n")
    const probe = (guards: readonly string[]): string => `${HEADER([mod])}\n${text}\nopen ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(probe(ROWS.map(([name, arg], i) => guard(mod, text, name, arg, answers[i]!))), { name: "EveryTest", runTimeoutMs: 400000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // The answer for a true value is not the one for a false value: the guards tell them apart.
    const control = await lean(probe([guard(mod, text, "ofNumber", 0, { value: node["ofNumber"]!(3) }), guard(mod, text, "ofNumber", 0, { value: node["ofNumber"]!(2) })]), { name: "EveryTestControl", runTimeoutMs: 400000 })
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(1)
  })

  it("a term that nobody says is a boolean is no test for the compiler", () => {
    const value = raw("x.o")
    // @ts-expect-error a value of the program: `emitTest` makes its test
    leanIf(value, ident("a"), ident("b"))
    // @ts-expect-error the same
    expect(ifThen(value)).toBe("if x.o then")
    // @ts-expect-error the same
    conditionalBinding({ binding: "let o ← " }, value, ["pure a"], ["pure b"])
  })

  it("the `if` of a binding that does not say its type gets the type of a bare `match`, and any other text is as it was", () => {
    const first = (binding: string, test: string): string => conditionalBinding({ binding }, decided(raw(test)), ["pure a"], ["pure b"])[0]!
    const truth = "(match x with | TsLean.JsNum.int 0 => false | _ => true)"
    expect(first("let o ← ", truth)).toBe(`let o ← if (${truth} : Bool) then do`)
    expect(first("let _ ← ", truth)).toBe(`let _ ← if (${truth} : Bool) then do`)
    expect(first("let o : JsNum ← ", truth)).toBe(`let o : JsNum ← if ${truth} then do`)
    expect(first("let o ← ", "(!x)")).toBe("let o ← if (!x) then do")
  })

  it("no other file writes an `if` as text, or says of a term that it decides", () => {
    const source = "packages/translate/src"
    const files = [...sourcesBelow(join(REPO, source))].sort()
    const having = (pattern: RegExp): readonly string[] => files.filter((file) => pattern.test(readFileSync(join(REPO, source, file), "utf8").replace(/^\s*(?:\/\/|\/?\*).*$/gm, "")))
    // `if ${…} != ${…} then` compares: what it reads is no test. `emission.ts` has `ifThen`, `print.ts` prints a `LeanIf`.
    expect(having(/\bif !?\$\{(?![^}]*\} != )/)).toEqual(["emission.ts", "print.ts"])
    // The same in any other form of text: `if (${…})`, `"if " + …`.
    expect(having(/\bif [^`\n]*\$\{|\bif ["'`] *\+/)).toEqual(["emission.ts", "expr/element-narrowing.ts", "print.ts"])
    // Each of these has the truth of a value in hand, a comparison, or a boolean. Not a new one without its reason.
    // `convert.ts`: the tag of a record that is a `bool` in Lean, and the comparison of one that is a text (T-P6-338).
    expect(having(/\bdecided\(/)).toEqual(["convert.ts", "emission.ts", "expr/conditions.ts", "expr/logic.ts", "expr/str-concat.ts", "expr/truthiness.ts", "stmt.ts"])
    // Nor under another name, nor by a cast.
    expect(having(/\bdecided as\b|^import \* as \w+ from ".*leandoc\.ts"/m)).toEqual([])
    expect(having(/^import \{[^}]*\bdecided\b[^}]*\} from/m)).toEqual(["convert.ts", "emission.ts", "expr/conditions.ts", "expr/logic.ts", "expr/str-concat.ts", "expr/truthiness.ts", "stmt.ts"])
    expect(having(/\bas (?:LeanTest|TestEmission)\b/)).toEqual(["leandoc.ts"])
    expect(having(/\bas (?:any|never)\b/)).toEqual([])
  })
})
