import { Effect } from "effect"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-302: a value read after code the program does not show has run is the one the function got, in Lean, and what that code
 * left, in Node. Each program has a statement that Lean proves and that Node contradicts once the caller writes the value; the
 * report states the assumption that this caller breaks. A program that reads a value of its own has the same statement, no entry,
 * and Node agrees whatever the caller does. */
const DIR = "packages/translate/test/fixtures/reads-across-foreign-code"
const REL = `${DIR}/input.ts`

interface C { v: number }
interface Input extends Record<`${(typeof LITERALS)[number]}Given`, (o: C, f: () => void) => number> {
  ownParamKnown(o: C, f: () => void): number
  twice(o: C, f: () => void): number
  throughHelper(o: C, f: () => void): number
  afterMap(o: C, xs: readonly number[], f: (n: number) => number): number
  answer(f: () => C, g: () => void): number
  gap(o: C): Promise<number>
  narrowed(o: { v: number | undefined }): Promise<string>
  answers(o: C): Promise<C>
  getter(o: C): () => number
  computed(o: C): Effect.Effect<number>
  succeeds(o: C): Effect.Effect<C>
  readonly Box: new (c: C) => { late(f: () => void): number }
  readonly cfg: C
  readCfg(): number
  leak(): C
  readLeaked(): number
  giveHelper(f: (c: C) => void): void
  readHelper(): number
  giveThunk(f: (c: C) => void): void
  readThunk(): number
  giveCallback(f: (c: C) => boolean): number
  readCallback(): number
  giveReduce(f: (c: C, x: number) => C): number
  readReduce(): number
  giveLiteral(f: (c: C) => void): void
  readLiteral(): number
  giveThrow(): number
  readThrow(): number
  giveAsync(f: (c: C) => void): Promise<void>
  readAsync(): number
  givePart(f: (c: C) => void): void
  readPart(): number
  ownWrapped(): { readonly n: { readonly in: C }; readonly now: () => number }
  gotByLiteral(f: () => C): number
  giveSecond(f: (n: number, c: C) => void): void
  readSecond(): number
  builtInLoop(): { readonly get: () => C; readonly now: () => number } | undefined
  leftInLoop(h: (g: () => C) => void, f: () => void): number
  builtInReduce(h: (g: () => C) => void, f: () => void): number
  madeByLiteral(f: () => void): number
  own(o: C, f: () => void): number
  before(o: C, f: () => void): number
  ownAcross(o: C): Promise<number>
  readPrivate(f: () => void): number
}

/** What Lean proves of the program, what Node answers when the caller writes nothing, and what when it writes. */
interface Case {
  /** The declaration that has the entry, and what the entry says was read, and after what. */
  readonly entry?: readonly [decl: string, says: RegExp]
  readonly term: string
  readonly proved: string
  readonly claimed: unknown
  /** `write` says whether the caller writes the value. */
  readonly node: (m: Input, write: (write: () => void) => void) => unknown
  readonly written: unknown
}

const ONE = "{ v := .int 1 }"
const PURE = "(fun _ => pure ())"
const int = (n: number): string => `pure ${numberTerm(n)}`
/** Calls an async function, lets the caller write, and awaits the answer. */
const meanwhile = async <T>(result: Promise<T>, write: () => void): Promise<T> => {
  write()
  return await result
}

/** A helper calls, in a function literal, the function it is given: one row for each way such a literal is made, held and called. */
const LITERALS = ["ownParam", "inTwo", "aliased", "chosen", "onward", "swapped", "innerDefault", "shadowed", "copied", "stored", "handed", "returned", "destructured", "defaulted", "made"] as const
const byLiterals = Object.fromEntries(LITERALS.map((name): [string, Case] => [`${name}Given`, {
  entry: [`${name}Given`, new RegExp(`^the parameter \`o\` is read here after \`${name === "made" ? "g" : name}\` has run code the program does not show`)],
  term: `${name}Given ${ONE} ${PURE}`, proved: int(0), claimed: 0, written: 4,
  node: (m, w) => { const o = { v: 1 }; return m[`${name}Given`](o, () => w(() => { o.v = 5 })) },
}]))

