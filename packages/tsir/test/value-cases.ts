// Shared definition of the tsl-value/0 golden corpus (EL-COMP-009): the
// cases, the canonical documents, and the Lean mirror renderer. Imported by
// `value.test.ts` (which checks freshness and behavior) and by
// `update-value-golden.mjs` (which regenerates the committed files).
import { TSL_VALUE_FORMAT, toJson } from "../src/value.ts"
import type { TslValue } from "../src/value.ts"

// The golden corpus shared with the Lean side (EL-COMP-009). Each case pairs
// a canonical JSON encoding with the Lean term the Lean decoder must produce;
// `leanEncode` overrides the re-encoding expectation on the Lean side for the
// `{shared}` case, whose resolved root the Lean decoder returns flattened.
export interface GoldenCase {
  readonly name: string
  readonly value: TslValue
  readonly json: unknown
  readonly leanTerm: string
  readonly leanEncode?: string
}

export const CASES: readonly GoldenCase[] = [
  {
    name: "int_positive",
    value: { k: "int", digits: "5" },
    json: { int: "5" },
    leanTerm: "(TslValue.int 5)",
  },
  {
    name: "int_negative",
    value: { k: "int", digits: "-42" },
    json: { int: "-42" },
    leanTerm: "(TslValue.int (-42))",
  },
  {
    name: "int_beyond_safe_range",
    value: { k: "int", digits: "1180591620717411303424" },
    json: { int: "1180591620717411303424" },
    leanTerm: "(TslValue.int 1180591620717411303424)",
  },
  {
    name: "neg_zero",
    value: { k: "negZero" },
    json: { negZero: true },
    leanTerm: "TslValue.negZero",
  },
  {
    name: "frac",
    value: { k: "frac", decimal: "0.5" },
    json: { frac: "0.5" },
    leanTerm: "(TslValue.frac .oneHalf)",
    // Lean writes the exact value of the double, not its shortest text.
    leanEncode: '{"frac":"5e-1"}',
  },
  {
    name: "frac_negative",
    value: { k: "frac", decimal: "-3.5" },
    json: { frac: "-3.5" },
    leanTerm: "(TslValue.frac ⟨true, 3, 0⟩)",
    leanEncode: '{"frac":"-35e-1"}',
  },
  {
    name: "frac_rounded",
    value: { k: "frac", decimal: "36e-1" },
    json: { frac: "36e-1" },
    leanTerm: "(TslValue.frac ⟨false, 4053239664633446, 50⟩)",
    leanEncode: '{"frac":"3600000000000000088817841970012523233890533447265625e-51"}',
  },
  { name: "nan", value: { k: "nan" }, json: "NaN", leanTerm: "TslValue.nan" },
  { name: "pos_inf", value: { k: "posInf" }, json: "+Inf", leanTerm: "TslValue.posInf" },
  { name: "neg_inf", value: { k: "negInf" }, json: "-Inf", leanTerm: "TslValue.negInf" },
  { name: "bool_true", value: { k: "bool", value: true }, json: true, leanTerm: "(TslValue.bool true)" },
  { name: "undef", value: { k: "undef" }, json: { undef: true }, leanTerm: "TslValue.undef" },
  { name: "null", value: { k: "null" }, json: { null: true }, leanTerm: "TslValue.null" },
  // T-P6-632: a `Date` is its time value; the ends of the range and the invalid one.
  { name: "date_epoch", value: { k: "date", time: "0" }, json: { date: "0" }, leanTerm: "(TslValue.date (some 0))" },
  { name: "date_largest", value: { k: "date", time: "8640000000000000" }, json: { date: "8640000000000000" }, leanTerm: "(TslValue.date (some 8640000000000000))" },
  { name: "date_smallest", value: { k: "date", time: "-8640000000000000" }, json: { date: "-8640000000000000" }, leanTerm: "(TslValue.date (some (-8640000000000000)))" },
  { name: "date_invalid", value: { k: "date", time: null }, json: { date: "NaN" }, leanTerm: "(TslValue.date none)" },
  {
    name: "str_plain",
    value: { k: "str", value: "tsl-value" },
    json: "tsl-value",
    leanTerm: '(TslValue.str (JsString.ofString "tsl-value"))',
  },
  {
    name: "str_unicode",
    value: { k: "str", value: "a😀b — héllo" },
    json: "a😀b — héllo",
    leanTerm: '(TslValue.str (JsString.ofString "a😀b — héllo"))',
  },
  {
    name: "utf16_lone_surrogate",
    value: { k: "str", value: "\ud800A" },
    json: { utf16: [0xd800, 65] },
    leanTerm: "(TslValue.str (JsString.ofUnits #[55296, 65]))",
  },
  // T-BUG-03/T-P4-12: a string spelled exactly like a number sentinel shares
  // its bare JSON with that sentinel, so it canonically encodes as {utf16}.
  // `value` is the one in-memory string (`str`); `leanTerm` is the Lean `.str`
  // form, so the Lean mirror's encoder guard exercises the `toJsonWith` arm
  // (not just the decoder).
  {
    name: "str_spelled_nan",
    value: { k: "str", value: "NaN" },
    json: { utf16: [78, 97, 78] },
    leanTerm: '(TslValue.str (JsString.ofString "NaN"))',
  },
  {
    name: "str_spelled_pos_inf",
    value: { k: "str", value: "+Inf" },
    json: { utf16: [43, 73, 110, 102] },
    leanTerm: '(TslValue.str (JsString.ofString "+Inf"))',
  },
  {
    name: "str_spelled_neg_inf",
    value: { k: "str", value: "-Inf" },
    json: { utf16: [45, 73, 110, 102] },
    leanTerm: '(TslValue.str (JsString.ofString "-Inf"))',
  },
  {
    name: "str_spelled_nan_in_rec",
    value: { k: "rec", fields: [["s", { k: "str", value: "NaN" }] as const] },
    json: { rec: [["s", { utf16: [78, 97, 78] }]] },
    leanTerm: '(TslValue.recV [("s", TslValue.str (JsString.ofString "NaN"))])',
  },
  {
    // The string and then the real NaN sentinel: the two must not be confused.
    name: "str_spelled_inf_in_arr",
    value: { k: "arr", items: [{ k: "str", value: "+Inf" }, { k: "nan" }] },
    json: { arr: [{ utf16: [43, 73, 110, 102] }, "NaN"] },
    leanTerm: "(TslValue.arr [TslValue.str (JsString.ofString \"+Inf\"), TslValue.nan])",
  },
  {
    name: "str_spelled_nan_map_key",
    value: { k: "map", entries: [[{ k: "str", value: "NaN" }, { k: "int", digits: "1" }] as const] },
    json: { map: [[{ utf16: [78, 97, 78] }, { int: "1" }]] },
    leanTerm: '(TslValue.mapV [(JsKey.str (JsString.ofString "NaN"), TslValue.int 1)])',
  },
  {
    name: "arr_nested",
    value: { k: "arr", items: [{ k: "int", digits: "1" }, { k: "nan" }, { k: "arr", items: [] }] },
    json: { arr: [{ int: "1" }, "NaN", { arr: [] }] },
    leanTerm: "(TslValue.arr [TslValue.int 1, TslValue.nan, TslValue.arr []])",
  },
  {
    name: "rec_ordered",
    value: {
      k: "rec",
      fields: [
        ["id", { k: "int", digits: "7" }] as const,
        ["name", { k: "str", value: "ann" }] as const,
      ],
    },
    json: { rec: [["id", { int: "7" }], ["name", "ann"]] },
    leanTerm: '(TslValue.recV [("id", TslValue.int 7), ("name", TslValue.str (JsString.ofString "ann"))])',
  },
  // T-P6-430: a key of a thrown dictionary may hold a lone surrogate, and a Lean `String` may not.
  {
    name: "rec_lone_surrogate_name",
    value: { k: "rec", fields: [["a\ud800", { k: "int", digits: "7" }] as const, ["b", { k: "undef" }] as const] },
    json: { rec: [[{ utf16: [97, 0xd800] }, { int: "7" }], ["b", { undef: true }]] },
    leanTerm: '(TslValue.dictV [(JsString.ofUnits #[97, 55296], TslValue.int 7), (JsString.ofString "b", TslValue.undef)])',
  },
  {
    name: "shared_under_a_lone_surrogate_name",
    value: { k: "shared", slots: [{ k: "int", digits: "9" }], root: { k: "rec", fields: [["\ud800", { k: "ref", slot: 0 }] as const] } },
    json: { shared: { slots: [{ int: "9" }], root: { rec: [[{ utf16: [0xd800] }, { ref: 0 }]] } } },
    leanTerm: "(TslValue.dictV [(JsString.ofUnits #[55296], TslValue.int 9)])",
    leanEncode: '{"rec":[[{"utf16":[55296]},{"int":"9"}]]}',
  },
  {
    name: "map_ordered",
    value: {
      k: "map",
      entries: [
        [{ k: "int", digits: "1" }, { k: "str", value: "one" }] as const,
        [{ k: "str", value: "a" }, { k: "int", digits: "2" }] as const,
      ],
    },
    json: { map: [[{ int: "1" }, "one"], ["a", { int: "2" }]] },
    leanTerm:
      '(TslValue.mapV [(JsKey.num (JsNum.int 1), TslValue.str (JsString.ofString "one")), ' +
      '(JsKey.str (JsString.ofString "a"), TslValue.int 2)])',
  },
  {
    name: "set_ordered",
    value: {
      k: "set",
      values: [{ k: "int", digits: "1" }, { k: "str", value: "a" }],
    },
    json: { set: [{ int: "1" }, "a"] },
    leanTerm: '(TslValue.setV [JsKey.num (JsNum.int 1), JsKey.str (JsString.ofString "a")])',
  },
  {
    name: "variant_tagged",
    value: { k: "variant", tag: "some", value: { k: "int", digits: "3" } },
    json: { variant: ["some", { int: "3" }] },
    leanTerm: '(TslValue.variant "some" (TslValue.int 3))',
  },
  {
    name: "shared_slots",
    // The TS decoder keeps the envelope (refs validated, not substituted);
    // the Lean decoder returns the resolved root (see `leanEncode`).
    value: {
      k: "shared",
      slots: [{ k: "int", digits: "9" }, { k: "rec", fields: [["v", { k: "ref", slot: 0 }] as const] }],
      root: { k: "arr", items: [{ k: "ref", slot: 0 }, { k: "ref", slot: 1 }] },
    },
    json: {
      shared: {
        slots: [{ int: "9" }, { rec: [["v", { ref: 0 }]] }],
        root: { arr: [{ ref: 0 }, { ref: 1 }] },
      },
    },
    leanTerm: '(TslValue.arr [TslValue.int 9, TslValue.recV [("v", TslValue.int 9)]])',
    // The Lean decoder returns the resolved root; its re-encoding is the
    // flattened array, not the envelope.
    leanEncode: '{"arr":[{"int":"9"},{"rec":[["v",{"int":"9"}]]}]}',
  },
]

