import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { elideVisitedSets, findVisitedSetWalk } from "../src/lower/visited-set.ts"
import { keys, names, type Node } from "./fixtures/explicit-stack-walk/input.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P0-75: the identity-keyed visited set of a last-in-first-out explicit-stack walk (`roleNames`,
 * `flattenPermissions`) is dropped by the lowering (`lower/visited-set.ts`, spec 007 §5a): on an acyclic graph it
 * changes nothing the walk returns, and the model has no cyclic value. Every other use of a `Set` of records stays
 * `TSL-E304`. Tested at `extractProgram`, at the recognizer on synthetic TSIR (one condition broken at a time), and by
 * running the JavaScript walk with and without the set on seeded random graphs that share nodes. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/explicit-stack-walk/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))
let rawCached: Promise<ExtractResult> | undefined
/** The lowered program with no ownership refusal applied: the refused walks keep their bodies. */
const raw = (): Promise<ExtractResult> => (rawCached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot(), reportOwnershipOnly: true }))

function outcomeOf(result: ExtractResult, file: string, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`${file}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${file}#${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

const extNames = (body: readonly TsirStmt[]): string[] => [...JSON.stringify(body).matchAll(/"ext":"([^"]*)"/g)].map((m) => m[1]!)

describe("an explicit-stack walk's visited set is dropped (T-P0-75)", () => {
  it.each(["names", "keys", "twoResults"])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "extracted", codes: [] })
  })

  it("the set's `let`, its `has` guard and its `add` are gone; the rest of the walk is as written", async () => {
    const body = fn(await extracted(), "names").body
    expect(body.map((s) => (s.k === "let" ? s.name : s.k))).toEqual(["out", "stack", "loop", "return"])
    const loop = body.find((s) => s.k === "loop")!
    if (loop.k !== "loop") return
    expect(loop.body.map((s) => s.k)).toEqual(["let", "if", "expr", "forOf"])
    expect(extNames(body)).not.toContain("x:es/Set#prototype.has")
    expect(extNames(body).filter((e) => e === "x:es/Set#prototype.add")).toHaveLength(1)
    expect(JSON.stringify(body)).not.toContain('"l:seen"')
  })

  it("two walks' worth of result sets, a parameter read and a successor's successor pushed are all kept", async () => {
    const body = fn(await extracted(), "twoResults").body
    expect(body.filter((s) => s.k === "let").map((s) => (s.k === "let" ? s.name : ""))).toEqual(["named", "leaf", "stack"])
    expect(extNames(body).filter((e) => e === "x:es/Array#prototype.push")).toHaveLength(2)
  })
})

describe("every other walk keeps its set and stays TSL-E304", () => {
  it.each([
    "pushesCurrent",
    "pushesParam",
    "pushesParamElements",
    "numberResult",
    "listResult",
    "countsVisits",
    "readsResult",
    "readsSeenAfter",
    "queueWalk",
    "breaksOut",
    "visitsBeforeGuard",
    "readsStackAfter",
    "seededSeen",
    "labelled",
    "letInVisit",
    "doWhileWalk",
  ])("%s", async (name) => {
    expect(outcomeOf(await extracted(), "refused.ts", name)).toEqual({ status: "refused", codes: ["TSL-E304"] })
  })
})

describe("the corpus (fixtures/apps/iterative-role-names.ts)", () => {
  const root = repositoryRoot()
  // T-P2-121: extracted in the test (`extractCached`, a `memoInTests` memo), not while the file is collected.
  let outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ outcomes } = await extractCached("tsconfig.json", resolve(root, "fixtures")))
  })
  it("roleNames, flattenPermissions and flattenAll are extracted (T-P2-24 can port its theorems)", () => {
    for (const name of ["roleNames", "flattenPermissions", "flattenAll"]) {
      expect(outcomes.find((o) => o.decl === `v:apps/iterative-role-names.ts#${name}`), name).toMatchObject({ status: "extracted", codes: [] })
    }
  })
})

// --- the recognizer on synthetic TSIR -------------------------------------------------

