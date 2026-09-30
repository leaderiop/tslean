---
id: T-P2-39
title: "`throw 7` (a thrown non-record value) emits ill-typed Lean: `throwJs (JsNum.int 7)` against the `TslValue` error type"
phase: P2
lane: translate
status: done
owner: omp-translate-40
claimed_at: 2026-09-30T18:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-007]
evidence: []
ccr: CCR-EL-168
---

# T-P2-39 — A thrown non-record value emits ill-typed Lean

> **Found by:** the T-P2-32 review (omp-reviewer, 2026-09-30), reviewer probe on the rebased branch; the `throw` emission is unchanged from `main` 05c7131 (`stmt.ts`: `throwJs (<value>)`).

## Goal

A `throw` of a value whose type is not the function's error carrier is either coerced into it exactly (for the opaque carrier `TsLean.TslValue`, the value's `TslValue` encoding) or refused with a registered translator code — never an emitted `def` that fails to elaborate.

## Why

```ts
export const numThrower = (i: number): number => {
  if (i === 0) { throw 7 }
  return i
}
```

extracts (`status: extracted`), `errorTypeName` gives the opaque carrier `TsLean.TslValue` (no thrown record type), and the translator emits `throwJs (TsLean.JsNum.int 7)`:

```text
error: Application type mismatch: The argument JsNum.int 7 has type JsNum but is expected to have type TslValue in the application throwJs (JsNum.int 7)
```

Loud (the module does not elaborate), not silent — but one such function makes the whole emitted module fail, and a caller's `try { numThrower(n) } catch { … }` cannot be translated at all.

## Deliverables

- `stmt.ts` `throw`: when the error carrier is `TsLean.TslValue` and the thrown expression's type is not, emit the value's `TslValue` injection (the codec the oracle already uses for `tsl-value/0`), or refuse with a new `TSL-E509` row (EL-COMP-008, CCR) if no exact injection exists.
- A Node-checked row (`throw 7` caught and returned through a `catch (e)` whose handler inspects nothing, and one uncaught) in the real-Lean probe.

## Acceptance criteria

- [x] the function above elaborates (or is a registered refusal line), and a caller that catches it agrees with Node
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Repro: the function above in a fresh fixture (same tsconfig as `packages/translate/test/fixtures/loops/`), `extractProgram` → `moduleText` (`packages/translate/test/support/lean-probe.ts`) → `lake env lean`: the error above.