const CASES: Readonly<Record<string, Case>> = {
  ...byLiterals,
  twice: { entry: ["twice", /^the parameter `o` is read here after `f`, whose body the program does not show, has run/], term: `twice ${ONE} ${PURE}`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return m.twice(o, () => w(() => { o.v = 5 })) } },
  throughHelper: { entry: ["throughHelper", /^the parameter `o` is read here after `run` has run code the program does not show/], term: `throughHelper ${ONE} ${PURE}`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return m.throughHelper(o, () => w(() => { o.v = 5 })) } },
  afterMap: { entry: ["afterMap", /^the parameter `o` is read here after `ReadonlyArray#map` has called a function whose body the program does not show/], term: `afterMap ${ONE} [.int 1] (fun x => pure x)`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return m.afterMap(o, [1], (x) => { w(() => { o.v = 5 }); return x }) } },
  answer: { entry: ["answer", /^the result of `f` \(line \d+\) is read here after `g`, whose body the program does not show, has run/], term: `answer (fun _ => pure ${ONE}) ${PURE}`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return m.answer(() => o, () => w(() => { o.v = 5 })) } },
  method: { entry: ["Box.late", /^the object `this` is read here after `f`/], term: `«Box.late» { c := ${ONE} } ${PURE}`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return new m.Box(o).late(() => w(() => { o.v = 5 })) } },
  gap: { entry: ["gap", /^the parameter `o` is read here after an `await`, during which any other code can run/], term: `gap ${ONE}`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; return meanwhile(m.gap(o), () => w(() => { o.v = 5 })) } },
  narrowed: { entry: ["narrowed", /^the parameter `o` is read here after an `await`/], term: "narrowed { v := some (.int 1) }", proved: 'pure (JsString.ofUtf16 "number")', claimed: "number", written: "undefined", node: (m, w) => { const o: { v: number | undefined } = { v: 1 }; return meanwhile(m.narrowed(o), () => w(() => { o.v = undefined })) } },
  answers: { entry: ["answers", /^the parameter `o` is read here after its promise was settled/], term: `(answers ${ONE} >>= fun o => pure o.v)`, proved: int(1), claimed: 1, written: 5, node: async (m, w) => { const o = { v: 1 }; return (await meanwhile(m.answers(o), () => w(() => { o.v = 5 }))).v } },
  getter: { entry: ["getter", /^the parameter `o` is read here after the function was made, which other code can call at any later time/], term: `(getter ${ONE} >>= fun g => g ())`, proved: int(1), claimed: 1, written: 5, node: (m, w) => { const o = { v: 1 }; const g = m.getter(o); w(() => { o.v = 5 }); return g() } },
  computed: { entry: ["computed", /^the parameter `o` is read here after the computation was made, which code outside runs when it wants/], term: `(computed ${ONE} >>= fun e => pure (e ()))`, proved: "pure (pure (.int 1))", claimed: 1, written: 5, node: (m, w) => { const o = { v: 1 }; const e = m.computed(o); w(() => { o.v = 5 }); return Effect.runSync(e) } },
  succeeds: { entry: ["succeeds", /^the parameter `o` is read here after the computation that holds it was made, which can be run at any later time/], term: `(succeeds ${ONE} >>= fun e => pure (e ()))`, proved: `pure (pure ${ONE})`, claimed: 1, written: 5, node: (m, w) => { const o = { v: 1 }; const e = m.succeeds(o); w(() => { o.v = 5 }); return Effect.runSync(e).v } },
  readCfg: { entry: ["cfg", /^the module constant `cfg` is an object that can be written, and another module can import it: no code outside the program/], term: "readCfg", proved: int(0), claimed: 0, written: 9, node: (m, w) => { w(() => { m.cfg.v = 9 }); return m.readCfg() } },
  readLeaked: { entry: ["leaked", /^the module constant `leaked` is an object that can be written, and `leak` gives it to code the program does not show: no code outside/], term: "readLeaked", proved: int(0), claimed: 0, written: 9, node: (m, w) => { w(() => { m.leak().v = 9 }); return m.readLeaked() } },
  readHelper: { entry: ["byHelper", /^the module constant `byHelper` is an object that can be written, and `giveHelper` hands it to a function the program does not show: no code outside/], term: "readHelper", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveHelper((c) => w(() => { c.v = 9 })); return m.readHelper() } },
  readThunk: { entry: ["byThunk", /^the module constant `byThunk` is an object that can be written, and `giveThunk` hands it to a function the program does not show: no code outside/], term: "readThunk", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveThunk((c) => w(() => { c.v = 9 })); return m.readThunk() } },
  readCallback: { entry: ["byCallback", /^the module constant `byCallback` is an object that can be written, and `giveCallback` hands it to a function the program does not show: no code outside/], term: "readCallback", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveCallback((c) => { w(() => { c.v = 9 }); return true }); return m.readCallback() } },
  readReduce: { entry: ["byReduce", /^the module constant `byReduce` is an object that can be written, and `giveReduce` hands it to a function the program does not show: no code outside/], term: "readReduce", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveReduce((c) => { w(() => { c.v = 9 }); return c }); return m.readReduce() } },
  readLiteral: { entry: ["byLiteral", /^the module constant `byLiteral` is an object that can be written, and `giveLiteral` hands it to a function the program does not show: no code outside/], term: "readLiteral", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveLiteral((c) => w(() => { c.v = 9 })); return m.readLiteral() } },
  readThrow: { entry: ["byThrow", /^the module constant `byThrow` is an object that can be written, and `fail` throws it: no code outside/], term: "readThrow", proved: int(0), claimed: 0, written: 9, node: (m, w) => { try { m.giveThrow() } catch (c) { w(() => { (c as C).v = 9 }) } return m.readThrow() } },
  readAsync: { entry: ["byAsync", /^the module constant `byAsync` is an object that can be written, and `giveAsync` hands it to a function the program does not show: no code outside/], term: "readAsync", proved: int(0), claimed: 0, written: 9, node: async (m, w) => { await m.giveAsync((c) => w(() => { c.v = 9 })); return m.readAsync() } },
  readPart: { entry: ["byPart", /^the module constant `byPart` is an object that can be written, and `givePart` hands it to a function the program does not show: no code outside/], term: "readPart", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.givePart((c) => w(() => { c.v = 9 })); return m.readPart() } },
  ownWrapped: { entry: ["ownWrapped", /^the local `c` is read here after the function was made, which other code can call at any later time/], term: "(ownWrapped >>= fun r => r.now ())", proved: int(1), claimed: 1, written: 9, node: (m, w) => { const r = m.ownWrapped(); w(() => { r.n.in.v = 9 }); return r.now() } },
  gotByLiteral: { entry: ["gotByLiteral", /^the result of `g` \(line \d+\) is read here after `g` has run code the program does not show/], term: `gotByLiteral (fun _ => pure ${ONE})`, proved: int(0), claimed: 0, written: 4, node: (m, w) => { const o = { v: 1 }; let calls = 0; return m.gotByLiteral(() => { if (++calls === 2) w(() => { o.v = 5 }); return o }) } },
  readSecond: { entry: ["bySecond", /^the module constant `bySecond` is an object that can be written, and `giveSecond` hands it to a function the program does not show: no code outside/], term: "readSecond", proved: int(0), claimed: 0, written: 9, node: (m, w) => { m.giveSecond((_, c) => w(() => { c.v = 9 })); return m.readSecond() } },
  builtInLoop: { entry: ["builtInLoop", /^the local `c` is read here after the function was made, which other code can call at any later time/], term: "(builtInLoop >>= fun r => match r with | some r => r.now () | none => pure (.int 0))", proved: int(1), claimed: 1, written: 9, node: (m, w) => { const r = m.builtInLoop()!; w(() => { r.get().v = 9 }); return r.now() } },
  leftInLoop: { entry: ["leftInLoop", /^the local `c` is read here after the function was made, which other code can call at any later time/], term: `leftInLoop ${PURE} ${PURE}`, proved: int(1), claimed: 1, written: 9, node: (m, w) => { let get = (): C => ({ v: 0 }); return m.leftInLoop((g) => { get = g }, () => w(() => { get().v = 9 })) } },
  builtInReduce: { entry: ["builtInReduce", /^the local `c` is read here after the function was made, which other code can call at any later time/], term: `builtInReduce ${PURE} ${PURE}`, proved: int(1), claimed: 1, written: 9, node: (m, w) => { let get = (): C => ({ v: 0 }); return m.builtInReduce((g) => { get = g }, () => w(() => { get().v = 9 })) } },
  // No entry: whatever the caller does, the statement holds.
  ownParamKnown: { term: `ownParamKnown ${ONE} ${PURE}`, proved: int(0), claimed: 0, written: 0, node: (m, w) => { const o = { v: 1 }; return m.ownParamKnown(o, () => w(() => { o.v = 5 })) } },
  own: { term: `own ${ONE} ${PURE}`, proved: int(1), claimed: 1, written: 1, node: (m, w) => { const o = { v: 1 }; return m.own(o, () => w(() => { o.v = 5 })) } },
  madeByLiteral: { term: `madeByLiteral ${PURE}`, proved: int(1), claimed: 1, written: 1, node: (m) => m.madeByLiteral(() => {}) },
  before: { term: `before ${ONE} ${PURE}`, proved: int(1), claimed: 1, written: 1, node: (m, w) => { const o = { v: 1 }; return m.before(o, () => w(() => { o.v = 5 })) } },
  ownAcross: { term: `ownAcross ${ONE}`, proved: int(1), claimed: 1, written: 1, node: (m, w) => { const o = { v: 1 }; return meanwhile(m.ownAcross(o), () => w(() => { o.v = 5 })) } },
  readPrivate: { term: `readPrivate ${PURE}`, proved: int(0), claimed: 0, written: 0, node: (m) => m.readPrivate(() => {}) },
}

