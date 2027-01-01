import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { SourceSpan, TsirModule, TsirType } from "@ts-lean/tsir"
import { idModule } from "@ts-lean/tsir"
import { readTsirGoldens } from "./support/golden-source.ts"
import { buildSourceMap, leanToTs, renderSourceMap, summarize, translate, tsToLean, verifySourceMap } from "../src/index.ts"
import type { Translation } from "../src/index.ts"
import { positionOf } from "../src/sourcemap.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
// @ts-expect-error The gate is a plain ES module with no declarations.
import { tsirSpanProblems } from "../../../scripts/check-corpus-sourcemaps.mjs"

/** Source maps are built from the translator's per-declaration outcomes (D-05, T-OUT-02): the Lean line, the Lean name,
 * the TSIR span and the refusal code are read from `Translation.declarations`, never recovered from the Lean text. */

const REPO = resolve(import.meta.dirname, "../../..")
const GOLDEN = resolve(REPO, "fixtures/golden/tsir")
const CORPUS = resolve(REPO, "lean/TsLeanCorpus")

// A tiny TS source and a module over it, spans computed from the text.
const SOURCE = ["export interface Point {}", "export const limit = 3", "", "export function twice(x: number): number {", "  return x * 2", "}", "", "export function broken(): number {", "  return 1", "}", ""].join("\n")
const span = (needle: string, endNeedle: string): SourceSpan => {
  const start = SOURCE.indexOf(needle)
  const end = SOURCE.indexOf(endNeedle, start) + endNeedle.length
  return { file: "apps/mini.ts", start, end, ...positionOf(SOURCE, start) }
}
const fnSpan = span("export function twice", "}")
const brokenSpan = span("export function broken", "}")
const constSpan = span("export const limit", "3")
const typeSpan = span("export interface Point", "}")
const NUM: TsirType = { k: "num" }
const SP = { file: "apps/mini.ts", start: 0, end: 0, line: 1, column: 1 }
const lit = (value: number) => ({ k: "lit", value, type: NUM, span: SP })
const ret = (value: unknown) => ({ k: "return", value }) as never
/** `twice` is emitted; `broken` calls a library function the translator has no model of, so it is refused. */
const mini: TsirModule = {
  ...moduleOf("apps/mini.ts", {
    types: [{ k: "record", id: "t:apps/mini.ts#Point", name: "Point", fields: [], exact: true, span: typeSpan }] as never,
    functions: [
      { ...functionOf("apps/mini.ts", "twice", { params: { x: NUM }, result: NUM, body: [ret({ k: "num", op: "mul", args: [{ k: "var", ref: "l:x", type: NUM, span: SP }, lit(2)], type: NUM, span: SP })] }), span: fnSpan },
      { ...functionOf("apps/mini.ts", "broken", { result: NUM, body: [ret({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [], type: NUM, span: SP })] }), span: brokenSpan },
    ],
    constants: [{ id: "v:apps/mini.ts#limit", name: "limit", exported: true, type: NUM, value: lit(3), span: constSpan }] as never,
  }),
}
const translation: Translation = translate([mini])
const FRONT = { refused: [{ decl: "v:apps/mini.ts#nope", codes: ["TSL-E101"], span: fnSpan }] }
const ns = `TsLeanCorpus.Apps.Mini`
const leanText = translation.files[translation.modules.get("apps/mini.ts")!.file]!
const env = { prefix: translation.modules.get("apps/mini.ts")!.lean, leanFile: leanText, readSource: (f: string) => (f === "apps/mini.ts" ? SOURCE : undefined) }

