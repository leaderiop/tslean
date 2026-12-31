import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  EXTRACTION_FAILED,
  GENERALITY_GROUPS,
  RETIRED,
  STRICT_FAMILY_FLAGS,
  censusCheck,
  censusViolations,
  constructOf,
  endToEndOf,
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
import { censusLines, checkedFilesOf } from "../scripts/tsl-census-generality.mjs"
import { levelsOf, type DeclarationLevel, type LevelRow } from "../packages/cli/src/levels.ts"
import { outcomeDeclarations, realmReliance, realmRelianceLine, reportDeclarations, runningScore, runningScoreLine, scoreValidity, tslC3, tslC3Line, type ScoreValidity, type WrittenMembers } from "../packages/cli/src/tsl-c3.ts"
import { outputOf } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

/** T-P6-02: the pure half of `tsl-census.mjs --corpus generality` (grouping by
 * code then construct, the idiom/consequence classes, the ranking, determinism). */

const span = (file: string, start: number, end: number) => ({ file, start, end })
const refused = (decl: string, file: string, start: number, end: number, codes: string[]) => ({ decl, status: "refused", codes, span: span(file, start, end) })
const extracted = (decl: string, file: string, start: number) => ({ decl, status: "extracted", codes: [], span: span(file, start, start + 10) })
const diag = (code: string, message: string, file: string, start: number, category = "error") => ({ code, category, message, span: { file, start } })

/** The T-P6-02 tests measure one group: every library scored (the group split has its own tests below). */
const gc = ({ libraries, header }: { libraries: { name: string; [measured: string]: unknown }[]; header: object }) => generalityCensus({ libraries, header, groups: { scored: libraries.map((l) => l.name), controls: [] } })

type Outcome = { decl: string; status: string }
type Translated = { id: string; status: string }
type Reliance = { decl: string; assumption: string }
type FullRow = LevelRow & Row & { readonly level: DeclarationLevel }
type Row = Parameters<typeof reportDeclarations>[1][number] & { translation: { status: string }; build: string }

/** `r` with what the level of a row is read from, as `ts-lean verify --project` writes it: no comparison with Node, no stop, no theorem. */
function withLevels(r: Row): FullRow {
  const node = r.id.startsWith("v:") && r.translation.status === "translated" ? { compared: "never", by: null, reason: "the project has no DRT report" } as const : null
  const full: LevelRow & Row = { ...r, kind: r.id.startsWith("t:") ? "type" : "function", extraction: { ...r.extraction, codes: [] }, translation: { ...r.translation, codes: [] }, modelFault: "none", stops: [], node, opaques: [], deps: [], theorems: [] }
  return { ...full, level: levelsOf([full]).get(r.id)! }
}

/** The line of the score that a correct `ts-lean verify` prints. */
const scoreLineOf = (outcomes: readonly Outcome[], rows: readonly FullRow[], classMembers: readonly WrittenMembers[], expected = {}): string =>
  `verify: ${runningScoreLine(runningScore(outcomeDeclarations(outcomes.map((o) => ({ decl: o.decl, status: o.status })), rows), { classMembers }, (id) => rows.find((r) => r.id === id)?.level.reached, false), scoreValidity(expected, null))}`

/**
 * What `ts-lean verify --project` reports for a library whose build passes
 * (T-P6-33): a row per refused outcome and per extracted value, a row per
 * type-only declaration the translator saw, each translated declaration built.
 * `extraRows` adds rows of verify's own (a synthesized type). `printed` is the
 * `verify: TSL-C3` line a correct `ts-lean verify` prints for that manifest and
 * those rows (a getter, so a test that edits them keeps it in step), and
 * `printedRealm` its `verify: realm reliances` line for `reliances` (T-P6-59).
 */
function verifyOf(outcomes: readonly Outcome[], translation: readonly Translated[], extraRows: Row[] = [], reliances: readonly Reliance[] = []) {
  const tr = new Map(translation.map((t) => [t.id, t.status]))
  const row = (id: string, extraction: string, status: string | undefined): Row => ({
    id,
    extraction: { status: extraction },
    translation: { status: status === "emitted" ? "translated" : status === "refused" ? "refused" : extraction === "refused" ? "not-reached" : "missing" },
    build: status === "emitted" ? "built" : "not-reached",
  })
  const declarations = [
    ...outcomes.filter((o) => o.status === "refused").map((o) => row(o.decl, "refused", undefined)),
    ...outcomes.filter((o) => o.status === "extracted").map((o) => row(o.decl, "extracted", tr.get(o.decl))),
    ...outcomes.filter((o) => o.status === "typeOnly" && tr.has(o.decl)).map((o) => row(o.decl, "extracted", tr.get(o.decl))),
    ...extraRows,
  ].map((r) => withLevels(r))
  return {
    manifest: { refused: outcomes.filter((o) => o.status === "refused").map((o) => ({ decl: o.decl })), typeSpans: outcomes.filter((o) => o.status === "typeOnly" || (o.status === "extracted" && o.decl.startsWith("t:"))).map((o) => ({ decl: o.decl })) },
    declarations,
    printedScore: scoreLineOf(outcomes, declarations, []) as string | null,
    get printed(): string | null {
      return `verify: ${tslC3Line(tslC3(reportDeclarations(this.manifest, this.declarations)))}`
    },
    printedRealm: `verify: ${realmRelianceLine(realmReliance(outcomes.map((o) => ({ id: o.decl, extraction: o.status as "extracted", translation: "", build: "" })), reliances))}` as string | null,
  }
}

