import { execFileSync } from "node:child_process"
import { describe, expect, it } from "vitest"
import {
  GENERALITY_GROUPS,
  RETIRED,
  STRICT_FAMILY_FLAGS,
  censusCheck,
  censusViolations,
  constructOf,
  gateConfigOf,
  generalityCensus,
  isConsequence,
  programNames,
  projectNamesIn,
  renderGeneralityReport,
  renderRetiredReport,
  topConstructGaps,
  tscErrorCount,
  typeInputOf,
} from "../scripts/lib/census-generality.mjs"

/** T-P6-02: the pure half of `tsl-census.mjs --corpus generality` (grouping by
 * code then construct, the idiom/consequence classes, the ranking, determinism). */

const span = (file: string, start: number, end: number) => ({ file, start, end })
const refused = (decl: string, file: string, start: number, end: number, codes: string[]) => ({ decl, status: "refused", codes, span: span(file, start, end) })
const extracted = (decl: string, file: string, start: number) => ({ decl, status: "extracted", codes: [], span: span(file, start, start + 10) })
const diag = (code: string, message: string, file: string, start: number, category = "error") => ({ code, category, message, span: { file, start } })

/** The T-P6-02 tests measure one group: every library scored (the group split has its own tests below). */
const gc = ({ libraries, header }: { libraries: { name: string }[]; header: object }) => generalityCensus({ libraries, header, groups: { scored: libraries.map((l) => l.name), controls: [] } })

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
    const doc = gc({ libraries: [idiomLib()], header: {} })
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
  const census = gc({ libraries: corpus(), header: { corpusDir: "fixtures/generality" } })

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
    const doc = gc({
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
    const doc = gc({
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
    const { summary } = gc({ libraries: two, header: {} })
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
    const again = gc({ libraries: shuffled, header: { corpusDir: "fixtures/generality" } })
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
    const doc = gc({ libraries: [nested("x@1"), nested("y@2")], header: {} })
    expect(doc.gaps[0].examples).toEqual({ "x@1": { decl: "v:src/c.ts#C.m", message: REGEX }, "y@2": { decl: "v:src/c.ts#C.m", message: REGEX } })
  })

  it("renders the three gap tables, each with its rows, and marks an empty one", () => {
    const report = renderGeneralityReport(census)
    const section = (title: string) => report.split(`### ${title}`)[1]?.split("\n### ")[0] ?? ""
    expect(section("Construct-shaped (task candidates, ranked)")).toContain("| 1 | extract | TSL-E208 | regular expression literal | 2 | 3 | 2 | 1 | 1 |")
    expect(section("Idiom-shaped (the key names the program's own declarations; not a task, ADR-EL-001)")).toContain("None.")
    expect(section("Consequences (another declaration's refusal)")).toContain("| extract | TSL-E217 | use uses <decl>, and it is refused | 1 | 1 | 1 | 1 | 0 |")
    const withIdiom = renderGeneralityReport(gc({ libraries: [idiomLib()], header: {} }))
    expect(withIdiom.split("### Idiom-shaped")[1]?.split("\n### ")[0]).toContain("| extract | TSL-E205 | new Widget (names `Widget`) | 1 | 1 | 1 | 1 |")
  })

  it("records a refused project without measuring it", () => {
    const doc = gc({ libraries: [{ name: "c@3", project: "p", problem: "project refused by extract (exit 2)", outcomes: [], diagnostics: [], translation: null }], header: {} })
    expect(doc.libraries).toEqual([{ name: "c@3", project: "p", problem: "project refused by extract (exit 2)" }])
    expect(doc.summary).toMatchObject({ libraries: 1, measured: 0, declarations: 0, extractionRate: 0 })
    expect(renderGeneralityReport(doc)).toContain("project refused: project refused by extract (exit 2)")
  })
})

