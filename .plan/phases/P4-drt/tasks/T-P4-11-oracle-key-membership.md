---
id: T-P4-11
title: "Oracle decoders: map keys and set elements of enum/literal type check membership, not only the key kind"
phase: P4
lane: drt
status: done
owner: omp-lean-245
claimed_at: 2026-09-30T06:55Z
size: S
priority: normal
depends_on: [T-P4-10]
human_gate: null
touches:
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
---

# T-P4-11 — Oracle key decoders check enum/literal membership

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Found by:** the T-P4-10 review (omp-reviewer, 2026-09-30), probing `encodingInhabits` against the real `TsLean.Oracle` decoders.

## Goal

The Lean DRT oracle rejects, as malformed, a `Set`/`Map` whose element/key is not a value of the declared key type, exactly as it already does for every other position: `decSet`/`decMap` take a key **decoder** (or a membership list), not only a `KeyKind`.

## Why

`codec()` in `packages/translate/src/oracle.ts` decodes a `Set<E>` / `Map<E, V>` key with `keyKind(E)` = `KeyKind.str` for an enum (and for a string literal), so `{"set": ["zz"]}` for `Set<"a" | "b">` decodes to a model value outside the TS type (probe: `TsLean.Oracle.decSet .str` accepts it). A number-literal key likewise admits any number. `encodingInhabits` (`@ts-lean/drt`, T-P4-10) is deliberately stricter here and documents the divergence; after this task the two agree and that note goes.

Out of the oracle's reach by design (do not "fix"): a fractional number literal accepts any `frac` (the model has a single `JsNum.frac`, `decLitNum`); `encodingInhabits` stays exact there and says so.

## Deliverables

- `lean/TsLean/Oracle.lean`: `decSet`/`decMap` check each key against the declared key type (enum members / literal), keeping `checkDistinct`'s SameValueZero and `outside nonIntegral` behaviour.
- `packages/translate/src/oracle.ts`: pass the membership to the key decoders; regenerate the corpus oracle (`gen-corpus-lean`).
- Tests: Lean `#guard`s for a non-member key (malformed) and a member key (ok); flip the T-P4-10 "stricter than the oracle" test in `packages/drt/test/arbitrary.test.ts` to agreement; the `encodingInhabits` docstring loses the divergence note.
- Hardening (same files): `inhabits`/`encodingInhabits` refuse an alias-only cycle (`type A = B; type B = A`) instead of recursing without bound (the translator and `arbitraryFor` already refuse such types).

## Acceptance criteria

