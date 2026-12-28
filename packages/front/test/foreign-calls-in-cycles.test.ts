import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { extractProgram } from "../src/extract.ts"
import { foreignWriteAssumptions } from "../src/foreign-writes.ts"
import { programConfig } from "./support/program-config.ts"
import { callsMade } from "./support/calls-made.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-302: whether a function of the program runs code the program does not show, and whether it keeps a function it is given, is found
 * once for each function (EL-COMP-007 §9). An answer found while a caller was still open would hide what the caller reaches; the time
 * was cubic in the length of a chain of calls while each question walked the chain again. */
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
async function programOf(files: Readonly<Record<string, string>>): Promise<TsirProgram> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-foreign-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, `${name}.ts`), text)
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  return program
}
/** The functions `ask…` of each file with an entry, by file. */
function withEntry(program: TsirProgram): Readonly<Record<string, readonly string[]>> {
  const found = foreignWriteAssumptions(program, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true }))
  return Object.fromEntries(program.modules.map((m) => [m.path.replace(/\.ts$/, ""), [...new Set((found.get(m.path) ?? []).map((a) => /^a:unwritten\.(.*)\.\d+$/.exec(a.id)![1]!))].filter((name) => name.startsWith("ask")).sort()]))
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const TYPES = "interface V { v: number }\ninterface Box { run: () => void }\nfunction nop(): void {}\n"
/** `ask<i>` reads `o` again after the member `i` has run: it has an entry when that ran code the program does not show. The one in
 * `first` is asked first. */
const askers = (size: number, first: number, call: (i: number) => string): string =>
  range(size).map((at) => (first + at) % size).map((i) => `export function ask${i}(o: V, b: Box, g: () => void): number { const x = o.v; ${call(i)}; return o.v - x }\n`).join("")
/** Each member of a cycle of `size` calls the next one. `at`: the one that also does `does`. */
const ring = (size: number, at: number, does: string): string =>
  range(size).map((i) => `function c${i}(b: Box, g: () => void, k: number): void { if (k > 0) c${(i + 1) % size}(b, g, k - 1)${i === at ? `; ${does}` : ""} }\n`).join("")
const OWN = "const r = b.run; r()"

