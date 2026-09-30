---
id: T-P4-10
title: "Arbitrary deriver: a depth-exhausted `ref` generates `undefined`, an ill-typed value (records, unions and enums at the bound)"
phase: P4
lane: drt
status: done
owner: omp-drt-cli
claimed_at: 2026-09-30T15:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/translate/test/oracle.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-10 — Arbitrary deriver: depth-exhausted refs generate ill-typed `undefined`

> **Status:** `done` · **Size:** S · **Lane:** drt · **Priority:** critical-path (blocks a meaningful T-P4-05 gate)
> **Found by:** T-P4-02 (the Lean DRT oracle rejects the samples as malformed), 2026-09-29, omp-drt-p402.

## Goal

Every sample `arbitraryFor(ty, ctx)` produces inhabits `ty`: at the depth bound a `ref` yields a value of the referenced declaration (a non-recursive variant / empty collections), never `undefined`.

## Why

`packages/drt/src/arbitrary.ts` returns `fc.constant(undefined)` for `case "ref"` when `level <= 0` (both `buildTypeAt` and `fromType`). For a required field of record/union/enum type that is not a value of the declared type: with seed `0x5eed4020` and 12 samples per corpus function, 92 of the samples (`PNode.children[i]`, `Policy` in `AllOf.policies`, `Rule.condition`, `RNode.inherits[i]`, `SimplifyPolicy.fieldStrategy`) carried `undefined` where a record, variant or enum member is required. The Lean oracle rejects them (`{"error":"malformed argument: expected a record, got {\"undef\":true}"}`), while Node runs them and throws `TypeError`s. Fed to the T-P4-05 comparator these are **false disagreements** (or, worse, get filtered as harness noise and hide real ones).

Probe: `packages/translate/test/oracle.test.ts` ("agrees with Node on every exported corpus function") type-checks every derived sample with `inhabits` and counts the ill-typed ones; today it skips them and records the count — after this task the count must be 0 (flip the assertion there).

## Deliverables

- `arbitrary.ts`: at the bound, a record ref builds the record with its recursive fields cut (optional → absent, arrays/sets/maps → empty, options → none); a union picks among variants whose record is finite at the bound; an enum/alias ref builds its declaration; a required, unavoidably recursive field is a refusal (a thrown `tsl-value:` error), never `undefined`.
- tests: a property over every corpus TSIR param type: every sample inhabits its type (the `inhabits` checker from `oracle.test.ts` moved into `@ts-lean/drt`).

## Acceptance criteria

- [x] `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` passes, with the ill-typed-sample count asserted `0`
- [x] `pnpm check` exits 0

## Pitfalls

- Mutually recursive unions (`RulePolicyMutual.Policy` ↔ `Rule`): the "finite at the bound" check is a fixpoint over the declaration graph, not a one-step look.

## Out of scope

