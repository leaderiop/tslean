import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { isLeanDerivedName, mangleIdent } from "../src/names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { asFnName, ctorName, tagFnName } from "../src/unions.ts"
import { HEADER, REPO, lean, moduleText, canonicalText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-93: every declaration under a union's name is distinct. Before, a variant tagged `tsTag` emitted the
 * constructor `Union_X.tsTag` and then `def Union_X.tsTag` (`has already been declared`), a variant `tsAs_x` next to a
 * variant `x` did the same with the narrowing to `x`, and a tag spelling a name Lean declares with every inductive
 * (`rec`, `casesOn`, `ctorIdx`, … and, for a recursive union, `below`, `brecOn`, `rec_<n>`, …) collided with that
 * declaration: the whole module failed to elaborate. Now a tag Lean spells names its constructor apart (`rec` → the
 * first of `rec'`, `rec''`, … no tag spells), and a helper a constructor spells is spelled apart the same way (`tsTag`
 * → `tsTag''` next to tags `tsTag` and `tsTag'`). Each row runs the fixture function in Node (this process imports the
 * fixture) and becomes a `#guard` on the emitted Lean (types, codecs and functions), through the real compiler. */

const DIR = "packages/translate/test/fixtures/union-helper-names"
const REL = `${DIR}/input.ts`

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

type Obj = Readonly<Record<string, unknown>>

/** The constructor each tag is expected to get: its tag, or the tag spelled apart from a name Lean declares. */
const CTOR: Readonly<Record<string, string>> = {
  rec: "rec''", // `rec'` is a tag of the same union
  recOn: "recOn'",
  casesOn: "casesOn'",
  noConfusion: "noConfusion'",
  noConfusionType: "noConfusionType'",
  ctorIdx: "ctorIdx'",
  ctorElim: "ctorElim'",
  ctorElimType: "ctorElimType'",
  _sizeOf_1: "_sizeOf_1'",
  _sizeOf_inst: "_sizeOf_inst'",
  below: "below'",
  brecOn: "brecOn'",
  rec_1: "rec_1'",
  below_1: "below_1'",
  brecOn_2: "brecOn_2'",
  _sizeOf_2_eq: "_sizeOf_2_eq'",
}

const field = (v: unknown): string => (typeof v === "number" ? num(v) : Array.isArray(v) && v.length === 0 ? "[]" : v === undefined ? "none" : String(v))

/** A fixture value as a Lean term of its union: the constructor applied to the variant record without its tag field. */
const ctor = (union: string, tag: string, fields: Obj): string => {
  const body = Object.entries(fields).filter(([k]) => k !== "kind").map(([k, v]) => `${k} := ${field(v)}`).join(", ")
  return `(Union_${union}.${mangleIdent(CTOR[tag] ?? tag)} { ${body} })`
}

interface Row {
  readonly fn: string
  readonly union: string
  readonly arg: Obj
  readonly result: "num" | "str"
}

const rowsOf = (fns: readonly [string, Row["result"]][], union: string, args: readonly Obj[]): Row[] =>
  args.flatMap((arg) => fns.map(([fn, result]) => ({ fn, union, arg, result })))

const TAG_FNS: readonly Obj[] = [{ kind: "Option", m: 1 }, { kind: "tsTag", t: 2 }, { kind: "tsTag'", u: 3 }]
const AS_PAIRS: readonly Obj[] = [{ kind: "x", p: 4 }, { kind: "tsAs_x", q: 5 }]
const DERIVED: readonly Obj[] = ["rec", "rec'", "recOn", "casesOn", "noConfusion", "noConfusionType", "ctorIdx", "ctorElim", "ctorElimType", "_sizeOf_1", "_sizeOf_inst"].map(
  (kind, i) => ({ kind, [String.fromCharCode(97 + i)]: i + 1 }),
)
const TREES: readonly Obj[] = [
  { kind: "below", n: 6 },
  { kind: "brecOn", kids: [] },
  { kind: "rec_1", next: undefined },
  { kind: "below_1", n: 7 },
  { kind: "brecOn_2", n: 8 },
  { kind: "_sizeOf_2_eq", n: 9 },
]

const ROWS: readonly Row[] = [
  ...rowsOf([["tagFnValue", "num"], ["tagFnTag", "str"]], "TagFn", TAG_FNS),
  ...rowsOf([["asPairValue", "num"], ["asPairTag", "str"]], "AsPair", AS_PAIRS),
  ...rowsOf([["derivedValue", "num"], ["derivedTag", "str"]], "Derived", DERIVED),
  ...rowsOf([["treeValue", "num"], ["treeTag", "str"]], "Tree", TREES),
]

const guardFor = (row: Row, node: unknown): string => {
  const call = `(${row.fn} (ε := Empty) ${ctor(row.union, row.arg["kind"] as string, row.arg)})`
  const expected = row.result === "num" ? num(node as number) : str(node as string)
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${expected} | _ => false)`
}

/** A function building a union value: its result's tag (through the union's own tag function) is Node's. */
const makerGuard = (fn: string, union: string, tagFn: string, node: Obj): string =>
  `-- ${fn}(5) — Node: ${JSON.stringify(node)}\n#guard (match (${fn} (ε := Empty) ${num(5)}).run with | some (.ok v) => Union_${union}.${tagFn} v == ${str(node["kind"] as string)} | _ => false)`

async function extracted(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly").map((o) => `${o.decl} ${o.status} ${o.codes.join(",")}`)).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

/** A union declaration of the given tags, named `U`, for the spelling alone (no extraction, no Lean). */
const unionOfTags = (tags: readonly string[]): Parameters<typeof ctorName>[1] =>
  ({ k: "union", id: "t:u.ts#U", name: "U", tagField: "kind", variants: tags.map((tag, i) => ({ tag, record: `t:u.ts#R${i}` })) }) as never
const BARE = { ref: () => "U", site: () => "U" } as unknown as LeanNames
const declared = (tags: readonly string[]): readonly string[] => {
  const union = unionOfTags(tags)
  return [...tags.map((t) => ctorName(BARE, union, t)), tagFnName(BARE, union), ...tags.map((t) => asFnName(BARE, union, t))]
}

describe("the declarations under a union's name are distinct (T-P2-93)", () => {
  it("a helper spelled apart skips every name another helper or a constructor takes, natural or primed", () => {
    // Every narrowing below but the last two is a constructor's name, so each is primed past the others.
    const names = declared(["x", "x'", "tsAs_x", "tsAs_x'", "tsAs_x''"])
    expect(new Set(names).size).toBe(names.length)
    expect(names).toEqual(["U.x", "U.x'", "U.tsAs_x", "U.tsAs_x'", "U.tsAs_x''", "U.tsTag", "U.tsAs_x'''", "U.tsAs_x''''", "U.tsAs_tsAs_x", "U.tsAs_tsAs_x'", "U.tsAs_tsAs_x''"])
    // A tag `x` with constructors `x'` and `tsAs_x`: the narrowing to `x` skips the natural narrowing to `x'`.
    expect(declared(["x", "x'", "tsAs_x"])).toEqual(["U.x", "U.x'", "U.tsAs_x", "U.tsTag", "U.tsAs_x''", "U.tsAs_x'", "U.tsAs_tsAs_x"])
    // A union whose tags spell nothing keeps every natural name.
    expect(declared(["a", "b"])).toEqual(["U.a", "U.b", "U.tsTag", "U.tsAs_a", "U.tsAs_b"])
    // Each tag keeps its names when the variants are written in another order: the canonical union has them sorted, and the
    // module's aliases are read in the module's order (T-P6-295).
    const tags = ["x", "x'", "tsAs_x", "tsAs_x'", "tsAs_x''"]
    const named = (order: readonly string[]): ReadonlyMap<string, readonly string[]> => new Map(tags.map((tag) => [tag, [ctorName(BARE, unionOfTags(order), tag), asFnName(BARE, unionOfTags(order), tag)]]))
    expect(named([...tags].reverse())).toEqual(named(tags))
    // A tag that is not one of the union's is an internal error, never a guessed name.
    expect(() => ctorName(BARE, unionOfTags(["a"]), "b")).toThrow(/not a tag of the union U/)
    expect(() => asFnName(BARE, unionOfTags(["a"]), "b")).toThrow(/not a tag of the union U/)
  })

  it("a helper a constructor spells, and a constructor Lean spells, are spelled apart; other names keep their text", async () => {
    const mod = await extracted()
    const emitted = moduleText(mod).join("\n")
    const declared = (union: string): string => canonicalText(mod, union)
    // `tsTag` and `tsTag'` are constructors: the tag function is `tsTag''`; the narrowings keep their names.
    expect(declared("Union_TagFn")).toMatch(/inductive Union_TagFn where\n {2}\| Option \(v : [^)]*\)\n {2}\| tsTag \(v : [^)]*\)\n {2}\| tsTag' \(v : [^)]*\)\n/)
    expect(declared("Union_TagFn")).toMatch(/def Union_TagFn\.tsTag'' : [^\n]* → TsLean\.JsString\n {2}\| \.Option _ => /)
    expect(declared("Union_TagFn")).not.toMatch(/def Union_TagFn\.tsTag :/)
    expect(declared("Union_TagFn")).toMatch(/def Union_TagFn\.tsAs_tsTag : /)
    // `tsAs_x` is a constructor: the narrowing to `x` is `tsAs_x'`; the one to `tsAs_x` keeps `tsAs_tsAs_x`.
    expect(declared("Union_AsPair")).toMatch(/def Union_AsPair\.tsTag : /)
    expect(declared("Union_AsPair")).toMatch(/def Union_AsPair\.tsAs_x' : [^\n]*\n {2}\| \.x v => some v\n/)
    expect(declared("Union_AsPair")).toMatch(/def Union_AsPair\.tsAs_tsAs_x : [^\n]*\n {2}\| \.tsAs_x v => some v\n/)
    expect(declared("Union_AsPair")).not.toMatch(/def Union_AsPair\.tsAs_x :/)
    // Every tag Lean spells names a constructor apart; `rec'` is a tag, so `rec` takes `rec''`. The helpers are named
    // by the tag, not by the constructor.
    expect(declared("Union_Derived")).toMatch(/inductive Union_Derived where\n(?: {2}\| [^\n]*\n)* {2}\| rec'' \(v : [^)]*\)\n {2}\| rec' \(v : [^)]*\)\n {2}\| recOn' \(v : [^)]*\)\n/)
    expect(declared("Union_Derived")).toMatch(/def Union_Derived\.tsAs_rec : [^\n]*\n {2}\| \.rec'' v => some v\n/)
    expect(declared("Union_Derived")).toMatch(/\| \.rec'' _ => \(TsLean\.JsString\.ofUtf16 "rec"\)\n/)
    // The module has an alias of each of those names, so what reads the union in it writes them as before.
    expect(emitted).toMatch(/^export TsLeanCorpus\.Shapes\.Union_\w+ \(rec'' rec' recOn' [^)]* tsTag tsAs_rec tsAs_rec' tsAs_recOn [^)]*\)$/m)
    // The codec names the same constructors.
    expect(emitted).toMatch(/\| \.rec'' r => TsLean\.TslValue\.variant "rec" /)
    expect(emitted).toMatch(/\| \.variant "rec" r => [^\n]*\.Union_Derived\.rec'' <\$> /)
    expect(emitted).toMatch(/ {2}inductive Union_Tree where\n {4}\| below' \(v : [^)]*\)\n {4}\| brecOn' \(v : [^)]*\)\n {4}\| rec_1' \(v : [^)]*\)\n {4}\| below_1' \(v : [^)]*\)\n {4}\| brecOn_2' \(v : [^)]*\)\n {4}\| _sizeOf_2_eq' \(v : [^)]*\)\n/)
    expect(emitted).toMatch(/def Union_Tree\.tsTag : /)
  })

  it("names Lean declares with an inductive are the ones the translator spells apart (measured in real Lean)", { timeout: 600000 }, async () => {
    // Recursive through `List` and `Option` (nested occurrences), so every class of derived name is declared.
    const probe = [
      "mutual",
      "  inductive U where",
      "    | a (v : R)",
      "    | b (v : R)",
      "  structure R where",
      "    kids : List U",
      "    next : Option U",
      "    opt : Option R",
      "end",
      "inductive W where",
      "  | a (v : Nat)",
      "  | b (v : Nat)",
      "open Lean in",
      "#eval show MetaM Unit from do",
      "  let env ← getEnv",
      "  for (n, _) in env.constants.map₂.toList do",
      "    match n with",
      "    | .str (.str .anonymous p) s => if p == \"U\" || p == \"W\" then IO.println s!\"derived:{s}\" else pure ()",
      "    | _ => pure ()",
    ].join("\n")
    const result = await lean(`import Lean\n${probe}\n`, { name: "UnionDerivedNamesProbe" })
    expect(result.status, result.output).toBe(0)
    const derived = [...new Set([...result.output.matchAll(/derived:(\S+)/g)].map((m) => m[1]!))].filter((n) => n !== "a" && n !== "b").sort()
    // The probe sees each class: recursors, recursion over the family, the nested ones and the `SizeOf` instance.
    for (const name of ["rec", "casesOn", "ctorIdx", "below", "brecOn", "rec_1", "below_2", "brecOn_1", "_sizeOf_1", "_sizeOf_3_eq", "_sizeOf_inst"]) expect(derived).toContain(name)
    expect(derived.filter((n) => !isLeanDerivedName(n))).toEqual([])
    // and nothing that is not derived is treated as derived.
    for (const name of ["a", "tsTag", "rec_0", "rec_01", "recs", "below_", "_sizeOf_", "_sizeOf_1_eqs", "inj", "elim", "mk"]) expect(isLeanDerivedName(name), name).toBe(false)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg)))
    expect(guards.length).toBe(44)
    guards.push(
      makerGuard("makeTsTag", "TagFn", "tsTag''", exports["makeTsTag"]!(5) as Obj),
      makerGuard("makeRec", "Derived", "tsTag", exports["makeRec"]!(5) as Obj),
    )
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "UnionHelperNamesProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting another variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `derivedValue({ kind: "rec", a: 1 })` is 1 in Node; claiming 101 (the `rec'` row's result) must fail.
    const wrong = `#guard (match (derivedValue (ε := Empty) ${ctor("Derived", "rec", { a: 1 })}).run with | some (.ok v) => v == ${num(101)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "UnionHelperNamesControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