function lib(name: string, rows: { outcomes: object[]; diagnostics: object[]; translation?: object[] | null; realmReliances?: Reliance[] }) {
  const translation = rows.translation ?? []
  const realmReliances = rows.realmReliances ?? []
  return { name, project: `fixtures/generality/${name}/tsconfig.ts-lean.json`, problem: null, outcomes: rows.outcomes, diagnostics: rows.diagnostics, translation, realmReliances, verify: verifyOf(rows.outcomes as Outcome[], (translation ?? []) as Translated[], [], realmReliances), againstNode: { seed: 1, casesPerFunction: 1, tests: { files: 0, unread: [] }, readsLocalTime: false, zones: [], declarations: [], trouble: [] } }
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
        diag("TSL-E122", "Generic declaration is outside the verified subset: g is generic: only generic functions and types are instantiated, so write the class at the concrete type", "src/a.ts", 150),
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
    expect(constructOf("TSL-E213", "This name stands for no value of the program or the model: callee parseInt names an ambient declaration (a .d.ts value the host provides)")).toBe("callee parseInt names an ambient declaration")
    expect(constructOf("TSL-E231", "A `var`, or a variable of the module that changes: module-level `nowFn` is mutable state — use a const")).toBe("module-level `<name>` is mutable state")
    expect(constructOf("TSL-E231", "A `var`, or a variable of the module that changes: module-level `let zoneOffsetTs` is mutable state — use a const")).toBe("module-level `let <name>` is mutable state")
    expect(constructOf("TSL-E100", "A value typed `any` cannot be verified: `any`")).toBe("`any`")
    expect(constructOf("TSL-E313", "A built-in changes a value in place where the model has no update for it: `Map#clear` mutates its receiver, the module constant `cache`; the value semantics cannot carry that update")).toBe("`Map#clear` mutates its receiver, the module constant `<name>`")
  })
  it("keeps an operator and the kind of an operand, and drops the line of a reason, so one gap is one key (T-P6-330)", () => {
    expect(constructOf("TSL-E212", "The model has no such operation on operands of these types: `%` with a `bigint` operand: the model has arithmetic on numbers only")).toBe("`%` with a `bigint` operand")
    expect(constructOf("TSL-E214", "This expression form is outside the verified subset: `&` works on the bits of a number, and the model has no bits: write arithmetic")).toBe("`&` works on the bits of a number, and the model has no bits")
    const shared = (name: string, line: number) => constructOf("TSL-E313", `A built-in changes a value in place where the model has no update for it: \`Array#push\` mutates its receiver, the local \`${name}\`, and it is used as a whole at line ${line}: a local is updated in place only while no other name can hold its value`)
    expect(shared("xs", 4)).toBe("`Array#push` mutates its receiver, the local `<name>`, and it is used as a whole")
    expect(shared("out", 90)).toBe(shared("xs", 4))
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
    const k213 = constructOf("TSL-E213", "This name stands for no value of the program or the model: callee RegExp names an ambient declaration (a .d.ts value the host provides): its value is not in the program")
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
    for (const detail of ["callee Intl names an ambient declaration of the standard library: the model does not have it", "a call of a method: `m.run` is chosen by the value", "a call of the value of an expression: `g()`", "identifier globalThis is the global object: the model has none"]) {
      expect(isConsequence("TSL-E213", `This name stands for no value of the program or the model: ${detail}`)).toBe(false)
    }
    // The file is refused itself (TSL-E242).
    expect(isConsequence("TSL-E213", "This name stands for no value of the program or the model: identifier c names the content of a JSON file: the model does not read it")).toBe(true)
    expect(isConsequence("TSL-E208", REGEX)).toBe(false)
  })
})