/** The shared reject list (spec 009 §6): every entry must make the TS
 * `fromJson` throw `TslValueError` and the Lean `fromJsonString` return
 * `none`; the Lean mirror carries one `#guard … isNone` per entry. */
export const REJECTS: readonly unknown[] = [
  { int: "007" },
  { int: "-0" },
  { int: "+1" },
  { int: "" },
  { int: "-" },
  { int: "-01" },
  { int: 1 },
  { negZero: 1 },
  { negZero: false },
  { undef: false },
  { undef: 1 },
  { null: false },
  { date: "8640000000000001" },
  { date: "-8640000000000001" },
  { date: "-0" },
  { date: "01" },
  { date: "1.5" },
  { date: "" },
  { date: "nan" },
  { date: 0 },
  { date: null },
  { frac: 1 },
  { frac: "" },
  { frac: "1.0" },
  { frac: "0" },
  { frac: "1e999" },
  { frac: " 0.5" },
  { frac: "0x1p-1" },
  { frac: "NaN" },
  { utf16: [70000] },
  { utf16: [-1] },
  { utf16: [1.5] },
  { utf16: "ab" },
  { int: "1", x: 2 },
  {},
  { bogus: true },
  null,
  [1],
  3,
  { ref: -1 },
  { ref: 1.5 },
  { shared: { slots: [{ ref: 0 }], root: { int: "1" } } },
  { shared: { slots: [{ ref: 1 }, { int: "1" }], root: { ref: 0 } } },
  { shared: { slots: [], root: { ref: 0 } } },
  { shared: { slots: [], root: { int: "1" }, x: 1 } },
  { shared: { slots: [{ shared: { slots: [], root: { int: "1" } } }], root: { ref: 0 } } },
  { rec: [["a"]] },
  { rec: [[1, { int: "1" }]] },
  { rec: [[{ int: "1" }, { int: "1" }]] },
  { rec: [[{ utf16: ["a"] }, { int: "1" }]] },
  { rec: [[{ shared: { slots: [], root: "a" } }, { int: "1" }]] },
  { variant: ["a"] },
  { arr: { int: "1" } },
]

