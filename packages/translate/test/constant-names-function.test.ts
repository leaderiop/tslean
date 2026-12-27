import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const codec = valueCodec(typeTable([]))

/** T-OUT-13 (C10.10, D-05): the module's declarations are emitted callee-first over constants AND functions. A constant
 * that names a module function (as a value, through a conditional, inside a lambda body or an array, in a record field,
 * through another constant) is defined after the function; a function that reads a constant is defined after it; a
 * constant that names no function keeps its place first, in source order; a constant on a reference cycle with a
 * function (Lean cannot define a value mutually with a function) is refused, located. Every probe is extracted by the
 * front end, translated, and run in the real Lean compiler against a fresh Node run. */

const DIR = "packages/translate/test/fixtures/constant-names-function"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")

interface Row {
  readonly fn: string
  readonly args: readonly number[]
}

const ARGS = [3, 0, -4]
const ROWS: readonly Row[] = [
  ...["useDirect", "useHandler", "useOff", "useInLambda", "useArray", "useFunctions", "usePick", "useBox", "useChain", "useTwice", "useApply", "useBox2", "readPlain", "scale"].flatMap((fn) => ARGS.map((n) => ({ fn, args: [n] }))),
  // The mutual pair recurses downward only: non-negative arguments.
  ...[0, 1, 4].map((n) => ({ fn: "useParity", args: [n] })),
]

/** The constants that name a function, by name: Node says whether each is defined, Lean must say the same. */
const OPTIONAL_CONSTANTS = ["HANDLER", "OFF", "CHAIN", "CHAIN2"]

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => `(${num(a)})`).join(" ")})`
  const value = f(...row.args)
  return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(value as number)}) | _ => false)`
}

async function extracted(dir = DIR): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === `${dir}/input.ts`) as TsirModule, outcomes }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path)}`, ...guards].join("\n")
}

const id = (name: string, path = REL): string => `v:${path}#${name}`