### 2026-09-30T18:45Z · omp-translate-40 · claimed → review
- Branch: `tsl/T-P2-39-throw-non-record-value`, STACKED on `tsl/T-P2-38-zero-argument-lambda-call` (→ T-P2-37 → T-P2-40); merge in that order. CCR-EL-168.
- Did: `stmt.ts` `thrownValue`: under the opaque carrier `TsLean.TslValue` a thrown value is its `tsl-value/0` encoding by the library encoders the DRT oracle decodes (`TsLean.Oracle.encNum/encStr/encBool/encUnit`, `encList`/`encOption`/`encMap` of an element encoder, `encSet`; an enum is a string; an alias is its target; a value already a `TslValue` — an opaque library value — is thrown as it is); a value with no library encoding (record, union, `null`, `bigint`, function, tuple, an option whose absent value is `null`) is refused `TSL-E509` (`refusal.ts`; EL-COMP-008 revision 1.21 row; spec/README 1.170 — 1.168 before the rebase onto main, which brought 1.168 (T-PS-15) and 1.169 (T-P2-10); both entries kept). Under a declared record/union carrier the value is coerced to it (`EmitContext.thrownType`, set in `funs.ts`). `expr.ts`: an `assumeCast` coerces its value to the cast's type, so `{ _tag: "A", … } as AB` is `Union_AB.A (…)` (it threw the bare record at the union's error type: no elaboration).
- Acceptance: `pnpm vitest run packages/translate/test/throw-values.test.ts` → 2/2: 11 real-Lean `#guard` rows vs FRESH Node runs — 5 throws (`numThrower(0)` — the task probe —, `strThrower(-1)`, `boolThrower(101)`, `listThrower(101)`, `undefThrower(101)`) each compared as `(TslValue.toJson v).compress` against the JSON the DRT's own capture encoder (`encodeValue`, `packages/drt/src/tsrunner.ts`) gives Node's thrown value (`{"int":"7"}`, `"negative"`, `false`, `{"arr":[{"int":"101"},{"int":"1"}]}`, `{"undef":true}`), 6 returns including a caller that catches the number (`catchNum(0)` = -1, `catchNum(4)` = 4, handler inspects nothing), plus `variantThrower(3)` throwing `.A r` with `r.n = 3`; `nullThrower`/`recordListThrower` are refusal lines `-- TSL-E509: …` (no `def`). Against the pre-fix source: both tests fail (Application type mismatch ×5; no refusal line). `gen-corpus-lean --check` → 129 files byte-identical; every translator fixture and EmittedLoops emit byte-identically.
- Gates (f3afe58): `pnpm check` → exit 0 (7m06s, vitest 4026/4026 + 7/7); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → all 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success; `check-lean-axioms` ×4 → clean; `check-registries`, `check-links`, `check-ccr` → 0; `check-plan` → 0.
- Deviations: touches narrowed at claim (`throw-values.test.ts` + fixture instead of `packages/translate/test/**`) and `packages/translate/src/expr.ts` added (the `thrownType` context field and the `assumeCast` coercion). The oracle-codec reuse the deliverable suggests is done with the library encoders (`TsLean.Oracle`), which the corpus can import; the record/union codecs live in the per-module oracle files, which the corpus cannot, hence `TSL-E509` for those.
- Open: none.

### 2026-09-30 · omp-reviewer · review → done
- Front matter still said `claimed`; set to `done`. spec/README 1.170 and EL-COMP-008 1.21 need no renumbering (main at 1.169 / 1.20); CCR-EL-168 unique (T-P2-45 holds 169).
- Probes (reviewer harness, thrown values compared as `(TslValue.toJson v).compress` with the DRT capture encoder's JSON of Node's thrown value, EL-COMP-009 §4 comparator: `negZero` = `int 0`, any `frac` = `frac ""`): 20 agree — `-0` (Node `{"negZero":true}`, Lean `{"int":"0"}`, equal by the comparator) from `-n` and from a parameter, `NaN`, `+Inf`/`-Inf`, `frac` (0.25, 2.5), `-(2^53-1)`, a nested array `[[1,2],[],[3]]`, `""`, an absent and a present option, a literal-union member `""`, lone-surrogate strings from a parameter (`["\uD800x","\uD800x"]`, `"a\uDC00😀"` → `{"utf16":[…]}` exact), a caller catching a thrown array (-1) and not (0). Refused by the FRONT END (so not reachable here): a thrown `Map`/`Set` (`TSL-E313`), `catch (e) { throw e }` and a handler inspecting `e` (`TSL-E101` unknown, `TSL-E303`): a catch that inspects the thrown value cannot be written in the subset today. Mismatches: a thrown string LITERAL holding a lone surrogate (`"\uD800x"`, and inside an array) and `s === "\uD800"` (Node true, Lean false, SILENT): string literals are emitted as Lean string literals where the surrogate becomes U+FFFD — pre-existing (`expr.ts` `case "str"`, not in this diff); filed T-P2-47 (critical-path).
- Gates on this commit: tsc → 0; `pnpm vitest run packages/translate` → 289/289; `gen-corpus-lean --check` → 129 byte-identical; check-plan → 0; spec gates at the stack top: check-registries/links/ccr (166 registered, 166 cited)/dod-table → 0. Full gates at the stack top (see T-P2-37 entry).
- Decision: approved, merged.