export const GOLDEN_PATH = new URL("./value.golden.json", import.meta.url)
export const LEAN_MIRROR_PATH = new URL("../../../lean/TsLean/Tests/Value.lean", import.meta.url)

export const leanEscape = (s: string): string => s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')

/** Render the Lean mirror guards for the golden cases; generated and checked
 * so both decoders stay pinned to the same corpus. */
export function renderLeanMirror(cases: readonly GoldenCase[]): string {
  const lines: string[] = [
    "import TsLean.Value",
    "",
    "/-!",
    "Value: Lean mirror of `packages/tsir/test/value.golden.json` (EL-COMP-009).",
    "",
    "Auto-generated by the explicit script `packages/tsir/test/update-value-golden.mjs`; do not edit.",
    "Each case gets two guards: decoding the canonical JSON and re-encoding",
    "it compresses to the expected string, and encoding the decoded term",
    "reproduces it — a TS/Lean decoder disagreement fails `lake build`.",
    "-/",
    "",
    "namespace TsLean.Tests.Value",
    "",
    "open TsLean",
    "",
  ]
  for (const c of cases) {
    const jsonText = JSON.stringify(c.json)
    const expected = c.leanEncode ?? jsonText
    lines.push(`-- ${c.name}`)
    lines.push(
      `#guard (TslValue.fromJsonString "${leanEscape(jsonText)}").map ` +
        `(fun v => (TslValue.toJson v).compress) = some "${leanEscape(expected)}"`,
    )
    lines.push(
      `#guard (TslValue.toJson ${c.leanTerm}).compress = "${leanEscape(expected)}"`,
    )
  }
  lines.push("", "-- rejects: the shared reject list, every entry fails to decode")
  for (const r of REJECTS) {
    lines.push(`#guard (TslValue.fromJsonString "${leanEscape(JSON.stringify(r))}").isNone`)
  }
  lines.push("", "end TsLean.Tests.Value", "")
  return lines.join("\n")
}

export const GOLDEN_DOCUMENT =
  JSON.stringify(
    { format: TSL_VALUE_FORMAT, cases: CASES.map((c) => ({ name: c.name, json: c.json })), rejects: REJECTS },
    null,
    2,
  ) + "\n"

export const LEAN_MIRROR_DOCUMENT = renderLeanMirror(CASES)
