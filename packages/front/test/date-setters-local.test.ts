import { beforeEach, describe, expect, it } from "vitest"
import { builtinCallOf, builtinRef, builtinRow } from "@ts-lean/tsir/builtins"
import type { TsirExpr } from "@ts-lean/tsir"
import { REBINDABLE_MEMBERS } from "../src/lower/receiver-mutation.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-53 (spec 007 §4a, CCR-EL-313, D-17): a `Date` setter (`setTime`, `setUTC*`) on a LOCAL receiver is admitted
 * exactly where §2-§4 admit a write to a local builder of the same provenance (T-P2-31): the local is declared in its own
 * frame by fresh storage (`new Date(t)`, `new Date(d)`), never assigned, and every other occurrence only reads it (a
 * getter, `getTime`) or moves it out by `return`. Every other operand keeps `TSL-E313` with its freshness witness: a
 * parameter, a field, an alias, a capture, a module constant, the result of a user call that is not fresh (T-P6-75), a stored or kept value, a write
 * in a `finally`. A setter whose result is used is no rebinding; the local-time setters (realm.8, T-P6-54) rebind like
 * the UTC ones. */
const DIR = "packages/front/test/fixtures/date-setters-local"
const FILE = `${DIR}/input.ts`
const TEMPO = `${DIR}/tempo-shape.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("Date setters on a local receiver (T-P6-53)", () => {
  let extraction!: Extraction
  beforeEach(async () => {
    extraction = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
  })
  const outcome = (file: string, name: string) => extraction.outcomes.find((o) => o.decl === `v:${file}#${name}`)
  const diagnostic = (file: string, name: string) => {
    const span = outcome(file, name)?.span
    return extraction.program.diagnostics.find((d) => d.span.file === file && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const setters = (file: string, name: string): string[] => {
    const fn = extraction.program.modules.find((m) => m.path === file)!.functions.find((f) => f.name === name)!
    const found: string[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" && (node["form"] === "Date.setUTC" || node["form"] === "Date.setLocal")) found.push(String(node["model"]).replace("lib:es/Date#prototype.", ""))
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fn.body)
    return found
  }

  it("a setter on an owned, non-escaping local `Date` extracts: the update is the local's own (a rebinding, never an external)", () => {
    // `onCallResult`: the result of a user call whose every return is fresh (T-P6-75, spec 007 §1 *Fresh result*)
    for (const name of ["ownedCopy", "ownedTime", "inLambda", "freshOperand", "onCallResult"]) expect(outcome(FILE, name), name).toMatchObject({ status: "extracted" })
    expect(setters(FILE, "ownedCopy")).toEqual(["setUTCDate"])
    expect(setters(FILE, "ownedTime")).toEqual(["setTime", "setUTCHours"])
    expect(setters(FILE, "inLambda")).toEqual(["setUTCMinutes"])
  })

  it("a setter on any other operand stays TSL-E313 and names the source that makes it shared (freshnessWitness)", () => {
    // A local is updated in place where nothing bars it, so its refusal says what does (T-P6-330).
    const LOST = "the value semantics cannot carry that update"
    const refused: Record<string, string> = {
      onParam: `\`Date#setUTCDate\` mutates its receiver, the parameter \`d\`; ${LOST}`,
      onField: `\`Date#setUTCDate\` mutates its receiver, the field \`at\` of the parameter \`o\`; ${LOST}`,
      aliasLocal: "`Date#setUTCDate` mutates its receiver, the local `a`, and it does not start as a new value that the function made",
      onCaptured: "`Date#setUTCDate` mutates its receiver, the local `d`, and a function inside the body uses it at line 52",
      outerBuilderInLambda: "`Date#setTime` mutates its receiver, the local `d`, and a function inside the body uses it at line 61",
      onModuleConstant: `\`Date#setUTCDate\` mutates its receiver, the module constant \`EPOCH\`; ${LOST}`,
      stored: "`Date#setUTCDate` mutates its receiver, the local `d`, and it is used as a whole at line 86",
      resultKept: "`Date#setUTCDate` mutates its receiver, the local `d`, and the update at line 93 is part of a larger expression",
      reassigned: "`Date#setUTCDate` mutates its receiver, the local `d`, and it is assigned again at line 100",
      inFinally: "`Date#setUTCDate` mutates its receiver, the local `d`, and it is updated in a `finally` block at line 109",
      // conservative: the number-hint coercion is `Date#valueOf`, whose catalogue result is its receiver
      numberHintAfterSet: "`Date#setUTCDate` mutates its receiver, the local `d`, and a call on it at line 116 may keep it or change it",
      // conservative: `new Date(a)` takes `a` as a bare argument
      copyOfOwned: "`Date#setUTCDate` mutates its receiver, the local `a`, and it is used as a whole at line 121",
    }
    for (const [name, text] of Object.entries(refused)) {
      expect(outcome(FILE, name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
      expect(diagnostic(FILE, name)?.message, name).toContain(text)
    }
  })

  it("the D-17 alias row is never a copy: Node writes the one object both names hold", () => {
    expect(outcome(FILE, "aliasLocal")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    const d = new Date(0)
    const a = d
    a.setUTCDate(5)
    expect(d.getUTCDate()).toBe(5)
  })

  it("a local-time setter on an owned local is a rebinding too (realm.8, T-P6-54)", () => {
    expect(outcome(FILE, "localTimeSetter")).toMatchObject({ status: "extracted" })
    expect(setters(FILE, "localTimeSetter")).toEqual(["setDate"])
    for (const member of ["setFullYear", "setMonth", "setDate", "setHours", "setMinutes", "setSeconds", "setMilliseconds"]) expect(REBINDABLE_MEMBERS["Date"], member).toContain(member)
    // the Annex B `setYear` stays refused (TSL-E214) and is no rebinding
    expect(REBINDABLE_MEMBERS["Date"]).not.toContain("setYear")
  })

  it("tempo's addDay and monthEnd: the ownership stage admits them over an owned copy; their remaining refusals are named", () => {
    // the UTC twins over an owned copy pass every stage
    expect(outcome(TEMPO, "ownedAddDay")).toMatchObject({ status: "extracted" })
    expect(outcome(TEMPO, "ownedMonthEnd")).toMatchObject({ status: "extracted" })
    expect(setters(TEMPO, "ownedMonthEnd")).toEqual(["setUTCDate", "setUTCMonth", "setUTCDate"])
    // tempo's own local-time setters: realm.8 (T-P6-54)
    expect(outcome(TEMPO, "addDay")).toMatchObject({ status: "extracted" })
    expect(outcome(TEMPO, "monthEnd")).toMatchObject({ status: "extracted" })
    expect(setters(TEMPO, "monthEnd")).toEqual(["setDate", "setMonth", "setDate"])
    // tempo's `const d = date(x)`: `date()` returns a fresh `Date`, so the caller owns it (T-P6-75)
    expect(outcome(TEMPO, "viaDateAddDay")).toMatchObject({ status: "extracted" })
    expect(outcome(TEMPO, "viaDateMonthEnd")).toMatchObject({ status: "extracted" })
    expect(setters(TEMPO, "viaDateMonthEnd")).toEqual(["setUTCDate", "setUTCMonth", "setUTCDate"])
  })

  it("the time-value getters READ their receiver (a value result), so a builder may be read between its updates", () => {
    for (const member of ["getTime", "getUTCFullYear", "getUTCMonth", "getUTCDate", "getUTCDay", "getUTCHours", "getUTCMinutes", "getUTCSeconds", "getUTCMilliseconds"]) {
      expect(builtinRow(builtinRef(`lib:es/Date#prototype.${member}`)!).facts.result, member).toEqual({ k: "value" })
    }
    // `valueOf` keeps the catalogue's one reading of every `valueOf`: its receiver
    expect(builtinRow(builtinRef("lib:es/Date#prototype.valueOf")!).facts.result).toEqual({ k: "operand", operand: "receiver" })
    // every rebindable `Date` member is a receiver writer of the catalogue
    for (const member of REBINDABLE_MEMBERS["Date"]!) {
      const call = { k: "libCall", model: `lib:es/Date#prototype.${member}`, receiver: { k: "var", ref: "l:d" }, args: [], type: { k: "num" } } as unknown as TsirExpr
      expect(builtinCallOf(call)?.row.facts.writes, member).toMatchObject({ operand: "receiver" })
    }
  })
})
