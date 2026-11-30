import { describe, expect, it } from "vitest"
import { censusCheck, constructOf, generalityCensus, isConsequence, programNames, projectNamesIn, renderGeneralityReport, topConstructGaps } from "../scripts/lib/census-generality.mjs"

/** T-P6-02: the pure half of `tsl-census.mjs --corpus generality` (grouping by
 * code then construct, the idiom/consequence classes, the ranking, determinism). */

const span = (file: string, start: number, end: number) => ({ file, start, end })
const refused = (decl: string, file: string, start: number, end: number, codes: string[]) => ({ decl, status: "refused", codes, span: span(file, start, end) })
const extracted = (decl: string, file: string, start: number) => ({ decl, status: "extracted", codes: [], span: span(file, start, start + 10) })
const diag = (code: string, message: string, file: string, start: number, category = "error") => ({ code, category, message, span: { file, start } })

function lib(name: string, rows: { outcomes: object[]; diagnostics: object[]; translation?: object[] | null }) {
  return { name, project: `fixtures/generality/${name}/tsconfig.ts-lean.json`, problem: null, outcomes: rows.outcomes, diagnostics: rows.diagnostics, translation: rows.translation ?? [] }
}

const REGEX = "Regular expressions are outside the verified subset: regular expression literal"

function corpus() {
  return [
    lib("b@2", {
      outcomes: [refused("v:src/b.ts#re", "src/b.ts", 0, 50, ["TSL-E208"]), refused("v:src/b.ts#Foo", "src/b.ts", 60, 90, ["TSL-E107"]), extracted("v:src/b.ts#ok", "src/b.ts", 100)],
      diagnostics: [diag("TSL-E208", REGEX, "src/b.ts", 10), diag("TSL-E208", REGEX, "src/b.ts", 20), diag("TSL-E107", "Class types are outside the verified subset: class Foo (classes are outside v0 records)", "src/b.ts", 60)],
      translation: [{ id: "v:src/b.ts#ok", kind: "function", status: "emitted" }],
    }),
    lib("a@1", {
      outcomes: [
        refused("v:src/a.ts#parse", "src/a.ts", 0, 40, ["TSL-E208"]),
        refused("v:src/a.ts#use", "src/a.ts", 50, 80, ["TSL-E217"]),
        refused("v:src/a.ts#Bar", "src/a.ts", 90, 120, ["TSL-E107"]),
        extracted("v:src/a.ts#f", "src/a.ts", 130),
        extracted("v:src/a.ts#g", "src/a.ts", 150),
      ],
      diagnostics: [
        diag("TSL-E208", REGEX, "src/a.ts", 5),
        diag("TSL-E217", "This declaration depends on a declaration that is not extracted: use uses v:src/a.ts#parse, and it is refused (TSL-E208)", "src/a.ts", 55),
        diag("TSL-E107", "Class types are outside the verified subset: class Bar (classes are outside v0 records)", "src/a.ts", 90),
        diag("TSL-E122", "Generic declaration is outside the verified subset: g is generic — monomorphization lands in T-P0-19", "src/a.ts", 150),
      ],
      translation: [
        { id: "v:src/a.ts#f", kind: "function", status: "emitted" },
        { id: "v:src/a.ts#g", kind: "constant", status: "refused", code: "TSL-E502", detail: "a module constant has a fallible initialiser: its initialiser calls an external library operation that has no model" },
      ],
    }),
  ]
}