/** T-P6-29 (D-13 §7, H-14): the scored/controls split as data, the type-input line, the controls line, retired.md. */
describe("groups: scored vs controls (membership is data)", () => {
  const STRICT = { strict: true }
  const withInput = <T extends object>(l: T, compilerOptions: object = STRICT, tscErrors = 0) => ({ ...l, typeInput: { compilerOptions, tscErrors } })
  const typeOnly = (decl: string, file: string, start: number) => ({ decl, status: "typeOnly", codes: [], span: span(file, start, start + 5) })
  const scoredLib = withInput(lib("s@1", { outcomes: [extracted("v:s.ts#f", "s.ts", 0), refused("v:s.ts#x", "s.ts", 20, 30, ["TSL-E208"])], diagnostics: [diag("TSL-E208", REGEX, "s.ts", 21)], translation: [{ id: "v:s.ts#f", kind: "function", status: "emitted" }] }))
  const controlLib = withInput(lib("c@1", { outcomes: [refused("v:c.ts#y", "c.ts", 0, 10, ["TSL-E107"])], diagnostics: [diag("TSL-E107", "Class types are outside the verified subset: class Y (x)", "c.ts", 1)] }))
  const groups = { scored: ["s@1"], controls: ["c@1"] }
  const doc = generalityCensus({ libraries: [controlLib, scoredLib], groups, header: {} })

  it("scores only the scored group: TSL-C3, the code ranking and the gaps never read a control", () => {
    expect(doc.groups).toEqual({ scored: ["s@1"], controls: ["c@1"] })
    expect(doc.libraries.map((l: { name: string }) => l.name)).toEqual(["s@1"])
    expect(doc.summary).toMatchObject({ libraries: 1, declarations: 2, extracted: 1, extractionRate: 0.5 })
    expect(doc.summary.codeRanking.map((c: { code: string }) => c.code)).toEqual(["TSL-E208"])
    expect(doc.gaps.map((g: { code: string }) => g.code)).toEqual(["TSL-E208"])
    expect(doc.controls.libraries.map((l: { name: string }) => l.name)).toEqual(["c@1"])
    expect(doc.controls.libraries[0]).toMatchObject({ declarations: 1, refused: 1 })
    expect(doc.controls).toMatchObject({ uncheckedExtracted: 0, holds: true })
    expect(doc.typeInput.map((t: { name: string; group: string }) => [t.name, t.group])).toEqual([["c@1", "controls"], ["s@1", "scored"]])
    expect(censusViolations(doc)).toEqual([])
  })

  it("never scores a vendored tree outside the groups, and flags a listed one that is not vendored", () => {
    const stray = withInput(lib("new@9", { outcomes: [extracted("v:n.ts#f", "n.ts", 0)], diagnostics: [] }))
    const d = generalityCensus({ libraries: [scoredLib, stray], groups, header: {} })
    expect(d.libraries.map((l: { name: string }) => l.name)).toEqual(["s@1"])
    expect(d.summary.declarations).toBe(2)
    expect(d.unlisted).toEqual(["new@9"])
    expect(d.missing).toEqual(["c@1"])
    expect(d.typeInput.map((t: { name: string }) => t.name)).toEqual(["s@1"])
    expect(censusViolations(d)).toEqual([
      "new@9 is vendored but in neither the scored nor the controls group (GENERALITY_GROUPS)",
      "c@1 is listed in GENERALITY_GROUPS but not vendored with a gate tsconfig",
    ])
    expect(renderGeneralityReport(d)).toContain("**Census check failed:**")
    expect(renderGeneralityReport(doc)).not.toContain("Census check failed")
  })

  it("requires the groups and refuses a library in both", () => {
    expect(() => generalityCensus({ libraries: [scoredLib], header: {} } as never)).toThrow(/groups/)
    expect(() => generalityCensus({ libraries: [scoredLib], groups: { scored: ["s@1"] }, header: {} } as never)).toThrow(/groups/)
    expect(() => generalityCensus({ libraries: [scoredLib], groups: { scored: ["s@1"], controls: ["s@1"] }, header: {} })).toThrow(/both scored and a control/)
  })

  it("the repository's groups are the D-13 corpus (scored) and the two retired libraries (controls)", () => {
    expect(GENERALITY_GROUPS).toEqual({ scored: ["std-semver@f834d02", "tempo@e80e7f2", "zod@ca42965"], controls: ["compare-versions@497a7e0", "luxon@4262a38"] })
    expect(Object.isFrozen(GENERALITY_GROUPS) && Object.isFrozen(GENERALITY_GROUPS.scored) && Object.isFrozen(GENERALITY_GROUPS.controls)).toBe(true)
  })

  it("the controls line fails when a control extracts a declaration from unchecked input, and a scored library never moves it", () => {
    const jsControl = withInput(lib("c@1", { outcomes: [extracted("v:src/a.js#f", "src/a.js", 0), typeOnly("t:src/b.mjs#T", "src/b.mjs", 20)], diagnostics: [] }), { strict: true, allowJs: true })
    const d = generalityCensus({ libraries: [scoredLib, jsControl], groups, header: {} })
    expect(d.controls).toMatchObject({ uncheckedExtracted: 2, holds: false })
    expect(censusViolations(d)).toEqual(["controls: 2 declaration(s) extracted from unchecked input (expected 0, D-13 §7)"])
    expect(renderGeneralityReport(d)).toContain("Controls line: **2 declarations extracted from unchecked input** (expected 0 declarations extracted from unchecked input (D-13 §7)): FAILS.")
    const jsScored = withInput(lib("s@1", { outcomes: [extracted("v:src/a.js#f", "src/a.js", 0)], diagnostics: [] }), { strict: true, allowJs: true })
    const e = generalityCensus({ libraries: [jsScored, controlLib], groups, header: {} })
    expect(e.typeInput.find((t: { name: string }) => t.name === "s@1").uncheckedExtracted).toBe(1)
    expect(e.controls).toMatchObject({ uncheckedExtracted: 0, holds: true })
  })
})

