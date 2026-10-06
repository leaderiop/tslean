---
id: T-VAL-06
title: "The DRT generator derives inputs through value forms; a declaration without a form is not run, with its oracle refusal text"
phase: VAL
lane: drt
status: in-progress
owner: impl-T-VAL-06
claimed_at: 2026-10-06T02:06Z
size: M
priority: normal
depends_on: [T-VAL-05, T-CLAIM-04, T-P4-07]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-10]
findings: [C04.2]
fulfils: []
relates: [T-P4-10, T-P4-07]
---

# T-VAL-06 — The DRT generator derives inputs through value forms; a declaration without a form is not run, with its oracle refusal text

## Goal

`arbitraryFor` stops deciding on its own which types it can generate. It resolves every type through `codec.form(ty)` and the declaration lens, and generates exactly the values a form admits:

- only admitted keys for `strIn`, `numIn` and `boolIn` key forms;
- only members for enums and literals;
- absent versus `undefined` for optionals;
- declared fields only.

**Not-run reasons.** A declaration whose parameter type has no form is reported "not run" with **exactly** the reason text of its oracle refusal. A parameter at a `raw` position (`lib`/`opaque`) is "not run: no generator for a raw position". The generator's own remaining refusal, "no finite value", is kept.

**Same samples.** The fast-check sample streams are unchanged, so the regenerated DRT reports differ from `main` only in "not run" reason texts.

## Why

- **C04.2, the last owner.** `drt/src/arbitrary.ts` walks `TsirType` and `TsirTypeDecl` with its own rules: `collectDecls`, `finiteRanks`, `typeRank`, `leafArb`, `buildTypeAt`, `buildDeclAt` (`:85–415`). It refuses `bigint` and `fn` in its own words (`:261`), and handles enum and literal key kinds itself.
  - After T-VAL-05 the translator's oracle refuses exactly the types `codec.form` refuses.
  - When the generator also decides alone, the two can drift. That is the "aligned at 9 edges" history of T-P4-10 and T-P4-11.
- **Consistent reports.** DRT "not run" reasons must say the same thing as the oracle's refusal for the same declaration. Today they come from two places: `run.ts:978` "no oracle: …" and `:988` "no generator: …".

## Findings addressed

- **C04.2**, closed fully. After this task the only encodability rule in the repository is `ValueCodec.form`: translator rendering (T-VAL-05), consumers (T-VAL-04) and now the generator.

## Decision

- **D-04 Consequences, "VAL-05"** (D-10 §12: now T-VAL-06). `arbitraryFor` resolves types through `codec.form`/`TypeTable`, so a declaration without a form is "not run" with the same reason text as its oracle refusal. The DRT "not run" reasons are regenerated.
- **D-10 §8.** Order on `.reports/tsl/drt/{pr,nightly}.json`: T-CLAIM-04, which introduces `tsl-drt-report/1` with module hashes, lands first, then this task.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`, Consequences "VAL-05" and Migration path 5.
- `packages/drt/src/arbitrary.ts` (all), as T-P4-07 and T-VAL-04 left it. Note T-P4-07's generator-power additions (directed literal pools, correlated values, small integers, high-BMP strings, composite strings, compared-literal parts, present optionals, balanced ties; commits `cb876308`, `97bf4888`). They must survive unchanged.
- `packages/drt/src/run.ts:965–1000` (`runDrt`'s not-run logic) and `:1057–1105` (`finalizeReport`: `notRun`).
- `packages/tsir/src/value.ts`: `ValueCodec.form`, `recordForm`, `unionForm`, `KeyForm`.
- `scripts/drt-mutation.mjs` (T-P4-07) and `.reports/tsl/drt/mutation.json`.
- `packages/drt/test/arbitrary.test.ts`: the generator-power, finite-rank (T-P4-10) and ill-typed-sample tests.

## Deliverables

- **`packages/drt/src/arbitrary.ts`:**
  - `arbitraryFor(ty, codec, options)` first asks `codec.form(ty)`:
    - `refused` → `throw new TslValueError(<refused text>)`;
    - `raw` → throw "no generator for a raw position";
    - otherwise build from the form.
  - Records and unions come through `recordForm`/`unionForm` (field order, optionals, tag field). Keys come from `KeyForm`: `strIn`/`numIn`/`boolIn` draw only members, and SameValueZero-distinct keys are enforced.
  - `finiteRanks` works over form declaration ids.
  - The builders keep **the same `fc` combinators in the same order**, so every seed yields the same samples.
  - The private `bigint`/`fn` refusal (`:261`) and any leftover type walk that duplicates `form` are deleted.
- **`packages/drt/src/run.ts`:**
  - "not run" for a declaration whose parameter has no form reads `no oracle: <the codec's refused text>`. That is the oracle's refusal reason, byte-equal because T-VAL-05 renders it from the same form.
  - "no generator: …" is kept for "no finite value" and raw positions only.