describe("foreign code reached through functions that call each other", () => {
  it("in any member, whichever is asked first: every member reaches it", async () => {
    const files: Record<string, string> = {}
    for (const size of [2, 3]) for (const at of range(size)) for (const first of range(size)) for (const before of [true, false]) {
      const asks = askers(size, first, (i) => `c${i}(b, nop, 3)`)
      files[`c${size}${at}${first}${before ? "b" : "a"}`] = TYPES + (before ? asks : "") + ring(size, at, OWN) + (before ? "" : asks)
    }
    const found = withEntry(await programOf(files))
    expect(Object.keys(found)).toHaveLength(26)
    for (const [file, names] of Object.entries(found)) expect([file, names]).toEqual([file, range(Number(file[1])).map((i) => `ask${i}`)])
  }, 120_000)

  it("through a parameter: only for a caller that hands foreign code over", async () => {
    const files: Record<string, string> = {}
    for (const size of [2, 3]) for (const at of range(size)) for (const first of range(size)) for (const [name, given] of [["g", "g"], ["n", "nop"], ["l", "() => { g() }"], ["m", "() => { nop() }"]] as const) {
      files[`c${size}${at}${first}${name}`] = TYPES + ring(size, at, "g()") + askers(size, first, (i) => `c${i}(b, ${given}, 3)`)
    }
    for (const [file, names] of Object.entries(withEntry(await programOf(files)))) {
      expect([file, names]).toEqual([file, "gl".includes(file[4]!) ? range(Number(file[1])).map((i) => `ask${i}`) : []])
    }
  }, 120_000)

  it("two cycles that share a function, a parameter that goes round in another place, and a function that hands itself over", async () => {
    const program = await programOf({
      // c0 <-> c1 <-> c2, and only c2 runs it.
      shared: `${TYPES}function c0(b: Box, k: number): void { if (k > 0) c1(b, k - 1) }
function c1(b: Box, k: number): void { if (k > 0) c0(b, k - 1); if (k > 1) c2(b, k - 1) }
function c2(b: Box, k: number): void { if (k > 0) c1(b, k - 1); ${OWN} }
${askers(3, 0, (i) => `c${i}(b, 3)`)}`,
      // Only its second parameter is called, and the first gets there.
      turned: `${TYPES}function c0(p: () => void, q: () => void, k: number): void { if (k > 0) c1(q, p, k - 1) }
function c1(p: () => void, q: () => void, k: number): void { if (k > 0) c0(p, q, k - 1); q() }
${askers(2, 1, (i) => `c${i}(g, nop, 3)`)}`,
      itself: `${TYPES}function c0(p: () => void, k: number): void { if (k > 0) c0(() => { c0(p, k - 1) }, k - 1); p() }
function c1(b: Box, p: () => void, k: number): void { if (k > 0) c1(b, () => { c1(b, nop, k - 1) }, k - 1); if (k > 5) c2(b, k) }
function c2(b: Box, k: number): void { c1(b, nop, k); ${OWN} }
export function ask0(o: V, g: () => void): number { const x = o.v; c0(g, 3); return o.v - x }
export function ask1(o: V, b: Box): number { const x = o.v; c1(b, nop, 3); return o.v - x }`,
    })
    expect(withEntry(program)).toEqual({ shared: ["ask0", "ask1", "ask2"], turned: ["ask0", "ask1"], itself: ["ask0", "ask1"] })
  }, 120_000)

  it("found after the functions that call one another were looked at: each of them has it", async () => {
    const LATE = `const fns = new Map<string, () => void>()\nfunction z(): void { const r = fns.get("a"); if (r !== undefined) r() }\nfunction y(p: () => void): void { p() }\n`
    const ask = (name: string, call: string): string => `export function ask${name}(o: V, g: () => void): number { const x = o.v; ${call}; return o.v - x }\n`
    const program = await programOf({
      // c1 and c2 wait for c0, and c0 for z.
      two: `${TYPES}${LATE}function c0(k: number): void { z(); if (k > 0) c1(k - 1); if (k > 1) c2(k - 1) }
function c1(k: number): void { if (k > 0) c0(k - 1) }
function c2(k: number): void { if (k > 0) c0(k - 1) }
${ask("0", "c0(3)")}${ask("1", "c1(3)")}${ask("2", "c2(3)")}`,
      // The function that is handed over calls the one that hands it over; `c` hands it over too.
      value: `${TYPES}${LATE}let n = 3\nfunction a(): void { z(); y(q) }
function q(): void { if (n > 0) a() }
function c(): void { y(q) }
${ask("A", "a()")}${ask("C", "c()")}`.replace("let n = 3", "const n: number = 3"),
      // What a function of the program hands over itself, and what it leaves out.
      handed: `${TYPES}${LATE}function own(): void { y(() => { z() }) }
function harmless(): void { y(() => { nop() }) }
function opt(p?: () => void): void { if (p !== undefined) p() }
function left(): void { opt() }
${ask("Own", "own()")}${ask("Harmless", "harmless()")}${ask("Left", "left()")}`,
    })
    // Also with those that ask looked at before what they call.
    const asksFirst = { ...program, modules: program.modules.map((m) => ({ ...m, functions: [...m.functions].sort((f, g) => Number(g.name.startsWith("ask")) - Number(f.name.startsWith("ask"))) })) }
    for (const each of [program, asksFirst]) expect(withEntry(each)).toEqual({ two: ["ask0", "ask1", "ask2"], value: ["askA", "askC"], handed: ["askLeft", "askOwn"] })
  }, 120_000)
})

describe("a function literal calls the parameters of the declaration it is in, not its own operands", () => {
  const helper = `${TYPES}function make(f: () => void): (h: () => void) => void { return (h: () => void): void => { f() } }\n`
  const given = (name: string, body: string): string => `export function ${name}(o: V, f: () => void): number { const x = o.v; ${body}; return o.v - x }\n`

  it("made in the same call: what that call was given counts, whatever the operands of the literal are", async () => {
    const program = await programOf({
      same: `${helper}function own(f: () => void, q: () => void): void { const g = (h: () => void): void => { f() }; g(q) }
function two(f: () => void): void { const g = (n: number, h: () => void): void => { const k = (m: number, l: number): void => { f() }; k(1, 2) }; g(1, nop) }
function twice(f: () => void): void { const g = (n: number): (() => void) => () => { f() }; const k = g(1); k() }
${given("askTwice", "twice(f)")}${given("askTwiceKnown", "twice(nop)")}${given("askOwn", "own(f, nop)")}${given("askOwnKnown", "own(nop, f)")}${given("askTwo", "two(f)")}${given("askTwoKnown", "two(nop)")}`,
    })
    expect(withEntry(program)).toEqual({ same: ["askOwn", "askTwice", "askTwo"] })
  }, 120_000)

  it("made in another call: it is taken to be given code outside, also when that is a call of the same function", async () => {
    const program = await programOf({
      other: `${helper}function runs(q: () => void, f: () => void): void { const g = make(f); g(q) }
${given("askDirect", "const g = make(f); g(nop)")}${given("askThrough", "runs(nop, f)")}`,
      again: `${TYPES}function turn(f: () => void, k: number, c: () => void): (n: number, h: () => void) => void {
  if (k > 0) { const g = again(c); g(1, nop) }
  return (n: number, h: () => void): void => { f() }
}
function again(c: () => void): (n: number, h: () => void) => void { return turn(c, 0, nop) }
${given("ask", "turn(nop, 1, f)")}`,
    })
    expect(withEntry(program)).toEqual({ other: ["askDirect", "askThrough"], again: ["ask"] })
  }, 120_000)
})