const PREFIX = "a:unwritten."
const loaded = async (): Promise<TsirModule> => {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  return program.modules.find((m) => m.path === REL)!
}
/** The module as it is before any caller wrote a constant of it. */
const fresh = async (run: string): Promise<Input> => (await import(/* @vite-ignore */ `${join(REPO, REL)}?${run}`)) as Input

describe("a value read after code the program does not show (T-P6-302)", () => {
  it("Lean proves each statement of the program as it is", { timeout: 900_000 }, async () => {
    const mod = await loaded()
    const statements = Object.values(CASES).map(({ term, proved }) => `example : (${term} : JsResult TslValue _) = ${proved} := rfl`)
    const outcome = await lean([HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...statements, ""].join("\n"), { name: "ReadsAcrossForeignCode" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it.each(Object.entries(CASES))("%s: Node answers the same while nothing outside writes, and an entry names what must not be written if it can", async (name, { entry, claimed, written, node }) => {
    expect(await node(await fresh(`${name}-quiet`), () => {})).toEqual(claimed)
    expect(await node(await fresh(`${name}-written`), (write) => write())).toEqual(written)
    // A statement that a caller makes false is one the report puts under an assumption.
    expect(entry !== undefined).toBe(written !== claimed)
    if (entry === undefined) return
    const [decl, says] = entry
    const notes = (await loaded()).assumptions.filter((a) => a.id.startsWith(`${PREFIX}${decl}.`)).map((a) => a.note.replace("no write from outside (EL-COMP-007 §9, ASSUMED): ", ""))
    expect(notes.filter((note) => says.test(note))).toHaveLength(1)
  })

  it("no other declaration has an entry", async () => {
    const named = new Set((await loaded()).assumptions.filter((a) => a.id.startsWith(PREFIX)).map((a) => a.id.slice(PREFIX.length).replace(/\.\d+$/, "")))
    // `Box` is a class that a caller can write, as `Box.prototype.late = …` does (T-P6-466).
    expect([...named].sort()).toEqual(["Box", ...Object.values(CASES).flatMap(({ entry }) => (entry === undefined ? [] : [entry[0]]))].sort())
  })
})
