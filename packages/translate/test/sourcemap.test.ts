import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { SCHEMA_VERSION, decodeTsirProgram } from "@ts-lean/tsir"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"
import {
  buildSourceMap,
  leanToTs,
  positionOf,
  renderSourceMap,
  summarize,
  tsToLean,
  verifySourceMap,
} from "../src/sourcemap.ts"
import { DEFAULT_LEAN_ROOT, leanNames, moduleNamespace } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"

const NAMES = leanNames(indexProgram([]), DEFAULT_LEAN_ROOT)

const REPO = resolve(import.meta.dirname, "../../..")
const GOLDEN = resolve(REPO, "fixtures/golden/tsir")
const CORPUS = resolve(REPO, "lean/TsLeanCorpus")

// A tiny TS source and a module over it, spans computed from the text.
const SOURCE = ["export interface Point {}", "export const limit = 3", "", "export function twice(x: number): number {", "  return x * 2", "}", ""].join("\n")
const span = (needle: string, endNeedle: string): SourceSpan => {
  const start = SOURCE.indexOf(needle)
  const end = SOURCE.indexOf(endNeedle, start) + endNeedle.length
  return { file: "apps/mini.ts", start, end, ...positionOf(SOURCE, start) }
}
const fnSpan = span("export function twice", "}")
const constSpan = span("export const limit", "3")
const mini = {
  path: "apps/mini.ts",
  types: [{ k: "record", id: "t:apps/mini.ts#Point", name: "Point", fields: [], exact: true }],
  functions: [
    { id: "v:apps/mini.ts#twice", name: "twice", span: fnSpan, params: [], result: { k: "num" }, throws: null, body: [] },
    { id: "v:apps/mini.ts#gone", name: "gone", span: fnSpan, params: [], result: { k: "num" }, throws: null, body: [] },
  ],
  constants: [
    { id: "v:apps/mini.ts#limit", name: "limit", span: constSpan, type: { k: "num" }, value: { k: "lit", value: 3, type: { k: "num" } } },
    { id: "v:apps/mini.ts#bad", name: "bad", span: constSpan, type: { k: "num" }, value: { k: "lit", value: 3, type: { k: "num" } } },
  ],
  externals: [],
  assumptions: [],
} as unknown as TsirModule
const ns = `TsLeanCorpus.${moduleNamespace("apps/mini.ts")}`
const LEAN = [
  `namespace ${ns}`,
  "structure Record_Point where",
  "  unit : Unit := ()",
  "def limit : TsLean.JsNum := 3",
  "-- TSL-E502: constant bad: has a fallible initialiser (not a pure term)",
  "-- TSL-E507: function gone: uses bad, which the translator refused (TSL-E502)",
  "def twice {ε : Type} (x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=",
  "  do",
  "    -- TSL-E500: a refusal line inside a body (a foreign emitter's)",
  "    pure x",
  `end ${ns}`,
].join("\n")
const typeSpan = span("export interface Point", "}")
const input = {
  module: mini,
  root: DEFAULT_LEAN_ROOT,
  leanText: LEAN,
  typeSpans: [{ decl: "t:apps/mini.ts#Point", span: typeSpan }],
  frontRefused: [{ decl: "v:apps/mini.ts#nope", codes: ["TSL-E101"], span: fnSpan }],
}
const env = { names: NAMES, leanText: LEAN, readSource: (f: string) => (f === "apps/mini.ts" ? SOURCE : undefined) }

