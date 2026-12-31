import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { beforeEach, describe, expect, it } from "vitest"
import type { Assumption, TsirExpr, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { functionInputAssumptions } from "../src/external-reads.ts"
import { externalHandOffs, type Callers } from "../src/ownership/external.ts"
import { syntheticProgram } from "../../tsir/test/support/positions.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-110 (D-30; spec 007 §9 R-External, `TSL-E309`): a value handed to a function whose body the declaration does not
 * show. The bodies decide where the program shows every function that can reach the parameter; a function the caller of an
 * export supplies is admitted, and the call's `a:function-input.…` entry states that it neither writes nor keeps what it is
 * handed; any other is refused. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/supplied-function-hand-off"
const FILE = `${DIR}/input.ts`
const source = readFileSync(`${ROOT}/${FILE}`, "utf8")
const RELIES = "it is also assumed to write nothing it is handed here and to keep none of it"

let extraction: Extraction
beforeEach(async () => {
  extraction = await extractCached(`${DIR}/tsconfig.json`, ROOT)
})
const outcome = (name: string) => extraction.outcomes.find((o) => o.decl.startsWith("v:") && o.decl.split("#")[1] === name)
const inputs = (): readonly Assumption[] => extraction.program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:function-input."))
const reliances = (name: string): readonly string[] =>
  inputs().filter((a) => a.id.startsWith(`a:function-input.${name}.`) && a.note.includes(RELIES)).map((a) => source.slice(a.span.start, a.span.end))

describe("a private function whose every call the program holds: the bodies decide (D-30 (a))", () => {
  it.each(["shownDates", "callsShownDates", "shownInner", "shownOuter", "callsShownOuter", "shownArrow", "callsShownArrow", "shownDefault", "callsShownDefault", "shownInImporter", "shownInExporter"])("%s is extracted, and relies on no function for what it is handed", (name) => {
    expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
    expect(reliances(name)).toEqual([])
  })

  it("one that hands on what an export was supplied relies on it, at its own call", () => {
    for (const name of ["suppliedInner", "callsSuppliedInner"]) expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
    expect(reliances("suppliedInner")).toEqual(["f(b)"])
    expect(reliances("callsSuppliedInner")).toEqual([])
  })

  /** Private function → the caller that hands it what the program does not show, and that caller's own code. */
  const REFUSED: Readonly<Record<string, readonly [caller: string, code: string] | null>> = {
    // The function writes what it is handed, at once: its body is refused, and so is not in the program.
    refusedWriter: ["handsWriter", "TSL-E230"],
    // The function keeps it, and another writes it later.
    refusedKeeper: ["keep", "TSL-E313"],
    refusedAsValue: ["namesAsValue", "TSL-E217"],
    refusedElementInner: ["handsElement", "TSL-E217"],
    refusedDefault: ["callsRefusedDefault", "TSL-E217"],
    refusedPrivateField: ["callsPrivateField", "TSL-E217"],
    // Two constants hand it their own local `g`: the first is `read`, the second the result of a call.
    refusedByConstants: ["handsAnswer", "TSL-E217"],
    refusedNeverCalled: null,
    // A script: another script can call it.
    refusedScript: ["scriptValue", "TSL-E217"],
  }
  it.each(Object.entries(REFUSED))("%s is refused TSL-E309", (name, caller) => {
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    if (caller !== null) expect(outcome(caller[0])).toMatchObject({ status: "refused", codes: [caller[1]] })
  })

  it("an instance of a generic is not judged by its calls", () => {
    const instance = extraction.outcomes.find((o) => o.decl.includes("#refusedGeneric__"))
    expect(instance).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
  })
})

describe("a function the caller of an export supplies: a located reliance (D-30 (b))", () => {
  /** Declaration → the source text of each call that relies on it. */
  const SUPPLIED: Readonly<Record<string, readonly string[]>> = {
    suppliedCall: ["f(b)"],
    suppliedDate: ["f(d)"],
    suppliedFilter: ["ps.filter(f)"],
    suppliedFallback: ["ps.filter(f ?? (() => true))"],
    suppliedConst: ["ps.filter(g)"],
    suppliedLambda: ["f(p)"],
    suppliedFresh: ["make(s).filter(f)"],
    suppliedField: ["o.parts.filter(o.filter)"],
    suppliedPattern: ["parts.filter(filter)"],
    suppliedDefault: ["f(b)"],
    suppliedReassigned: ["f(b)"],
    suppliedByList: ["f(b)"],
    suppliedAsDefault: ["f(b)"],
    suppliedDeep: ["[b].map(inner.f)"],
    suppliedOnce: ["f(b)"],
  }
  it.each(Object.entries(SUPPLIED))("%s is extracted and states it at each such call", (name, calls) => {
    expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
    expect(reliances(name)).toEqual(calls)
  })

  it.each(["suppliedByAssignment", "suppliedByOnlyList"])("%s, exported by a statement of its own, is supplied", (name) => {
    expect(outcome(name)).toMatchObject({ status: "extracted", codes: [] })
    expect(inputs().filter((a) => a.id === `a:function-input.${name}.1` && a.note.includes(RELIES))).toHaveLength(1)
  })

  it("the reliance is part of the entry T-P6-91 records, and a call that hands nothing writable does not state it", () => {
    const [first, second, ...rest] = inputs().filter((a) => a.id.startsWith("a:function-input.suppliedOnce."))
    expect(rest).toEqual([])
    expect(first?.note).toContain("answers equal calls equally")
    expect(first?.note).toContain(RELIES)
    expect(first?.note).toContain("during the call or later")
    expect(second?.note).toContain("answers equal calls equally")
    expect(second?.note).not.toContain(RELIES)
  })

  it("the reliance is needed: a function that writes, or that keeps and writes later, breaks what the model says", async () => {
    const m = (await import(pathToFileURL(`${ROOT}/${FILE}`).href)) as { suppliedCall(b: { v: number }, f: (b: { v: number }) => void): number }
    expect(m.suppliedCall({ v: 1 }, () => {})).toBe(1)
    expect(m.suppliedCall({ v: 1 }, (b) => void (b.v = 2))).toBe(2)
    const kept: { v: number }[] = []
    const b = { v: 1 }
    const late = (x: { v: number }): void => {
      for (const k of kept) k.v = 3
      kept.push(x)
    }
    expect([m.suppliedCall(b, late), m.suppliedCall({ v: 1 }, late), b.v]).toEqual([1, 1, 3])
  })
})

describe("a function value from anywhere else stays refused (D-30 (c))", () => {
  it.each(["refusedElement", "refusedAnswer", "refusedReassigned", "refusedThen", "refusedElse", "refusedShadow", "refusedLocalField", "refusedReassignedRecord"])("%s is refused TSL-E309", (name) => {
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
  })
})

/** Shapes no extracted program holds: a function that writes its parameters is refused where it is used as a value. */
it("`undefined` in the place of a function is called by nobody (T-P6-740)", () => {
  expect(outcome("noComparator")).toMatchObject({ status: "extracted" })
})

describe("hand-built TSIR", () => {
  const span = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
  const num: TsirType = { k: "num" }
  const arr: TsirType = { k: "array", elem: num, readonly: false }
  const fnType: TsirType = { k: "fn", params: [arr], result: num, throws: null }
  const v = (ref: string, type: TsirType = fnType): TsirExpr => ({ k: "var", ref: ref as never, type, span: span(10) })
  const call = (at: number, callee: string, ...args: TsirExpr[]): TsirExpr => ({ k: "call", callee: callee as never, args, type: num, span: span(at) })
  const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value })
  const zero: TsirExpr = { k: "lit", value: 0, type: num, span: span(1) }
  const nil: TsirExpr = { k: "lit", value: null, type: { k: "null" }, span: span(2) }
  const F = "v:input.ts#"
  const takes = (name: string, exported: boolean, body: TsirExpr) => ({ name, exported, params: [{ name: "b", type: arr }, { name: "f", type: fnType }], body: [ret(body)] })
  const program = (...fns: Parameters<typeof syntheticProgram>[0]): TsirProgram =>
    syntheticProgram([
      { name: "touch", exported: false, params: [{ name: "p", type: arr }], mutated: ["p"], body: [ret(zero)] },
      { name: "calm", exported: false, params: [{ name: "p", type: arr }], body: [ret(zero)] },
      ...fns,
    ])
  /** The verdict on `apply`'s call `f(b)`. */
  const verdict = (p: TsirProgram, callers?: Callers): string => {
    const { violations, reliances } = externalHandOffs(p, callers === undefined ? undefined : (fn) => (fn.exported ? "outside" : callers))
    if (violations.some((x) => x.decl === `${F}apply`)) return "refused"
    return reliances.some((x) => x.decl === `${F}apply`) ? "relied on" : "known"
  }
  const apply = (exported: boolean) => takes("apply", exported, call(30, "l:apply_f", v("l:apply_b", arr)))
  const user = (name: string, ...handed: TsirExpr[]) => takes(name, true, call(40, `${F}apply`, v(`l:${name}_b`, arr), ...handed))

  it("a call of the program that hands over a writer refuses, exported or not", () => {
    for (const exported of [true, false]) {
      expect(verdict(program(apply(exported), user("one", v(`${F}calm`))), "shown")).toBe(exported ? "relied on" : "known")
      expect(verdict(program(apply(exported), user("one", v(`${F}calm`)), user("two", v(`${F}touch`))), "shown")).toBe("refused")
    }
  })

  it("the writer is found through another exported function's parameter", () => {
    const outer = takes("outer", true, call(50, `${F}apply`, v("l:outer_b", arr), v("l:outer_f")))
    const through = (handed: string) => program(apply(false), outer, takes("top", true, call(60, `${F}outer`, v("l:top_b", arr), v(handed))))
    expect(verdict(through(`${F}calm`), "shown")).toBe("relied on")
    expect(verdict(through(`${F}touch`), "shown")).toBe("refused")
  })

  it("a name met first below an exported function is still followed where everything counts", () => {
    // `apply` is handed `outer`'s parameter (supplied, and handed `via`'s) and then `via`'s own, which nothing is known of.
    const outer = takes("outer", true, call(50, `${F}apply`, v("l:outer_b", arr), v("l:outer_f")))
    const via = takes("via", false, call(60, `${F}outer`, v("l:via_b", arr), v("l:via_f")))
    const direct = { ...takes("via", false, zero), body: [{ k: "expr", expr: call(60, `${F}outer`, v("l:via_b", arr), v("l:via_f")) } as TsirStmt, ret(call(70, `${F}apply`, v("l:via_b", arr), v("l:via_f")))] }
    const judge = (p: TsirProgram) => externalHandOffs(p, (fn) => (fn.exported ? "outside" : fn.name === "via" ? "hidden" : "shown")).violations.some((x) => x.decl === `${F}apply`)
    expect(judge(program(apply(false), outer, via))).toBe(false)
    expect(judge(program(apply(false), outer, direct))).toBe(true)
  })

  it("without the source, a private function may have callers the program does not hold", () => {
    expect(verdict(program(apply(false), user("one", v(`${F}calm`))))).toBe("refused")
    expect(verdict(program(apply(true), user("one", v(`${F}calm`))))).toBe("relied on")
  })

  it("a parameter no function reaches is not known: only a nil, an omitted argument, or itself", () => {
    expect(verdict(program(apply(false), user("one", nil), user("two")), "shown")).toBe("refused")
    expect(verdict(program(apply(false), user("one", nil), user("two", v(`${F}calm`))), "shown")).toBe("known")
    expect(verdict(program(takes("apply", false, { k: "logic", op: "or", l: call(30, "l:apply_f", v("l:apply_b", arr)), r: call(31, `${F}apply`, v("l:apply_b", arr), v("l:apply_f")), type: num, span: span(32) })), "shown")).toBe("refused")
  })

  it("a reliance with no function-input entry to state it is an internal error", () => {
    const p = program(apply(true))
    const { reliances } = externalHandOffs(p)
    expect(reliances).toEqual([{ decl: `${F}apply`, span: span(30) }])
    expect([...functionInputAssumptions(p, EFFECT_APPLICATIONS, reliances).values()].flat().map((a) => a.note.includes(RELIES))).toEqual([true])
    expect(() => functionInputAssumptions(p, EFFECT_APPLICATIONS, [{ decl: `${F}apply` as never, span: span(99) }])).toThrow(/hand-off reliance at .* has no function-input entry/)
  })
})