type Mutable<T> = { -readonly [K in keyof T]: Mutable<T[K]> }
type Body = Mutable<TsirStmt>[]

/** The canonical walk, `readsSeenAfter` with its last statement made `return out`: the shape the recognizer admits. */
async function canonical(): Promise<Body> {
  const body = structuredClone(fn(await raw(), "readsSeenAfter").body) as Body
  const out = body.find((s) => s.k === "let" && s.name === "out")!
  body[body.length - 1] = { k: "return", value: { k: "var", ref: (out as { id: string }).id, type: { k: "set", elem: { k: "str" } } } } as Mutable<TsirStmt>
  return body
}

const PARAMS = new Set(["l:self"])
const loopOf = (b: Body): Mutable<Extract<TsirStmt, { k: "loop" }>> => b.find((s) => s.k === "loop") as Mutable<Extract<TsirStmt, { k: "loop" }>>
const letOf = (b: Body, name: string): Mutable<Extract<TsirStmt, { k: "let" }>> => b.find((s) => s.k === "let" && s.name === name) as Mutable<Extract<TsirStmt, { k: "let" }>>
/** The loop body's statements: take, undefined test, guard, mark, then the visit. */
const step = (b: Body, i: number): Mutable<TsirStmt> => loopOf(b).body[i]!
const expr = (s: Mutable<TsirStmt>): Mutable<TsirExpr> => (s as { expr: Mutable<TsirExpr> }).expr
const cond = (s: Mutable<TsirStmt>): Mutable<TsirExpr> => (s as { cond: Mutable<TsirExpr> }).cond
const strLit = (value: string): Mutable<TsirExpr> => ({ k: "lit", value, type: { k: "str" } }) as Mutable<TsirExpr>
const varOf = (ref: string): Mutable<TsirExpr> => ({ k: "var", ref, type: { k: "str" } }) as Mutable<TsirExpr>