describe("buildSourceMap", () => {
  const map = buildSourceMap(input)

  it("maps functions and constants by their TSIR span, sorted by Lean name", () => {
    expect(map.entries.map((e) => e.lean)).toEqual([`${ns}.Record_Point`, `${ns}.limit`, `${ns}.twice`])
    expect(leanToTs(map, `${ns}.twice`)).toBe(fnSpan)
    expect(map.entries.find((e) => e.lean === `${ns}.twice`)?.leanLine).toBe(7)
  })

  it("reports refusals: the front end's, and the translator's (constant, function and in-body)", () => {
    expect(map.refused.map((r) => [r.reporter, r.tsirId, r.codes[0]])).toEqual([
      ["translator", "v:apps/mini.ts#bad", "TSL-E502"],
      ["translator", "v:apps/mini.ts#gone", "TSL-E507"],
      ["front", "v:apps/mini.ts#nope", "TSL-E101"],
      ["translator", "v:apps/mini.ts#twice", "TSL-E500"],
    ])
    // a refused constant or function is NOT a Lean declaration, so it is not an entry
    expect(map.entries.some((e) => e.tsirId.endsWith("#bad") || e.tsirId.endsWith("#gone"))).toBe(false)
    expect(map.refused.find((r) => r.tsirId === "v:apps/mini.ts#gone")).toMatchObject({ leanLine: 6, ts: fnSpan })
    expect(map.refused.find((r) => r.leanLine === 9)?.ts).toBe(fnSpan)
  })

  it("a type without a statement span maps with ts null, not silently absent", () => {
    const bare = buildSourceMap({ ...input, typeSpans: [] })
    const entry = bare.entries.find((e) => e.kind === "type")
    expect(entry?.ts).toBeNull()
    expect(entry?.spanSource).toBeNull()
    expect(summarize([bare]).typesWithoutSpan).toBe(1)
  })

  it("is deterministic and canonical", () => {
    const again = renderSourceMap(buildSourceMap({ ...input, module: { ...mini, functions: [...mini.functions].reverse() } }))
    expect(again).toBe(renderSourceMap(map))
    expect(again.endsWith("}\n")).toBe(true)
  })

  it("an internal error, not a silent omission, when a declaration is not in the Lean text", () => {
    expect(() => buildSourceMap({ ...input, leanText: LEAN.replace("def twice", "def thrice") })).toThrow(/ts-lean internal error.*twice/)
  })

  it("reverse lookup: a TS offset finds the innermost Lean declaration", () => {
    expect(tsToLean(map, "apps/mini.ts", SOURCE.indexOf("x * 2"))?.lean).toBe(`${ns}.twice`)
    expect(tsToLean(map, "apps/mini.ts", SOURCE.length - 1)).toBeUndefined()
    expect(tsToLean(map, "apps/other.ts", 0)).toBeUndefined()
  })
})

describe("verifySourceMap", () => {
  const good = buildSourceMap(input)
  it("accepts a faithful map", () => expect(verifySourceMap(good, env)).toEqual([]))

  it("rejects a moved span, a wrong line/column, a wrong Lean line and a missing source", () => {
    const shift = (e: (typeof good.entries)[number], patch: object) => ({ ...good, entries: good.entries.map((x) => (x === e ? { ...x, ...patch } : x)) })
    const twice = good.entries.find((e) => e.lean.endsWith(".twice"))!
    expect(verifySourceMap(shift(twice, { ts: { ...fnSpan, start: fnSpan.start + 1 } }), env).join("\n")).toMatch(/span says .* but offset/)
    expect(verifySourceMap(shift(twice, { ts: { ...fnSpan, end: SOURCE.length + 5 } }), env).join("\n")).toMatch(/outside apps\/mini.ts/)
    expect(verifySourceMap(shift(twice, { ts: constSpan }), env).join("\n")).toMatch(/does not mention `twice`/)
    expect(verifySourceMap(shift(twice, { leanLine: 2 }), env).join("\n")).toMatch(/Lean line 2 does not declare/)
    expect(verifySourceMap(good, { ...env, readSource: () => undefined }).join("\n")).toMatch(/source apps\/mini.ts not found/)
  })

  it("rejects a function or constant without a span, and a front refusal without one", () => {
    const stripped = { ...good, entries: good.entries.map((e) => (e.kind === "function" ? { ...e, ts: null } : e)) }
    expect(verifySourceMap(stripped, env).join("\n")).toMatch(/function has no TS span/)
    const noSpan = { ...good, refused: [{ tsirId: "v:apps/mini.ts#nope", reporter: "front" as const, codes: ["TSL-E101"], ts: null }] }
    expect(verifySourceMap(noSpan, env).join("\n")).toMatch(/no TS span/)
  })
})

describe("positionOf", () => {
  it("counts UTF-16 units and every TS line terminator once", () => {
    expect(positionOf("a\r\nb\nc", 5)).toEqual({ line: 3, column: 1 })
    expect(positionOf("😀x", 2)).toEqual({ line: 1, column: 3 })
    expect(positionOf("a b", 2)).toEqual({ line: 2, column: 1 })
  })
})