- [x] a probe of 20 well-typed and 20 ill-typed set/map encodings gets the same verdict from `encodingInhabits` and the oracle decoders
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T07:15Z · omp-lean-245 · claimed → review
- Did: `lean/TsLean/Oracle.lean`: `KeyKind` gains `strIn`/`numIn`/`boolIn` (enum or string-literal members, number-literal model image, boolean literal); `keyAdmits` checks membership, so `decSet`/`decMap` refuse a non-member key as `malformed`; `checkDistinct`'s SameValueZero and two-fractions `outside` unchanged (a fractional literal key admits any `frac`, like `decLitNum`: out of reach by design). `packages/translate/src/oracle.ts`: `keyKind` emits the members for `lit` and enum keys (through aliases); `argumentDecoder` exported so tests compare the real decoder terms. `packages/drt/src/arbitrary.ts`: `encodingInhabits` docstring loses the key divergence note (keeps the fractional-literal one); `inhabits`/`encodingInhabits` track the aliases expanded since the last component step and return false on an alias-only cycle (also through `T | undefined`, which consumes nothing), instead of recursing without bound. Tests: 12 new Lean `#guard`s (`lean/TsLean/Tests/Oracle.lean`, member ok / non-member malformed for strIn/numIn/boolIn in sets and maps, distinctness and `outside` kept); `arbitrary.test.ts`: the T-P4-10 "stricter than the oracle" test flipped to agreement, new alias-cycle test (fails on the old code with unbounded recursion); `oracle.test.ts`: differential spot-check.
- Acceptance: probe of 20 well-typed + 20 ill-typed set/map encodings (`Set<Enum>`, `Map<Enum, number>`, `Set<"x">`, `Set<3>`, `Set<true>`, `Map<3, string>`, plus `Set<string>`/`Set<number>` controls; utf16 forms, duplicates, `-0`, wrong kinds, non-set) → the Lean decoders from `argumentDecoder` and `encodingInhabits` agree on 40/40 (`pnpm vitest run packages/translate/test/oracle.test.ts -t T-P4-11` → pass); with the old `keyKind` restored the same test reports 13 disagreements (red check, reverted). `pnpm check` → exit 0 (second run at load ≈ 5; the first failed only `packages/smt/test/check-isolation.test.ts` "short timeout … next check" → `unknown`, passes alone 12/12 ×2; filed T-PS-19 on main). `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` ×2 → 129 files byte-identical (no corpus oracle has a Set/Map argument, so no generated change); `lake build TsLean TsLean.Tests TsLean.Examples TsLeanCorpus TsLeanProofs tsl-oracle` → ok; `check-lean-axioms` on the five libraries → clean with the main script and with the T-P2-45 kernel-replay script; `check-plan` → 0. Rebased on main after T-P2-40's merge (clean; tests re-run 47/47).
- Deviations: touches `lean/TsLean/Tests/Oracle.lean` (added at claim). `packages/translate/src/oracle.ts` overlaps the translator lane's globs (T-P2-37/38/39/41): the change is `keyKind` plus one exported helper, hunks disjoint from theirs (their oracle.ts edits are the import block and `renderEntries`).
- Open: T-PS-19 (flaky SMT isolation test under load). Next: none.

### 2026-09-30 · omp-reviewer-3 · review → done
- Rebased on main 180f4fb1 (clean, no conflicts).
- Own spot-check (reviewer harness: a fresh TS fixture through `extractProgram`, `argumentDecoder` terms decoded by the real `TsLean.Oracle` in `lake env lean`, compared with `encodingInhabits`): 42 cases over `Set<C2>` (`C2 = C1 = "red"|"green"|"blue"`, enum through two aliases), a synthetic `Map<AB, number>` / `Set<AB>` with `AB → AA → enum` (the front refuses a `Map` with an enum key, TSL-E113, so that shape exists only for the oracle's robustness), `Set<1>` via `type OneA = One = 1`, `Set<0>`, `Set<-0>` (TS maps it to the literal 0), `Set<-5>`, `Map<9007199254740991, number>`, `Map<true, string>`, `Map<"k", number>`, `Set<"x"|"y">`, `Set<0.5>`; members, non-members, case/near misses (`Red`, `gren`, `bleu`), utf16 forms, `NaN`, `-0` vs `0` (`{0, -0}` duplicate under SameValueZero), duplicates, wrong kinds, 2^53 neighbours: 41/42 agree; the one disagreement is `Set<0.5>` with `0.25` (oracle ok, `encodingInhabits` false) — the documented fractional-literal boundary (one `frac` in the model), out of scope by design. Alias cycles: the new `arbitrary.test.ts` rows terminate (direct, through `T | undefined`, under an array); `resolveAlias` in `oracle.ts` already stops on a revisited alias.
- Gates on the rebased branch: `pnpm check` → exit 0 (17 min, load 3 → 162 from unrelated processes; 150 files / 4135 tests); tsc → 0; `gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids}.mjs --check` twice → byte-identical (129 corpus files, 48 goldens); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; main's `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples/TsLeanCorpus.Oracle → clean; `pnpm ts-lean verify --gate --digest …` → verdict pass, 595/595 PROVEN, digest unchanged; check-registries/links/ccr/dod-table → 0; check-plan → 0.
- Decision: approved, merged.
