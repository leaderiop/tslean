import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-BLT-08 (fulfils T-P2-59): `new Map(m)`, `new Map(entries)` and `new Set(s)` are translated (`Map.new:copy`,
 * `Map.new:entries`, `Set.new:copy`: `JsMap.copy`, `JsMap.ofEntries(M)`, `JsSet.copy`) and agree with Node. The expected
 * values are what Node computes for the same inputs, by running the fixture itself. */

const REL = "packages/translate/test/fixtures/collection-constructors/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { decl: string; status: string }[] }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/collection-constructors/tsconfig.json")
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

/** Every node of `value` whose `k` is `libCall`, with its form. */
function libCalls(value: unknown): { model: string; form: string | null }[] {
  const found: { model: string; form: string | null }[] = []
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object") return
    if (Array.isArray(v)) return v.forEach(walk)
    const record = v as Record<string, unknown>
    if (record["k"] === "libCall") found.push({ model: record["model"] as string, form: record["form"] as string | null })
    for (const key of Object.keys(record)) walk(record[key])
  }
  walk(value)
  return found
}

describe("the constructor forms are translated (T-BLT-08, T-P2-59)", () => {
  it("every function of the fixture is extracted, and each constructor records its form", async () => {
    const { mod, outcomes } = await fixture()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    const formsOf = (name: string) => libCalls(mod.functions.find((f) => f.name === name)?.body).map((c) => `${c.model} ${c.form}`)
    expect(formsOf("copySize")).toEqual(["lib:es/Map#constructor Map.new:copy"])
    expect(formsOf("copyNumbers")).toEqual(["lib:es/Map#constructor Map.new:copy"])
    expect(formsOf("entriesSize")).toEqual(["lib:es/Map#constructor Map.new:entries"])
    expect(formsOf("entriesNumberKeys")).toEqual(["lib:es/Map#constructor Map.new:entries"])
    expect(formsOf("entriesLiteral")).toEqual(["lib:es/Map#constructor Map.new:entries"])
    expect(formsOf("setCopySize")).toEqual(["lib:es/Set#constructor Set.new:copy"])
    expect(formsOf("setCopyStrings")).toEqual(["lib:es/Set#constructor Set.new:copy"])
    expect(formsOf("copyDuplicateSize")).toEqual(["lib:es/Map#constructor Map.new:copy"])
  })

  it("emits the copies as pure terms and the entries by the key kind (numbers through the fallible ofEntriesM)", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toContain("return (TsLean.JsMap.copy m).size")
    expect(body).toContain("return (TsLean.JsSet.copy s).size")
    expect(body).toContain("TsLean.JsMap.ofEntries (_root_.List.map (_root_.Prod.map TsLean.JsKey.str _root_.id) xs)")
    expect(body).toMatch(/← TsLean\.JsMap\.ofEntriesM \(_root_\.List\.map \(_root_\.Prod\.map TsLean\.JsKey\.num _root_\.id\) xs\)/)
  })

  it("the calls that read a constructed map receive the copy: `Map#get` as a library row (T-P2-138), `Map#set` as an external whose recorded receiver is the map type (post-conversion)", async () => {
    const { mod } = await fixture()
    expect(moduleText(mod).join("\n")).toContain("TsLean.JsMap.get (TsLean.JsMap.copy m) (TsLean.JsKey.str k)")
    const signatures = collectExternalSignatures([mod]).map((s) => s.decl.replace(/_[0-9a-f]{8}/, ""))
    // `Map#set` over a record-valued map: the receiver (p0) is `JsMap V`, never the argument's type.
    expect(signatures.some((d) => d.includes("ext_es_Map_prototype_get"))).toBe(false)
    expect(signatures.some((d) => d.includes("ext_es_Map_prototype_set") && d.includes("(p0 : (TsLean.JsMap α0))"))).toBe(true)
    // No `ext_es_*` exists for a constructor: `Map`/`Set` constructors lower to the catalogue forms or refuse (TSL-E205).
    expect(signatures.filter((d) => /ext_es_(Map|Set)(Constructor)?_(constructor|new)/.test(d))).toEqual([])
  })

  it("type-checks with the real compiler and evaluates to the Node results (duplicate keys, -0 and NaN keys included)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const rule = (name: string, level: number) => ({ name, level })
    const r1 = rule("x", 1)
    const r2 = rule("y", 2)
    const num = (v: number | undefined): string => (v === undefined ? "none" : Number.isNaN(v) ? "(some .nan)" : `(some (n ${Object.is(v, -0) ? 0 : v}))`)
    const leanNum = (v: number): string => (Number.isNaN(v) ? ".nan" : `(n ${Object.is(v, -0) ? 0 : v})`)
    const pairsS = (ps: readonly (readonly [string, number])[]): string => `[${ps.map(([k, v]) => `(s "${k}", n ${v})`).join(", ")}]`
    const ruleMap = (ps: readonly (readonly [string, { name: string; level: number }])[]): string => `(JsMap.ofEntries [${ps.map(([k, r]) => `(sk "${k}", rule "${r.name}" ${r.level})`).join(", ")}])`
    const numMap = (ps: readonly (readonly [string, number])[]): string => `(JsMap.ofEntries [${ps.map(([k, v]) => `(sk "${k}", n ${v})`).join(", ")}])`
    const setNums = (xs: readonly number[]): string => `(JsSet.ofValues [${xs.map((x) => `JsKey.num ${leanNum(x)}`).join(", ")}])`
    const setStrs = (xs: readonly string[]): string => `(JsSet.ofValues [${xs.map((x) => `sk "${x}"`).join(", ")}])`
    const guards: string[] = []
    const expectOk = (call: string, expected: string): number => guards.push(`#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`)

    // T-P2-59's probe: `new Map<string, Rule>(m).size`.
    for (const entries of [[], [["a", r1]], [["a", r1], ["b", r2], ["c", r1]]] as [string, typeof r1][][]) {
      expectOk(`copySize (ε := Empty) ${ruleMap(entries)}`, `(n ${js.copySize!(new Map(entries))})`)
    }
    // A duplicate key: the last write wins, the key keeps its first position, so two entries and "a" holds r2.
    expectOk(`copyDuplicateSize (ε := Empty) (rule "x" 1) (rule "y" 2)`, `(n ${js.copyDuplicateSize!(r1, r2)})`)
    expectOk(`copyDuplicateLevel (ε := Empty) (rule "x" 1) (rule "y" 2)`, num(js.copyDuplicateLevel!(r1, r2) as number))
    expect(js.copyDuplicateLevel!(r1, r2)).toBe(2)
    // new Map(m) over a number map.
    for (const ps of [[], [["a", 1]], [["a", 1], ["b", 2]]] as [string, number][][]) {
      expectOk(`copyNumbers (ε := Empty) ${numMap(ps)}`, `(n ${js.copyNumbers!(new Map(ps))})`)
      for (const k of ["a", "b", "zz"]) expectOk(`copyGet (ε := Empty) ${numMap(ps)} (s "${k}")`, num(js.copyGet!(new Map(ps), k) as number | undefined))
    }
    // new Map(entries): duplicate keys overwrite and keep their first position.
    for (const ps of [[], [["a", 1], ["b", 2], ["a", 3]], [["k", 1], ["k", 2], ["k", 3]]] as [string, number][][]) {
      expectOk(`entriesSize (ε := Empty) ${pairsS(ps)}`, `(n ${js.entriesSize!(ps)})`)
      for (const k of ["a", "k", "b", "zz"]) expectOk(`entriesGet (ε := Empty) ${pairsS(ps)} (s "${k}")`, num(js.entriesGet!(ps, k) as number | undefined))
    }
    expectOk(`entriesLiteral (ε := Empty)`, `(n ${js.entriesLiteral!()})`)
    // Number keys: NaN is found (SameValueZero), -0 folds into 0 (ADR-EL-008).
    const numKeyed = (ps: readonly (readonly [number, string])[]): string => `[${ps.map(([k, v]) => `(${leanNum(k)}, s "${v}")`).join(", ")}]`
    for (const ps of [[], [[1, "a"], [Number.NaN, "b"], [0, "c"], [-0, "d"], [Number.NaN, "e"]], [[3, "a"], [3, "b"]]] as [number, string][][]) {
      expectOk(`entriesNumberKeys (ε := Empty) ${numKeyed(ps)}`, `(n ${js.entriesNumberKeys!(ps)})`)
    }
    // One fractional key is exact; two erased `frac` keys cannot be told apart (T-P1-21): Node says 2, the model fails
    // nonIntegral, the documented fault (the same convention as the grids).
    expectOk(`entriesNumberKeys (ε := Empty) [(.frac, s "a")]`, `(n ${js.entriesNumberKeys!([[1.5, "a"]])})`)
    expect(js.entriesNumberKeys!([[1.5, "a"], [2.5, "b"]])).toBe(2)
    guards.push(`#guard (entriesNumberKeys (ε := Empty) [(.frac, s "a"), (.frac, s "b")]).run = some (.error (.model .nonIntegral))`)
    // new Set(s): order and SameValueZero are the source's.
    for (const xs of [[], [1, 2, 2, 3], [Number.NaN, 1, Number.NaN, 0, -0]] as number[][]) {
      expectOk(`setCopySize (ε := Empty) ${setNums(xs)}`, `(n ${js.setCopySize!(new Set(xs))})`)
    }
    for (const xs of [[], ["a", "b", "a"]] as string[][]) {
      expectOk(`setCopyStrings (ε := Empty) ${setStrs(xs)}`, `(n ${js.setCopyStrings!(new Set(xs))})`)
      for (const k of ["a", "c"]) expectOk(`setCopyHas (ε := Empty) ${setStrs(xs)} (s "${k}")`, `${js.setCopyHas!(new Set(xs), k)}`)
    }

    // The external the fixture reads through, implemented by the probe on the `JsMap` model (its real behaviour:
    // `set` is `JsMap.set`).
    const externals = collectExternalSignatures([mod]).map((sig) => {
      const body = sig.name.startsWith("ext_es_Map_prototype_set_") ? "pure (p0.set (.str p1) p2)" : undefined
      if (body === undefined) throw new Error(`unexpected external ${sig.name}`)
      return `${sig.decl.replace(/^opaque /, "def ")} := ${body}`
    })
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const text = [
      header,
      `namespace TsLeanCorpus.External`,
      ...externals,
      `end TsLeanCorpus.External`,
      moduleText(mod).join("\n"),
      `open ${namespacePrefix(REL)}`,
      `def s (x : String) : JsString := JsString.ofUtf16 x`,
      `def n (k : Int) : JsNum := JsNum.int k`,
      `def sk (x : String) : JsKey := JsKey.str (s x)`,
      `def rule (nm : String) (l : Int) : Record_Rule := { name := s nm, level := n l }`,
      ...guards,
    ].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBeGreaterThan(40)
  })

  it("control: a guard that contradicts Node fails (duplicate keys are not kept apart, the last write wins)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const header = HEADER([mod])
    const own = collectExternalSignatures([mod]).filter((sig) => !header.includes(` ${sig.name} `)).map((sig) => sig.decl)
    const wrong = `def s (x : String) : JsString := JsString.ofUtf16 x\n#guard (entriesSize (ε := Empty) [(s "a", JsNum.int 1), (s "a", JsNum.int 2)]).run = some (.ok (JsNum.int 2))\n`
    const result = await lean(`${header}\nnamespace TsLeanCorpus.External\n${own.join("\n")}\nend TsLeanCorpus.External\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })

  it("the Lean module is the translator's whole output for the fixture (no projectRefusals)", async () => {
    const { mod } = await fixture()
    expect(translate([mod]).projectRefusals).toEqual([])
  })
})