// The whole-corpus round trip. The committed maps are checked against an
// oracle that does not use the builder: the TSIR goldens and the manifest.
describe("corpus source maps (47 modules)", () => {
  const manifest = JSON.parse(readFileSync(resolve(GOLDEN, "manifest.json"), "utf8"))
  const pascal = (s: string) => s.split(/[-_.]/).map((w) => (w === "" ? "" : w[0]!.toUpperCase() + w.slice(1))).join("")
  const modules = readdirSync(GOLDEN)
    .filter((f) => f.endsWith(".tsir.json"))
    .map((f) => JSON.parse(readFileSync(resolve(GOLDEN, f), "utf8")))
    .filter((m) => m.path.startsWith("apps/"))
  const load = (m: { path: string }) => {
    const base = resolve(CORPUS, m.path.replace(/\.ts$/, "").split("/").map(pascal).join("/"))
    return { leanText: readFileSync(`${base}.lean`, "utf8"), committed: readFileSync(`${base}.sourcemap.json`, "utf8") }
  }
  const ofModule = (path: string) => (row: { decl: string }) => row.decl.slice(row.decl.indexOf(":") + 1, row.decl.indexOf("#")) === path

  it("covers all 47 modules", () => expect(modules).toHaveLength(47))

  it("every module's map verifies against the Lean text and the TS source", () => {
    const readSource = (f: string) => readFileSync(resolve(REPO, "fixtures", f), "utf8")
    const problems: string[] = []
    for (const m of modules) {
      const { leanText, committed } = load(m)
      problems.push(...verifySourceMap(JSON.parse(committed), { names: NAMES, leanText, readSource }).map((p) => `${m.path}: ${p}`))
    }
    expect(problems).toEqual([])
  })

  it("every TSIR declaration is mapped or reported refused; every manifest refusal is reported", () => {
    const missing: string[] = []
    for (const m of modules) {
      const map = JSON.parse(load(m).committed) as ReturnType<typeof buildSourceMap>
      const known = new Set([...map.entries.map((e) => e.tsirId), ...map.refused.map((r) => r.tsirId)])
      for (const d of [...m.functions, ...m.constants, ...m.types]) if (!known.has(d.id)) missing.push(d.id)
      for (const r of manifest.refused.filter(ofModule(m.path))) {
        if (!map.refused.some((x) => x.reporter === "front" && x.tsirId === r.decl && x.ts !== null)) missing.push(`refusal ${r.decl}`)
      }
      for (const e of [...m.functions, ...m.constants]) {
        expect(map.entries.find((x) => x.tsirId === e.id)?.ts).toEqual(e.span)
      }
    }
    expect(missing).toEqual([])
  })

  it("the committed maps are what the builder produces from the committed Lean (byte-identical)", () => {
    for (const m of modules) {
      const { leanText, committed } = load(m)
      const program = decodeTsirProgram({
        schemaVersion: SCHEMA_VERSION,
        project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
        dependencies: {},
        modules: [m],
        diagnostics: [],
        contentHash: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      })
      const rebuilt = renderSourceMap(
        buildSourceMap({ module: program.modules[0]!, root: DEFAULT_LEAN_ROOT, leanText, frontRefused: manifest.refused.filter(ofModule(m.path)), typeSpans: manifest.typeSpans.filter(ofModule(m.path)) }),
      )
      expect(rebuilt).toBe(committed)
    }
  })

  // T-P5-02 (Effect adapter): +4 functions (the tagged data classes'
  // errorCode, isAllow, missingAttribute, stampSubjectId), +31 types (data-class
  // records and unions, service operation records, services records), 21 fewer
  // front refusals (data classes, ports and Effect-typed records now map).
  // T-P0-32 (H-11 option A): permission-provenance#visit compares `seen` by
  // `name`, so visit (was TSL-E303) and permissionProvenance (was TSL-E217)
  // extract: +2 functions, 2 fewer front refusals.
  it("totals: 96 functions, 6 constants, 146 types (68 spanned), 75 front refusals, no translator refusals", () => {
    const maps = modules.map((m) => JSON.parse(load(m).committed))
    expect(summarize(maps)).toEqual({ functions: 96, constants: 6, types: 146, typesWithSpan: 68, typesWithoutSpan: 78, refusedFront: 75, refusedTranslator: 0 })
  })
})