describe("a function that functions which call each other are given", () => {
  /** `ask<i>` hands a literal that reads `o` to the member `i`: kept, it is called at a later time, and has an entry. */
  const ringOf = (size: number, at: number, does: string): string =>
    range(size).map((i) => `function c${i}(h: () => number, xs: (() => number)[], k: number): number { ${i === at ? does : ""} return k > 0 ? c${(i + 1) % size}(h, xs, k - 1) : h() }\n`).join("")
  const asks = (size: number, first: number): string => range(size).map((i) => (first + i) % size).map((i) => `export const ask${i} = (o: V): number => c${i}(() => o.v, [], 3)\n`).join("")

  it("is kept when any member keeps it, whichever is asked first, and not when all only call it or hand it on", async () => {
    const files: Record<string, string> = {}
    for (const size of [2, 3]) for (const first of range(size)) {
      for (const at of range(size)) files[`k${size}${at}${first}`] = TYPES + ringOf(size, at, "const all = [h]; if (k > 5) return all.length;") + asks(size, first)
      files[`n${size}x${first}`] = TYPES + ringOf(size, -1, "") + asks(size, first)
    }
    for (const [file, names] of Object.entries(withEntry(await programOf(files)))) {
      expect([file, names]).toEqual([file, file[0] === "k" ? range(Number(file[1])).map((i) => `ask${i}`) : []])
    }
  }, 120_000)

  it("is kept through a function that is asked about later, and at a place the function has no parameter for, and not by a member that calls it", async () => {
    const program = await programOf({
      later: `${TYPES}${ringOf(2, 1, "const all = [h]; if (k > 5) return all.length;")}function outer(h: () => number): number { return c0(h, [], 1) }
${asks(2, 0)}export const askOuter = (o: V): number => outer(() => o.v)`,
      rest: `${TYPES}function rest(k: number, ...hs: (() => number)[]): number { return k + hs.length }
export const askRest = (o: V): number => rest(1, () => 1, () => o.v)`,
      member: `${TYPES}function each(h: (n: number) => number): number { return [1, 2].map(h).length }
export const askEach = (o: V): number => each((n) => o.v + n)`,
    })
    expect(withEntry(program)).toEqual({ later: ["ask0", "ask1", "askOuter"], rest: ["askRest"], member: [] })
  }, 120_000)
})