describe("findVisitedSetWalk (synthetic TSIR)", () => {
  it("finds the canonical walk, and elideVisitedSets drops exactly the set's three statements", async () => {
    const body = await canonical()
    expect(findVisitedSetWalk(body as TsirStmt[], PARAMS)).toBeDefined()
    const elided = elideVisitedSets(body as TsirStmt[], PARAMS)
    expect(elided.map((s) => (s.k === "let" ? s.name : s.k))).toEqual(["out", "stack", "loop", "return"])
    expect(JSON.stringify(elided)).not.toContain('"l:seen"')
    expect((elided[2] as Extract<TsirStmt, { k: "loop" }>).body).toHaveLength(loopOf(body).body.length - 2)
  })

  it("leaves a body with no walk unchanged (the same array)", async () => {
    const body = (await canonical()).filter((s) => s.k !== "loop") as TsirStmt[]
    expect(elideVisitedSets(body, PARAMS)).toBe(body)
  })

  it("drops two walks in one body", async () => {
    const one = await canonical()
    const two = structuredClone(one)
    const rename = (b: Body, suffix: string): Body => JSON.parse(JSON.stringify(b).replace(/"l:(seen|stack|current|n|out)"/g, `"l:$1${suffix}"`)) as Body
    const both = [...rename(one, "1").slice(0, -1), ...rename(two, "2")] as TsirStmt[]
    const elided = elideVisitedSets(both, PARAMS)
    expect(JSON.stringify(elided)).not.toMatch(/"l:seen[12]"/)
  })

  const broken: readonly (readonly [string, (b: Body) => void])[] = [
    ["a `do … while` loop", (b) => void (loopOf(b).kind = "doWhile")],
    ["a labelled loop", (b) => void (loopOf(b).label = "walk")],
    ["a loop with an init", (b) => void loopOf(b).init.push({ k: "expr", expr: strLit("x") } as Mutable<TsirStmt>)],
    ["a loop with an update", (b) => void loopOf(b).update.push({ k: "expr", expr: strLit("x") } as Mutable<TsirStmt>)],
    ["no loop test", (b) => void (loopOf(b).cond = null)],
    ["a test `>=`", (b) => void ((loopOf(b).cond as { op: string }).op = "ge")],
    ["a test `> 1`", (b) => void ((loopOf(b).cond as { args: { value: number }[] }).args[1]!.value = 1)],
    ["a test on `.size`", (b) => void ((loopOf(b).cond as { args: { name: string }[] }).args[0]!.name = "size")],
    ["a test `?.length`", (b) => void ((loopOf(b).cond as { args: { optionalChain: boolean }[] }).args[0]!.optionalChain = true)],
    ["a test with three operands", (b) => void (loopOf(b).cond as { args: unknown[] }).args.push(strLit("x"))],
    ["a test on a non-local", (b) => void ((loopOf(b).cond as { args: { obj: { ref: string } }[] }).args[0]!.obj.ref = "v:elsewhere#stack")],
    ["a `let` stack", (b) => void (letOf(b, "stack").mutable = true)],
    ["a stack that is no array", (b) => void (letOf(b, "stack").type = { k: "set", elem: { k: "str" } })],
    ["a stack declared after the loop", (b) => {
      const stack = letOf(b, "stack")
      b.splice(b.indexOf(stack), 1)
      b.splice(b.length - 1, 0, stack)
    }],
    ["no statement in the loop", (b) => void (loopOf(b).body = [])],
    ["a `let current`", (b) => void ((step(b, 0) as { mutable: boolean }).mutable = true)],
    ["a take with no initialiser", (b) => void ((step(b, 0) as { init: unknown }).init = null)],
    ["a `shift`", (b) => void ((step(b, 0) as { init: { ext: string } }).init.ext = "x:es/Array#prototype.shift")],
    ["a static `Array.pop`", (b) => void ((step(b, 0) as { init: { ext: string } }).init.ext = "x:es/Array#pop")],
    ["a pop of another local", (b) => void ((step(b, 0) as { init: { receiver: { ref: string } } }).init.receiver.ref = "l:out")],
    ["a pop with an argument", (b) => void (step(b, 0) as { init: { args: unknown[] } }).init.args.push(strLit("x"))],
    ["the take is no `let`", (b) => void (loopOf(b).body[0] = { k: "expr", expr: (step(b, 0) as { init: Mutable<TsirExpr> }).init } as Mutable<TsirStmt>)],
    ["no undefined test", (b) => void loopOf(b).body.splice(1, 1)],
    ["an undefined test with an else", (b) => void (step(b, 1) as { else: unknown[] }).else.push({ k: "break", label: null })],
    ["an undefined test that breaks", (b) => void ((step(b, 1) as { then: { k: string }[] }).then[0]!.k = "break")],
    ["an undefined test with a labelled continue", (b) => void ((step(b, 1) as { then: { label: string | null }[] }).then[0]!.label = "walk")],
    ["an undefined test with two statements", (b) => void (step(b, 1) as { then: unknown[] }).then.push({ k: "continue", label: null })],
    ["a `!==` undefined test", (b) => void ((cond(step(b, 1)) as { negate: boolean }).negate = true)],
    ["an undefined test of another local", (b) => void ((cond(step(b, 1)) as { l: { ref: string } }).l.ref = "l:self")],
    ["an undefined test against null", (b) => void ((cond(step(b, 1)) as { r: { model: string } }).r.model = "lib:es/null#value")],
    ["an undefined test against NaN", (b) => void ((cond(step(b, 1)) as { r: { model: string } }).r.model = "lib:es/NaN#value")],
    ["an undefined test against a literal", (b) => void ((cond(step(b, 1)) as { r: unknown }).r = strLit("x"))],
    ["an undefined test that is no comparison", (b) => void ((step(b, 1) as { cond: unknown }).cond = varOf("l:current"))],
    ["an undefined test `current && undefined`", (b) => {
      const test = cond(step(b, 1)) as { l: unknown; r: unknown }
      ;(step(b, 1) as { cond: unknown }).cond = { k: "logic", op: "and", l: test.l, r: test.r, type: { k: "bool" } }
    }],
    ["no guard", (b) => void loopOf(b).body.splice(2, 1)],
    ["a guard with an else", (b) => void (step(b, 2) as { else: unknown[] }).else.push({ k: "break", label: null })],
    ["a guard `!seen.has`", (b) => void ((step(b, 2) as { cond: unknown }).cond = { k: "not", arg: cond(step(b, 2)) })],
    ["a guard on `includes`", (b) => void ((cond(step(b, 2)) as { ext: string }).ext = "x:es/Array#prototype.includes")],
    ["a guard on `Map.has`", (b) => void ((cond(step(b, 2)) as { ext: string }).ext = "x:es/Map#prototype.has")],
    ["a guard of another value", (b) => void ((cond(step(b, 2)) as { args: { ref: string }[] }).args[0]!.ref = "l:self")],
    ["a guard with two arguments", (b) => void (cond(step(b, 2)) as { args: unknown[] }).args.push(strLit("x"))],
    ["a guard on a non-local", (b) => void ((cond(step(b, 2)) as { receiver: { ref: string } }).receiver.ref = "v:elsewhere#seen")],
    ["a guard on a set that is no local of the body", (b) => void ((cond(step(b, 2)) as { receiver: { ref: string } }).receiver.ref = "l:other")],
    ["a `let seen`", (b) => void (letOf(b, "seen").mutable = true)],
    ["a set of strings", (b) => void (letOf(b, "seen").type = { k: "set", elem: { k: "str" } })],
    ["a seen that is no set (a list of records)", (b) => void (letOf(b, "seen").type = { k: "array", elem: { k: "ref", decl: "t:x#Node" }, readonly: false } as never)],
    ["a seen with no initialiser", (b) => void (letOf(b, "seen").init = null)],
    ["a seen built by a call", (b) => void (letOf(b, "seen").init = varOf("l:self"))],
    ["a seen built by another form", (b) => void ((letOf(b, "seen").init as { form: string }).form = "Map.new")],
    ["a seen built from a list", (b) => void (letOf(b, "seen").init as { args: unknown[] }).args.push(varOf("l:self"))],
    ["no mark", (b) => void loopOf(b).body.splice(3, 1)],
    ["a mark that is no call statement", (b) => void (loopOf(b).body[3] = { k: "continue", label: null } as Mutable<TsirStmt>)],
    ["a mark of another value", (b) => void ((expr(step(b, 3)) as { args: { ref: string }[] }).args[0]!.ref = "l:self")],
    ["a mark into another set", (b) => void ((expr(step(b, 3)) as { receiver: { ref: string } }).receiver.ref = "l:out")],
    ["a mark that deletes", (b) => void ((expr(step(b, 3)) as { ext: string }).ext = "x:es/Set#prototype.delete")],
    // The occurrence counts must not be what rejects these: each has one more read of the local to make up for it.
    ["a pop of another local, the stack read once more", (b) => {
      ;(step(b, 0) as { init: { receiver: { ref: string } } }).init.receiver.ref = "l:out"
      b.splice(b.length - 1, 0, { k: "expr", expr: varOf("l:stack") } as Mutable<TsirStmt>)
    }],
    ["a mark into another set, seen read once more", (b) => {
      ;(expr(step(b, 3)) as { receiver: { ref: string } }).receiver.ref = "l:out"
      b.splice(b.length - 1, 0, { k: "expr", expr: varOf("l:seen") } as Mutable<TsirStmt>)
    }],
    ["a push into another local, the stack read once more", (b) => {
      ;(((step(b, 5) as { body: Mutable<TsirStmt>[] }).body[0] as { expr: { receiver: { ref: string } } }).expr.receiver.ref = "l:out")
      b.splice(b.length - 1, 0, { k: "expr", expr: varOf("l:stack") } as Mutable<TsirStmt>)
    }],
    ["a visit loop over the result set, adding its elements back", (b) => {
      const add = expr(step(b, 4)) as { args: unknown[] }
      const loop = step(b, 5) as { iterable: unknown; body: unknown[] }
      loop.iterable = varOf("l:out")
      loop.body = [{ k: "expr", expr: { ...add, args: [varOf("l:n")] } }]
    }],
    ["a third read of seen", (b) => void b.splice(b.length - 1, 0, { k: "expr", expr: varOf("l:seen") } as Mutable<TsirStmt>)],
    ["a fourth read of the stack", (b) => void b.splice(b.length - 1, 0, { k: "expr", expr: varOf("l:stack") } as Mutable<TsirStmt>)],
    ["a visit that is a `continue`", (b) => void loopOf(b).body.push({ k: "continue", label: null } as Mutable<TsirStmt>)],
    ["a visit call with two arguments", (b) => void (expr(step(b, 4)) as { args: unknown[] }).args.push(strLit("x"))],
    ["a visit call that is no external", (b) => void (loopOf(b).body[4] = { k: "expr", expr: strLit("x") } as Mutable<TsirStmt>)],
    ["a visit call on a non-local", (b) => void ((expr(step(b, 4)) as { receiver: { ref: string } }).receiver.ref = "v:elsewhere#out")],
    ["an add into the stack", (b) => void ((expr(step(b, 4)) as { receiver: { ref: string } }).receiver.ref = "l:stack")],
    ["a delete from the result", (b) => void ((expr(step(b, 4)) as { ext: string }).ext = "x:es/Set#prototype.delete")],
    ["an add of another local", (b) => void ((expr(step(b, 4)) as { args: unknown[] }).args[0] = varOf("l:out"))],
    ["an add of a generator step", (b) => void ((expr(step(b, 4)) as { args: unknown[] }).args[0] = { k: "yieldStar", arg: varOf("l:current"), type: { k: "str" } })],
    ["a `let out`", (b) => void (letOf(b, "out").mutable = true)],
    ["a labelled visit loop", (b) => void ((step(b, 5) as { label: string | null }).label = "inner")],
    ["a visit loop over another local", (b) => void ((step(b, 5) as { iterable: unknown }).iterable = varOf("l:out"))],
    ["a push of `current`", (b) => void (((step(b, 5) as { body: Mutable<TsirStmt>[] }).body[0] as { expr: { args: unknown[] } }).expr.args[0] = varOf("l:current"))],
    ["a push of `?.` field", (b) => void ((step(b, 5) as { iterable: { optionalChain: boolean } }).iterable.optionalChain = true)],
    ["a push into another local", (b) => void ((((step(b, 5) as { body: Mutable<TsirStmt>[] }).body[0] as { expr: { receiver: { ref: string } } }).expr.receiver.ref = "l:out"))],
    ["a push with an arity of two", (b) => void ((((step(b, 5) as { body: Mutable<TsirStmt>[] }).body[0] as { expr: { args: unknown[] } }).expr.args.push(strLit("x"))))],
  ]

  it.each(broken)("finds no walk with %s", async (_, breakIt) => {
    const body = await canonical()
    breakIt(body)
    expect(findVisitedSetWalk(body as TsirStmt[], PARAMS)).toBeUndefined()
  })

  it("a push of a field of `current` and of a binding's field are sub-values; a parameter's is not", async () => {
    const pushOf = (arg: Mutable<TsirExpr>) => async (): Promise<boolean> => {
      const body = await canonical()
      ;(((step(body, 5) as { body: Mutable<TsirStmt>[] }).body[0] as { expr: { args: unknown[] } }).expr.args[0] = arg)
      return findVisitedSetWalk(body as TsirStmt[], PARAMS) !== undefined
    }
    const field = (obj: Mutable<TsirExpr>, name: string, optionalChain = false): Mutable<TsirExpr> => ({ k: "field", obj, name, optionalChain, type: { k: "str" } }) as Mutable<TsirExpr>
    expect(await pushOf(field(varOf("l:current"), "first"))()).toBe(true)
    expect(await pushOf(field(field(varOf("l:current"), "a"), "b"))()).toBe(true)
    expect(await pushOf(field(varOf("l:n"), "first"))()).toBe(true)
    expect(await pushOf(field(varOf("l:self"), "first"))()).toBe(false)
    expect(await pushOf(field(varOf("l:current"), "first", true))()).toBe(false)
    expect(await pushOf(strLit("x"))()).toBe(false)
  })

  it("a visit may read a parameter, not another local", async () => {
    const withArg = async (arg: Mutable<TsirExpr>, params: ReadonlySet<string>): Promise<boolean> => {
      const body = await canonical()
      ;(expr(step(body, 4)) as { args: unknown[] }).args[0] = arg
      return findVisitedSetWalk(body as TsirStmt[], params) !== undefined
    }
    expect(await withArg(varOf("l:prefix"), new Set(["l:self", "l:prefix"]))).toBe(true)
    expect(await withArg(varOf("l:prefix"), PARAMS)).toBe(false)
  })

  it("a result set of booleans or string literals is a result; of numbers or numeric literals is not", async () => {
    const withElem = async (elem: Mutable<TsirExpr>["type"]): Promise<boolean> => {
      const body = await canonical()
      letOf(body, "out").type = { k: "set", elem } as never
      return findVisitedSetWalk(body as TsirStmt[], PARAMS) !== undefined
    }
    expect(await withElem({ k: "bool" } as never)).toBe(true)
    expect(await withElem({ k: "lit", value: "a" } as never)).toBe(true)
    expect(await withElem({ k: "lit", value: true } as never)).toBe(true)
    expect(await withElem({ k: "lit", value: 1 } as never)).toBe(false)
    expect(await withElem({ k: "num" } as never)).toBe(false)
  })
})

