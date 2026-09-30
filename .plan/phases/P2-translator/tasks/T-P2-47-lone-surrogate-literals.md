---
id: T-P2-47
title: "A string literal holding a lone surrogate is emitted as a Lean string literal, where the surrogate becomes U+FFFD: a silent miscompilation"
phase: P2
lane: translate
status: done
owner: omp-translate-47
claimed_at: "2026-09-30T12:00:00Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/unions.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/tsir/src/value.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-48-checker-string-fidelity.md"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/fixtures/lone-surrogate-literals/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-47 — Lone surrogates in string literals

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Found by:** the T-P2-39 review (omp-reviewer, 2026-09-30), thrown-value probes.

## Goal

A string literal of the source is emitted as the exact sequence of UTF-16 code units JavaScript gives it, lone surrogates included, everywhere a literal is emitted (expressions, `switch` cases, enum/literal-union members, oracle decoders), or the declaration is refused with a located code.

## Why (measured, real pipeline, real Lean)

`expr.ts` emits a string literal as `TsLean.JsString.ofUtf16 "<lit>"`. A Lean string literal cannot hold a lone surrogate; the emitted file carries U+FFFD instead:

```ts
export function surrogateEq(s: string): boolean {
  return s === "\uD800"
}
```

`surrogateEq("\uD800")`: Node `true`, Lean `false` — SILENT (extracted, elaborates). `throw "\uD800x"` is thrown as `"�x"` (Node's DRT capture: `{"utf16":[55296,120]}`). The model's `JsString` holds the units exactly (a parameter carrying the same string agrees), so only the literal emission is wrong.

## Instructions

1. When a literal has a lone surrogate (`hasLoneSurrogate`, `@ts-lean/tsir`), emit `(TsLean.JsString.ofUnits #[…])` (or a `{ units := #[…] }` term) with the exact units; audit every literal emission site (`lit(...)`, `JSON.stringify` into Lean text, enum members, oracle key decoders).
2. Tests: the probe above, a `switch` on a lone-surrogate case, a thrown literal compared with the DRT encoder's JSON, a literal-union member, each against Node in real Lean.

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: reviewer harness (extract → emit → `lake env lean` `#guard` vs Node) on the T-P2-39/41 review stack; the literal emission is unchanged from main (`expr.ts` `case "str"`).

### 2026-09-30T15:00Z · omp-translate-47 · in-progress → review
- Did: one emission function for a JS string, `jsStringTerm` (print.ts): a well-formed string stays `(TsLean.JsString.ofUtf16 "<lit>")` (byte-identical text; `escapeString` now also the only Lean-string escaper, JSON.stringify's `\b`/`\f`/`\uXXXX` no longer reach Lean), a string with a lone surrogate is `(TsLean.JsString.ofUnits #[55296, 120])` (decimal: the name-capture validator reads `0xD800` as a name). `printLit` throws an internal error on a lone surrogate (`leanStringLiteral`), so no path can write U+FFFD silently. Enum docstrings go through `docCommentText` (lone surrogate as `\u{D800}`, `/-`/`-/` broken apart).
- Found and fixed beyond the literal emission (all measured): (1) the TS 7 API decodes node `text` per segment with a `TextDecoder` lacking `ignoreBOM` (typescript@7.0.2 `dist/api/node/wtf8.js`), so `"\uFEFF"` reached TSIR as `""` and `"\uD800\uFEFF"` as `"\uD800"` — SILENT; literal text is now cooked from the source (`packages/front/src/lower/literal-text.ts`, ECMA-262 SV/TV, template CR/CRLF → LF; legacy octal falls back to the API text) for string literals, no-substitution templates and template head/middle/tail. (2) checker strings (literal type values, property names) carry a lone surrogate as U+FFFD (`"\uD801"` → three U+FFFD): a literal type typed at its own literal node takes the cooked node text (`exactLiteralAt`); any other checker string holding U+FFFD is refused (TSL-E100 literal/property, TSL-E103 literal-union member or tag, messages say why) — before, a tag `kind: "\uD801"` made `tsTag` return three U+FFFD while `x.kind === "\uD801"` compared exact units: SILENT false. (3) `toJson` (tsl-value) serialized a lone-surrogate string's `{utf16}` by code points (an astral char became one unit > 0xFFFF, rejected by `fromJson`): now code units.
- Audit (every place a TS string reaches Lean text): expression literals, `switch` case labels (via `emitExpr` of the case literal), template parts, ToString constants (`stringPart`), narrowed `_tag` reads, `tagEq` type tests, union `tsTag` → `jsStringTerm`; enum member values are `JsString` literals from expressions (and `abbrev … := JsString`), member list only in the docstring → `docCommentText`; oracle `leanStr` (literal types, enum members, field names, variant tags) already refuses a lone surrogate (loud, `Refused` → "no oracle"), unchanged (oracle.ts is T-P4-11's; removed from touches); record field / object keys are Lean names (T-P2-46), property names with U+FFFD refused here; source maps / TSIR goldens are JSON (`JSON.stringify` escapes lone surrogates, lossless); refusal comments carry `JSON.stringify`-escaped text; `stringPart` option `none` constant through `leanStringLiteral`.
- Acceptance: `pnpm vitest run packages/translate/test/lone-surrogate-literals.test.ts` → 3 passed: 124 `#guard` rows agree with fresh Node in real Lean (13 probe strings — lone high/low, `\uDBFF`, a pair, U+FFFD, NUL, BOM, combining + precomposed, astral, half pair, empty, ASCII — × eqHigh/eqLow/eqFffd/bom/combining/switchLone/concatHigh/template; eqPairHalves, lenMixed, lenAstral (escape and source), reversedPair, nul, controls, bomLead, bomAfterLone; `Set.has` with 4 key sets; `throwLone` vs the DRT capture `{"utf16":[55296,120]}`; `JsMap` with lone/FFFD keys: size and 4 gets), `Mark`/`Shape` and their 4 functions refused TSL-E103, emitted text well-formed with exactly the 2 genuine U+FFFD. Failing-first (main's emitter + front, same guards): 42 guards fail (bom, concatHigh ×13, eqHigh, eqLow, hasKey, switchLone, template ×13, throwLone, …) and the toJson row fails (`[55296,128512,120]`).
- Gates (load avg 42–75, unrelated processes): `pnpm check` → exit 0 (first run: `packages/smt/test/check-isolation.test.ts` timed out at 120 s under load 42 and name-capture flagged `0xD800`; fixed the latter, re-run all green); `pnpm tsc -p packages/tsconfig.json` → 0; `scripts/gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids}.mjs --check` twice → all 0 (corpus, goldens, loop examples byte-identical: no Lean output change); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 0; `node scripts/check-lean-axioms.mjs` TsLean / TsLeanCorpus / TsLeanProofs / TsLean.Examples → 0; `pnpm ts-lean verify --gate --report <scratchpad> --digest packages/cli/test/golden/corpus.report.digest.json` → 0, digest unchanged; `node scripts/check-plan.mjs` → 0. Proof statements untouched (no emitted definition changed).
- Touches: added front (`types.ts`, `lower/expr.ts`, `lower/literal-text.ts`), `unions.ts`, `packages/tsir/src/value.ts` (the audit's findings; no in-flight task touches them); removed `oracle.ts` (not changed; avoids the T-P4-11 overlap).
- Open: T-P2-48 (filed): recover literal-union members / tags / property names the checker reports with U+FFFD from their declaring nodes instead of refusing. `Map` methods stay opaque externals (the Map rows run `JsMap` with emitted key terms).

### 2026-09-30 · omp-reviewer-3 · review → done
- Rebased on main a397c5a7 (after T-P4-11; clean). With T-P4-11's `keyKind`, enum/literal members reach the oracle through `leanStr`, which refuses a lone surrogate (loud, "no oracle"), and the front refuses a member reported with U+FFFD (TSL-E103) before that.
- Reviewer probe (own fixture, extract → emit → real Lean `#eval` against fresh Node, astral/BOM characters placed before the literals to shift UTF-8 vs UTF-16 offsets): 34 rows, 34 agree — `"﻿"` (escape) and a raw BOM-only literal, raw BOM then `\uD800`, a pair split across `+` (value and `=== "😀"`), templates with a lone surrogate in head/middle/tail (argument lone or not; `tHead("\uDC00")` recombines into U+10000 as in Node), a template of raw BOMs around substitutions, `switch` with labels `"\uDFFF"`, `"𐀀"`, raw-BOM+`\uD800`, `"\uD800"` (7 scrutinees incl. U+FFFD → default), `\x41\u{1F600}\0'\"\\\v` plus a line continuation, a single-quoted literal with `\'` and a lone surrogate, raw LS/PS inside a string, a BOM-tagged literal union (`b === "﻿x"`, value out) and a BOM-tagged discriminated union (tag read, tag compare), `"\uD800𐀀\uDC00".length`, a thrown template ending in a lone surrogate vs the DRT capture `{"utf16":[120,49,55296]}`. Refused, no silent path: the union with tag `kind: "\uDC00"` and its reader, TSL-E103. Loud on this branch (T-P2-46's scope and T-P2-49): a constructor or record field whose NAME holds a BOM or a lone surrogate does not parse; `o["﻿a"]` emits `Array.atIndex`.
- Audit (every place a TS-originated string reaches Lean text): `printLit` → `leanStringLiteral` (throws on a lone surrogate); expression literals, template parts, switch labels, `tagEq`, narrowed tag reads, union `tsTag`, ToString constants → `jsStringTerm`; the option-`none` constant → `leanStringLiteral`; enum docstrings → `docCommentText`; oracle `leanStr` refuses lone surrogates; the remaining `JSON.stringify` uses in `packages/translate/src` are map keys, internal-error texts and a refusal detail on a `--` line (newlines replaced, lone surrogates escaped by JSON). None bypasses the escape. The decimal `ofUnits` spelling is sound: a decimal numeral is one token for Lean and for the name-capture validator (`0xD800` was read as `0` plus a name `xD800`).
- Residual (filed as a follow-up after the T-P2-46 probe): the front still reads some string-literal NODE texts over the BOM-dropping wire — object-literal property names (`propertyNameText`), destructuring keys and the Effect adapter's `stringLiteral` (service keys, `Data.TaggedError`/`catchTag` tags).
- Gates on the rebased branch: `pnpm check` → exit 0 (12 min 23 s, load 12 → 70; 151 files / 4138 tests); tsc → 0; `gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids}.mjs --check` twice → byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; main's `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples/TsLeanCorpus.Oracle → clean; `verify --gate --digest …` → pass, digest unchanged; check-registries/links/ccr/dod-table → 0; check-plan → 0.
- Decision: approved, merged.
