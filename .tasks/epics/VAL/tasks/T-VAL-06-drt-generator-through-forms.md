---
id: T-VAL-06
title: "The DRT generator derives inputs through value forms; a declaration without a form is not run, with its oracle refusal text"
phase: VAL
lane: drt
status: done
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

- [x] `diff <(jq 'del(.notRun)' /tmp/drt0/pr.json) <(jq 'del(.notRun)' /tmp/drt1/pr.json)` → empty (same samples, same verdicts)
- [x] `node scripts/drt-mutation.mjs` → 100 % detected, with the same killed/equivalent/uncompared/outside-only counts as the baseline
- [x] `pnpm vitest run packages/drt` → green, including refusal parity over every corpus declaration and key-form membership
- [x] `pnpm ts-lean drt --profile nightly --jobs 8` → ≥ 1 000 000 cases, 0 divergences, 0 harness failures; `git diff .reports/tsl/drt` touches only `notRun` reasons
- [x] `rg -n "bigint.*no tsl-value|function collectDecls|ctx\.resolve" packages/drt/src/arbitrary.ts` → no match
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Keep the sample stream identical.** Changing the order or shape of `fc.oneof` or `fc.record` calls changes every sample. Every DRT count then moves, and the mutation score must be re-argued. Keep the combinators; only change how types are resolved.
- **T-P4-07's generator power is load-bearing.** The corpus boundary flip (`PredicateTree.evalTree` `lt` → `le`) is caught only because of correlated values and directed literal pools. Re-run the mutation harness.
- **Enum and literal keys.** A `Set<E>` with two members must never draw a third string. Two `frac` keys in a `Set<number>` are "outside" for the Lean decoder, so the generator may draw them (the case then counts as outside), as today.

## Out of scope