/** The 1-based line of `def <name>` (at any indent) in the module's file, by name. */
function defLines(text: string): ReadonlyMap<string, number> {
  const found = new Map<string, number>()
  text.split("\n").forEach((line, i) => {
    const m = /^\s*def (\w+)(?![\w'])/.exec(line)
    if (m !== null && !found.has(m[1]!)) found.set(m[1]!, i + 1)
  })
  return found
}

/** Every `def` is below the definitions it names: no forward reference, which is what Lean rejects as `Unknown identifier`.
 * (The members of a `mutual` block name each other: that is what the block is for.) */
function forwardReferences(text: string, prefix: string): string[] {
  const at = defLines(text)
  const lines = text.split("\n")
  const bad: string[] = []
  const names = [...at.keys()]
  let current: string | undefined
  let block: Set<string> | undefined
  lines.forEach((line, i) => {
    if (line === "mutual") {
      block = new Set()
      for (let j = i + 1; lines[j] !== "end"; j++) {
        const member = /^\s+def (\w+)(?![\w'])/.exec(lines[j]!)
        if (member !== null) block.add(member[1]!)
      }
    } else if (line === "end") block = undefined
    const m = /^\s*def (\w+)(?![\w'])/.exec(line)
    if (m !== null) current = m[1]
    if (current === undefined) return
    for (const name of names) {
      if (name === current || (block?.has(name) ?? false)) continue
      if (new RegExp(`${prefix.replace(/\./g, "\\.")}\\.${name}(?![\\w'])`).test(line) && (at.get(name) ?? 0) > i + 1) bad.push(`${current} (line ${i + 1}) names ${name} (defined at line ${at.get(name)})`)
    }
  })
  return bad
}

describe("a constant that names a function is emitted after it (T-OUT-13)", () => {
  it("every declaration of the fixture is extracted; all are emitted, the constant that CALLS a function included (a value since T-OUT-15)", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
    const refused = [...translation.declarations.values()].filter((d) => d.status === "refused").map((d) => `${d.id.slice(d.id.indexOf("#") + 1)} ${(d as { code?: string }).code}`)
    expect(refused).toEqual([])
    // T-OUT-15: the constant that calls a total, pure function is a def (evaluated), not a refusal line.
    expect(translation.files[translation.modules.get(REL)!.file]).not.toMatch(/^-- TSL-E502: constant CALLED: /m)
    expect(translation.files[translation.modules.get(REL)!.file]).toMatch(/^def CALLED /m)
    for (const name of ["DIRECT", "HANDLER", "OFF", "LAMBDA_ARRAY", "FUNCTIONS", "PICK", "BOX", "BOX2", "PARITY", "CHAIN", "CHAIN2"]) {
      expect({ name, kind: translation.declarations.get(id(name))?.kind, status: translation.declarations.get(id(name))?.status }).toEqual({ name, kind: "constant", status: "emitted" })
    }
  })

  it("the emitted file has no forward reference, and each constant follows the function it names", async () => {
    const { mod } = await extracted()
    const translation = translate([mod])
    const text = translation.files[translation.modules.get(REL)!.file]!
    const prefix = namespacePrefix(REL)
    expect(forwardReferences(text, prefix)).toEqual([])
    const at = defLines(text)
    const after = (later: string, earlier: string): void => expect(at.get(later), `${later} after ${earlier}`).toBeGreaterThan(at.get(earlier)!)
    after("DIRECT", "dbl")
    after("HANDLER", "dbl")
    after("OFF", "dbl")
    after("FUNCTIONS", "inc")
    after("PICK", "FUNCTIONS")
    after("BOX", "dbl")
    after("CHAIN", "HANDLER")
    after("CHAIN2", "CHAIN")
    after("useChain", "CHAIN2")
    after("useDirect", "DIRECT")
    after("BOX2", "DIRECT")
    after("PARITY", "isOdd")
    after("useParity", "PARITY")
    after("useTwice", "TWICE")
    // The control inside the file: the constants that name no function stay before every function.
    for (const name of ["ENABLED", "FACTOR", "PLAIN_A", "PLAIN_B"]) expect(at.get(name), name).toBeLessThan(at.get("apply")!)
    // Every outcome's `leanLine` is still the line of its own def (T-OUT-12).
    const lines = text.split("\n")
    for (const o of translation.declarations.values()) {
      if (o.kind === "type" || o.status === "refused") continue
      const name = o.id.slice(o.id.indexOf("#") + 1)
      expect(lines[o.leanLine - 1], `${name} at ${o.leanLine}`).toMatch(new RegExp(`^\\s*def ${name}(?![\\w'])`))
    }
  })

  it("the program index orders constants and functions as one dependency order; constants that reach no function keep source order first", async () => {
    const { mod } = await extracted()
    const order = indexProgram([mod]).emitOrder(REL).flatMap((g) => g.members.map((m) => m.slice(m.indexOf("#") + 1)))
    expect(order.slice(0, 4)).toEqual(["ENABLED", "FACTOR", "PLAIN_A", "PLAIN_B"])
    expect(new Set(order).size).toBe(order.length)
    expect(order.length).toBe(mod.constants.length + mod.functions.length)
    expect(order.indexOf("DIRECT")).toBeGreaterThan(order.indexOf("dbl"))
    expect(order.indexOf("HANDLER")).toBeLessThan(order.indexOf("useHandler"))
  })

  it("every form elaborates in the real Lean compiler and agrees with Node", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const translation = translate([mod])
    const errorType = (name: string): unknown => (translation.declarations.get(id(name)) as { errorType?: unknown } | undefined)?.errorType
    const generic = new Set(mod.functions.filter((f) => errorType(f.name) === "generic").map((f) => f.name))
    expect(generic.has("useBox")).toBe(false)
    expect(generic.has("useDirect")).toBe(true)
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    // The constants that name a function: defined (or not) exactly as in Node.
    for (const name of OPTIONAL_CONSTANTS) {
      const defined = exports[name] !== undefined
      guards.push(`-- ${name} is ${defined ? "defined" : "undefined"} in Node\n#guard (match (${name} (ε := Empty)) with | some _ => true | none => false) == ${defined}`)
    }
    guards.push("-- CALLED is dbl(21) = 42 in Node (T-OUT-15)\n#guard decide (CALLED = TsLean.JsNum.int 42)")
    // The rows cover every entry point that takes numbers only.
    const covered = new Set(ROWS.map((r) => r.fn))
    const helpers = new Set(["dbl", "inc", "TWICE", "IN_LAMBDA", "isEven", "isOdd"])
    for (const f of mod.functions) if (f.params.every((p) => p.type.k === "num")) expect(covered.has(f.name) || helpers.has(f.name), f.name).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })

  it("control: the pre-fix order (a constant before the function it names) is rejected by the same probe as an unknown identifier", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const lines = program(mod, []).split("\n")
    const constant = lines.findIndex((l) => l.startsWith("def DIRECT "))
    const fn = lines.findIndex((l) => l.startsWith("def dbl "))
    expect(constant).toBeGreaterThan(fn)
    const [moved] = lines.splice(constant, 1)
    lines.splice(fn, 0, moved!)
    const result = await lean(lines.join("\n"))
    expectRejected(result, /^Unknown identifier `[^`]*\.dbl`/)
    expect(result.output).toMatch(/unknown (identifier|constant)/i)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (useHandler (ε := Empty) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 7) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})

describe("a program with no constant that names a function is unchanged (T-OUT-13)", () => {
  it("constants first in source order, then the functions callee-first", async () => {
    const dir = `${DIR}/control`
    const { mod } = await extracted(dir)
    const translation = translate([mod])
    const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
    expect([...defLines(text).keys()]).toEqual(["A", "B", "C", "f", "g"])
    expect(indexProgram([mod]).emitOrder(`${dir}/input.ts`).map((g) => g.members.map((m) => m.slice(m.indexOf("#") + 1)))).toEqual([["A"], ["B"], ["C"], ["f"], ["g"]])
  })
})

describe("a dependent constant that precedes its dependency in the source (T-OUT-13)", () => {
  it("a constant that reaches a function only through a LATER constant is still placed after the function, and the independent constants keep their place first", async () => {
    const dir = `${DIR}/reverse`
    const { mod } = await extracted(dir)
    const order = indexProgram([mod]).emitOrder(`${dir}/input.ts`).map((g) => g.members.map((m) => m.slice(m.indexOf("#") + 1)))
    expect(order).toEqual([["ON"], ["Z"], ["Y"], ["f"], ["h"], ["C1"], ["C2"], ["useC2"]])
    const translation = translate([mod])
    const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
    expect(forwardReferences(text, namespacePrefix(`${dir}/input.ts`))).toEqual([])
  })
})

describe("a constant on a reference cycle with a function is refused, located (T-OUT-13)", () => {
  const cycle = `${DIR}/cycle`
  it("Lean has no mutual definition of a value with a function: the constants are TSL-E500, their readers TSL-E507, the rest is emitted", async () => {
    const { mod } = await extracted(cycle)
    const translation = translate([mod])
    const of = (name: string) => translation.declarations.get(id(name, `${cycle}/input.ts`)) as { status: string; code?: string; detail?: string; because?: string }
    for (const name of ["CYCLE", "FIRST", "SECOND"]) {
      expect({ name, status: of(name).status, code: of(name).code }).toEqual({ name, status: "refused", code: "TSL-E500" })
      expect(of(name).detail).toContain("reference cycle")
    }
    expect({ status: of("SELFREF").status, code: of("SELFREF").code }).toEqual({ status: "refused", code: "TSL-E500" })
    expect(of("SELFREF").detail).toContain("with itself")
    expect(of("CYCLE").detail).toContain("`cyc`")
    expect(of("FIRST").detail).toContain("`SECOND`")
    expect(of("FIRST").detail).toContain("`viaSecond`")
    for (const [name, because] of [["cyc", "CYCLE"], ["viaSecond", "SECOND"]] as const) {
      expect({ name, status: of(name).status, code: of(name).code }).toEqual({ name, status: "refused", code: "TSL-E507" })
      expect(of(name).because).toBe(id(because, `${cycle}/input.ts`))
    }
    for (const name of ["ON", "FINE", "fine", "useFine"]) expect({ name, status: of(name).status }).toEqual({ name, status: "emitted" })
    const text = translation.files[translation.modules.get(`${cycle}/input.ts`)!.file]!
    expect(text).toContain("-- TSL-E500: constant CYCLE:")
    expect(forwardReferences(text, namespacePrefix(`${cycle}/input.ts`))).toEqual([])
    expect(text).not.toMatch(/^ *mutual$/m)
  })

  it("the cycle is a real program in Node (the refusal is Lean's limit, not a defect of the source)", async () => {
    const exports = (await import(pathToFileURL(join(REPO, cycle, "input.ts")).href)) as Record<string, (n: number) => number>
    expect(exports.cyc!(3)).toBe(4)
    expect(exports.viaSecond!(3)).toBe(5)
    expect(exports.useFine!(3)).toBe(6)
    expect((exports as unknown as { SELFREF: Fn[] }).SELFREF[0]!(3)).toBe(4)
  })

  it("the emitted rest of the module elaborates in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod } = await extracted(cycle)
    const guard = "#guard (match (useFine (ε := Empty) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 6) | _ => false)"
    const result = await lean(program(mod, [guard]))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