describe("constructOf", () => {
  it("takes the detail after the code's title, cut at its explanation", () => {
    expect(constructOf("TSL-E208", REGEX)).toBe("regular expression literal")
    expect(constructOf("TSL-E121", "Class is outside the v0 record+methods shape: class LuxonError has heritage — v0 supports only standalone record classes")).toBe("class <name> has heritage")
  })
  it("replaces the program's names, never a built-in's", () => {
    expect(constructOf("TSL-E107", "Class types are outside the verified subset: class Foo (classes are outside v0 records)")).toBe(constructOf("TSL-E107", "Class types are outside the verified subset: class Bar (classes are outside v0 records)"))
    expect(constructOf("TSL-E213", "Identifier does not resolve to a local or a collected declaration: callee parseInt names an ambient declaration (a .d.ts value the host provides)")).toBe("callee parseInt names an ambient declaration")
    expect(constructOf("TSL-E231", "`var` hoists across blocks: module-level `nowFn` is mutable state — use a const")).toBe("module-level `<name>` is mutable state")
    expect(constructOf("TSL-E231", "`var` hoists across blocks: module-level `let zoneOffsetTs` is mutable state — use a const")).toBe("module-level `let <name>` is mutable state")
    expect(constructOf("TSL-E100", "A value typed `any` cannot be verified: `any`")).toBe("`any`")
    expect(constructOf("TSL-E313", "A built-in that mutates its receiver is called on a value that is not a fresh temporary: `Map#clear` mutates its receiver, the module constant `cache`; the value semantics cannot carry that update")).toBe("`Map#clear` mutates its receiver, the module constant `<name>`")
  })
  it("keeps English words that follow a keyword", () => {
    expect(constructOf("TSL-E111", "This type parameter is not instantiated: unresolved substitution or type parameter")).toBe("unresolved substitution or type parameter")
  })
  it("classes a type text by the kinds of its members", () => {
    expect(constructOf("TSL-E103", "The union is not discriminated: string | number")).toBe("union of primitive members")
    expect(constructOf("TSL-E103", "The union is not discriminated: string | string[] | RegExpMatchArray")).toBe("union of array, object, primitive members")
    expect(constructOf("TSL-E123", "A type that admits both null and undefined is outside the verified subset: undefined | null | (value: X) => Y | Z")).toBe("union of function, null, object, undefined members")
    expect(constructOf("TSL-E103", "The union is not discriminated: A & { fatal?: boolean | undefined; message: string } | B & { x: number }")).toBe("union of intersection members")
  })
  it("unwraps a field refusal to the field type's construct", () => {
    expect(constructOf("TSL-E100", "interface ParseResult is refused, field data: A value typed `any` cannot be verified: `any`")).toBe("`any`")
  })
})

/** A library whose refusal key names its own declaration `Widget`: the key stays project-specific. */
function idiomLib() {
  return lib("i@1", {
    outcomes: [refused("v:i.ts#make", "i.ts", 0, 10, ["TSL-E205"]), refused("t:i.ts#Widget", "i.ts", 20, 40, ["TSL-E107"]), refused("v:i.ts#re", "i.ts", 50, 60, ["TSL-E205"])],
    diagnostics: [
      diag("TSL-E205", "Constructor call is outside the registry: new Widget: no facade row models this call", "i.ts", 1),
      diag("TSL-E107", "Class types are outside the verified subset: class Widget (classes are outside v0 records)", "i.ts", 20),
      diag("TSL-E205", "Constructor call is outside the registry: new RegExp: no facade row models this call", "i.ts", 51),
    ],
  })
}

describe("the idiom class (ADR-EL-001: a key that still names the program's own declarations)", () => {
  it("reads the program's top-level declaration names from its outcome ids, re-exports excluded", () => {
    const names = programNames([
      { decl: "v:src/a.ts#parse", status: "extracted" },
      { decl: "v:src/c.ts#C.m", status: "refused" },
      { decl: "t:src/c.ts#Opts", status: "typeOnly" },
      { decl: "v:src/i.ts#Reexported", status: "reexport" },
      { decl: "v:src/s.js#top-level@109", status: "refused" },
    ])
    expect([...names].sort()).toEqual(["C", "Opts", "parse"])
  })

  it("reads code slots only, never English words, keywords, placeholders or a built-in member's name", () => {
    const names = new Set(["literal", "union", "string", "Widget", "any", "name", "clear", "Cache"])
    expect(projectNamesIn("new Widget", names)).toEqual(["Widget"])
    expect(projectNamesIn("regular expression literal", names)).toEqual([])
    // An English word after a keyword ("type parameter", "class member") is not a name slot, even when the program declares it.
    expect(projectNamesIn("unresolved substitution or type parameter", new Set(["parameter", "member"]))).toEqual([])
    expect(projectNamesIn("class member must be a readonly field declaration or a method", new Set(["parameter", "member"]))).toEqual([])
    expect(projectNamesIn("union of primitive members", names)).toEqual([])
    expect(projectNamesIn("`any`", names)).toEqual([])
    expect(projectNamesIn("module-level `let <name>` is mutable state", names)).toEqual([])
    expect(projectNamesIn("`Map#clear` mutates its receiver, the module constant `<name>`", names)).toEqual([])
    expect(projectNamesIn("`Cache#clear` mutates its receiver", names)).toEqual(["Cache"])
    expect(projectNamesIn("callee Cache names an ambient declaration", names)).toEqual(["Cache"])
  })

  it("classes a key naming a program declaration as an idiom, the same code's built-in key as a construct", () => {
    const doc = generalityCensus({ libraries: [idiomLib()], header: {} })
    const byKey = new Map(doc.gaps.map((g: { code: string; construct: string }) => [`${g.code} ${g.construct}`, g]))
    expect(byKey.get("TSL-E205 new Widget")).toMatchObject({ class: "idiom", projectNames: ["Widget"] })
    expect(byKey.get("TSL-E205 new RegExp")).toMatchObject({ class: "construct" })
    expect(byKey.get("TSL-E205 new RegExp")).not.toHaveProperty("projectNames")
    // The class name is placeholdered, so the class type itself is a construct.
    expect(byKey.get("TSL-E107 class <name>")).toMatchObject({ class: "construct" })
    expect(topConstructGaps(doc).map((g: { construct: string }) => g.construct)).not.toContain("new Widget")
  })

  it("classes both spellings of the RegExp constructor (TSL-E205 `new RegExp`, TSL-E213 callee `RegExp`) as constructs", () => {
    const k213 = constructOf("TSL-E213", "Identifier does not resolve to a local or a collected declaration: callee RegExp names an ambient declaration (a .d.ts value the host provides): its value is not in the program")
    expect(k213).toBe("callee RegExp names an ambient declaration")
    expect(projectNamesIn(k213, new Set(["parse", "Duration"]))).toEqual([])
    expect(isConsequence("TSL-E213", k213)).toBe(false)
  })
})

