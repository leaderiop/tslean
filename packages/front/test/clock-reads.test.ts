import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { clockReaders } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-60 (D-17, H-18 option (a); EL-COMP-007 §10): `Date.now()` and `new Date()` lower to the call forms `Date.now` and
 * `Date.new:now`, each a fresh clock read of the run, wherever one place of the program is evaluated at most once per
 * activation. In a loop, in a callback, through a function value and in a module constant one place would stand for many
 * reads (or for none a function makes), so the declaration is refused `TSL-E214`, located at the read. */
const TSCONFIG = "packages/front/test/fixtures/clock-reads/tsconfig.json"
const FILE = "packages/front/test/fixtures/clock-reads/input.ts"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const SOURCE = readFileSync(`${ROOT}/${FILE}`, "utf8").split("\n")

const NOW = ["lib:es/DateConstructor#now", "Date.now"]
const NEW = ["lib:es/Date#constructor", "Date.new:now"]

describe("clock reads (T-P6-60)", () => {
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, ROOT))
    module = program.modules.find((m) => m.path === FILE)!
  })
  const outcome = (name: string) => {
    const o = outcomes.find((x) => x.decl === `v:${FILE}#${name}`)
    return { status: o?.status, codes: o?.codes }
  }
  /** The clock forms of a function, in walk order. */
  const reads = (name: string): unknown[][] => {
    const found: unknown[][] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "extCall") found.push(["extCall", node["ext"]])
      if (node["k"] === "libCall" && (node["form"] === "Date.now" || node["form"] === "Date.new:now")) found.push([node["model"], node["form"]])
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(module.functions.find((f) => f.name === name)?.body)
    return found
  }

  it("a read that is evaluated at most once per activation is the form, never an external", () => {
    const expected: Record<string, unknown[][]> = {
      now: [NOW], today: [NEW], bare: [NEW], elapsed: [NOW, NOW], branch: [NOW], defaulted: [NOW], date: [NEW],
      sameDay: [], iterable: [NOW], initialiser: [], recursive: [NOW], construct: [], shapes: [NOW, NOW, NOW, NOW], later: [NOW], shadowed: [],
    }
    for (const [name, list] of Object.entries(expected)) {
      expect(outcome(name), name).toEqual({ status: "extracted", codes: [] })
      expect(reads(name), name).toEqual(list)
    }
  })

  it("the readers are the functions that read, directly or through a call", () => {
    const readers = [...clockReaders([module])].map((id) => id.slice(id.indexOf("#") + 1)).sort()
    expect(readers).toEqual(["Job.age", "Job.constructor", "bare", "branch", "construct", "date", "defaulted", "elapsed", "initialiser", "iterable", "later", "now", "recursive", "sameDay", "shapes", "today"])
  })

  it("a read (or a call of a reader) in a loop, a callback, a function value or a module constant is refused TSL-E214, located, with the reason", () => {
    const refused: Record<string, readonly [string, string]> = {
      inForOf: ["`Date.now()` reads the host clock in a loop", "s = s + x + Date.now()"],
      inWhile: ["`Date.now()` reads the host clock in a loop", "while (Date.now() < until)"],
      inUpdate: ["`now`, which reads the host clock, is called in a loop", "i = i + now()"],
      inBody: ["`now`, which reads the host clock, is called in a loop", "if (i > 2) s = s + now()"],
      constructInLoop: ["`Job.constructor`, which reads the host clock, is called in a loop", "new Job().started"],
      inCallback: ["`Date.now()` reads the host clock in a function value or an Effect computation", "xs.map((x) => x + Date.now())"],
      inCallbackCall: ["`now`, which reads the host clock, is called in a function value or an Effect computation", "xs.map((x) => x + now())"],
      asValue: ["`now`, which reads the host clock, is used as a function value (whoever calls the value", "apply(now)"],
      // the first read of these two is admitted on its own: the refusal is at the second
      onceThenLoop: ["`Date.now()` reads the host clock in a loop", "s = s + x * Date.now()"],
      onceThenCallback: ["`Date.now()` reads the host clock in a function value or an Effect computation", "xs.map((x) => start - x * Date.now())"],
      STARTED: ["`Date.now()` reads the host clock in the initialiser of a module constant", "STARTED: number = Date.now()"],
      STARTED_BY_CALL: ["`elapsed`, which reads the host clock, is called in the initialiser of a module constant", "STARTED_BY_CALL"],
    }
    for (const [name, [text, at]] of Object.entries(refused)) {
      expect(outcome(name), name).toEqual({ status: "refused", codes: ["TSL-E214"] })
      // the message names the line of the read (the span is the declaration's)
      const line = SOURCE.findIndex((l) => l.includes(at)) + 1
      expect(line, at).toBeGreaterThan(0)
      expect(program.diagnostics.filter((d) => d.code === "TSL-E214" && d.message.includes(`line ${line}: ${text}`)).length, `${name}: line ${line}: ${text}`).toBe(1)
    }
    expect(outcome("extraArgument")).toEqual({ status: "refused", codes: ["TSL-E214"] })
    expect(program.diagnostics.some((d) => d.message.includes("`Date.now(v)`: Date.now expects 0 argument(s)"))).toBe(true)
    // a refused reader refuses its users, a refused constant its readers
    expect(outcome("callsRefused")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    expect(outcome("sinceStart")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    // the built-in itself as a value, and a computed member of `Date`, have no lowering at all
    expect(outcome("builtinAsValue")).toEqual({ status: "refused", codes: ["TSL-E213"] })
    expect(outcome("computed")).toEqual({ status: "refused", codes: ["TSL-E213"] })
    // the control: the function the values are passed to is extracted
    expect(outcome("apply")).toEqual({ status: "extracted", codes: [] })
  })
})