describe("generalityCensus", () => {
  const census = gc({ libraries: corpus(), header: { corpusDir: "fixtures/generality" } })

  it("reports per-library TSL-C3 end to end and translation rates, libraries sorted by name", () => {
    expect(census.libraries.map((l: { name: string }) => l.name)).toEqual(["a@1", "b@2"])
    const [a, b] = census.libraries
    // a@1: f is extracted, translated and built; g is extracted but refused by the translator, so it does not count (H-15 item 3).
    expect(a).toMatchObject({ declarations: 5, extracted: 2, refused: 3, tslC3: { endToEnd: 1, declarations: 5, rate: 0.2 }, verifyAgrees: true })
    expect(present(present(a).tslC3).values).toEqual({ declarations: 5, extracted: 2, translated: 1, endToEnd: 1, frontRefused: 3, translatorRefused: 1 })
    expect(present(a).translation).toMatchObject({ values: { extracted: 2, emitted: 1, refused: 1 }, valueRate: 0.5 })
    expect(b).toMatchObject({ declarations: 3, extracted: 1, tslC3: { endToEnd: 1, declarations: 3, rate: 0.3333 } })
    expect(census.summary).toMatchObject({ declarations: 8, extracted: 3, tslC3: { endToEnd: 2, declarations: 8, rate: 0.25 }, endToEndLibraries: 2, valueTranslationRate: 0.6667 })
    expect(census.summary).not.toHaveProperty("extractionRate")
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
    expect(present(census.libraries[0]).unattributedDiagnostics).toBe(1)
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
      score: { validity: scoreValidity({}, null), definition: "D-32", rows: 3, members: 0, tested: 0, rate: 0, levels: { L0: 2, L1: 0, L2: 1, L3: 0, L4: 0, L5: 0 }, comparedWithNode: true },
      declarations: 7,
      extracted: 2,
      typeOnly: 3,
      reexport: 1,
      refused: 1,
      values: { extracted: 2, emitted: 1, refused: 1 },
      types: { typeOnly: 3, emitted: 1, refused: 1 },
      // H-15: the re-export leaves the denominator (7 - 1 = 6); s.ts#f and type s.ts#T are end to end; t.ts#g and U are
      // refused by the translator and V never reached it, so they count in the denominator only.
      tslC3: {
        definition: "H-15",
        declarations: 6,
        endToEnd: 2,
        rate: 0.3333,
        reexports: 1,
        values: { declarations: 3, extracted: 2, translated: 1, endToEnd: 1, frontRefused: 1, translatorRefused: 1 },
        types: { declarations: 3, typeOnly: 3, translated: 1, endToEnd: 1, refused: 0 },
      },
      endToEndLibraries: 2,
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
    expect(present(doc.gaps[0]).examples).toEqual({ "x@1": { decl: "v:src/c.ts#C.m", message: REGEX }, "y@2": { decl: "v:src/c.ts#C.m", message: REGEX } })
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
    expect(doc.summary).toMatchObject({ libraries: 1, measured: 0, declarations: 0, tslC3: null, endToEndLibraries: 0 })
    expect(censusViolations(doc)).toEqual([])
    // One that the machine lost is another thing: the run is red (T-P6-684).
    const lost = gc({ libraries: [{ name: "c@3", project: "p", problem: EXTRACTION_FAILED, outcomes: [], diagnostics: [], translation: null }], header: {} })
    expect(censusViolations(lost)).toEqual(["c@3: extraction failed"])
    expect(renderGeneralityReport(doc)).toContain("project refused: project refused by extract (exit 2)")
  })
})