describe("buildSourceMap", () => {
  const map = buildSourceMap(translation, "apps/mini.ts", FRONT)

  it("maps emitted declarations from their outcomes: Lean name, Lean line, TSIR span; sorted by Lean name", () => {
    expect(map.entries.map((e) => e.lean)).toEqual([`${ns}.Record_Point`, `${ns}.limit`, `${ns}.twice`])
    for (const entry of map.entries) {
      const outcome = translation.declarations.get(entry.tsirId)!
      expect(outcome).toMatchObject({ status: "emitted", lean: entry.lean, leanLine: entry.leanLine })
    }
    expect(leanToTs(map, `${ns}.twice`)).toBe(fnSpan)
    expect(leanToTs(map, `${ns}.limit`)).toBe(constSpan)
    expect(leanText.split("\n")[map.entries.find((e) => e.lean === `${ns}.twice`)!.leanLine - 1]).toMatch(/^def twice /)
  })

  it("every declaration takes its TSIR span, a type's included (tsir/0.10, T-P0-27)", () => {
    expect(map.entries.map((e) => [e.kind, e.spanSource])).toEqual([["type", "tsir"], ["constant", "tsir"], ["function", "tsir"]])
    expect(map.entries.find((e) => e.kind === "type")!.ts).toBe(typeSpan)
  })

  it("reports the translator's refusals from the refused outcomes (code, detail, line, span) and the front end's from the manifest rows", () => {
    expect(map.refused.map((r) => [r.reporter, r.tsirId, r.codes[0]])).toEqual([
      ["translator", "v:apps/mini.ts#broken", expect.stringMatching(/^TSL-E5/)],
      ["front", "v:apps/mini.ts#nope", "TSL-E101"],
    ])
    const outcome = translation.declarations.get("v:apps/mini.ts#broken")!
    expect(outcome.status).toBe("refused")
    const refusal = map.refused.find((r) => r.tsirId === "v:apps/mini.ts#broken")!
    expect(refusal).toMatchObject({ leanLine: outcome.leanLine, message: (outcome as { detail: string }).detail, ts: brokenSpan })
    // a refused function is not a Lean declaration, so it is not an entry
    expect(map.entries.some((e) => e.tsirId.endsWith("#broken"))).toBe(false)
    expect(leanText.split("\n")[refusal.leanLine! - 1]).toContain(refusal.codes[0])
  })

  it("a type whose TSIR has no span (an older spelling) maps with ts null, not silently absent", () => {
    const spanless: TsirModule = { ...mini, types: mini.types.map(({ span: _span, ...decl }) => decl as never) }
    const bare = buildSourceMap(translate([spanless]), "apps/mini.ts", FRONT)
    const entry = bare.entries.find((e) => e.kind === "type")
    expect(entry?.ts).toBeNull()
    expect(entry?.spanSource).toBeNull()
    expect(summarize([bare]).typesWithoutSpan).toBe(1)
  })

  it("is deterministic and canonical", () => {
    const again = renderSourceMap(buildSourceMap(translate([mini]), "apps/mini.ts", { refused: [...FRONT.refused] }))
    expect(again).toBe(renderSourceMap(map))
    expect(again.endsWith("}\n")).toBe(true)
  })

  it("a function's, a constant's and a type's TSIR span is on its outcome (emitted or refused)", () => {
    expect(translation.declarations.get("v:apps/mini.ts#twice")?.span).toBe(fnSpan)
    expect(translation.declarations.get("v:apps/mini.ts#broken")).toMatchObject({ status: "refused", span: brokenSpan })
    expect(translation.declarations.get("v:apps/mini.ts#limit")?.span).toBe(constSpan)
    expect(translation.declarations.get("t:apps/mini.ts#Point")?.span).toBe(typeSpan)
    expect(translate([{ ...mini, types: mini.types.map(({ span: _span, ...decl }) => decl as never) }]).declarations.get("t:apps/mini.ts#Point")).not.toHaveProperty("span")
    expect(map.entries.find((e) => e.tsirId === "v:apps/mini.ts#twice")).toMatchObject({ ts: fnSpan, spanSource: "tsir" })
    expect(map.refused.find((r) => r.reporter === "translator")).toMatchObject({ tsirId: "v:apps/mini.ts#broken", ts: brokenSpan })
  })

  it("an internal error, not a span-less entry, when a function outcome has no span", () => {
    const declarations = new Map(translation.declarations)
    const { span: _span, ...twice } = declarations.get("v:apps/mini.ts#twice")!
    declarations.set("v:apps/mini.ts#twice", twice as never)
    expect(() => buildSourceMap({ ...translation, declarations }, "apps/mini.ts", FRONT)).toThrow(/ts-lean internal error.*twice/)
  })

  it("an internal error, not an empty map, for a module the translation does not hold", () => {
    expect(() => buildSourceMap(translation, "apps/other.ts", FRONT)).toThrow(/ts-lean internal error.*apps\/other\.ts/)
  })

  it("reverse lookup: a TS offset finds the innermost Lean declaration", () => {
    expect(tsToLean(map, "apps/mini.ts", SOURCE.indexOf("x * 2"))?.lean).toBe(`${ns}.twice`)
    expect(tsToLean(map, "apps/mini.ts", SOURCE.length - 1)).toBeUndefined()
    expect(tsToLean(map, "apps/other.ts", 0)).toBeUndefined()
  })
})