describe("the type-input line", () => {
  it("reads the gate config: the strict family on only under strict with no family flag off; the clause-(e) flags and checkJs only when true", () => {
    expect(gateConfigOf({ strict: true })).toEqual({ strictFamily: "on", exactOptionalPropertyTypes: false, noUncheckedIndexedAccess: false, allowJs: false, checkJs: false })
    expect(gateConfigOf({ strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, allowJs: true, checkJs: true })).toEqual({ strictFamily: "on", exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, allowJs: true, checkJs: true })
    expect(gateConfigOf({ strict: true, strictNullChecks: false, noImplicitAny: false, strictFunctionTypes: true })).toMatchObject({ strictFamily: "off: noImplicitAny, strictNullChecks" })
    expect(gateConfigOf({ noImplicitAny: true })).toMatchObject({ strictFamily: "off: strict" })
    expect(gateConfigOf(undefined)).toMatchObject({ strictFamily: "off: strict" })
    expect(gateConfigOf({ strict: true, noUncheckedIndexedAccess: false, checkJs: false })).toMatchObject({ noUncheckedIndexedAccess: false, checkJs: false })
    expect(STRICT_FAMILY_FLAGS).toContain("useUnknownInCatchVariables")
  })

  it("counts tsc's error lines, and refuses to read a failed run with none as 0", () => {
    expect(tscErrorCount("", 0)).toBe(0)
    expect(tscErrorCount("src/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.\nsrc/b.ts(2,1): error TS7006: Parameter 'x' implicitly has an 'any' type.\n", 2)).toBe(2)
    expect(tscErrorCount("src/a.ts(1,7): warning: not an error line\n", 0)).toBe(0)
    expect(() => tscErrorCount("error: unknown compiler option\n", 1, "p/tsconfig.json")).toThrow(/tsc -p p\/tsconfig.json exited 1 without a parseable error/)
  })

  const ANY = (origin: string) => `A value typed \`any\` cannot be verified: ${origin}`
  // The real title names both flags; only the detail's "with `<flag>` off" says which one.
  const E246_TITLE = "A construct rests on a checker type that `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off weakens"
  const E246 = (flag: string) => `${E246_TITLE}: an index read whose use needs the element, with \`${flag}\` off: the checker types it as the element`
  const measured = {
    ...lib("m@1", {
      outcomes: [extracted("v:m.ts#f", "m.ts", 0), refused("v:m.ts#a", "m.ts", 20, 90, ["TSL-E100", "TSL-E246"])],
      diagnostics: [
        diag("TSL-E100", ANY("explicit `any`"), "m.ts", 21),
        diag("TSL-E100", ANY("explicit `any`"), "m.ts", 22),
        diag("TSL-E100", ANY("`any` from a declaration file"), "m.ts", 23),
        diag("TSL-E100", ANY("explicit `any`"), "m.ts", 24, "warning"),
        diag("TSL-E246", E246("noUncheckedIndexedAccess"), "m.ts", 30),
        diag("TSL-E246", `${E246_TITLE}: \`Object.keys\` observes key presence on a value whose optional property \`k\` may hold an explicit undefined, with \`exactOptionalPropertyTypes\` off (x)`, "m.ts", 40),
        diag("TSL-E246", E246("noUncheckedIndexedAccess"), "m.ts", 50),
        diag("TSL-E246", `${E246_TITLE}: a site whose detail names no flag`, "m.ts", 60),
      ],
    }),
    typeInput: { compilerOptions: { strict: true }, tscErrors: 0 },
  }

  it("counts TSL-E100 sites by the origin their message names, and TSL-E246 sites by flag (error diagnostics only)", () => {
    const t = typeInputOf(measured, "scored")
    expect(t).toMatchObject({ name: "m@1", group: "scored", tscErrors: 0, projectRefusals: {}, uncheckedExtracted: 0 })
    expect(t.anyByOrigin).toEqual({ "`any` from a declaration file": 1, "explicit `any`": 2 })
    expect(t.clauseE).toEqual({ exactOptionalPropertyTypes: 1, noUncheckedIndexedAccess: 2, unattributed: 1 })
  })

  it("counts the project refusals of a refused project by code", () => {
    const refusedProject = { name: "r@1", project: "p", problem: "project refused by extract (exit 2)", outcomes: [], diagnostics: [], translation: null, typeInput: { compilerOptions: { strict: true, allowJs: true, checkJs: false }, tscErrors: 0 }, projectErrors: [{ code: "TSL-E007" }, { code: "TSL-E002" }, { code: "TSL-E002" }] }
    const t = typeInputOf(refusedProject, "controls")
    expect(t.projectRefusals).toEqual({ "TSL-E002": 2, "TSL-E007": 1 })
    expect(Object.keys(t.projectRefusals)).toEqual(["TSL-E002", "TSL-E007"])
    expect(t).toMatchObject({ uncheckedExtracted: 0, config: { allowJs: true, checkJs: false } })
  })

  it("counts extracted and type-only declarations from unchecked input: JavaScript with checkJs off, or any source of a project tsc reports errors in", () => {
    const outcomes = [
      extracted("v:src/a.js#f", "src/a.js", 0),
      { decl: "t:src/b.cjs#T", status: "typeOnly", codes: [], span: span("src/b.cjs", 0, 5) },
      { decl: "v:src/c.jsx#g", status: "reexport", codes: [], span: span("src/c.jsx", 0, 5) },
      refused("v:src/d.js#h", "src/d.js", 0, 5, ["TSL-E100"]),
      extracted("v:src/e.ts#k", "src/e.ts", 0),
    ]
    const base = { ...lib("u@1", { outcomes, diagnostics: [] }) }
    expect(typeInputOf({ ...base, typeInput: { compilerOptions: { strict: true, allowJs: true }, tscErrors: 0 } }, "controls").uncheckedExtracted).toBe(2)
    expect(typeInputOf({ ...base, typeInput: { compilerOptions: { strict: true, allowJs: true, checkJs: true }, tscErrors: 0 } }, "controls").uncheckedExtracted).toBe(0)
    expect(typeInputOf({ ...base, typeInput: { compilerOptions: { strict: true, allowJs: true, checkJs: true }, tscErrors: 3 } }, "controls").uncheckedExtracted).toBe(3)
    const tsOnly = lib("v@1", { outcomes: [extracted("v:src/e.ts#k", "src/e.ts", 0), extracted("v:src/js.ts#j", "src/js.ts", 20)], diagnostics: [] })
    expect(typeInputOf({ ...tsOnly, typeInput: { compilerOptions: { strict: true }, tscErrors: 0 } }, "scored").uncheckedExtracted).toBe(0)
  })

  it("renders one type-input row per library, scored and controls, with the controls line and the link to retired.md", () => {
    const doc = generalityCensus({ libraries: [measured, { ...lib("c@1", { outcomes: [], diagnostics: [] }), typeInput: { compilerOptions: { strict: true, allowJs: true }, tscErrors: 0 } }], groups: { scored: ["m@1"], controls: ["c@1"] }, header: {} })
    const report = renderGeneralityReport(doc)
    expect(report).toContain("| m@1 | scored | on | off | off | off / off | 0 | 0 | `any` from a declaration file: 1; explicit `any`: 2 | exactOptionalPropertyTypes: 1; noUncheckedIndexedAccess: 2; unattributed: 1 | 0 |")
    expect(report).toContain("| c@1 | controls | on | off | off | on / off | 0 | 0 | 0 | 0 | 0 |")
    expect(report).toContain("Controls line: **0 declarations extracted from unchecked input** (expected 0 declarations extracted from unchecked input (D-13 §7)): holds.")
    expect(report).toContain("TSL-C3 3.08 % (19/617) at `11abcc5b`")
    expect(report).toContain("[retired.md](retired.md)")
    expect(report.indexOf("## Per library (scored)")).toBeLessThan(report.indexOf("## Controls (measured, not scored)"))
  })
})