- **`packages/drt/test/arbitrary.test.ts`:**
  - The generator-power and finite-rank tests are rewired to `arbitraryFor(ty, codec)`.
  - A new test: for every corpus declaration, `arbitraryFor` refuses if and only if the oracle entry is refused, with an equal reason text.
  - A new test: a `strIn` key form never yields a non-member key over 1000 samples.
- **`.reports/tsl/drt/pr.json`, `nightly.json`:** regenerated. The only content change is in `notRun[].reason` texts.

## Interface

```ts
// packages/drt/src/arbitrary.ts
export function arbitraryFor(ty: TsirType, codec: ValueCodec, options?: ArbitraryOptions): fc.Arbitrary<unknown>
//   throws TslValueError(<codec.form(ty).refused>) for a type without a form (never samples it)
export function heapShapedFor(elemTy: TsirType, codec: ValueCodec, options?: ArbitraryOptions): fc.Arbitrary<unknown>
```

**Invariant.** For every `x` that `arbitraryFor(T, codec)` yields, `codec.encodeAt(x, T).ok` holds and `codec.inhabits(codec.encode(x, T), T) === null`. A sample that breaks this is a generator defect and is reported as `harness`.

## Instructions

1. Claim this task when T-VAL-05, T-CLAIM-04 and T-P4-07 are `done`.
2. **Record the baseline:** `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt0` and `node scripts/drt-mutation.mjs`. Record the score and the counts killed, equivalent, uncompared and outside-only.
3. Refactor `arbitraryFor` to dispatch on `codec.form` while keeping each builder's `fc` calls identical. Delete the duplicated type walks.
4. Route "not run" reasons in `runDrt` as described. Add the two new tests.
5. **Check the refactor changed no samples:** `pnpm ts-lean drt --profile pr --jobs 4 --out /tmp/drt1`, then compare the two reports with jq, `diff <(jq 'del(.notRun)' /tmp/drt0/pr.json) <(jq 'del(.notRun)' /tmp/drt1/pr.json)` → empty.
6. Run `node scripts/drt-mutation.mjs` → the same score and counts as the baseline.
7. Regenerate the committed reports: `pnpm ts-lean drt --profile pr --jobs 4`, then `pnpm ts-lean drt --profile nightly --jobs 8`.
8. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - the refusal-parity test (generator refusal if and only if oracle refusal, equal text);
  - the key-form membership test.
- **Deleted as waste:** the tests that asserted the generator's private `bigint`/`fn` refusal texts. Those texts no longer exist; the parity test covers the behaviour.
- **Kept unchanged (regression guards):**
  - the T-P4-10 finite-rank tests (least fixpoint over mutual recursion; a type with no finite value is refused, never sampled);
  - T-P4-07's generator-power tests and `scripts/drt-mutation.mjs`;
  - the DRT `pr` gate.

## Acceptance criteria

- [ ] `diff <(jq 'del(.notRun)' /tmp/drt0/pr.json) <(jq 'del(.notRun)' /tmp/drt1/pr.json)` → empty (same samples, same verdicts)
- [ ] `node scripts/drt-mutation.mjs` → 100 % detected, with the same killed/equivalent/uncompared/outside-only counts as the baseline
- [ ] `pnpm vitest run packages/drt` → green, including refusal parity over every corpus declaration and key-form membership
- [ ] `pnpm ts-lean drt --profile nightly --jobs 8` → ≥ 1 000 000 cases, 0 divergences, 0 harness failures; `git diff .reports/tsl/drt` touches only `notRun` reasons
- [ ] `rg -n "bigint.*no tsl-value|function collectDecls|ctx\.resolve" packages/drt/src/arbitrary.ts` → no match
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Keep the sample stream identical.** Changing the order or shape of `fc.oneof` or `fc.record` calls changes every sample. Every DRT count then moves, and the mutation score must be re-argued. Keep the combinators; only change how types are resolved.
- **T-P4-07's generator power is load-bearing.** The corpus boundary flip (`PredicateTree.evalTree` `lt` → `le`) is caught only because of correlated values and directed literal pools. Re-run the mutation harness.
- **Enum and literal keys.** A `Set<E>` with two members must never draw a third string. Two `frac` keys in a `Set<number>` are "outside" for the Lean decoder, so the generator may draw them (the case then counts as outside), as today.

## Out of scope

- Changing the case counts, profiles or seeds: nothing here.
- Report format: T-CLAIM-04 (`tsl-drt-report/1`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
