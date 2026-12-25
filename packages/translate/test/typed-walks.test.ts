import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import type { ArrayItem, ObjectSource, Place, TsirConst, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { isUnknownType } from "@ts-lean/tsir"
import { placeRootId } from "../src/backward-mode.ts"
import { mentionsLocal } from "../src/stmt.ts"
import { assignsLocal, readsNarrowed, unknownExtractor } from "../src/unknown-match.ts"

/** T-TRK-57 (C02.1, D-05): the three questions about a local that `stmt.ts` and `unknown-match.ts` asked by an untyped walk
 * (`Object.entries` over every object) go through the typed walk of `@ts-lean/tsir`. The untyped walks are kept HERE, as the
 * reference: the typed ones answer as they did at every position of every kind of node, and over the corpus.
 *
 * One answer differs on purpose: a string that is no local's id (a literal, a field's name, a label) and spells one was a
 * "yes" of the untyped `names`. It cost a placeholder and never a value. */

const ID = "l:probe"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const UNKNOWN: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } } as unknown as TsirType
const META = { type: NUM, span: { file: "input.ts", start: 0, end: 0, line: 1, column: 1 } }

const read = (id: string = "l:other", type: TsirType = NUM): TsirExpr => ({ ...META, k: "var", ref: id, type }) as TsirExpr
const run = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr })
const local = (id = "l:other"): Place => ({ k: "local", local: id }) as Place
const write = (target: Place, value: TsirExpr = read()): TsirStmt => ({ k: "assign", target, value })

/* The untyped walks of `main` before this task. */
type Fields = Record<string, unknown>
function namesUntyped(node: unknown, id: string): boolean {
  if (node === id) return true
  if (node === null || typeof node !== "object") return false
  if (Array.isArray(node)) return node.some((n) => namesUntyped(n, id))
  return Object.entries(node as Fields).some(([key, v]) => key !== "span" && namesUntyped(v, id))
}
function writesUntyped(node: unknown, id: string): boolean {
  if (node === null || typeof node !== "object") return false
  if (Array.isArray(node)) return node.some((n) => writesUntyped(n, id))
  const o = node as Fields
  if (o["k"] === "assign" && typeof o["target"] === "object" && o["target"] !== null && placeRootId(o["target"] as never) === id) return true
  return Object.entries(o).some(([key, v]) => key !== "span" && key !== "type" && writesUntyped(v, id))
}
function readsUntyped(node: unknown, id: string, extractor: string): boolean {
  if (node === null || typeof node !== "object") return false
  if (Array.isArray(node)) return node.some((n) => readsUntyped(n, id, extractor))
  const o = node as Fields
  if (o["k"] === "var" && String(o["ref"]) === id) {
    const type = o["type"] as TsirType | undefined
    return type !== undefined && !isUnknownType(type) && unknownExtractor(type) === extractor
  }
  return Object.entries(o).some(([key, v]) => key !== "span" && key !== "type" && readsUntyped(v, id, extractor))
}

/** One node of every kind, each of its fields filled: a new kind, or a new required field, does not compile until it has a
 * sample here. Every id of a local starts with `l:`, and no other string does. */