describe("the work grows with the program, not with the length of a chain of calls", () => {
  const chain = (of: (i: number, next: string | undefined) => string) => (n: number): string => TYPES + range(n).map((i) => `${of(i, i === 0 ? undefined : `f${i - 1}`)}\n`).join("")
  const SHAPES: Readonly<Record<string, (n: number) => string>> = {
    "each calls the previous one": chain((i, next) => `export const f${i} = (n: number): number => ${next === undefined ? "n" : `${next}(n) + 1`}`),
    "each hands a function on": chain((i, next) => `export const f${i} = (g: () => number): number => ${next ?? ""}${next === undefined ? "g()" : "(g)"}`),
    "each hands an object and a function on, and stands before the one it calls": (n) => TYPES + range(n).map((i) => `export function f${i}(o: V, g: (o: V) => void): number { ${i === n - 1 ? "g(o)" : `f${i + 1}(o, g)`}; return o.v }\n`).join(""),
    "each calls two others": chain((i) => `export const f${i} = (g: () => number): number => ${i < 2 ? "g()" : `f${i - 1}(g) + f${i - 2}(g)`}`),
    "a literal is handed down": chain((i, next) => `const f${i} = (g: () => number): number => ${next === undefined ? "g()" : `${next}(g)`}\nexport const h${i} = (o: V): number => f${i}(() => o.v)`),
  }
  /** How often the parameters of a function are read, up to `most`: a walk that starts again at each call is stopped there. */
  const reads = (program: TsirProgram, most: number): number => {
    let count = 0
    const read = (fn: TsirFunction) => (): TsirFunction["params"] => {
      if (count++ >= most) throw new Error(`the parameters of the functions are read more than ${most} times`)
      return fn.params
    }
    const counted = (fn: TsirFunction): TsirFunction => Object.defineProperty({ ...fn }, "params", { enumerable: true, get: read(fn) })
    foreignWriteAssumptions({ ...program, modules: program.modules.map((m) => ({ ...m, functions: m.functions.map(counted) })) }, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true }))
    return count
  }
  it.each(Object.entries(SHAPES))("%s", async (_, source) => {
    const small = reads(await programOf({ index: source(25) }), 2500)
    expect(small).toBeGreaterThan(25)
    reads(await programOf({ index: source(100) }), 5 * small)
  }, 120_000)

  it("a chain of 2,000 calls needs no stack of that depth, in either order", async () => {
    const program = await programOf({ down: chain((i, next) => `function f${i}(b: Box, g: () => void): void { ${next === undefined ? OWN : `${next}(b, g)`} }`)(2000) + askers(1, 0, () => "f1999(b, g)") })
    expect(withEntry(program)).toEqual({ down: ["ask0"] })
    const reversed = { ...program, modules: program.modules.map((m) => ({ ...m, functions: [...m.functions].reverse() })) }
    expect(withEntry(reversed)).toEqual({ down: ["ask0"] })
  }, 120_000)

  it("nor does a chain of 8,000 functions that each answer what the next one answers, and what it answers is known", async () => {
    // One link is extracted, and the others are copies of it: the front end itself takes a time that grows with the square here.
    const answers = (last: string): string => `${TYPES}export function ask(o: V, g: () => void): number { const a = f1000(o); g(); return a.v }\nfunction f1000(o: V): V { return f1001(o) }\nfunction f1001(o: V): V { return ${last} }\n`
    const program = await programOf({ own: answers("{ v: 1 }"), given: answers("o") })
    const longer = { ...program, modules: program.modules.map((m) => {
      const [link, last] = ["f1000", "f1001"].map((name) => JSON.stringify(m.functions.find((fn) => fn.name === name)))
      const links = range(8000).map((i) => JSON.parse(link!.replaceAll("f1001", `f${1001 + i}`).replaceAll("f1000", `f${1000 + i}`)) as TsirFunction)
      return { ...m, functions: [...m.functions.filter((fn) => fn.name === "ask"), ...links, JSON.parse(last!.replaceAll("f1001", "f9000")) as TsirFunction] }
    }) }
    expect(withEntry(longer)).toEqual({ own: [], given: ["ask"] })
  }, 120_000)
})

describe("a value written into an object is in every name of it", () => {
  it("also in one it gets later, in the same function, in a loop or through another function, and in none that code outside never has", async () => {
    const program = await programOf({ index: `interface V { v: number }
type Out = (xs: readonly V[]) => void
const same: V = { v: 0 }
export function giveSame(out: Out): void { const xs: V[] = []; xs.push(same); const ys = [...xs]; out(ys) }
const looped: V = { v: 0 }
export function giveLooped(out: Out): void { const xs: V[] = []; for (const n of [1, 2]) { const ys: V[] = []; if (n > 1) ys.push(looped); for (const y of ys) xs.push(y) } out([...xs]) }
const beside: V = { v: 0 }
export function giveBeside(out: Out): void { const xs: V[] = []; const ys: (readonly V[])[] = []; xs.push(beside); ys.push([...xs]); for (const y of ys) out(y) }
const through: V = { v: 0 }
function passes(xs: readonly V[], out: Out): void { out(xs) }
export function giveThrough(out: Out): void { const xs: V[] = []; xs.push(through); passes([...xs], out) }
const mapped: V = { v: 0 }
export function giveMapped(out: (x: V | undefined) => void): void { const m = new Map<number, V>(); m.set(1, mapped); out(m.get(1)) }
const kept: V = { v: 0 }
export function keepsIt(out: Out): number { const xs: V[] = []; const ys: V[] = []; ys.push({ v: 1 }); xs.push(kept); out([...ys]); return xs.length }
export function reads(): number { return same.v + looped.v + beside.v + through.v + mapped.v + kept.v }` })
    const constants = program.modules.flatMap((m) => m.constants.map((c) => c.name)).sort()
    expect(constants).toEqual(["beside", "kept", "looped", "mapped", "same", "through"])
    const notes = [...foreignWriteAssumptions(program, EFFECT_APPLICATIONS, (decl) => (decl.exported ? "it is exported" : undefined), () => ({ writers: [], whole: true })).values()].flat().filter((a) => constants.some((name) => a.id === `a:unwritten.${name}.1`))
    expect(notes.map((a) => a.id.slice("a:unwritten.".length, -2)).sort()).toEqual(["beside", "looped", "mapped", "same", "through"])
  }, 120_000)

  const STORES: Readonly<Record<string, (n: number) => string>> = {
    "into a list": (n) => `export function f(): number { const xs: number[] = []; ${range(n).map((i) => `xs.push(${i})`).join("; ")}; return xs.length }`,
    "objects into a list": (n) => `${TYPES}export function f(g: () => void): number { const xs: V[] = []; ${range(n).map((i) => `xs.push({ v: ${i} })`).join("; ")}; g(); return xs.length }`,
    "into a map": (n) => `${TYPES}export function f(): number { const m = new Map<number, V>(); ${range(n).map((i) => `m.set(${i}, { v: ${i} })`).join("; ")}; return m.size }`,
    "into two lists, the one of the other": (n) => `${TYPES}export function f(): number { const xs: V[] = []; const ys: V[] = []; ${range(n).map(() => "xs.push({ ...(ys[0] ?? { v: 1 }) }); ys.push({ ...(xs[0] ?? { v: 1 }) })").join("; ")}; return xs.length + ys.length }`,
  }
  /** How often the search adds to a set; more than `most`, it is stopped. */
  const steps = (program: TsirProgram, most: number): number => {
    let count = 0
    const { add } = Set.prototype
    Set.prototype.add = function (value) {
      if (count++ >= most) throw new Error(`the search takes more than ${most} steps`)
      return Reflect.apply(add, this, [value]) as Set<unknown>
    }
    try {
      foreignWriteAssumptions(program, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true }))
    } finally {
      Set.prototype.add = add
    }
    return count
  }
  it.each(Object.entries(STORES))("and n values written %s take a time that grows with n", async (_, source) => {
    const small = steps(await programOf({ index: source(25) }), 10_000)
    expect(small).toBeGreaterThan(25)
    steps(await programOf({ index: source(100) }), 5 * small)
  }, 120_000)
})