/** T-P6-33 (H-15): the one TSL-C3 counting definition, shared with `ts-lean verify` through `packages/cli/src/tsl-c3.ts`. */
describe("TSL-C3 counting definition (H-15)", () => {
  const typeOnlyOutcome = (decl: string, file: string, start: number) => ({ decl, status: "typeOnly", codes: [], span: span(file, start, start + 5) })
  const reexport = (decl: string, file: string, start: number) => ({ decl, status: "reexport", codes: [], span: span(file, start, start + 5) })
  const outcomes = [
    extracted("v:h.ts#f", "h.ts", 0),
    extracted("v:h.ts#g", "h.ts", 20),
    typeOnlyOutcome("t:h.ts#T", "h.ts", 40),
    typeOnlyOutcome("t:h.ts#U", "h.ts", 50),
    reexport("v:index.ts#reexport@1:1", "index.ts", 0),
    reexport("v:index.ts#reexport@2:1", "index.ts", 10),
    refused("v:h.ts#x", "h.ts", 60, 70, ["TSL-E208"]),
    refused("t:h.ts#C", "h.ts", 80, 90, ["TSL-E121"]),
  ]
  const translation = [
    { id: "v:h.ts#f", kind: "function", status: "emitted" },
    { id: "v:h.ts#g", kind: "function", status: "emitted" },
    { id: "t:h.ts#T", kind: "type", status: "emitted" },
  ]
  const one = (verify: object | null) => generalityCensus({ libraries: [{ ...lib("h@1", { outcomes, diagnostics: [], translation }), verify }], groups: { scored: ["h@1"], controls: [] }, header: {} })

  it("re-exports are not in the denominator, and type-only outcomes are a line of their own", () => {
    const doc = one(verifyOf(outcomes, translation))
    const row = present(doc.libraries[0])
    // 8 outcomes, 2 re-exports: the denominator is 6 (values f, g, x; types T, U, C), never 8.
    expect(row).toMatchObject({ declarations: 8, reexport: 2, verifyAgrees: true })
    expect(row.tslC3).toEqual({
      definition: "H-15",
      declarations: 6,
      endToEnd: 3,
      rate: 0.5,
      reexports: 2,
      values: { declarations: 3, extracted: 2, translated: 2, endToEnd: 2, frontRefused: 1, translatorRefused: 0 },
      types: { declarations: 3, typeOnly: 2, translated: 1, endToEnd: 1, refused: 1 },
    })
    const report = renderGeneralityReport(doc)
    expect(report).toContain("**TSL-C3 (H-15): 50.00 %** across 1 of 1 scored libraries (2 re-exports left out): 3/6 declarations end to end (50.00 %)")
    expect(report).toContain("; type-only 1/2 end to end (1 translated), 1 type declarations refused")
    expect(report).toContain("| h@1 | 8 | 2 | 2 | 2 | 2 | 2/3 | 1/2 | 3/6 = 50.00 % | 0/2 (realm.5: 0, realm.6: 0, realm.7: 0, realm.8: 0) | 2/2 (0 refused) | 1/2 |")
  })

  it("counts a declaration only end to end: extracted, translated and in the Lean build", () => {
    const v = verifyOf(outcomes, translation)
    const at = (id: string) => v.declarations.find((d) => d.id === id)!
    // f is translated but missing from the build; T's translation is refused: neither counts, both stay in the denominator.
    at("v:h.ts#f").build = "missing"
    at("t:h.ts#T").translation.status = "refused"
    at("t:h.ts#T").build = "not-reached"
    expect(present(one(v).libraries[0]).tslC3).toMatchObject({ declarations: 6, endToEnd: 1, values: { endToEnd: 1, translated: 2 }, types: { endToEnd: 0, translated: 0 } })
    // A failed build determines nothing: no declaration of the library counts.
    const failed = verifyOf(outcomes, translation)
    for (const d of failed.declarations) if (d.build === "built") d.build = "not-determined"
    expect(present(one(failed).libraries[0]).tslC3).toMatchObject({ declarations: 6, endToEnd: 0, rate: 0 })
  })

  it("agrees with verify's own count, where a synthesized type is not a declaration (the compare-versions 1/21 vs 7/21 split)", () => {
    const synthesized = { id: "t:h.ts#Enum!=<<==>>=", extraction: { status: "extracted" }, translation: { status: "translated" }, build: "built" }
    const doc = one(verifyOf(outcomes, translation, [synthesized]))
    expect(doc.libraries[0]).toMatchObject({ verifyAgrees: true, tslC3: { declarations: 6, endToEnd: 3 } })
    expect(doc.libraries[0]).not.toHaveProperty("verifyTslC3")
    expect(censusViolations(doc)).toEqual([])
  })

  it("fails the census when the census and verify count differently, or when a scored library was not verified", () => {
    const v = verifyOf(outcomes, translation)
    // verify's manifest refuses a declaration the census never saw: one definition, two numbers.
    v.manifest.refused.push({ decl: "v:h.ts#ghost" })
    const doc = one(v)
    expect(doc.libraries[0]).toMatchObject({ verifyAgrees: false, tslC3: { declarations: 6 }, verifyTslC3: { declarations: 7 } })
    // A verify that counts its own way also prints that count: the printed line is a second violation.
    expect(censusViolations(doc)).toEqual(["h@1: the census counts TSL-C3 3/6 and ts-lean verify 3/7: the one definition must give one number (H-15)", expect.stringMatching(/^h@1: ts-lean verify prints "verify: TSL-C3 \(H-15\): 3\/7 declarations/)])
    const unverified = one(null)
    expect(unverified.libraries[0]).toMatchObject({ tslC3: null, verifyAgrees: null })
    expect(unverified.summary).toMatchObject({ tslC3: null, endToEndLibraries: 0 })
    expect(censusViolations(unverified)).toEqual(["h@1: TSL-C3 not measured end to end (ts-lean verify --project produced no report)"])
    expect(renderGeneralityReport(unverified)).toContain("**TSL-C3 (H-15): not measured end to end**")
  })

  it("fails the census when the totals agree but the value/type breakdown differs", () => {
    const v = verifyOf(outcomes, translation)
    // verify lists the refused type C as a refused value: still 3/6 both ways, but one value too many and one type too few.
    v.manifest.refused = v.manifest.refused.map((r) => (r.decl === "t:h.ts#C" ? { decl: "v:h.ts#C" } : r))
    const doc = one(v)
    expect(doc.libraries[0]).toMatchObject({
      verifyAgrees: false,
      tslC3: { declarations: 6, endToEnd: 3, values: { frontRefused: 1 }, types: { refused: 1 } },
      verifyTslC3: { declarations: 6, endToEnd: 3, values: { frontRefused: 2 }, types: { refused: 0 } },
    })
    // A verify that counts its own way also prints that count: the printed line is a second violation.
    expect(censusViolations(doc)).toEqual(["h@1: the census counts TSL-C3 3/6 and ts-lean verify 3/6: the one definition must give one number (H-15)", expect.stringMatching(/^h@1: ts-lean verify prints "verify: TSL-C3 \(H-15\): 3\/6 declarations/)])
  })

  it("fails the census when the TSL-C3 line ts-lean verify printed is not the census's count, or is missing (the tool, not its files)", () => {
    const v = verifyOf(outcomes, translation)
    const expected = "verify: TSL-C3 (H-15): 3/6 declarations end to end (50.00 %): extracted, translated and Lean-typechecked, re-exports out of the denominator; values 2/3 (2 extracted, 2 translated; 1 refused by the front end, 0 by the translator); type-only 1/2 end to end (1 translated), 1 type declarations refused"
    expect(v.printed).toBe(expected)
    expect(one(v).libraries[0]).toMatchObject({ verifyAgrees: true })
    expect(one(v).libraries[0]).not.toHaveProperty("verifyPrinted")
    // What verify prints when it counts with an empty manifest (no refusals, no type spans): its files on disk still agree.
    const emptyManifest = `verify: ${tslC3Line(tslC3(reportDeclarations({ refused: [], typeSpans: [] }, v.declarations)))}`
    expect(emptyManifest).toContain("TSL-C3 (H-15): 2/2 declarations")
    const lying = one({ ...v, printed: emptyManifest })
    expect(lying.libraries[0]).toMatchObject({ verifyAgrees: false, verifyPrinted: emptyManifest, tslC3: { declarations: 6, endToEnd: 3 } })
    expect(lying.libraries[0]).not.toHaveProperty("verifyTslC3")
    expect(censusViolations(lying)).toEqual([`h@1: ts-lean verify prints ${JSON.stringify(emptyManifest)}, but the census counts ${JSON.stringify(expected)}: the one definition must give one number (H-15)`])
    const silent = one({ ...v, printed: null })
    expect(silent.libraries[0]).toMatchObject({ verifyAgrees: false, verifyPrinted: null })
    expect(censusViolations(silent)).toEqual([`h@1: ts-lean verify prints no TSL-C3 line, but the census counts ${JSON.stringify(expected)}: the one definition must give one number (H-15)`])
  })

  it("sums numerators and denominators over the scored libraries, never averages their rates", () => {
    const big = lib("big@1", { outcomes: [extracted("v:b.ts#a", "b.ts", 0), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => refused(`v:b.ts#r${i}`, "b.ts", 10 * i, 10 * i + 5, ["TSL-E208"]))], diagnostics: [], translation: [{ id: "v:b.ts#a", kind: "function", status: "emitted" }] })
    const small = lib("small@1", { outcomes: [extracted("v:s.ts#a", "s.ts", 0)], diagnostics: [], translation: [{ id: "v:s.ts#a", kind: "function", status: "emitted" }] })
    const doc = generalityCensus({ libraries: [big, small], groups: { scored: ["big@1", "small@1"], controls: [] }, header: {} })
    // 2/11 = 18.18 %, not the mean of 10 % and 100 %.
    expect(doc.summary.tslC3).toMatchObject({ endToEnd: 2, declarations: 11, rate: 0.1818 })
  })

  it("refuses to count one declaration twice", () => {
    const v = verifyOf(outcomes, translation)
    v.manifest.typeSpans.push({ decl: "t:h.ts#T" })
    expect(() => endToEndOf({ outcomes, verify: v })).toThrow(/t:h.ts#T is counted twice/)
  })

  it("the committed census: the census and ts-lean verify agree on each scored generality library (H-15 agreement)", () => {
    const committed = JSON.parse(readFileSync(".reports/tsl/census/generality/census.json", "utf8"))
    expect(committed.libraries.map((l: { name: string }) => l.name)).toEqual([...GENERALITY_GROUPS.scored])
    for (const l of committed.libraries) {
      expect(l.problem, l.name).toBeNull()
      expect(l.verifyAgrees, l.name).toBe(true)
      expect(l.tslC3.definition, l.name).toBe("H-15")
      expect(l.tslC3.declarations, l.name).toBe(l.declarations - l.reexport)
    }
    expect(committed.summary.endToEndLibraries).toBe(GENERALITY_GROUPS.scored.length)
    expect(committed.summary.tslC3.declarations).toBe(committed.libraries.reduce((n: number, l: { tslC3: { declarations: number } }) => n + l.tslC3.declarations, 0))
    expect(committed.summary.tslC3.endToEnd).toBe(committed.libraries.reduce((n: number, l: { tslC3: { endToEnd: number } }) => n + l.tslC3.endToEnd, 0))
    expect(censusViolations(committed)).toEqual([])
  })
})

/** T-P6-320 (D-32): the levels of a library with the comparison of the census, and the line that `ts-lean verify` prints. */
describe("the score of D-32", () => {
  const names = ["equal", "weak", "different", "calls", "refused"]
  const outcomes = [...names.map((n, i) => (n === "refused" ? refused(`v:h.ts#${n}`, "h.ts", 10 * i, 10 * i + 5, ["TSL-E208"]) : extracted(`v:h.ts#${n}`, "h.ts", 10 * i))), refused("t:h.ts#C", "h.ts", 80, 90, ["TSL-E121"])]
  const translation = names.slice(0, 4).map((n) => ({ id: `v:h.ts#${n}`, kind: "function", status: "emitted" }))
  const classMembers = [{ decl: "t:h.ts#C", members: [{ id: "v:h.ts#C.m" }] }]
  const ran = (name: string, verdict: string) => ({ id: `v:h.ts#${name}`, kind: "function", verdict, cases: 40, returned: verdict === "different" ? 39 : verdict === "weak" ? 3 : 40, threw: verdict === "weak" ? 37 : 0, answers: 2, outside: {}, differing: verdict === "different" ? 1 : 0, ...(verdict === "different" ? { reason: "on [0]" } : {}) })
  const library = () => {
    const base = lib("std-semver@f834d02", { outcomes, diagnostics: [], translation })
    const declarations = base.verify.declarations.map((d) => (d.id === "v:h.ts#calls" ? { ...d, deps: ["v:h.ts#different"] } : d))
    return { ...base, classMembers, verify: { ...base.verify, declarations, printedScore: scoreLineOf(outcomes, declarations, classMembers) as string | null }, againstNode: { ...base.againstNode, declarations: [ran("equal", "equal"), ran("weak", "weak"), ran("different", "different"), ran("calls", "equal")] } }
  }
  const census = (l: object, expectedFailures = {}) => generalityCensus({ libraries: [l as ReturnType<typeof library>], groups: { scored: ["std-semver@f834d02"], controls: [] }, header: {}, expectedFailures })
  it("counts what Node confirmed: not a weak comparison, not a difference, not one that calls what differs, and no member of a refused class", () => {
    const doc = census(library())
    expect(doc.libraries[0]!.score).toMatchObject({ rows: 6, members: 1, tested: 1, levels: { L0: 2, L2: 3, L3: 0, L4: 1 }, comparedWithNode: true })
    expect(doc.summary.score).toEqual(doc.libraries[0]!.score)
    expect(censusViolations(doc).filter((v) => v.includes("D-32"))).toEqual([])
    const report = renderGeneralityReport(doc)
    expect(report).toContain("): 1/6 functions, constants and own class members at level L3 or above (16.67 %)")
    expect(report).toContain("| std-semver@f834d02 | 6 | 1 | 2 | 0 | 3 | 0 | 1 | 0 | NOT KNOWN TO BE VALID: 1/6 = 16.67 % | 60.00 %: not reached |")
    expect(report.indexOf("TSL-C3 (D-32)")).toBeLessThan(report.indexOf("TSL-C3 (H-15)"))
  })
  it("the report and census.json say with each number what it is worth: not known without the plan, not valid while a program of the suites has a false statement", () => {
    const red = { "T-P6-1": ["a.ts#f"] }
    for (const [expected, valid, mark] of [[{}, null, "NOT KNOWN TO BE VALID"], [red, false, "NOT VALID"]] as const) {
      const doc = census(library(), expected)
      expect(renderGeneralityReport(doc)).toMatch(new RegExp(`^\\*\\*TSL-C3 \\(D-32\\), ${mark} \\(.*\\): 1/6 `, "m"))
      expect(renderGeneralityReport(doc)).toContain(`| ${mark}: 1/6 = 16.67 % |`)
      expect([doc.summary.score, doc.libraries[0]!.score].map((s) => (s as { readonly validity: ScoreValidity } | null)?.validity.valid)).toEqual([valid, valid])
    }
  })
  it("what the command prints has the mark before each number of the score, and it asks the plan, but for --check", () => {
    const repoRoot = mkdtempSync(join(tmpdir(), "tsl-census-plan-"))
    try {
      const tasks = join(repoRoot, ".plan/phases/P6/tasks")
      mkdirSync(tasks, { recursive: true })
      const plan = (status: string) => {
        writeFileSync(join(tasks, "T-P6-316-gate.md"), "---\nid: T-P6-316\nstatus: todo\ndepends_on: [T-P6-1]\n---\n")
        writeFileSync(join(tasks, "T-P6-1-false.md"), `---\nid: T-P6-1\nstatus: ${status}\n---\n`)
      }
      const printed = (check: boolean, expected = {}) => censusLines(census(library(), expected), { repoRoot, check }).filter((l) => l.includes("1/6"))
      plan("todo")
      expect(printed(false)).toEqual([expect.stringMatching(/TSL-C3 \(D-32\), NOT VALID \(open tasks about a false statement \(T-P6-1\)\): 1\/6 /), expect.stringMatching(/^  std-semver@f834d02: NOT VALID: 1\/6 = 16\.67 % at L3 or above; /)])
      expect(printed(true)).toEqual([expect.stringMatching(/TSL-C3 \(D-32\), NOT KNOWN TO BE VALID \(.*tsl-census\.mjs --corpus generality.*\): 1\/6 /), expect.stringMatching(/^  std-semver@f834d02: NOT KNOWN TO BE VALID: 1\/6 /)])
      plan("done")
      expect(printed(false)).toEqual([expect.stringMatching(/TSL-C3 \(D-32\), valid \(/), expect.stringMatching(/^  std-semver@f834d02: valid: 1\/6 /)])
      expect(printed(false, { "T-P6-2": ["a.ts#f"] })).toEqual([expect.stringContaining(", NOT VALID (programs"), expect.stringContaining(": NOT VALID: 1/6")])
    } finally {
      rmSync(repoRoot, { recursive: true, force: true })
    }
  })
  it("fails when ts-lean verify prints another score, or none", () => {
    const l = library()
    const said = (printedScore: string | null) => censusViolations(census({ ...l, verify: { ...l.verify, printedScore } })).filter((v) => v.includes("D-32"))
    expect(said(l.verify.printedScore)).toEqual([])
    expect(said(l.verify.printedScore!.replace("0/6", "1/6"))).toEqual([expect.stringMatching(/^std-semver@f834d02: ts-lean verify prints "verify: TSL-C3 \(D-32\), .*: 1\/6 .*, but the census counts "verify: TSL-C3 \(D-32\), .*: 0\/6 /)])
    expect(said(null)).toEqual([expect.stringContaining("ts-lean verify prints no line of the score")])
  })
  it("a library without a comparison has no score, and the line names it", () => {
    const doc = census({ ...library(), againstNode: null })
    expect(doc.libraries[0]!.score).toBeNull()
    expect(doc.summary.score).toBeNull()
    expect(renderGeneralityReport(doc)).toContain("**TSL-C3 (D-32): not measured.**")
    const two = generalityCensus({ libraries: [library(), { ...library(), name: "z@1", againstNode: null }] as ReturnType<typeof library>[], groups: { scored: ["std-semver@f834d02", "z@1"], controls: [] }, header: {} })
    expect(renderGeneralityReport(two)).toContain("; NOT COUNTED: z@1.**")
  })
})

/** T-P6-59 (D-17): the per-library count of extracted declarations resting on a located realm.6/7/8 reliance. */
describe("the realm-reliance column (T-P6-59)", () => {
  const outcomes = [
    extracted("v:r.ts#six", "r.ts", 0),
    extracted("v:r.ts#many", "r.ts", 20),
    extracted("v:r.ts#none", "r.ts", 40),
    extracted("v:r.ts#eight", "r.ts", 100),
    { decl: "t:r.ts#Klass", status: "extracted", codes: [], span: span("r.ts", 60, 70) },
    refused("v:r.ts#x", "r.ts", 80, 90, ["TSL-E208"]),
  ]
  const reliances = [
    { decl: "v:r.ts#six", assumption: "a:realm.6" },
    // Three reliances on realm.7 and one on realm.8: once per realm, once in the total.
    { decl: "v:r.ts#many", assumption: "a:realm.7" },
    { decl: "v:r.ts#many", assumption: "a:realm.7" },
    { decl: "v:r.ts#many", assumption: "a:realm.7" },
    { decl: "v:r.ts#many", assumption: "a:realm.8" },
    { decl: "v:r.ts#eight", assumption: "a:realm.8" },
  ]
  const translation = ["six", "many", "none", "eight"].map((n) => ({ id: `v:r.ts#${n}`, kind: "function", status: "emitted" }))
  const measured = (realmReliances: Reliance[]) => lib("r@1", { outcomes, diagnostics: [], translation, realmReliances })
  const doc = (l: { name: string; [measured: string]: unknown }) => generalityCensus({ libraries: [l], groups: { scored: ["r@1"], controls: [] }, header: {} })
  const figure = "3/4 (realm.5: 0, realm.6: 1, realm.7: 1, realm.8: 2)"

  it("counts declarations, not reliances: once per realm and once in the total, over the extracted values", () => {
    const census = doc(measured(reliances))
    expect(present(census.libraries[0]).realmReliance).toEqual({ extracted: 4, reliant: 3, realms: { "realm.5": 0, "realm.6": 1, "realm.7": 1, "realm.8": 2 } })
    expect(census.libraries[0]).not.toHaveProperty("verifyPrintedRealm")
    expect(censusViolations(census)).toEqual([])
    const report = renderGeneralityReport(census).split("\n")
    const header = report.find((l) => l.startsWith("| Library | Declarations"))!.split(" | ")
    const row = report.find((l) => l.startsWith("| r@1 | 6"))!.split(" | ")
    // Next to the score, in the column of its own header.
    expect(header.indexOf("Realm-reliant")).toBe(header.indexOf("TSL-C3 (H-15)") + 1)
    expect(row[header.indexOf("Realm-reliant")]).toBe(figure)
    expect(row).toHaveLength(header.length)
  })

  it("adds the column and never moves the score: the TSL-C3 count is the same with and without reliances", () => {
    const [withThem, without] = [doc(measured(reliances)), doc(measured([]))]
    expect(present(without.libraries[0]).realmReliance).toMatchObject({ extracted: 4, reliant: 0 })
    expect(present(withThem.libraries[0]).tslC3).toEqual(present(without.libraries[0]).tslC3)
    expect(withThem.summary).toEqual(without.summary)
  })

  it("fails the census when ts-lean verify prints another figure, or none", () => {
    const l = measured(reliances)
    const expected = `verify: realm reliances: ${figure} extracted declarations rest on a located realm.5, realm.6, realm.7 or realm.8 reliance, each counted once per realm and once in the total`
    expect(l.verify.printedRealm).toBe(expected)
    // A verify that counts reliances instead of declarations.
    const other = expected.replace("realm.7: 1", "realm.7: 3")
    const lying = doc({ ...l, verify: { ...l.verify, printedRealm: other } })
    expect(lying.libraries[0]).toMatchObject({ verifyPrintedRealm: other, verifyAgrees: true })
    expect(censusViolations(lying)).toEqual([`r@1: ts-lean verify prints ${JSON.stringify(other)}, but the census counts ${JSON.stringify(expected)}: the census and verify must report one figure (T-P6-59)`])
    for (const printedRealm of [null, undefined]) {
      expect(censusViolations(doc({ ...l, verify: { ...l.verify, printedRealm } }))).toEqual([`r@1: ts-lean verify prints no realm-reliance line, but the census counts ${JSON.stringify(expected)}: the census and verify must report one figure (T-P6-59)`])
    }
  })

  it("counts a control too, with no verify line to compare", () => {
    const census = generalityCensus({ libraries: [{ ...measured(reliances), verify: null }], groups: { scored: [], controls: ["r@1"] }, header: {} })
    expect(census.controls.libraries[0]).toMatchObject({ tslC3: null, realmReliance: { reliant: 3 } })
    expect(census.controls.libraries[0]).not.toHaveProperty("verifyPrintedRealm")
    expect(renderGeneralityReport(census)).toContain(`| not measured end to end | ${figure} |`)
  })

  it("refuses a reliance it cannot count: an unknown realm, or a declaration that is not an extracted value", () => {
    expect(() => doc(measured([{ decl: "v:r.ts#six", assumption: "a:realm.9" }]))).toThrow("v:r.ts#six relies on a:realm.9, which the count does not know")
    for (const decl of ["v:r.ts#x", "t:r.ts#Klass", "v:r.ts#ghost"]) expect(() => doc(measured([{ decl, assumption: "a:realm.7" }])), decl).toThrow(`${decl} relies on a:realm.7 but is not an extracted declaration`)
  })

  it("the committed census has the column for every measured library, scored and control", () => {
    const committed = JSON.parse(readFileSync(".reports/tsl/census/generality/census.json", "utf8"))
    const rows = [...committed.libraries, ...committed.controls.libraries].filter((l: { problem: string | null }) => l.problem === null)
    expect(rows.length).toBeGreaterThanOrEqual(GENERALITY_GROUPS.scored.length)
    for (const l of rows) {
      const { extracted: of, reliant, realms } = l.realmReliance
      if (l.tslC3 !== null) expect(of, l.name).toBe(l.tslC3.values.extracted)
      expect(reliant, l.name).toBeLessThanOrEqual(of)
      expect(reliant, l.name).toBeGreaterThanOrEqual(Math.max(...(Object.values(realms) as number[])))
      expect(l, l.name).not.toHaveProperty("verifyPrintedRealm")
    }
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
    expect(doc.summary).toMatchObject({ libraries: 1, declarations: 2, extracted: 1, tslC3: { endToEnd: 1, declarations: 2 }, endToEndLibraries: 1 })
    // A control is never counted end to end (controls are not scored), and has no verify report to agree with.
    expect(doc.controls.libraries[0]).toMatchObject({ tslC3: null, verifyAgrees: null })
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
    expect(present(e.typeInput.find((t: { name: string }) => t.name === "s@1")).uncheckedExtracted).toBe(1)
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

  it("does not count a JavaScript file that has itself checked, by the rule of the front end", () => {
    const root = mkdtempSync(join(tmpdir(), "tsl-census-pragma-"))
    try {
      // The paths of an extraction begin at the folder of the tsconfig, not at the repository.
      const library = "fixtures/generality/p@1"
      mkdirSync(join(root, library, "src"), { recursive: true })
      const text = {
        "src/checked.js": "// @ts-check\nexport const a = 1\n",
        "src/late.js": "/* about */\n// @ts-nocheck\n// @ts-check\nexport const b = 1\n",
        "src/plain.js": "export const c = 1\n",
        "src/block.js": "/* @ts-check */\nexport const d = 1\n",
        "src/below.js": "export const e = 1\n// @ts-check\n",
        "src/off.js": "// @ts-check\n// @ts-nocheck\nexport const f = 1\n",
      }
      for (const [file, content] of Object.entries(text)) writeFileSync(join(root, library, file), content)
      const outcomes = Object.keys(text).map((file) => extracted(`v:${file}#x`, file, 0))
      const checkedFiles = checkedFilesOf(root, `${library}/tsconfig.ts-lean.json`, [...outcomes, { decl: "v:gone", status: "refused", codes: [] }])
      expect(checkedFiles).toEqual(["src/checked.js", "src/late.js"])
      const counted = (o: typeof outcomes, options: object, tscErrors = 0) =>
        typeInputOf({ ...lib("p@1", { outcomes: o, diagnostics: [] }), typeInput: { compilerOptions: { strict: true, allowJs: true, ...options }, tscErrors, checkedFiles } }, "controls").uncheckedExtracted
      expect(counted(outcomes.slice(0, 1), {})).toBe(0)
      expect(counted(outcomes.slice(2, 3), {})).toBe(1)
      expect(counted(outcomes, {})).toBe(4)
      expect(counted(outcomes, {}, 1)).toBe(6)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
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
    JSON.parse(outputOf("git", ["show", `${SOURCE_COMMIT}:.reports/tsl/census/generality/census.json`])) as {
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