describe("censusCheck (--check)", () => {
  const files = { "out/census.json": "{}\n", "out/report.md": "# r\n" }
  it("is fresh (exit 0) when every file matches", () => {
    expect(censusCheck(files, (rel: string) => (files as Record<string, string>)[rel])).toEqual({ stale: [], exitCode: 0 })
  })
  it("names a differing or missing file and exits 1", () => {
    expect(censusCheck(files, (rel: string) => (rel === "out/report.md" ? "# r\nx" : "{}\n"))).toEqual({ stale: ["out/report.md"], exitCode: 1 })
    expect(censusCheck(files, () => null)).toEqual({ stale: ["out/census.json", "out/report.md"], exitCode: 1 })
  })
})

describe("isConsequence", () => {
  it("classes another declaration's refusal, never an ambient built-in", () => {
    expect(isConsequence("TSL-E217", "")).toBe(true)
    expect(isConsequence("TSL-E507", "")).toBe(true)
    expect(isConsequence("TSL-E213", "Identifier does not resolve…: identifier ZodObject does not resolve to a local or a collected declaration")).toBe(true)
    expect(isConsequence("TSL-E213", "Identifier does not resolve…: callee parseInt names an ambient declaration")).toBe(false)
    expect(isConsequence("TSL-E208", REGEX)).toBe(false)
  })
})

