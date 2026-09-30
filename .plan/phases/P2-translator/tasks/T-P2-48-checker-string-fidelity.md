---
id: T-P2-48
title: "Literal-union members, tags and property names the checker reports with U+FFFD are refused (T-P2-47): recover their exact units from the declaring nodes"
phase: P2
lane: front
status: done
owner: null
claimed_at: "2026-09-30T18:00:00Z"
size: M
priority: normal
depends_on: [T-P2-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/checker-string-fidelity/**"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-48 — Checker string fidelity

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-47 (omp-translate-47, 2026-09-30), lone-surrogate and BOM probes.

## Goal

Every string the front-end takes from the checker API (a string literal type's `value`, a property symbol's `name`, a discriminant tag) is the exact UTF-16 code-unit sequence of the source, or the declaration is refused with a located code.

## Why (measured, typescript@7.0.2, real pipeline)

Checker strings (a literal type's `value`, a property name) arrive with a lone surrogate replaced by U+FFFD (`"\uD801"` as three U+FFFD); a leading U+FEFF survives there (probed: a `{ kind: "\uFEFFa" }` tag keeps it). The AST side is different: node `text` is decoded per segment by `Wtf8Decoder` (`dist/api/node/wtf8.js`, a `TextDecoder` without `ignoreBOM`, `node.js:285`), which drops a leading U+FEFF — T-P2-47 fixed that by cooking literal text from the source (`lower/literal-text.ts`).

T-P2-47 refuses (LOUD) every checker string holding U+FFFD that is not typed at its own literal node (`checkerTextIsExact`: TSL-E100 / TSL-E103). That refusal is over-broad: a literal union `"\uD800" | "ok"`, a tag `kind: "\uD801"`, a property named `"\uD800"`, and any of these holding a genuine U+FFFD, are refused where the source determines them exactly.

## Instructions

1. Recover the exact value from the declaring node: a union member's `LiteralType` node (`memberNodes` of the literal-union / `mapDiscriminatedUnion` paths; members are a set, so an order-free match of the inexact checker values against the cooked node texts suffices), a tag property's declaration type node, a quoted property name node (`exactLiteralText`). Refuse only where no node determines the value.
2. Tests: `"\uD800"`, `"\uFFFD"`, `"\uFEFFa"` as literal-union members, tags and property names, each through extract→emit→`lake env lean` against Node; the corpus byte-identical.

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-translate-47 · created
- Probe: `packages/translate/test/fixtures/lone-surrogate-literals/input.ts` (`Mark`, `Shape`: refused TSL-E103 on T-P2-47); the BOM drop reproduced on `"﻿"` expression literals before T-P2-47's source cooking.

### 2026-09-30T19:20Z · claude-impl-48 · in-progress → review
- Did: `packages/front/src/types.ts` — a string literal type's exact value comes from the source literals of that type, by checker type id (`exactLiteralIndex`: every `LiteralType` node and every string-literal EXPRESSION whose checker image is inexact, typed in one batch per file; fresh and regular ids; a same-id disagreement is `null` → refused; built lazily per checker on the first inexact literal, so clean projects never walk). Measured on typescript@7.0.2: `"\uD800"`, `"\uDC00"`, `"\uFFFD\uFFFD\uFFFD"` are three literal types (distinct ids) all reported as three U+FFFD; a `LiteralType` node's type id equals the union member's / tag's; `"…" as const` gives the regular id. A property name comes from the name node of every declaration of its symbol (`exactPropertyName`: quoted names cooked, computed names through their string literal type; all must agree and have the checker's name as image). Wired into literal unions, tags, the literal branch of `mapType`, the enum initializer check, and property names on the record, interface, intersection and union-member paths (the union-member refusal now goes through the transaction; before it returned with the union's name still pre-registered). `checkerImage` = the API's image (lone surrogate → three U+FFFD). `exactLiteralAt` (T-P2-47) removed: the index is keyed by type id, not by whatever node `at` is. `propertyNameOf` cooks quoted names (the API `text` drops a leading BOM); a computed name in an alias type literal falls back to the checker path. The Schema initializer TEXT path is fixed. Before, `Schema.Literal("…")` took the body between the quotes raw, so `"\uD800"` became six characters and `"a\"b"` had a backslash. The splitters ignored escapes, and main crashed with `capitalize(undefined)` on the fixture's `"a\"b,c"`. Now: `cookQuotedLiteral` (literal-text.ts) cooks, the splitters honour escapes, and a quoted struct key is cooked (identifier keys are unchanged; anything else is outside the subset). `mono.ts` pairs formal/actual properties by exact name for inference; an unrecoverable name leaves the tuple uninferred (the call is refused). Before, `"\uDC00": T` paired with the actual's `"\uD800": number`, and `second({"\uD800": 1, "\uDC00": s, y: s})` was instantiated `second__num` for TypeScript's `T = string`. Loud on this fixture (Lean type mismatch), but a wrong inference. `packages/translate/src/types.ts` `declName` now spells every unit outside `[A-Za-z0-9_]` as `ᵤXXXX`, a Lean identifier character, so the name stays plain and composes. The spelling is injective. Before, `_` for each merged `Shape\uD801`/`Shape\uDC01`/`Shape\uFFFD`/`Shape\uFEFFk` into `Record_Shape_` (loud "already declared"). No corpus or TSIR decl name has such a unit, so the output is byte-identical.
- Acceptance: `pnpm vitest run packages/translate/test/checker-string-fidelity.test.ts` → 294 `#guard` rows agree with fresh Node in real Lean (`lake env lean`). The rows cover the literal union `Mark` (7 members: `\uD800`, `\uDC00`, `\uFFFD`, three U+FFFD, `\uFEFFa`, `a`, a pair) through value, `===` against 17 probes, length, a literal compare and a `switch`; `Shape` tags `\uD801`/`\uDC01`/`\uFFFD`/`\uFEFFk` (tag read, `===` × 17, narrowing); an `as const`-only tag; records whose fields are `\uD800`/`\uDC00`/`\uFFFD`/three U+FFFD/computed `[K]`; an inline type literal `\uDFFF`/`\uD83D`; the generic `second`; a quoted name typed by a same-image literal (`Crossed`); and the Schema union `Pick` (`\uD800`, `a\"b,c`, `'\uFEFFx'`, key `"k\u0065y"`) through tag read, `===` × 17 and narrowing. Refused, located (TSL-E100, input.ts lines 82–85): `Spliced` (a template literal type's value no literal spells) with its use, and `Mapped` (a mapped type's property, no declaration) with its use. `packages/front/test/checker-string-fidelity.test.ts` → 4 passed (exact TSIR members / tags / field names, `checkerImage`, `cookQuotedLiteral` incl. 7 malformed inputs, the located refusals). `lone-surrogate-literals.test.ts` (T-P2-47) updated: `Mark`/`Shape` and their 4 functions are now extracted, with 19 new Node rows (143 total), and nothing is refused. Failing-first (main's front/translate sources): the fixture crashes extraction (Schema). With input.ts alone, main refuses 21 declarations (TSL-E103/E303/E214), and `Keys` extracts with six fields all named three U+FFFD.
- Gates (load 8–22): `pnpm check` → exit 0 (154 files / 4147 tests; a first run failed only `packages/smt/test/check-isolation.test.ts`: Z3 returned `unknown` at the 120 s budget under load, the flake T-P2-47 recorded; the re-run was all green); `pnpm tsc -p packages/tsconfig.json` → 0; `scripts/gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids}.mjs --check` twice → all 0 (corpus Lean and goldens byte-identical, so no proof statement can change: no pp.all diff needed); `pnpm ts-lean verify --gate --report <scratchpad> --digest packages/cli/test/golden/corpus.report.digest.json` → pass, digest unchanged (323 decls, 248 built, 595 PROVEN); lake builds via `pnpm check` (TsLean, TsLeanCorpus, TsLeanProofs, Examples, tsl-oracle) ok; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples → clean; `check-registries`/`check-links`/`check-ccr` → 0 (no spec change, no new code, no CCR); `node scripts/check-plan.mjs` → 0.
- Evidence: branch `tsl/T-P2-48-checker-string-fidelity` (c467f155, d9b361b3, this commit).
- Deviations: touches extended (no in-flight task holds them; T-P2-50, `todo`, shares `packages/front/src/types.ts`): `packages/front/src/mono.ts` (inference by exact name), `packages/translate/src/types.ts` (`declName` injective: needed so recovered unions elaborate), `packages/translate/test/checker-string-fidelity.test.ts` (the Node-vs-Lean test lives with the translator, as T-P2-47's does; the fixture stays in the front tree), `packages/translate/test/lone-surrogate-literals.test.ts` (it asserted the refusals this task lifts). The Schema text fix goes beyond the literal wording of the instructions. It is a silent/crashing string-fidelity bug found in the same file.
- Open: (1) T-P2-50 step 2 (refuse record property names with U+FFFD) is superseded here: they are recovered, and refused TSL-E100 only when no declaration spells them. Its steps 1 and 3 remain. Its docstring step (3) now matters more, because recovered names reach 9 docstrings of this fixture raw (comments only; the tests pin that code lines are well-formed). Also for T-P2-50: `propertyNameText` reads an object literal's computed key `[K]` as the identifier's text `K`. Observed loud (`Fields missing`), so the fixture spells the key; not changed here. (2) `synthesizedName` concatenates names (`["\uD800", "\uDC00"]` and `["𐀀"]` both give `…𐀀`, and in ASCII `["ab","Cd"]` vs `["abCd"]`): a pre-existing non-injectivity, not string fidelity; no task filed yet. (3) `Schema.TaggedStruct` members referenced by identifier inside `Schema.Union` never parsed on the text path (`schemaLiteralValue` expects `Literal(...)`). This is pre-existing, and the checker path maps such members instead.
- Next: reviewer re-runs the two new tests and the T-P2-47 test (each ~10 s of Lean), `pnpm check`, generators `--check`, verify digest.

### 2026-09-30T13:05Z · claude-reviewer-48 · review → done
- Review: rebased onto `6a76d95e` (T-P2-45 merged), clean. Diff read against Goal/Instructions. Soundness probes (reviewer scratchpad, extract → emit → real Lean vs fresh Node): (1) id→literal index: `"\u{D800}"`/`"\u{DC00}"` braced escapes, an escape pair vs the raw astral character and a reversed pair, a line continuation, `\xFF\uDB00`, a literal type from another file (`Mark | "\uDC05"`), a no-substitution template literal type, declaration merging of same-image names, a quoted name typed by a same-image literal (`Crossed`). All agree with Node, and none was attributed a wrong literal. The index records only nodes whose checker type is a literal whose value IS the image of the node's cooked text. Names, module specifiers and literal types' inner nodes are excluded, so a node typed as something else is skipped. Distinct literals have distinct type ids, and a same-id disagreement is `null` (refused). An enum member's literal type (a different id) and string element access stay loud (TSL-E213; T-P2-49's `atIndex`). (2) `declName` is injective: `ᵤ` is escaped, each UTF-16 unit is exactly `ᵤ` + 4 uppercase hex (astral = two escapes), and output outside escapes is `[A-Za-z0-9_]` only. `ᵤ0041` vs `A` vs `Aᵤ0042` vs `AB` elaborate as distinct Lean structures. (3) `mono.ts`: unchanged unless a property name holds U+FFFD. Corpus and TSIR goldens are byte-identical. An unrecoverable name makes that constituent unify as a mismatch rather than aborting the whole union inference; on a formal union another constituent may then bind. That is contrived and loud at the Lean call site in the forms tried, so it is noted, not blocking.
- Reviewer fix: `escapes.ts` added to the fixture with its rows in the Node-vs-Lean test (294 → 570 `#guard` rows; docstring lines holding lone surrogates 9 → 18, all comments, T-P2-50 step 3), plus a `declName` injectivity unit test (commit a23ef6c3). Red on main's sources (6/8 tests fail), green on the branch.
- Pre-existing issues from the handoff: (a) `propertyNameText` reading a computed key `[k]` as `k` is SILENT. `const p = "q", q = "p"; ({ [p]: n, [q]: n + 1 } as PQ).p` elaborates and disagrees with Node on 6/6 rows. T-P2-50 is extended (step 0), priority raised to critical-path, and added to T-P2-EXIT's depends_on. (b) `synthesizedName` collisions: loud in every translation probe (Lean structures are nominal), but TSIR silently overwrites (`RecordP` for `ᵤ0041`/`A`, a user `RecordQ` replaced, case-only tags `ShA`); filed T-P2-51. (c) the TaggedStruct text path is dead code (`schemaLiteralValue` expects `Literal(…)`). Its alias is refused TSL-E103, located, and uses extract through the checker path (75 rows agree); filed T-P2-52. T-P2-50 step 2 is marked superseded.
- Acceptance (reviewer, load 10–20): targeted tests `packages/{front,translate}/test/checker-string-fidelity.test.ts` + `lone-surrogate-literals.test.ts` → 9 passed; `pnpm check` → exit 0 (155 files / 4170 tests, first run); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-loop-examples`/`gen-lean-grids --check` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples → 0; `pnpm ts-lean verify --gate --report <scratchpad> --digest packages/cli/test/golden/corpus.report.digest.json` → pass (323 decls, 248 built, 595 PROVEN), digest byte-identical; check-registries/check-links/check-ccr/check-dod-table → 0; `node scripts/check-plan.mjs` → 0.