describe("no refusal comment inside an emitted declaration", () => {
  // The in-body comment attribution was deleted with the text parsing: a `-- TSL-E5` line is a refused declaration's
  // own line, nowhere else.
  const refusalLines = (t: Translation, path: string): number[] =>
    t.files[t.modules.get(path)!.file]!.split("\n").flatMap((line, i) => (/^\s*-- TSL-E5\w*:/.test(line) ? [i + 1] : []))
  const refusedLines = (t: Translation, path: string): number[] =>
    [...t.declarations.values()].filter((d) => d.module === path && d.status === "refused").map((d) => d.leanLine).sort((a, b) => a - b)

  it("the refusal comments of a module are exactly the lines of its refused outcomes", () => {
    expect(refusalLines(translation, "apps/mini.ts")).toEqual(refusedLines(translation, "apps/mini.ts"))
    expect(refusedLines(translation, "apps/mini.ts")).toHaveLength(1)
  })

  it("the corpus has none: every emitted declaration's lines are free of them", () => {
    const corpus = translate(readTsirGoldens(GOLDEN).modules.filter((m) => m.path.startsWith("apps/")))
    for (const path of corpus.modules.keys()) {
      expect(refusalLines(corpus, path), path).toEqual([])
      expect(refusedLines(corpus, path), path).toEqual([])
    }
  })
})