const items: readonly ArrayItem[] = [{ k: "item", value: read() }, { k: "spread", value: read() }]
const sources: readonly ObjectSource[] = [
  { k: "props", fields: [{ name: "p", value: read() }] },
  { k: "spread", value: read() },
  { k: "when", test: read(), then: [{ k: "spread", value: read() }], else: [{ k: "props", fields: [{ name: "q", value: read() }] }] },
]
const place: Place = { k: "field", base: { k: "index", base: local(), index: read() }, name: "f" }
const block: readonly TsirStmt[] = [run(read())]
type Sample<N extends { readonly k: string }> = { readonly [K in N["k"]]: Extract<N, { readonly k: K }> extends never ? N : Omit<Required<Extract<N, { readonly k: K }>>, "k" | "type" | "span"> }
const EXPRS: Sample<TsirExpr> = {
  lit: { value: "text" },
  libConst: { model: "es:undefined" as never },
  var: { ref: "l:other" },
  field: { obj: read(), name: "f", optionalChain: false },
  index: { arr: read(), index: read() },
  call: { callee: "l:other", args: [read()] },
  libCall: { model: "es:m" as never, form: null, receiver: read(), args: [read()] },
  extCall: { ext: "x:m#f" as never, receiver: read(), args: [read()] },
  num: { op: "add", args: [read(), read()] },
  strConcat: { parts: [read()] },
  eq: { strict: true, negate: false, l: read(), r: read() },
  rel: { op: "lt", l: read(), r: read() },
  logic: { op: "and", l: read(), r: read() },
  not: { arg: read() },
  cond: { test: read(), then: read(), else: read() },
  object: { decl: "t:m#T" as never, fields: [{ name: "f", value: read() }] },
  spreadUpdate: { base: read(), fields: [{ name: "f", value: read() }] },
  spreadMerge: { sources },
  array: { items },
  lambda: { params: [{ id: "l:param", name: "p", type: NUM }], body: block, captures: ["l:captured"] },
  typeTest: { op: "tagEq", arg: read(), value: "tag" },
  assumeCast: { arg: read(), to: NUM, assumption: "a" as never },
  yieldStar: { arg: read() },
}
const STMTS: { readonly [K in TsirStmt["k"]]: Omit<Extract<TsirStmt, { readonly k: K }> extends never ? { readonly label: string | null } : Extract<TsirStmt, { readonly k: K }>, "k"> } = {
  let: { id: "l:bound", name: "bound", type: NUM, mutable: true, init: read() },
  assign: { target: place, value: read() },
  expr: { expr: read() },
  if: { cond: read(), then: block, else: block },
  switch: { scrutinee: read(), cases: [{ match: { k: "literal", values: ["a"] }, body: block, fallsThrough: false }], default: block },
  forOf: { binding: "l:bound", iterable: read(), body: block, label: "outer" },
  loop: { kind: "for", init: block, cond: read(), update: block, body: block, label: "outer" },
  break: { label: "outer" },
  continue: { label: "outer" },
  return: { value: read() },
  throw: { value: read() },
  try: { body: block, catchBinding: "l:bound", handler: block, finalizer: block },
  genBlock: { lib: "effect:Effect.gen" as never, body: block },
}
const NODES: readonly (readonly [string, TsirExpr | readonly TsirStmt[]])[] = [
  ...Object.entries(EXPRS).map(([k, fields]) => [`expression ${k}`, { ...META, ...fields, k } as unknown as TsirExpr] as const),
  ["expression lambda with an expression body", { ...META, ...EXPRS.lambda, body: read(), k: "lambda" } as TsirExpr],
  ...Object.entries(STMTS).map(([k, fields]) => [`statement ${k}`, [{ ...fields, k } as unknown as TsirStmt]] as const),
]

type Path = readonly (string | number)[]
const entriesOf = (node: object): readonly (readonly [string | number, unknown])[] => (Array.isArray(node) ? node.map((v, i) => [i, v] as const) : Object.entries(node))
/** Every place under `node` whose value `pick` accepts, `span`s and types left out. */
function places(node: unknown, pick: (value: unknown) => boolean, at: Path = []): readonly Path[] {
  const own = pick(node) ? [at] : []
  if (node === null || typeof node !== "object") return own
  return [...own, ...entriesOf(node).flatMap(([key, v]) => (key === "span" || key === "type" || key === "to" ? [] : places(v, pick, [...at, key])))]
}
function put<T>(node: T, at: Path, value: unknown): T {
  const [head, ...rest] = at
  if (head === undefined) return value as T
  const copy = (Array.isArray(node) ? [...node] : { ...node }) as Record<string | number, unknown>
  copy[head] = put(copy[head], rest, value)
  return copy as T
}
const valueAt = (node: unknown, at: Path): unknown => at.reduce<unknown>((n, key) => (n as Record<string | number, unknown>)[key], node)
const kindOf = (value: unknown): unknown => (value !== null && typeof value === "object" ? (value as Fields)["k"] : undefined)

const fn = (body: readonly TsirStmt[], specs: TsirFunction["specs"] = null): TsirFunction => ({ id: "v:m#f", name: "f", exported: true, typeParams: [], params: [], result: NUM, body, specs, span: META.span }) as unknown as TsirFunction
const constant = (value: TsirExpr): TsirConst => ({ id: "v:m#c", name: "c", exported: true, type: NUM, value, span: META.span }) as TsirConst
const declared = (node: TsirExpr | readonly TsirStmt[]): TsirFunction | TsirConst => (Array.isArray(node) ? fn(node as readonly TsirStmt[]) : constant(node as TsirExpr))

describe("mentionsLocal: the local named at any position of any kind of node", () => {
  it.each(NODES)("%s", (_label, node) => {
    expect(mentionsLocal(node, ID)).toBe(false)
    for (const at of places(node, (v) => typeof v === "string" && v.startsWith("l:"))) {
      const named = put(node, at, ID)
      expect(namesUntyped(named, ID), at.join(".")).toBe(true)
      expect(mentionsLocal(named, ID), at.join(".")).toBe(true)
    }
  })

  it("a string that only spells the id is not a mention (the untyped walk said yes)", () => {
    const text = { ...META, k: "lit", value: ID, type: STR } as TsirExpr
    expect(namesUntyped(text, ID)).toBe(true)
    expect(mentionsLocal(text, ID)).toBe(false)
  })
})

