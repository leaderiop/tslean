import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE, fieldValueType, isUnknownType } from "@ts-lean/tsir"
import { isMonadic } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix, type LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-216: a tuple that may be `undefined`, `null` or both, read through `?.`: a member at a literal index is the projection of
 * the payload, as a field of a record is, and the length is the arity. An absent tuple reads as `undefined`, which joins the
 * `undefined` of an optional member and is a value of the carrier for an `unknown` one. Every function is run in Node (this process
 * imports the fixture) at every nil its parameter admits and at values, and each run becomes a `#guard` on the emitted Lean,
 * through the real compiler. */

const DIR = "packages/translate/test/fixtures/reads-of-an-absent-tuple"
const file = (name: string): string => `${DIR}/${name}.ts`

/** The present first arguments of each function, and its second ones. */
interface Rows {
  readonly fns: readonly string[]
  readonly values: readonly unknown[]
  readonly rest?: readonly unknown[]
}

const PAIRS = [["a", 0], ["", 7]]
const HELD = [["a", undefined], ["b", null], ["c", "s"], ["d", 7], ["e", ["x", 1]], ["f", { k: 1 }]]
const TRIPLES = [[1, "m", false], [0, "", true]]
const VARIANTS = [[{ tag: "a", n: 3 }, 0], [{ tag: "b", s: "t" }, 1]]
const HOLDERS = [{ pair: ["a", 1], held: ["b", null] }, { pair: ["", 0], held: ["b", "u"], maybe: ["m", 2] }]

const ROWS: readonly Rows[] = [
  { fns: ["memberUndefined", "memberNull", "member", "first", "mutable", "memberOr", "memberIs", "isAbsent", "truthy", "text", "kindOf", "narrowed", "narrowedAgain", "bound", "assigned", "lengthUndefined", "lengthNull", "length", "lengthIs", "lengthNarrows", "absentHere"], values: PAIRS },
  { fns: ["middle", "last", "lengthOr"], values: TRIPLES },
  { fns: ["only"], values: [[0], [5]] },
  { fns: ["optional", "optionalOr", "optionalNarrowed"], values: [[undefined, 1], ["o", 2]] },
  { fns: ["optionalOnly"], values: [[undefined], [3]] },
  { fns: ["kinds", "notText", "isText"], values: [["k", true], [4, false]] },
  { fns: ["variant", "variantInPlace", "tagOf", "notAInPlace"], values: VARIANTS },
  { fns: ["switched"], values: [["x", 0], ["y", 0]] },
  { fns: ["nilMember"], values: [[undefined, 1]] },
  { fns: ["functions"], values: [true, false] },
  { fns: ["unknownUndefined", "unknownNull", "unknownMember", "unknownShown", "unknownIsNull", "unknownKind", "unknownNotNull", "unknownPresent", "unknownList", "unknownBound", "besideUnknown", "arity", "unknownLength", "stored"], values: HELD },
  { fns: ["unknownOnly"], values: [[undefined], [null], ["s"]] },
  { fns: ["arityNested"], values: [[[1], [null, "a"], { v: 1 }]] },
  { fns: ["ofField", "ofFieldLength", "ofHeld", "ofMaybe", "maybeLength"], values: HOLDERS },
  { fns: ["ofInner"], values: [{ inner: HOLDERS[0] }] },
  { fns: ["ofElement", "ofElementLength"], values: [[], PAIRS] },
  { fns: ["nested"], values: [[["n", 1], 2]] },
  { fns: ["nestedMaybe"], values: [[["n", 1], 2], [undefined, 2]] },
  { fns: ["nestedField"], values: [[HOLDERS[0], 2]] },
  { fns: ["mapped"], values: [[], [undefined, PAIRS[0], null]] },
  { fns: ["listMember"], values: [[[], 1], [["x", "y"], 2]] },
  { fns: ["ofMap"], values: [new Map(), new Map([["k", ["a", 1]]])], rest: ["k"] },
  // The call that gives the receiver throws on -1 in both runs.
  { fns: ["called", "calledLength"], values: PAIRS, rest: [-1, 0] },
]
/** Functions that only give another its value or its receiver. */
const HELPERS = ["show", "pairs"]

