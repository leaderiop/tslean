import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, it } from "vitest"
import { allFields, programTypeTable, type TsirModule } from "@ts-lean/tsir"
import { collectExternalSignatures, type ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm, optionTerm, scalarTerm } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-355 (EL-COMP-013 §3): `Array.from` of an exact object that has a name is the external that one written at the call is. Here that external is given the
 * algorithm of ECMA-262 §23.1.2.1 for an object read by index, over the record it gets: each run then ends with the list of Node. A record that had lost an
 * index, or a callback that was not run on it, would give another one. */
const DIR = "packages/translate/test/fixtures/array-like-by-name"
const REL = `${DIR}/input.ts`
const FUNCTIONS = ["viaName", "viaPlaces", "viaIndex", "viaBoth", "viaOptional", "withUndefined", "withoutFunction", "viaConstant", "viaResult", "viaSecondName", "viaChoice", "viaSpread", "spreadAtTheCall", "otherKeys", "oneOfTwo", "text", "atTheCall", "movedFraction", "counted", "ofUnion"]
/** The numbers each function is run on; `movedFraction` on fractions too. */
const WHOLE = [0, 1, 2, 3, 4, -0, -1, -2, NaN]
const FRACTIONS = [0.5, 2.5, -0.5]

/** The `length` of each record and what it has at its indices, as a function of the element type that the external takes. */
function instances(mod: TsirModule, text: string): string[] {
  const table = programTypeTable([mod])
  const shapes = new Map([...text.matchAll(/^\/-- `([^`]+)`: the canonical shape `((?:Shape|Sum)_\w+)`/gm)].map(([, record, shape]) => [record!, shape!]))
  const made = new Map<string, string>()
  for (const type of mod.types) {
    const record = table.decl(type.id)
    const shape = shapes.get(type.name)
    if (record?.k !== "record" || shape === undefined || !record.fields.some((f) => f.name === "length")) continue
    const indexed = allFields(record).filter((f) => /^(?:0|[1-9]\d*)$/.test(f.name))
    const given = indexed.map((f) => `(${f.name}, Element.of o.«${f.name}»)`)
    const textual = indexed.some((f) => f.type.k === "str" || (f.type.k === "option" && f.type.some.k === "str"))
    const held = textual ? "(Option TsLean.JsString)" : "(Option TsLean.JsNum)"
    made.set(shape, [`instance : Indexed TsLeanCorpus.Shapes.${shape} ${held} := ⟨(·.length), fun ${given.length === 0 ? "_" : "o"} => [${given.join(", ")}]⟩`, `instance : Indexed TsLeanCorpus.Shapes.${shape} Unit := ⟨(·.length), fun _ => []⟩`].join("\n"))
  }
  // A union has the instance of its object; the only text in the fixture is "ab".
  for (const type of mod.types) {
    const union = table.decl(type.id)
    const shape = shapes.get(type.name)
    if (union?.k !== "typeofUnion" || shape === undefined) continue
    const held = "(Option TsLean.JsString)"
    made.set(shape, `instance : Indexed TsLeanCorpus.Shapes.${shape} ${held} := ⟨fun | .record o => Indexed.length ${held} o | .string _ => .int 2, fun | .record o => Indexed.given o | .string _ => [(0, some ${scalarTerm("a")}), (1, some ${scalarTerm("b")})]⟩`)
  }
  return [
    "class Element (α : Type) (β : outParam Type) where of : α → β",
    "instance : Element TsLean.JsNum (Option TsLean.JsNum) := ⟨some⟩",
    "instance : Element TsLean.JsString (Option TsLean.JsString) := ⟨some⟩",
    "instance : Element (Option TsLean.JsNum) (Option TsLean.JsNum) := ⟨id⟩",
    "instance : Element (Option TsLean.JsString) (Option TsLean.JsString) := ⟨id⟩",
    "instance : Element Unit (Option TsLean.JsNum) := ⟨fun _ => none⟩",
    // What the element is at an index that is not there: `undefined`.
    "class Absent (β : Type) where absent : β",
    "instance {α : Type} : Absent (Option α) := ⟨none⟩",
    "instance : Absent Unit := ⟨()⟩",
    "class Indexed (α : Type) (β : Type) where (length : α → TsLean.JsNum) (given : α → List (Nat × β))",
    ...made.values(),
    // §23.1.2.1 steps 7 to 12 and ToLength (§7.1.20), of a whole length.
    "def arrayFrom {ε α β γ : Type} [Indexed α β] [Absent β] (o : α) (f : β → TsLean.JsNum → TsLean.JsResult ε γ) : TsLean.JsResult ε (List γ) :=",
    "  let n := match Indexed.length β o with | .int n => n.toNat | _ => 0",
    "  (List.range n).mapM fun k => f (((Indexed.given o : List (Nat × β)).lookup k).getD Absent.absent) (.int k)",
  ]
}

/** The external with that algorithm in place of no definition. */
function running(sig: ExternalSignature): string {
  const callback = /\(p1 : \((.*) → TsLean\.JsResult ε \S+\)\)/.exec(sig.decl)?.[1]?.split(" → ")
  // Without a callback the list has the elements themselves.
  const [element, index] = callback ?? [/JsResult ε \(List (\(.*\))\)$/.exec(sig.decl)![1]!]
  const f = callback === undefined ? "(fun x _ => pure x)" : index === undefined ? "(fun x _ => p1 x)" : "p1"
  return `${sig.decl.replace(/^opaque /, "def ").replace("{α0 : Type}", `{α0 : Type} [Indexed α0 ${element}]`)} := arrayFrom (β := ${element}) p0 ${f}`
}

it("Array.from of an object that has a name gives the list of Node for each whole length, and a fraction ends the run", { timeout: 900_000 }, async () => {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  const mod = program.modules.find((m) => m.path === REL)!
  expect(mod.functions.map((f) => f.name).sort()).toEqual([...FUNCTIONS, "made", "textOr"].sort())
  const js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (n: number) => readonly (number | string | undefined)[]>
  const text = moduleText(mod).join("\n")
  const guards = FUNCTIONS.flatMap((fn) => {
    const call = (n: number): string => `(${fn} (ε := Empty) ${numberTerm(n)}).run`
    const typed = new RegExp(`def ${fn} \\{ε : Type\\}`).test(text) ? call : (n: number) => call(n).replace(" (ε := Empty)", "")
    return [
      ...[...WHOLE, ...(fn === "movedFraction" ? FRACTIONS : [])].map((n) => {
        const answer = js[fn]!(n)
        const terms = [...answer].map((x) => (fn === "withoutFunction" || fn === "ofUnion" ? optionTerm(x as number | undefined) : scalarTerm(x)))
        return `#guard (match ${typed(n)} with | some (.ok xs) => decide (xs = [${terms.join(", ")}]) | _ => false) -- ${fn}(${Object.is(n, -0) ? "-0" : n})`
      }),
      // In these the length is another number, whatever `n` is.
      ...(["viaConstant", "viaChoice", "movedFraction"].includes(fn) ? [] : FRACTIONS.map((n) => `#guard (match ${typed(n)} with | some (.error (.model .nonIntegral)) => true | _ => false) -- ${fn}(${n})`)),
    ]
  })
  const header = HEADER([mod]).split("\n").filter((line) => !line.startsWith("opaque ") && !line.startsWith("/-- `x:")).join("\n")
  const outcome = await lean([header, ...instances(mod, text), "namespace TsLeanCorpus.External", ...collectExternalSignatures([mod]).map(running), "end TsLeanCorpus.External", text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "ArrayLikeByName" })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
})