describe("retired.md (the frozen 11abcc5b rows)", () => {
  /**
   * T-P6-40: the source of truth of `RETIRED` is the census committed at
   * `11abcc5b`, read here from the local git history (`git show`, no network)
   * rather than from a committed snapshot: a snapshot would be a second copy
   * that one edit could change together with `RETIRED`, while a commit's
   * content cannot change. The commit is spelled here, not read from
   * `RETIRED.commit`, so a mutated commit field cannot move the source.
   */
  const SOURCE_COMMIT = "11abcc5b"
  const censusAtSource = () =>
    JSON.parse(execFileSync("git", ["show", `${SOURCE_COMMIT}:.reports/tsl/census/generality/census.json`], { encoding: "utf8" })) as {
      censusVersion: string
      summary: Record<string, unknown> & { codeRanking: unknown }
      libraries: { name: string }[]
    }

  it("is the census of 11abcc5b whole: every field of every row, the summary without its ranking, nothing added (T-P6-40)", () => {
    const census = censusAtSource()
    const { codeRanking: _ranking, ...summary } = census.summary
    expect(RETIRED).toStrictEqual({
      commit: SOURCE_COMMIT,
      censusVersion: census.censusVersion,
      // The retired libraries are the libraries of that census that are no longer scored (D-13 §7).
      retiredLibraries: census.libraries.map((row) => row.name).filter((name) => !GENERALITY_GROUPS.scored.includes(name)),
      summary,
      libraries: census.libraries,
    })
  })

  // Copied from `git show 11abcc5b:.reports/tsl/census/generality/report.md`.
  const AT_11ABCC5B = [
    "**TSL-C3 extraction rate: 3.08 %** (19 extracted / 617 declaration outcomes across 3 of 3 libraries). Translation of extracted values: 17/19 emitted (89.47 %), 2 refused by the translator; types: 4/16 emitted.",
    "| compare-versions@497a7e0 | 21 | 1 | 1 | 5 | 14 | 4.76 % | 1/1 (0 refused) | 0/1 |",
    "| luxon@4262a38 | 292 | 13 | 0 | 1 | 278 | 4.45 % | 11/13 (2 refused) | 0/0 |",
    "| zod@ca42965 | 304 | 5 | 15 | 15 | 269 | 1.64 % | 5/5 (0 refused) | 4/15 |",
  ]

  it("reproduces the summary line and the library rows of 11abcc5b byte for byte, naming the commit", () => {
    const md = renderRetiredReport()
    for (const line of AT_11ABCC5B) expect(md).toContain(line)
    expect(md).toContain("commit `11abcc5b`")
    expect(RETIRED.retiredLibraries).toEqual(["compare-versions@497a7e0", "luxon@4262a38"])
    expect(RETIRED.summary).toMatchObject({ extracted: 19, declarations: 617, extractionRate: 0.0308 })
  })

  it("is a function of the frozen rows alone (deterministic)", () => {
    expect(renderRetiredReport()).toBe(renderRetiredReport(RETIRED))
    const json = renderRetiredReport().split("```json\n")[1]?.split("\n```")[0] ?? ""
    expect(JSON.parse(json).libraries).toEqual(RETIRED.libraries)
  })
})