const UNCHECKED_ROWS: readonly Rows[] = [
  { fns: ["member"], values: PAIRS },
  { fns: ["unknownMember", "length", "arity"], values: HELD },
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

const text = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`

/** The carrier's term of any value. */
function carrier(v: unknown): string {
  if (v === undefined) return "TsLean.Unknown.undef"
  if (v === null) return "TsLean.Unknown.null"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") return `(TsLean.Unknown.num (TsLean.JsNum.int (${v})))`
  if (typeof v === "string") return `(TsLean.Unknown.str ${text(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(carrier).join(", ")}])`
  return `(TsLean.Unknown.obj [${Object.entries(v as object).map(([k, x]) => `(${text(k)}, ${carrier(x)})`).join(", ")}])`
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isUnknownType(type)) return carrier(v)
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return text(v as string)
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "map":
      return `(TsLean.JsMap.ofEntries [${[...(v as Map<string, unknown>)].map(([k, x]) => `(TsLean.JsKey.str ${text(k)}, ${term(x, type.value, e)})`).join(", ")}])`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a type that holds one is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") {
        const held = v as Record<string, unknown>
        return `{ ${decl.fields.map((f) => `${f.name} := ${term(held[f.name], fieldValueType(f), e)}`).join(", ")} }`
      }
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField] as string
        return `(${ctorName(e.names, decl, tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, e)})`
      }
      if (decl?.k === "typeofUnion") {
        const kind = typeof v === "string" ? "str" : "num"
        return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, decl.members.find((m) => m.k === kind)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The nils a parameter's type admits. */
const nilsOf = (type: TsirType): readonly unknown[] => (type.k !== "option" ? [] : type.none === "both" ? [undefined, null] : [type.none === "undef" ? undefined : null])

async function fixture(name: "input" | "unchecked"): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/${name === "input" ? "tsconfig.json" : "tsconfig.unchecked.json"}`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === file(name)) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x)) ?? "undefined"
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def (?:${name}|«${name}») [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

type Outcome = { readonly value: unknown } | "throws"

function nodeRun(exports: Record<string, unknown>, fn: string, args: readonly unknown[]): Outcome {
  try {
    return { value: (exports[fn] as (...args: readonly unknown[]) => unknown)(...args) }
  } catch {
    return "throws"
  }
}

function guard(e: Emitted, name: string, args: readonly unknown[], node: Outcome): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = defOf(e, name).includes("{ε : Type}") ? "(ε := Empty) " : ""
  const call = `(${defOf(e, name).split(" ")[1]} ${err}${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  const expected = node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, e)}`
  return `-- ${name}(${args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** A guard per function, per nil its parameter admits and per value, per second argument. */
function guards(e: Emitted, exports: Record<string, unknown>, rows: readonly Rows[]): readonly string[] {
  return rows.flatMap(({ fns, values, rest }) =>
    fns.flatMap((name) => {
      const first = e.mod.functions.find((f) => f.name === name)!.params[0]!.type
      return [...nilsOf(first), ...values].flatMap((v) => (rest === undefined ? [[v]] : rest.map((r) => [v, r]))).map((args) => guard(e, name, args, nodeRun(exports, name, args)))
    }),
  )
}

const load = async (name: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, file(name))).href)) as Record<string, unknown>
const names = (rows: readonly Rows[]): Set<string> => new Set(rows.flatMap((r) => r.fns))

describe("a tuple that may be absent read through `?.` (T-P6-216)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const exports = await load("input")
    expect(new Set([...names(ROWS), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: either nil reads as `undefined`, a member and the length alike.
    expect([["member", [undefined]], ["member", [null]], ["member", [["a", 1]]], ["length", [null]], ["length", [["a", 1]]], ["unknownMember", [["a", null]]], ["called", [null, -1]]].map(([fn, args]) => nodeRun(exports, fn as string, args as unknown[]))).toEqual([
      { value: undefined }, { value: undefined }, { value: 1 }, { value: undefined }, { value: 2 }, { value: null }, "throws",
    ])
    const constants = e.mod.constants.map((c) => `-- ${c.name} Node: ${shown(exports[c.name])}\n#guard ${c.name} == ${term(exports[c.name], c.type, e)}`)
    expect(constants).toHaveLength(8)
    const outcome = await lean(probe(e, [...guards(e, exports, ROWS), ...constants]), { name: "ReadsOfAnAbsentTupleProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every row agrees with Node with `noUncheckedIndexedAccess` off", { timeout: 900000 }, async () => {
    const e = await fixture("unchecked")
    const exports = await load("unchecked")
    expect(names(UNCHECKED_ROWS)).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const outcome = await lean(probe(e, guards(e, exports, UNCHECKED_ROWS)), { name: "ReadsOfAnAbsentTupleUncheckedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with another value than Node's is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture("input")
    const wrong = [guard(e, "member", [null], { value: 0 }), guard(e, "length", [null], { value: 2 }), guard(e, "unknownMember", [null], { value: null })]
    const outcome = await lean(probe(e, wrong), { name: "ReadsOfAnAbsentTupleControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("a false claim about a member is a model failure, and a constant that makes one is refused", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.lies.json`)
    const mod = program.modules.find((m) => m.path === file("lies")) as TsirModule
    const { declarations } = translate([mod])
    const refused = mod.constants.filter((c) => declarations.get(c.id as string)!.status === "refused")
    expect(refused.map((c) => [c.name, (declarations.get(c.id as string) as { readonly code: string }).code])).toEqual([["LIE", "TSL-E502"], ["LIE_UNKNOWN", "TSL-E502"], ["LIE_UNKNOWN_ABSENT", "TSL-E502"], ["LIE_SECOND", "TSL-E502"]])
    const e: Emitted = { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
    const exports = await load("lies")
    const kept = mod.constants.filter((c) => !refused.includes(c)).map((c) => `#guard ${c.name} == ${term(exports[c.name], c.type, e)}`)
    const fails = ([["member", [4, true]], ["unknownMember", ["a", 7]], ["unknownMember", null], ["second", [true, 4]]] as const).map(([name, t]) => `#guard (match (${name} (ε := Empty) ${term(t, mod.functions.find((f) => f.name === name)!.params[0]!.type, e)}).run with | some (.error (.model .unsupported)) => true | _ => false)`)
    const outcome = await lean(probe(e, [...kept, ...fails]), { name: "ReadsOfAnAbsentTupleLies" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a member that holds `null`, a computed index and a method are refused, whatever the nils", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.refused.json`)
    const mod = program.modules.find((m) => m.path === file("refused")) as TsirModule
    const { declarations } = translate([mod])
    const refused = (part: string): unknown => expect.objectContaining({ status: "refused", code: "TSL-E500", detail: expect.stringContaining(part) })
    const holdsNull = refused("a read `t?.[0]` of a member that holds `null` has no emission")
    expect(Object.fromEntries(mod.functions.map((f) => [f.name, declarations.get(f.id as string)]))).toEqual({
      nullMember: holdsNull,
      nilMember: holdsNull,
      nullNarrowed: holdsNull,
      computed: refused("a tuple read at a computed index (`t[i]`) has no emission"),
      method: refused("on a tuple receiver has no emission"),
    })
  })

  it("by its type: through aliases of the option, of the tuple and of the member, at `-0` and out of range", () => {
    const span = { file: "a.ts", start: 0, end: 1, line: 1, column: 1 }
    const [num, str, unknown]: readonly TsirType[] = [{ k: "num" }, { k: "str" }, UNKNOWN_TYPE]
    const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:a.ts#${name}`, name, target, span }) as unknown as TsirTypeDecl
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` }) as TsirType
    const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
    const option = (some: TsirType, none = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
    const types = [alias("Pair", tuple(str!, num!)), alias("Maybe", option(ref("Pair"))), alias("Any", unknown!), alias("Some", option(str!)), alias("Null", option(str!, "null")), alias("Held", option(tuple(ref("Any"), str!)))]
    const decls = new Map(types.map((t) => [t.id as string, t]))
    const t = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:t", type, span }) as unknown as TsirExpr
    const read = (type: TsirType, k: number, at: TsirType): TsirExpr => ({ k: "index", arr: t(type), index: { k: "lit", value: k, type: { k: "lit", value: k }, span }, type: at, span }) as unknown as TsirExpr
    const length = (type: TsirType): TsirExpr => ({ k: "field", obj: t(type), name: "length", optionalChain: true, type: option(num!), span }) as unknown as TsirExpr
    /** The text of the body of a function that returns `value`; with `bound`, through a `const` declared at its type. */
    const bodyOf = (type: TsirType, value: TsirExpr, bound = false): string => {
      const name = { k: "var", ref: "l:x", type: value.type, span }
      const body = bound ? [{ k: "let", id: "l:x", name: "x", mutable: false, type: value.type, init: value, span }, { k: "return", value: name, span }] : [{ k: "return", value, span }]
      const fn = { id: "v:a.ts#f", name: "f", typeParams: [], params: [{ id: "l:t", name: "t", type }], result: value.type, throws: null, effects: { mutatesParams: [], reads: [], writes: [], throws: [] }, ownership: null, body, span, specs: null, exported: true }
      const out = translate([{ path: "a.ts", imports: [], types, functions: [fn], constants: [], externals: [] } as unknown as TsirModule])
      const outcome = out.declarations.get("v:a.ts#f")!
      return outcome.status === "refused" ? outcome.detail : /^def f .*\n +do\n([^]*?)(?=\n\S|\n*(?![^]))/m.exec(Object.values(out.files).find((f) => f.includes("def f "))!)![1]!.split("\n").map((l) => l.trim()).join("; ")
    }
    for (const type of [option(tuple(str!, num!)), option(ref("Pair")), ref("Maybe")]) {
      expect(bodyOf(type, read(type, 1, option(num!)))).toBe("return (_root_.Option.map (fun o => o.2) t)")
      expect(bodyOf(type, read(type, -0, option(str!)))).toBe("return (_root_.Option.map (fun o => o.1) t)")
      expect(bodyOf(type, length(type))).toBe("return (_root_.Option.map (fun _ => (TsLean.JsNum.int 2)) t)")
      expect(bodyOf(type, read(type, 2, option(num!)))).toBe("a tuple read at index 2 is outside the 2 members of the tuple")
    }
    expect(bodyOf(ref("Held"), read(ref("Held"), 0, unknown!))).toBe("return ((_root_.Option.map (fun o => o.1) t).getD TsLean.Unknown.undef)")
    // A member that may itself be `undefined`, or hold `null`, through an alias.
    const members = option(tuple(ref("Some"), ref("Null")))
    expect(bodyOf(members, read(members, 0, option(str!)))).toBe("return (_root_.Option.bind t (fun o => o.1))")
    expect(bodyOf(members, read(members, 1, option(str!, "both")))).toContain("a read `t?.[1]` of a member that holds `null` has no emission")
    // Read at the member's own type, which no `undefined` has: the absent tuple is a model failure; a name keeps the option until it is read.
    const [pair, FAIL] = [option(tuple(str!, num!)), "(TsLean.failModel TsLean.ModelError.unsupported)"]
    expect(bodyOf(pair, read(pair, 1, num!))).toBe(`let idx_some_1 ← (_root_.Option.map (fun o => o.2) t).getDM ${FAIL}; return idx_some_1`)
    expect(bodyOf(pair, read(pair, 1, num!), true)).toBe(`let x := (_root_.Option.map (fun o => o.2) t); let x_some_1 ← x.getDM ${FAIL}; return x_some_1`)
    // A member whose only value is `null` (the front end refuses the read, whose type would be `null | undefined`).
    const nulls = option(tuple({ k: "null" }, num!))
    expect(bodyOf(nulls, read(nulls, 0, option({ k: "null" })))).toContain("a read `t?.[0]` of a member that holds `null` has no emission")
    // The read binds where its value is taken from an option, or from the carrier at a kind.
    const held = option(tuple(unknown!, num!))
    expect([read(held, 1, option(num!)), read(held, 1, num!), read(held, 0, unknown!), read(held, 0, str!), read(ref("Held"), 0, unknown!)].map((e) => isMonadic(e, decls))).toEqual([false, true, false, true, false])
  })
})