describe("verifySourceMap", () => {
  const good = buildSourceMap(translation, "apps/mini.ts", FRONT)
  it("accepts a faithful map", () => expect(verifySourceMap(good, env)).toEqual([]))

  it("rejects an entry whose line does not hold its name, and a refusal whose line does not hold its code", () => {
    const twice = good.entries.find((e) => e.lean.endsWith(".twice"))!
    const moved = { ...good, entries: good.entries.map((x) => (x === twice ? { ...x, leanLine: 2 } : x)) }
    expect(verifySourceMap(moved, env).join("\n")).toMatch(/Lean line 2 does not declare/)
    const broken = good.refused.find((r) => r.reporter === "translator")!
    const elsewhere = { ...good, refused: good.refused.map((x) => (x === broken ? { ...x, leanLine: twice.leanLine } : x)) }
    expect(verifySourceMap(elsewhere, env).join("\n")).toMatch(new RegExp(`Lean line ${twice.leanLine} does not hold ${broken.codes[0]}`))
    expect(verifySourceMap({ ...good, refused: good.refused.map((x) => (x === broken ? { ...x, codes: ["TSL-E599"] } : x)) }, env).join("\n")).toMatch(/does not hold TSL-E599/)
  })

  it("rejects a moved span, a wrong line/column and a missing source", () => {
    const shift = (e: (typeof good.entries)[number], patch: object) => ({ ...good, entries: good.entries.map((x) => (x === e ? { ...x, ...patch } : x)) })
    const twice = good.entries.find((e) => e.lean.endsWith(".twice"))!
    expect(verifySourceMap(shift(twice, { ts: { ...fnSpan, start: fnSpan.start + 1 } }), env).join("\n")).toMatch(/span says .* but offset/)
    expect(verifySourceMap(shift(twice, { ts: { ...fnSpan, end: SOURCE.length + 5 } }), env).join("\n")).toMatch(/outside apps\/mini.ts/)
    expect(verifySourceMap(shift(twice, { ts: constSpan }), env).join("\n")).toMatch(/does not mention `twice`/)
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

// The whole-corpus round trip. The maps are built from the outcomes of the translated goldens and compared with the
// committed ones; the second half of the account is an oracle that does not use the builder: the TSIR goldens and the
// manifest.
describe("corpus source maps (52 modules)", () => {
  const golden = readTsirGoldens(GOLDEN)
  const modules = golden.modules.filter((m) => m.path.startsWith("apps/"))
  const corpus = translate(modules, { root: "TsLeanCorpus" })
  const ofModule = (path: string) => (row: { decl: string }) => idModule(row.decl) === path
  const built = (path: string) => buildSourceMap(corpus, path, { refused: golden.manifest.refused.filter(ofModule(path)) })
  const committedOf = (path: string) => {
    const identity = corpus.modules.get(path)!
    return { identity, leanText: readFileSync(join(REPO, "lean", identity.file), "utf8"), committed: readFileSync(join(REPO, "lean", identity.file.replace(/\.lean$/, ".sourcemap.json")), "utf8") }
  }

  it("covers all 53 modules", () => expect(modules).toHaveLength(53))

  it("every module's map verifies against the committed Lean text and the TS source", () => {
    const readSource = (f: string) => readFileSync(resolve(REPO, "fixtures", f), "utf8")
    const problems: string[] = []
    for (const m of modules) {
      const { identity, leanText, committed } = committedOf(m.path)
      problems.push(...verifySourceMap(JSON.parse(committed), { prefix: identity.lean, leanFile: leanText, readSource }).map((p) => `${m.path}: ${p}`))
      problems.push(...verifySourceMap(built(m.path), { prefix: identity.lean, leanFile: leanText, readSource }).map((p) => `${m.path}: ${p}`))
    }
    expect(problems).toEqual([])
  })

  it("every TSIR declaration is mapped or reported refused; every manifest refusal is reported", () => {
    const missing: string[] = []
    for (const m of modules) {
      const map = built(m.path)
      const known = new Set([...map.entries.map((e) => e.tsirId), ...map.refused.map((r) => r.tsirId)])
      for (const d of [...m.functions, ...m.constants, ...m.types]) if (!known.has(d.id)) missing.push(d.id)
      for (const r of golden.manifest.refused.filter(ofModule(m.path))) {
        if (!map.refused.some((x) => x.reporter === "front" && x.tsirId === r.decl && x.ts !== null)) missing.push(`refusal ${r.decl}`)
      }
      for (const e of [...m.functions, ...m.constants, ...m.types]) {
        expect(e.span, e.id).toBeDefined()
        expect(map.entries.find((x) => x.tsirId === e.id)?.ts, e.id).toEqual(e.span)
      }
    }
    expect(missing).toEqual([])
  })

  it("the outcome-built maps are the committed maps, byte for byte", () => {
    for (const m of modules) expect(renderSourceMap(built(m.path)), m.path).toBe(committedOf(m.path).committed)
  })

  // T-P5-02 (Effect adapter): +4 functions (the tagged data classes'
  // errorCode, isAllow, missingAttribute, stampSubjectId), +31 types (data-class
  // records and unions, service operation records, services records), 21 fewer
  // front refusals (data classes, ports and Effect-typed records now map).
  // T-P0-32 (H-11 option A): permission-provenance#visit compares `seen` by
  // `name`, so visit (was TSL-E303) and permissionProvenance (was TSL-E217)
  // extract: +2 functions, 2 fewer front refusals.
  // T-P0-31 (named instantiation of recursive generic interfaces): +1 type,
  // the synthesized `Role__str` of apps/iterative-role-names.ts.
  // T-P0-27 (tsir/0.10 type declaration spans): every type is spanned, the 86
  // synthesized ones at their first site in source order.
  // T-P0-74 (a template literal type maps to `str`): +1 function, the instance
  // `permissionKey__str_str` of apps/permission-support.ts (was TSL-E110), so 1
  // fewer front refusal.
  // T-P0-75 (an explicit-stack walk with an identity-keyed visited set):
  // +3 functions, roleNames, flattenPermissions and flattenAll of
  // apps/iterative-role-names.ts (were TSL-E304, TSL-E304, TSL-E217), so 3
  // fewer front refusals.
  // T-P6-74 (`unknown`-valued records through Object.entries/fromEntries, map/filter and tuple literals): +2 functions,
  // projectRec and project of apps/field-path-project.ts (were TSL-E116, TSL-E101), so 2 fewer front refusals.
  // T-P6-766 (`params?: T | null` maps): +1 type, `Record_tagFieldsNameParams-e5d856c31d4d` of apps/policy-relationship-signature.ts.
  it("totals: 249 functions (58 of them fixtures/apps/unknown-questions.ts, T-P6-434; 2 of them projectRec and project of apps/field-path-project.ts, T-P6-74; 2 of them the port operation callers SignatureHistory.signaturesFor and signatureCount of apps/signature-history.ts, judged by the port's ASSUMED contract since T-P6-72; 12 of them the Effect rows of fixtures/apps/workflow-effect-rows.ts, T-BLT-22; 8 of them the Effect computations T-P5-03b emits: authorize, Directory.findUser, lookupName, resolveAttribute, transfer, checkout, processPayment and activate; 23 of them the passthrough of an `unknown` value, T-P0-46: hasCustom, twelve of matcher-union.ts, seven of schema-union-widening.ts, describeObligation, stamp and resourceIdentity; 2 of them fixtures/apps/spec-claims.ts, T-CLAIM-10; 2 the groupByHead copies, owned local builders since T-P2-31; 6 the async fixtures/apps/volume-quote.ts, T-P5-05; 13 the JSON fixtures/apps/json-keys.ts, T-P5-06 and T-P5-10; 11 the inspected `unknown` values of T-P0-45; 1 the instance permissionKey__str_str, T-P0-74; 7 the `JSON.parse` fixtures/apps/json-parse.ts, T-P5-09; 1 the explicit stack of holder records exceedsJsonDepth, T-P0-79; 3 the explicit-stack role walks roleNames, flattenPermissions and flattenAll of apps/iterative-role-names.ts, T-P0-75; 2 the branded-string functions describeRole of schema-alias-widening.ts and describeSignature of schema-struct-widening.ts, T-P6-71), 8 constants (1 the sample texts of json-parse.ts, 1 the names of unknown-questions.ts), 203 types (2 of unknown-questions.ts: the `typeof` tags and the empty record of an object narrowing; all spanned, T-P0-27; 1 the record `Signature` of schema-struct-widening.ts, whose branded-string fields map to str since T-P6-71; 6 the `_tag` union `LookupError` of workflow-effect-rows.ts, its two variant records, the two declared records and its tag enum, T-BLT-22; 24 since T-P0-46 mapped a record field typed `unknown`: the records holding the carrier and the records and unions of the modules it admits; 3 the anonymous records of json-keys.ts, T-P5-10; 1 the instantiation Role__str of apps/iterative-role-names.ts, T-P0-31; `Permission__str_str` of apps/permission-support.ts, T-P6-13, was its structural record before; 9 the `typeof`-tag enums and `Record<string, unknown>` records of the T-P0-45 modules; 4 of json-parse.ts: `Settings`, the `{ score }` cast target, the `typeof`-tag enum and the empty record of an object narrowing; 2 holder records of T-P0-79: exceedsJsonDepth's frame and the `{ _tag, value }` literal of schema-union-widening.ts#literal, which stays refused), 7 front refusals (8 before T-P6-288: the constant `RoleName` of apps/schema-alias-widening.ts, which holds a schema, is type-only (was TSL-E107); 10 after T-P6-74, and 12 before it extracted projectRec (TSL-E116) and project (TSL-E101); 14 before T-P6-72 extracted signaturesFor (TSL-E309) and signatureCount (TSL-E217); 19 before T-P6-71 mapped a nominal brand on a string to its base string: the aliases `RoleName` and `SubjectId` are type-only, `Signature`, `describeRole` and `describeSignature` extract; 27 before T-P5-03b lifted the TSL-E400 gate; 54 before T-P0-46 admitted the passthrough of an `unknown` value; 58 before T-P2-25 mapped `Readonly<Record<string, unknown>>`: record-unknown-widening.ts#Resource is type-only; 57 before T-P6-13: the generic `Permission`, `PermissionKey` and `Role` are type-only, their uses map by named instantiation), no translator refusals", () => {
    expect(summarize(modules.map((m) => built(m.path)))).toEqual({ functions: 249, constants: 8, types: 206, typesWithSpan: 206, typesWithoutSpan: 0, refusedFront: 7, refusedTranslator: 0 })
  })
})

describe("check-step 79: every map entry carries exactly its TSIR span (scripts/check-corpus-sourcemaps.mjs, T-P0-27)", () => {
  const span = (start: number, end: number): SourceSpan => ({ file: "apps/x.ts", start, end, line: 1, column: start + 1 })
  const mod = {
    path: "apps/x.ts",
    functions: [{ id: "f:apps/x.ts#run", span: span(0, 10) }],
    constants: [],
    types: [{ id: "t:apps/x.ts#Box", span: span(20, 30) }],
  }
  // The committed map spells a span with its own key order: the comparison is by content.
  const reordered = (s: SourceSpan) => ({ column: s.column, end: s.end, file: s.file, line: s.line, start: s.start })
  const mapWith = (typeTs: unknown) => ({ entries: [{ tsirId: "f:apps/x.ts#run", ts: reordered(span(0, 10)) }, { tsirId: "t:apps/x.ts#Box", ts: typeTs }] })

  it("accepts a type entry that carries its TSIR span, in any key order", () => {
    expect(tsirSpanProblems(mod, mapWith(reordered(span(20, 30))))).toEqual([])
  })

  it("rejects a type entry without a span, and one whose span differs from its TSIR span", () => {
    expect(tsirSpanProblems(mod, mapWith(null))).toEqual(["apps/x.ts: t:apps/x.ts#Box has no span"])
    expect(tsirSpanProblems(mod, mapWith(reordered(span(21, 30))))).toEqual(["apps/x.ts: t:apps/x.ts#Box span differs from its TSIR span"])
  })

  it("leaves a declaration without an entry to the oracle", () => {
    expect(tsirSpanProblems(mod, { entries: [] })).toEqual([])
  })
})