// --- the argument, run: the JavaScript walk with the set and without it ---------------

/** `names` without the visited set: what the lowering extracts. */
function namesWithoutSet(self: Node): ReadonlySet<string> {
  const out = new Set<string>()
  const stack: Array<Node> = [self]
  while (stack.length > 0) {
    const current = stack.pop()
    if (current === undefined) continue
    out.add(current.name)
    for (const n of current.next) stack.push(n)
  }
  return out
}

/** A seeded random DAG over `size` nodes: each node points to some later ones (so nodes are shared, never cyclic),
 * names drawn from a small alphabet (so distinct nodes share names). Node 0 is the root. */
function dag(seed: number, size: number): Node {
  let state = seed >>> 0
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const nodes: Node[] = []
  for (let i = size - 1; i >= 0; i--) {
    const succ: Node[] = []
    for (let j = i + 1; j < size; j++) if (next() < 0.3) succ.push(nodes[size - 1 - j]!)
    nodes.push({ name: `n${Math.floor(next() * 6)}`, tags: [], next: succ })
  }
  return nodes[size - 1]!
}

describe("the walk returns the same set, in the same insertion order, with the set or without it (seeded DAGs)", () => {
  it("names: 300 graphs of 1–12 nodes", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const root = dag(seed, 1 + (seed % 12))
      expect([...namesWithoutSet(root)], `seed ${seed}`).toEqual([...names(root)])
    }
  })

  it("a diamond: the shared grandparent is walked twice without the set, and the result does not change", () => {
    const top: Node = { name: "top", tags: [], next: [] }
    const left: Node = { name: "left", tags: [], next: [top] }
    const right: Node = { name: "right", tags: [], next: [top] }
    const self: Node = { name: "self", tags: [], next: [left, right] }
    expect([...namesWithoutSet(self)]).toEqual([...names(self)])
    expect([...names(self)]).toEqual(["self", "right", "top", "left"])
  })

  it("keys runs on a role graph with a shared parent", () => {
    const base = { perms: [{ resource: "r", action: "read" }], meta: { parents: [] } }
    const a = { perms: [{ resource: "a", action: "x" }], meta: { parents: [base] } }
    const b = { perms: [{ resource: "b", action: "y" }], meta: { parents: [base, a] } }
    expect([...keys({ perms: [], meta: { parents: [a, b] } })]).toEqual(["b:y", "a:x", "r:read"])
  })
})