- The comparator (T-P4-05).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:10Z · omp-drt-cli · in-progress → review
- Did: `packages/drt/src/arbitrary.ts`: a least-fixpoint **finite-inhabitant rank** per declaration (record = 1 + max over REQUIRED fields, union = 1 + min over variants, alias = 1 + target, enum = 1; primitives/options/collections 0; Kleene iteration from ∞, so mutual recursion such as `Policy` ↔ `Rule` is a fixpoint, not a one-step look). A `ref` at the depth bound yields the declaration's **smallest values** (`smallestDecl`: required fields only, each smallest; empty arrays/sets/maps, fresh per sample; options none; the lowest-ranked variants; an enum's members), which descends strictly in rank and terminates. A part whose type has no finite value is never generated (array/set/map empty, option none, optional field absent, variant excluded); a type with no finite value at all is **refused** (`tsl-value: type <T> has no finite value …`), never sampled. The dead `fromType` duplicate removed. `inhabits` (JS value vs TSIR type, moved from the oracle test) and `encodingInhabits` (tsl-value/0 encoding vs TSIR type, mirroring the Lean oracle decoders: declared fields only, each once, required present, declared variant tag, enum member) exported from `@ts-lean/drt`.
- Tests: `packages/drt/test/arbitrary.test.ts` +12: every sample at depths 0..3 of a record with recursive required fields, a recursive union, mutually recursive unions/records, an enum, an array of records, a record whose optional/array fields have no finite value, a union with a non-finite variant inhabits its type as a value, passes the strict JSON decoder (`fromJson`), inhabits it as an encoding, and decodes back well-typed; smallest variant at the bound; fresh empty collections; refusals with a reason; and a property over **every corpus TSIR parameter type** (modules strictly decoded with `decodeTsirModule`, seed 20260927, 40 samples each). 12 of these fail on the old deriver (checked by swapping `main`'s arbitrary.ts back in).
- `packages/translate/test/oracle.test.ts`: the skip-and-count workaround is gone: every sample is compared; ill-typed samples are recorded and asserted `[]` (was `< verdicts/4`, 92 skipped).
- Acceptance: `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` → 2 files, 41 passed (ill-typed count asserted 0); `pnpm check` → exit 0 (140 files / 4000 tests + 7); `pnpm tsc -p packages/tsconfig.json` → 0; `node scripts/check-plan.mjs` → 0. No Lean, spec or generated output changed.
- Differential (seed 0x5eed4020 = 1592606752, 24 cases per function, `TSL_ORACLE_REPORT`): 1995 cases over 86 exported corpus functions/constants, 0 ill-typed, **0 disagreements**, 0 oracle `error`s: agree 1628 · outside:fail:nonIntegral 188 · outside:fail:unsafeNumber 25 · outside:none:external 154 (all documented model boundaries, EL-COMP-009 §7.4: fractional/unsafe inputs where the model fails instead of guessing; opaque externals of number-guard-erasure, field-path-shape, visible-fields answer `none`). The formerly skipped `PNode`/`AllOf.policies`/`Rule.condition`/`RNode.inherits`/`SimplifyPolicy.fieldStrategy` samples are now compared and agree.
- Touches: the three listed paths only. Overlap note: T-P0-52 (in progress) appends one test at the END of `oracle.test.ts`; this task edits the section-2 differential and the removed helper: disjoint hunks, a rebase merges them.
- Open: none.

- Rebased onto main 9436f3d2 (after T-P0-58, tsir/0.2): `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` → 42 passed, differential unchanged (1995 cases, 0 ill-typed, 0 disagreements); `pnpm check` → exit 0 (142 files / 4028 tests + 7); `pnpm tsc -p packages/tsconfig.json` → 0.

### 2026-09-30T04:45Z · omp-reviewer · review → done
- Decision: **approved**, merged ff-only.
- Rebase: onto main aee04eba, then 07d783c2 (plan-only drift); no conflicts, no generated file, spec, CCR or README revision involved (no collision possible). Follow-up id **T-P4-11** checked free on main, every `tsl/*` branch and every worktree.
- Rank fixpoint probes (scratch `p410-rank-probe.ts`; `finiteRanks` against an independent Knuth/Dijkstra minimum-height computation): Policy↔Rule mutual recursion (3 unions/records deep, the smallest route Policy→leaf→Rule→Cond.atom) → rank 5, every depth-0 sample exactly rank 5; corpus-shaped `Rule{condition: Policy}` → `{condition:{kind:"allOf",policies:[]},effect}`; finite only through an optional field (`P{child?: Q}`, `Q{parent: P}`) → `{parent:{v}}`; all-recursive union (directly and through a tuple) → refused `tsl-value: type U has no finite value`; union with one finite variant 4 hops deep → that variant; alias cycles `A=B,B=A` / `A=A` / `A=[A,number]` → refused, `A=A[]` → `[]`; plus **400 random declaration graphs** (records/unions/aliases/enums, optional/array/option/tuple fields): refusal ⇔ no finite value in every graph, every depth-0 sample's height = the independent rank, every sample at depths 0..3 `inhabits`, `encodingInhabits` after a JSON round-trip, 90 655 checks, 0 real failures (2 probe-side measurement artefacts inspected: a none-valued alias counted by the rank, and a non-ref root).
- `encodingInhabits` vs the real oracle (`p410-enc-probe.ts`): (A) the built `tsl-oracle` on 12 corpus functions: 36 well-typed samples + 36 mutated encodings (dropped required field, undeclared/duplicate field, undeclared tag, unwrapped variant, enum non-member, wrong-kind leaf, rec for array, bool for option, other literal) → **72/72 agree** (every mutation rejected as `malformed` by both); (B) the `TsLean.Oracle` combinators directly (`lake env lean --run`) for types the corpus lacks, plus targeted corpus cases: before the reviewer fix **12 of 24 disagreed** — `-0` for the literal `0`, an enum member / string literal as `{utf16}`, a `{shared}` envelope (oracle accepts, TS rejected), duplicate set/map keys incl. `0`/`-0` (oracle malformed, TS accepted), and the three below; after it 21/24 agree and the 3 left are deliberate and documented: a fractional literal given another fraction (the model has one `frac`), an enum-typed set element / map key that is not a member (the oracle checks only `KeyKind.str`: follow-up **T-P4-11**).
- Differential, different seed (0x7e410d1f = 2118192415 vs the implementer's 0x5eed4020; `TSL_ORACLE_REPORT`): 1995 cases over 86 exported functions/constants, 0 ill-typed, **0 disagreements**, 0 oracle errors, 0 skipped/refused; agree 1638 · outside:fail:nonIntegral 166 · outside:fail:unsafeNumber 39 · outside:none:external 152 (number-guard-erasure 96, field-path-shape 49, visible-fields 7: opaque externals), all documented model boundaries (EL-COMP-009 §7.4). The seed edit was local only and reverted.
- Reviewer fixes (commit "reviewer: encodingInhabits follows the oracle decoders at the edges"): `encodingInhabits` — `-0` inhabits the literal `0` (as `inhabits` already said), `{utf16}` enum members / string literals, SameValueZero key distinctness (integers exact via BigInt, `frac` pairs count as distinct = the oracle's `outside`), `{shared}` = its resolved root; docstring states the remaining stricter cases. `arbitraryFor` doc: a union and its variant's record share one depth level (sample height ≤ 2·maxDepth + rank in declaration hops, confirmed by the probe). +3 tests (all-recursive union / alias cycle refused, `A=A[]`, optional-only path; each oracle edge; the stricter cases).
- Code: `finiteRanks` is Kleene iteration from ∞ (the greatest fixpoint in ℕ∪{∞}, i.e. the minimal heights — correct); `smallestDecl` descends strictly in rank; no skip-and-count left (`grep -n "skipped\|continue" oracle.test.ts` section 2: none; `illTyped` asserted `[]`). DoD met: acceptance re-run, tests fail on the old deriver (implementer's swap check), touches respected.
- Gates (worktree, rebased; load avg in brackets): `pnpm check` → exit 0, 142 files / 4031 tests + 7 [10.7→6.7]; `pnpm tsc -p packages/tsconfig.json` → 0 [6.5]; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-loop-examples` `--check` ×2 → all 0 [9.3→8.1]; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs OK [8.8]; `check-lean-axioms` TsLean 1465 / TsLean.Examples 290 / TsLeanCorpus 2398 / TsLeanCorpus.Oracle 495 / TsLeanProofs 900 → clean [9.3]; check-registries/links/ccr/dod-table → 0; `check-plan` → 245 tasks valid (3 unrelated overlap warnings) [8.7].
- Findings: (medium, fixed) `encodingInhabits` did not mirror the oracle at 9 edges (above); (medium, follow-up T-P4-11) the oracle's key decoders admit enum non-members; (low, in T-P4-11) `inhabits`/`encodingInhabits` recurse without bound on an alias-only cycle (unreachable today: the translator and `arbitraryFor` refuse such types); (low, fixed) depth-bound doc.