/** T-P6-536: what a local can be is found with a visit for each change, whatever the order of the statements. */
describe("values that come to a local against the order of the statements", () => {
  /** The values that `ask` reads too late, as its entries name them. */
  const readLate = async (body: string): Promise<readonly string[]> => {
    const program = await programOf({ m: `${TYPES}export function ask(o: V, p: V, q: V, g: () => void): number { ${body} }\n` })
    const found = foreignWriteAssumptions(program, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true }))
    return [...new Set([...found.values()].flat().flatMap((a) => /the parameter `(\w)`/.exec(JSON.stringify(a))?.[1] ?? []))].sort()
  }
  it.each([
    ["one after the other, each a round later", "let a: V = { v: 0 }; let b: V = { v: 1 }; let c: V = { v: 2 }; a = b; b = c; c = o; c = p; g(); return a.v", ["o", "p"]],
    ["one of them in the first round", "let a: V = { v: 0 }; let b: V = q; let c: V = { v: 2 }; a = b; b = c; c = o; b = p; g(); return a.v", ["o", "p", "q"]],
    ["round a circle", "let a: V = q; let b: V = { v: 1 }; let c: V = { v: 2 }; a = b; b = c; c = a; c = o; g(); return b.v", ["o", "q"]],
    ["of a choice between two", "let a: V = { v: 0 }; let b: V = { v: 1 }; let c: V = { v: 2 }; a = b.v > 0 ? b : c; b = c; c = o; b = p; g(); return a.v", ["o", "p"]],
    ["and not to the one that hands on", "let a: V = { v: 0 }; let b: V = { v: 1 }; a = o; a = b; g(); return b.v", []],
  ])("%s", async (_, body, values) => {
    expect(await readLate(body)).toEqual(values)
  }, 60_000)

  it("a step for each object a local can be, and not for each time it is asked", async () => {
    // Each local has an object of its own, so the last can be one and the first all of them: 16 times as many for four times the locals.
    const steps = async (n: number): Promise<number> => {
      const program = await programOf({ m: `${TYPES}export function f(o: V): number { ${range(n).map((i) => `let a${i}: V = { v: ${i} }; `).join("")}${range(n).map((i) => `a${i} = ${i === n - 1 ? "o" : `a${i + 1}`}; `).join("")}return a0.v }\n` })
      return callsMade(() => foreignWriteAssumptions(program, EFFECT_APPLICATIONS, () => undefined, () => ({ writers: [], whole: true })))
    }
    const [few, many] = [await steps(50), await steps(200)]
    expect(many / few).toBeLessThan(17)
  }, 60_000)
})