describe("generalityCensus", () => {
  const census = generalityCensus({ libraries: corpus(), header: { corpusDir: "fixtures/generality" } })

  it("reports per-library extraction and translation rates, libraries sorted by name", () => {
    expect(census.libraries.map((l: { name: string }) => l.name)).toEqual(["a@1", "b@2"])
    const [a, b] = census.libraries
    expect(a).toMatchObject({ declarations: 5, extracted: 2, refused: 3, extractionRate: 0.4 })
    expect(a.translation).toMatchObject({ values: { extracted: 2, emitted: 1, refused: 1 }, valueRate: 0.5 })
    expect(b).toMatchObject({ declarations: 3, extracted: 1, extractionRate: 0.3333 })
    expect(census.summary).toMatchObject({ declarations: 8, extracted: 3, extractionRate: 0.375, valueTranslationRate: 0.6667 })
  })

  it("ranks refusal codes by declarations refused", () => {
    expect(census.summary.codeRanking.map((c: { code: string; declarations: number }) => [c.code, c.declarations])).toEqual([
      ["TSL-E107", 2],
      ["TSL-E208", 2],
      ["TSL-E217", 1],
      ["TSL-E502", 1],
    ])
  })

  it("groups by code then construct: a construct is a candidate in however many libraries it appears, a cascade is a consequence", () => {
    const byKey = new Map(census.gaps.map((g: { code: string; construct: string }) => [`${g.code} ${g.construct}`, g]))
    expect(byKey.get("TSL-E208 regular expression literal")).toMatchObject({ class: "construct", declarations: 2, diagnostics: 3, libraries: { "a@1": 1, "b@2": 1 } })
    expect(byKey.get("TSL-E107 class <name>")).toMatchObject({ class: "construct", declarations: 2 })
    // A checker type shape seen in ONE library is still a construct (ADR-EL-001), never an idiom by library count.
    expect(byKey.get("TSL-E122 <name> is generic")).toMatchObject({ class: "construct", declarations: 1, libraries: { "a@1": 1 } })
    expect(byKey.get("TSL-E217 use uses <decl>, and it is refused")).toMatchObject({ class: "consequence" })
    expect(byKey.get("TSL-E502 its initialiser calls an external library operation that has no model")).toMatchObject({ stage: "translate", class: "construct" })
    expect(census.gaps.some((g: { class: string }) => g.class === "idiom")).toBe(false)
    // A diagnostic outside every refused declaration is counted, and its declaration is unattributed.
    expect(census.libraries[0].unattributedDiagnostics).toBe(1)
  })

  it("ranks construct gaps by declarations, then breadth, then diagnostics, then code", () => {
    expect(topConstructGaps(census, 10).map((g: { rank: number; code: string }) => [g.rank, g.code])).toEqual([
      [1, "TSL-E208"],
      [2, "TSL-E107"],
      [3, "TSL-E122"],
      [4, "TSL-E502"],
    ])
    expect(topConstructGaps(census, 2).map((g: { code: string }) => g.code)).toEqual(["TSL-E208", "TSL-E107"])
  })

  it("breaks a declaration tie by the number of libraries before the diagnostics count and the code", () => {
    // TSL-E101 (one library, 3 diagnostics, the smaller code) ties TSL-E901 (two libraries, 2 diagnostics) on 2 declarations:
    // breadth decides, so TSL-E901 ranks first although the diagnostics count and the code favour TSL-E101.
    const doc = generalityCensus({
      libraries: [
        lib("p@1", {
          outcomes: [refused("v:p.ts#a", "p.ts", 0, 10, ["TSL-E101"]), refused("v:p.ts#b", "p.ts", 20, 30, ["TSL-E101"]), refused("v:p.ts#c", "p.ts", 40, 50, ["TSL-E901"])],
          diagnostics: [diag("TSL-E101", "T: shape one", "p.ts", 1), diag("TSL-E101", "T: shape one", "p.ts", 2), diag("TSL-E101", "T: shape one", "p.ts", 21), diag("TSL-E901", "T: shape two", "p.ts", 41)],
        }),
        lib("q@1", { outcomes: [refused("v:q.ts#d", "q.ts", 0, 10, ["TSL-E901"])], diagnostics: [diag("TSL-E901", "T: shape two", "q.ts", 1)] }),
      ],
      header: {},
    })
    expect(topConstructGaps(doc).map((g: { rank: number; code: string; declarations: number }) => [g.rank, g.code, g.declarations])).toEqual([
      [1, "TSL-E901", 2],
      [2, "TSL-E101", 2],
    ])
  })

  it("counts error diagnostics only: a warning or a suggestion is never a refusal", () => {
    const doc = generalityCensus({
      libraries: [
        lib("w@1", {
          outcomes: [refused("v:w.ts#a", "w.ts", 0, 10, ["TSL-E208"])],
          diagnostics: [diag("TSL-E208", REGEX, "w.ts", 1), diag("TSL-W001", "Note: a warning shape", "w.ts", 2, "warning"), diag("TSL-E900", "Hint: a suggestion shape", "w.ts", 3, "suggestion")],
        }),
      ],
      header: {},
    })
    expect(doc.gaps.map((g: { code: string }) => g.code)).toEqual(["TSL-E208"])
    expect(doc.libraries[0]).toMatchObject({ errorDiagnostics: 1, unattributedDiagnostics: 0 })
  })

  it("totals every outcome and translation count over the libraries", () => {
    const two = [
      lib("s@1", {
        outcomes: [extracted("v:s.ts#f", "s.ts", 0), { decl: "t:s.ts#T", status: "typeOnly", codes: [], span: span("s.ts", 20, 30) }, { decl: "v:s.ts#r", status: "reexport", codes: [], span: span("s.ts", 40, 50) }, refused("v:s.ts#x", "s.ts", 60, 70, ["TSL-E208"])],
        diagnostics: [diag("TSL-E208", REGEX, "s.ts", 61)],
        translation: [{ id: "v:s.ts#f", kind: "function", status: "emitted" }, { id: "t:s.ts#T", kind: "type", status: "emitted" }],
      }),
      lib("t@1", {
        outcomes: [extracted("v:t.ts#g", "t.ts", 0), { decl: "t:t.ts#U", status: "typeOnly", codes: [], span: span("t.ts", 20, 30) }, { decl: "t:t.ts#V", status: "typeOnly", codes: [], span: span("t.ts", 40, 50) }],
        diagnostics: [],
        translation: [{ id: "v:t.ts#g", kind: "function", status: "refused", code: "TSL-E502", detail: "x: y" }, { id: "t:t.ts#U", kind: "type", status: "refused", code: "TSL-E501", detail: "x: z" }],
      }),
    ]
    const { summary } = generalityCensus({ libraries: two, header: {} })
    const { codeRanking: _ranking, ...totals } = summary
    expect(totals).toEqual({
      libraries: 2,
      measured: 2,
      declarations: 7,
      extracted: 2,
      typeOnly: 3,
      reexport: 1,
      refused: 1,
      values: { extracted: 2, emitted: 1, refused: 1 },
      types: { typeOnly: 3, emitted: 1, refused: 1 },
      extractionRate: 0.2857,
      valueTranslationRate: 0.5,
    })
  })

  it("is deterministic: the input order of libraries, outcomes and diagnostics never reaches the document", () => {
    const shuffled = corpus()
      .reverse()
      .map((l) => ({ ...l, outcomes: [...l.outcomes].reverse(), diagnostics: [...l.diagnostics].reverse(), translation: [...(l.translation ?? [])].reverse() }))
    const again = generalityCensus({ libraries: shuffled, header: { corpusDir: "fixtures/generality" } })
    expect(JSON.stringify(again)).toBe(JSON.stringify(census))
    expect(renderGeneralityReport(again)).toBe(renderGeneralityReport(census))
  })

  it("attributes a diagnostic to the innermost refused declaration holding it", () => {
    const nested = (name: string) =>
      lib(name, {
        // The inner declaration first and the outer last: the span decides, never the order.
        outcomes: [refused("v:src/c.ts#C.m", "src/c.ts", 10, 30, ["TSL-E208"]), refused("t:src/c.ts#C", "src/c.ts", 0, 100, ["TSL-E121"])],
        diagnostics: [diag("TSL-E208", REGEX, "src/c.ts", 15)],
      })
    const doc = generalityCensus({ libraries: [nested("x@1"), nested("y@2")], header: {} })
    expect(doc.gaps[0].examples).toEqual({ "x@1": { decl: "v:src/c.ts#C.m", message: REGEX }, "y@2": { decl: "v:src/c.ts#C.m", message: REGEX } })
  })

  it("renders the three gap tables, each with its rows, and marks an empty one", () => {
    const report = renderGeneralityReport(census)
    const section = (title: string) => report.split(`### ${title}`)[1]?.split("\n### ")[0] ?? ""
    expect(section("Construct-shaped (task candidates, ranked)")).toContain("| 1 | extract | TSL-E208 | regular expression literal | 2 | 3 | 2 | 1 | 1 |")
    expect(section("Idiom-shaped (the key names the program's own declarations; not a task, ADR-EL-001)")).toContain("None.")
    expect(section("Consequences (another declaration's refusal)")).toContain("| extract | TSL-E217 | use uses <decl>, and it is refused | 1 | 1 | 1 | 1 | 0 |")
    const withIdiom = renderGeneralityReport(generalityCensus({ libraries: [idiomLib()], header: {} }))
    expect(withIdiom.split("### Idiom-shaped")[1]?.split("\n### ")[0]).toContain("| extract | TSL-E205 | new Widget (names `Widget`) | 1 | 1 | 1 | 1 |")
  })

  it("records a refused project without measuring it", () => {
    const doc = generalityCensus({ libraries: [{ name: "c@3", project: "p", problem: "project refused by extract (exit 2)", outcomes: [], diagnostics: [], translation: null }], header: {} })
    expect(doc.libraries).toEqual([{ name: "c@3", project: "p", problem: "project refused by extract (exit 2)" }])
    expect(doc.summary).toMatchObject({ libraries: 1, measured: 0, declarations: 0, extractionRate: 0 })
    expect(renderGeneralityReport(doc)).toContain("project refused: project refused by extract (exit 2)")
  })
})