describe("assignsLocal: a place rooted at the local assigned at any position", () => {
  const target: Place = { k: "index", base: { k: "field", base: local(ID), name: "f" }, index: read() }
  const writing = { ...META, k: "lambda", params: [], body: [write(target)], captures: [] } as unknown as TsirExpr

  it.each(NODES)("%s", (_label, node) => {
    expect(assignsLocal(declared(node), ID)).toBe(false)
    // A lambda that writes the local, in place of each expression; the write itself, in place of each statement.
    const spots = [...places(node, (v) => kindOf(v) === "var").map((at) => [at, writing] as const), ...places(node, (v) => kindOf(v) === "expr").map((at) => [at, write(target)] as const)]
    for (const [at, value] of spots) {
      const written = declared(put(node, at, value))
      expect(writesUntyped(written, ID), at.join(".")).toBe(true)
      expect(assignsLocal(written, ID), at.join(".")).toBe(true)
    }
  })

  it("the root of the target decides; a read, a binder and an index expression write nothing", () => {
    expect(assignsLocal(fn([write(local(ID))]), ID)).toBe(true)
    expect(assignsLocal(fn([write(local("l:other"), read(ID))]), ID)).toBe(false)
    expect(assignsLocal(fn([write({ k: "index", base: local(), index: read(ID) })]), ID)).toBe(false)
    expect(assignsLocal(fn([{ k: "let", id: ID, name: "x", type: NUM, mutable: true, init: null }]), ID)).toBe(false)
  })

  it("the specs of a function are part of it", () => {
    expect(assignsLocal(fn([], { requires: [read()], ensures: [read()] }), ID)).toBe(false)
    expect(assignsLocal(fn([], { requires: [writing], ensures: [] }), ID)).toBe(true)
    expect(assignsLocal(fn([], { requires: [], ensures: [writing] }), ID)).toBe(true)
  })
})

describe("readsNarrowed: a read of the local at the kind of the extractor", () => {
  const AS_STR = "TsLean.Unknown.asStr"

  it.each(NODES)("%s", (_label, node) => {
    expect(readsNarrowed(node, ID, AS_STR)).toBe(false)
    for (const at of places(node, (v) => kindOf(v) === "var")) {
      const reading = put(node, at, read(ID, STR))
      expect(readsUntyped(reading, ID, AS_STR), at.join(".")).toBe(true)
      expect(readsNarrowed(reading, ID, AS_STR), at.join(".")).toBe(true)
    }
  })

  it("the id and the type of the read both decide", () => {
    expect(readsNarrowed(read(ID, NUM), ID, AS_STR)).toBe(false)
    expect(readsNarrowed(read(ID, UNKNOWN), ID, AS_STR)).toBe(false)
    expect(readsNarrowed(read("l:other", STR), ID, AS_STR)).toBe(false)
    expect(readsNarrowed([write(local(ID))], ID, AS_STR)).toBe(false)
  })
})

describe("the typed walks answer as the untyped ones over the corpus", () => {
  const directory = fileURLToPath(new URL("../../../fixtures/golden/tsir/", import.meta.url))
  const modules = readdirSync(directory).filter((name) => name.endsWith(".tsir.json")).map((name) => JSON.parse(readFileSync(`${directory}${name}`, "utf8")) as TsirModule)

  it("for every declaration, each of its statements and each local it names", () => {
    let asked = 0
    for (const module of modules) {
      for (const declaration of [...module.functions, ...module.constants]) {
        const node: TsirExpr | readonly TsirStmt[] = "body" in declaration ? declaration.body : declaration.value
        const ids = new Set(places(declaration, (v) => typeof v === "string" && v.startsWith("l:")).map((at) => String(valueAt(declaration, at))))
        const parts: readonly (TsirExpr | readonly TsirStmt[])[] = [node, ...("body" in declaration ? declaration.body.map((s) => [s]) : [])]
        for (const id of ids) {
          expect(assignsLocal(declaration, id), `${declaration.id} ${id}`).toBe(writesUntyped(declaration, id))
          for (const part of parts) {
            asked += 1
            expect(mentionsLocal(part, id), `${declaration.id} ${id}`).toBe(namesUntyped(part, id))
            for (const extractor of ["TsLean.Unknown.asStr", "TsLean.Unknown.asNum", "TsLean.Unknown.asArr"]) {
              expect(readsNarrowed(part, id, extractor), `${declaration.id} ${id} ${extractor}`).toBe(readsUntyped(part, id, extractor))
            }
          }
        }
      }
    }
    expect(asked).toBeGreaterThan(500)
  })
})