- Changing the case counts, profiles or seeds: nothing here.
- Report format: T-CLAIM-04 (`tsl-drt-report/1`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T04:05Z · impl-T-VAL-06 · in-progress → review
- Did:
  - `packages/drt/src/arbitrary.ts`: `arbitraryFor(ty, codec, options)`, `argumentsArbitrary(params, codec, ...)`, `heapShapedFor(elemTy, codec, ...)`, `correlate(args, params, codec, ...)` now take a `ValueCodec`.
  - The root is asked `codec.form(ty)` first. A refused form throws `TslValueError(<refused text>)` (read `.reason` for the bare text). A raw form throws `Error("no generator for a raw position")` (`RAW_POSITION`). A map/set key form `any` (key type that is no primitive, literal or enum) throws `NO_KEY_GENERATOR`. "No finite value" is kept as before.
  - `collectDecls` is replaced by `declGraph`, which enters records and unions through `recordForm`/`unionForm` (declared fields and variants only). Alias and enum declarations stay nodes of the `fc.letrec` knot, so an alias still costs one depth level and every sample stream is unchanged.
  - Map/set keys are drawn from the `KeyForm` (`keyArb`): `num`/`str`/`bool` as the same leaf as before (literal pools included), `strIn`/`numIn`/`boolIn` draw only members. Leaves are decided by `form` (`num`, `str`, `bool`, `undef`, `numLit`, `boolLit`, `strIn`).
  - Deleted: the private `bigint`/`fn`/`lib`/`opaque` refusal texts, `noneOf`'s `null` branches (an option whose none is `null` has no form), the key walk of the declaration collector.
  - `packages/drt/src/run.ts`: `caseArbitrary` passes the codec; the not-run reason is `no oracle: <codec's refused text>` when the generator throws a `TslValueError`, else `no generator: ...` (raw position, no finite value).
  - Tests: `arbitrary.test.ts` rewired to `arbitraryFor(ty, codec)`; the old private-text refusal test is replaced by refusal-text tests (codec text, raw position, key without generator); new corpus parity (generator refusal == `codec.form` refusal for every corpus parameter); new key-form membership tests (1000 samples each for enum, literal string, number and boolean literal keys, an alias of a literal, plus primitive keys encode). `run.test.ts`: not-run reasons (`no oracle:` / `no generator:`). `packages/cli/test/drt.test.ts`: generator vs the translator's oracle table over the corpus (`corpusFunctions`; `@ts-lean/drt` may not import `translate`), including every corpus first parameter replaced by a type without a form (bigint, null, fn, null-none option, array of bigint, tuple with fn): `fn.refused` byte-equal to the generator's reason (more than 100 entries compared) and the raw case. `packages/translate/test/oracle.test.ts`: three call sites now pass `codec`.
- Acceptance:
  - `pnpm ts-lean drt --profile pr --jobs 4 --out .tmp/drt0` (main, before) → exit 0; `... --out .tmp/drt1` and again `.tmp/drt1b` (after the final code) → exit 0; `diff <(jq 'del(.notRun)' drt0/pr.json) <(jq 'del(.notRun)' drt1b/pr.json)` → exit 0, empty; `cmp drt0/pr.json drt1b/pr.json` → exit 0 (byte-identical, notRun too: the corpus has only the 16 `not exported` entries); `cmp divergences.json` → exit 0
  - same samples, stronger: a throwaway vitest (deleted) compared the old `arbitraryFor`/`argumentsArbitrary` (from `git show HEAD:...`) against the new over every corpus function's parameters, 3 seeds x 300 samples, and over 10 hand-built keyed types (enum, literal, alias keys, tuple of literals/void), 2 seeds x 200: all equal (`toEqual`, plus a NaN/-0/Map/Set-aware JSON comparison for the corpus)
  - `node scripts/drt-mutation.mjs` baseline (main) and after: both exit 0, both `290 mutants: killed 234, survived 0, equivalent 6, uncompared 28, outside-only 20, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 82.98 %`; the written `.reports/tsl/drt/mutation.json` is byte-identical between the two runs (`cmp`). NOTE: the mutation.json COMMITTED on main differs from what the harness writes on main (corpus hash `7c12d5afec6e30dd` vs `4478613053d2a73a`, equivalent 8 vs 6, outside-only 18 vs 20, kill rate 83.57 vs 82.98): main's committed file was already stale before this task. I restored the committed file (`git checkout`), not in touches, not regenerated here.
  - `pnpm vitest run packages/drt` → 8 files passed, then after test edits `packages/drt/test/arbitrary.test.ts` (53), `run.test.ts`, `packages/cli/test/drt.test.ts` (24) green; the full `pnpm check` (below) runs the whole vitest suite (8266 tests)
  - `pnpm ts-lean drt --profile pr --jobs 4` then `pnpm ts-lean drt --profile nightly --jobs 8` (D-11 order, twice: on the claim base and again after rebasing onto main `dfd49b84`) → exit 0 both times; nightly 1000070 cases, 0 divergences, 0 harness; `git status --short .reports` → clean after nightly (pr.json, nightly.json, divergences.json byte-identical to committed; divergences.json flips `profile` after pr and is restored by nightly). `git diff .reports/tsl/drt` is therefore empty; the criterion "touches only notRun reasons" holds vacuously: no corpus declaration reaches the generator with a form-less parameter (the oracle table already refuses them first)
  - `rg -n "bigint.*no tsl-value|function collectDecls|ctx\.resolve" packages/drt/src/arbitrary.ts` → exit 1 (no match)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - every `scripts/gen-*.mjs --check` (gen-corpus-lean, gen-lean-grids, gen-lean-tokens, gen-loop-examples, gen-tsir-goldens) → exit 0 each, before and after the rebase
  - `pnpm check` on the final tree (HEAD `7678503c` plus this entry) → exit 0, `ratchet: 8266 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (the evaluate-decision differential), `run-check: all steps passed`. A first full run (before moving the parity test into `drt.test.ts`) FAILED one test, `tests/vitest-projects.test.ts` rule (d): the new `packages/cli/test/drt-generator-parity.test.ts` reached `lean/toolchain.ts`; fixed by putting its tests in the already-spawning `packages/cli/test/drt.test.ts`
  - `node scripts/check-plan.mjs` → exit 0 (on the branch the two trackers are stale by design, 3 warnings); `node .tasks/tracker.mjs` → exit 1 on the branch only because `.tasks/TRACKER.md` is stale (status flip; PROTOCOL §2). Not ticked as a branch result: the reviewer regenerates and runs it on main.
- Tree: `54d3dc0c4472dd0c5af862fc632eee1a4b3387b0` (code commit `7678503c`); base: main `dfd49b84`
- Baseline-only: yes (the only failing tests are the 3 known evaluate-decision differential)
- Probes: 12 mutants of the new code (run against `arbitrary.test.ts`, `run.test.ts`, `drt.test.ts`): key `strIn`/`numIn`/`boolIn` drawn random (killed), numeric key ignores members (killed), map key from a random string (killed), refusal text altered (killed), raw not refused in `formAt` (killed), raw message changed (killed), `any` key not refused (killed), run.ts form refusal reported as `no generator` (killed), record field type index wrong (killed), optional field always present (killed). First round had 3 survivors (raw refusal duplicated in `declGraph` and `formAt`; `any` key refused in both `keyFormAt` and `keyArb`): the duplicates were deleted, then the remaining guards killed. 0 survivors.
- Regenerated artifacts: unchanged (pr.json, nightly.json, divergences.json, TSIR goldens, Lean corpus, digest: no input changed; every `gen-*.mjs --check` exit 0). Digest claims part: not regenerated, nothing to diff.
- Flakes: none (load 8 to 140 across the session, mostly other agents; the smt NaN and drt oracle-line flakes did not occur)
- Evidence: `.reports/tsl/drt/{pr,nightly}.json` (unchanged), commit `7678503c`
- Deviations:
  1. `touches` amended (PROTOCOL §6.3): added `packages/drt/test/run.test.ts`, `packages/cli/test/drt.test.ts` (parity test against the oracle table, because `@ts-lean/drt` may not import `translate` and rule (d) forbids a new non-listed spawning test; I did not touch `vitest.config.ts`), `packages/translate/test/oracle.test.ts` (3 call sites of `arbitraryFor`). The overlap with T-PIPE-06 (and transitively T-TRK-03, T-PIPE-07 through their dependency chain) was ordered with one plan commit on main, `dfd49b84`: T-PIPE-06 `depends_on += T-VAL-06`. It was not denied.
  2. `type Tree = Tree[]` (an alias of a structural type that mentions itself) used to be generated as `[]` by the old generator alone; the codec refuses it (`type alias Tree is recursive through aliases only`, the oracle's text), so the generator now refuses it with that text. No corpus declaration has such a type (reports byte-identical); the old test that sampled `[]` for it now asserts the refusal. This is the intended consequence of one encodability rule.
  3. "arbitraryFor refuses iff the oracle entry is refused" is stated per parameter: an oracle entry may also be refused for the result or thrown type or by the translator; the test asserts: generator refuses with a form text iff some parameter has no form; then the oracle entry carries the byte-equal text unless the translator refused the declaration first.
  4. No census `cmp` and no `../qadi` write (the task has no census criterion; I ran no census).
  5. Not ticked in this entry's claims: `node .tasks/tracker.mjs` on the branch (see above).
- Open: gap for the planner: committed `.reports/tsl/drt/mutation.json` on main is stale against the harness's own output (details above); suggest regenerating it in a task that lists it. Not filed.
- Next: the generator now takes `codec` everywhere (`caseArbitrary` already did). A map/set whose key type is a record/array/etc. is a "no generator" refusal (`NO_KEY_GENERATOR`), not an ill-typed sample. Reviewer: regenerate trackers on main, run `node .tasks/tracker.mjs`.

### 2026-10-06T07:30Z · rev-T-VAL-06 · review → done (approved)
- Verdict: approve. Reviewer pins added (commit after the implementer's): four mutation survivors pinned in `packages/drt/test/arbitrary.test.ts`.
- Differential (throwaway, deleted): old generator (`git show main:packages/drt/src/arbitrary.ts`) vs new, `argumentsArbitrary` over every corpus function's parameters x 5 seeds (1592606800, 1, 20260927, 42, 7777) x 300 samples: 480 streams, all EQUAL (NaN, -0, Map, Set aware); 12 hand-built keyed types (enum, alias-of-literal, alias-of-enum, string/number/boolean literal keys, nested map/set, recursive record through Map values, array of it) x 5 seeds x 300: EQUAL. Key membership over 1000 samples: enum, literal, alias keys only draw members. Real witness on main: old `Set<[num]>`, `Set<null>`, `Set<undef>`, `Set<option>` sampled ill-typed (75/100 and 43/100 samples fail `encodeAt`: "a map/set key must be a primitive ..."); now `NO_KEY_GENERATOR`. `Set<bigint>` old: private bigint text, new: `NO_KEY_GENERATOR`. A `Set<tuple of literals>` also refuses now (form key `any`; old sampled it, ill-typed by the same rule).
- Deviation 2 (`type Tree = Tree[]` refused): accepted, one encodability rule; no corpus declaration affected. Deviation 3 (parity per parameter; result/thrown/translator refusals not covered): accepted, the translator-refusal prefix is skipped explicitly and the replaced-first-parameter test proves byte equality over 100+ oracle entries; result/thrown refusals are not parameters of the generator.
- Mutations (14 of mine, over arbitrary/run + the four test files): killed 9 (run.ts prefix, root form check, strIn leaf, truncated key members, optional never undefined, NO_KEY removed, union rank filter, raw check removed, and equivalent-by-construction `declGraph` record refusal which survives because `recordFieldsOf` throws the same text later: equivalent). Survivors: 5, of which 4 killed by the new pins (bool key constant, declaration only reachable through a map value silently an empty map, option over a type with no finite value, boolean literal field random) and 1 not pinned: swapping the option none/some weights (1:2) changes only the sample stream, which the DRT `pr` report and `drt-mutation` guard (the report is byte-identical).
- Acceptance (final tree after rebase onto `ba7547b9`, unpiped exit codes): gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens `--check` all 0; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `rg` acceptance no match (1); `pnpm vitest run packages/drt packages/cli packages/translate packages/smt packages/front packages/tsir` 0 (191 files, 7811 tests); `pnpm ts-lean drt --profile pr --jobs 4` 0 then `--profile nightly --jobs 8` 0 (1000070 cases, 0 divergences, PASS seed 1592606800), `git status .reports` clean (reports byte-identical to committed); `node scripts/drt-mutation.mjs` 0: 290 mutants, killed 234, survived 0, equivalent 6, uncompared 28, outside-only 20, unreachable 2, score 100 % (identical to baseline); its `mutation.json` write was reverted (main's committed file is stale: T-RUN-07's).
- Full `pnpm check` (uptime before 7:03 load 7.98 / after 7:15 load 13.74) on the pre-rebase tree: exit 0, `ratchet: 8293 tests, 0 unexpected, 3 known failure(s)`; rerun on the rebased final tree recorded in the merge report.
- Plan edit `dfd49b84` (T-PIPE-06 depends_on += T-VAL-06) and the `touches` amendments are legitimate (V8 on `oracle.test.ts`); `check-plan` clean.
- Gaps (not filed): `slotsOf` (correlate) still walks `types.resolve` for refs and enum/union layouts instead of the forms (not a refusal rule, but a second type walk); stale committed `.reports/tsl/drt/mutation.json` (T-RUN-07).
