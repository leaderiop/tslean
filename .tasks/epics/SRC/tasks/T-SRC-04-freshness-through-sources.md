---
id: T-SRC-04
title: "Freshness and unique ownership through value sources; every newly admitted shape agrees with Node"
phase: SRC
lane: front
status: done
owner: impl-T-SRC-04
claimed_at: 2026-10-06T09:44:34Z
size: L
priority: critical-path
depends_on: [T-SRC-03, T-BLT-02, T-BLT-08, T-FLOW-11, T-P2-55, T-BLT-17]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/front/test/fixtures/fresh-shapes/**"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/fixtures/fresh-shapes/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-217
decision: [D-09, D-10, D-11]
findings: [C11.1, C11.4]
fulfils: []
relates: []
---

# T-SRC-04 — Freshness and unique ownership through value sources; every newly admitted shape agrees with Node

## Goal
The three freshness predicates collapse into two named queries of `value-sources.ts`: `isAllocation` (`local.ts`), `isFreshTemporary` (`receiver-mutation.ts`) and `isFreshAllocation` (`params.ts`) become `isFreshStorage` and `isUniquelyOwned`. `local.ts#scanExpr`'s value-carrying cases read `valueRoots`, and the conservative clauses T-SRC-03 kept are removed.

This **widens acceptance**. Each shape that stops being refused gets three things:
- a front test;
- a Node-vs-Lean row that agrees;
- a place in a clean DRT run.

Spec 007 lists the fresh shapes by the one rule, and every census and golden change is explained. No shape becomes newly *refused* unless it is an explained bug.

## Why
- **C11.1:** after T-SRC-03 the relation lives in one module, but three predicates still hand-list cases:
  - `isAllocation` misses `cond`/`logic`/`assumeCast` and fresh-container results;
  - `isFreshTemporary` misses `logic`;
  - `isFreshAllocation` misses constructors, `cond` and casts (D-09 Rationale).
- **C11.4:** those omissions refuse sound programs. `const t = c ? [] : []; t.push(1)` is refused today. D-09 verified that every current divergence over-refuses (loud); none is silent. Removing them is safe only when each newly accepted shape is shown to agree with JavaScript (D-09 Open risks: "Any disagreement blocks the task; it is not waived").
- **Why `critical-path`:** this task widens an ownership rule (ADR-EL-012). A wrong acceptance is a silent mistranslation.

## Findings addressed
- **C11.1:** closed. With T-SRC-03 and T-FLOW-10, every one of the seven places reads `value-sources.ts`.
- **C11.4:** closed. The over-refusals are removed, each backed by Node agreement.

## Decision
- **D-09 "Consequences", SRC-03** (final id T-SRC-04, D-10 §12): predicates → `isFreshStorage`/`isUniquelyOwned`; `scanExpr` value cases → `valueRoots`. Evaluation order, call retention and `resultDiscarded` stay in `local.ts`: they are escape policy, not value relations. Every newly accepted shape gets a front test, a Node-vs-Lean row and DRT.
- **D-09 "Spec/CCR impact":** spec 007 is updated where it enumerates fresh shapes (§1 "every reaching definition allocates"; §4 R-UniqueParam's fresh allocation; §4a's fresh temporaries). A CCR is required.
- **D-10 §7:** this task is last on `ownership/local.ts`, `ownership/params.ts`, `lower/receiver-mutation.ts`, the goldens, spec 007 and the census. It follows T-BLT-02 (value sources read the catalogue), T-BLT-08 (constructor forms) and T-FLOW-11.

## Read first
- `packages/front/src/value-sources.ts` (T-SRC-03, with T-BLT-02's catalogue-backed `resultRelation`): `isFreshStorage`, `isUniquelyOwned`, `valueRoots`, and the `// kept conservative until T-SRC-04` clauses T-SRC-03 left in `local.ts`/`effects.ts`.
- `packages/front/src/ownership/local.ts`:
  - `isAllocation` (`:142` on 87316129) and its callers (`:715`, `:736` — the "locally allocated" rule, spec 007 §1);
  - `scanExpr` (`:563`).
- `packages/front/src/lower/receiver-mutation.ts#isFreshTemporary` (`:48`) and `chainsFresh`; `refuseReceiverMutation` (TSL-E313, spec 007 §4a).
- `packages/front/src/ownership/params.ts#isFreshAllocation` (`:94`) and its caller at `:619` (R-UniqueParam, TSL-E301).
- The other `isFreshTemporary` users: `packages/front/src/effects.ts:312` (parameter mutation facts) and `packages/front/src/ownership/exact.ts:368` (T-FLOW-04 may have moved it; locate with `rg`).
- `spec/components/007-ownership-tier1.md` §1 (terms), §4, §4a (fresh temporaries), §11 (codes).
- `packages/translate/test/array-index-callbacks.test.ts`: the Node-vs-Lean pattern. It imports the fixture module, computes each expected value by running it in Node, and `#guard`s the emitted Lean. The helpers are in `packages/translate/test/support/lean-probe.ts`, as T-OUT-01 left them.

## Deliverables
- **`value-sources.ts`:** `isFreshStorage`/`isUniquelyOwned` are final. Add `freshnessWitness(expr)`, a one-line human reason naming the source that makes a value non-fresh; diagnostics use it in place of the three predicates' ad hoc messages.
- **`ownership/local.ts`:**
  - `isAllocation` is deleted; "locally allocated" is `isFreshStorage`;
  - `scanExpr`'s `var`/`field`/`index`/`lambda`/`cond`/`logic`/`assumeCast`/literal cases escape the roots `valueRoots` reports (`same ∪ part ∪ view` escape the value; `held` escapes what it holds);
  - T-SRC-03's conservative clauses are removed;
  - `holdsSharedValue` is deleted.
- **`lower/receiver-mutation.ts`:** `isFreshTemporary` and `chainsFresh` are deleted. The TSL-E313 check calls `isFreshStorage`; the returns-the-receiver chain is covered by `is` sources.
- **`ownership/params.ts`:** `isFreshAllocation` is deleted; R-UniqueParam's fresh case is `isUniquelyOwned(arg)`.
- **`effects.ts`, `ownership/exact.ts`:** their `isFreshTemporary` calls become `isFreshStorage`.
- **`packages/front/test/fixtures/fresh-shapes/`** (`input.ts`, `tsconfig.json`) holds one exported function per newly admitted shape. Test fixtures under `packages/*/test/fixtures` carry no `fixtures/README.md` provenance row, as for every existing one.
- **`packages/translate/test/fixtures/fresh-shapes/input.ts` and `tsconfig.json`, and `packages/translate/test/fresh-shapes.test.ts`:** the Node-vs-Lean rows.
- **Regenerated artefacts, each delta listed:** `fixtures/golden/tsir/**` (`node --experimental-strip-types scripts/gen-tsir-goldens.mjs`), `lean/TsLeanCorpus/**` (`node --experimental-strip-types scripts/gen-corpus-lean.mjs`) and `.reports/tsl/census/qadi.json` (`node scripts/tsl-census.mjs`).
- **`spec/components/007-ownership-tier1.md`:**
  - §1 defines *fresh storage* and *uniquely owned* by the value-sources rule;
  - §4 and §4a list the shapes by that rule;
  - a Change History row carries the CCR reserved at claim.

## Interface
```ts
// packages/front/src/value-sources.ts (final)
export function isFreshStorage(expr: TsirExpr): boolean     // allocates, or every "is" source (casts included) is fresh storage
export function isUniquelyOwned(expr: TsirExpr): boolean    // isFreshStorage(expr) && no held local and no opaque in valueRoots(expr)
export function freshnessWitness(expr: TsirExpr): string | undefined  // undefined when fresh; else e.g. "the local `xs`", "the result of a user call"
```

## Instructions
1. **Claim.** Reserve a CCR (PROTOCOL §8), because spec 007 changes. Record the claim-point baselines:
   - census, as in T-SRC-02 Instruction 1;
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report > "$TMPDIR/T-SRC-04-parity-base.md"`, the fixtures/apps refusal table.
2. **Enumerate the widening before coding.** Run the old and new predicates side by side over:
   - (a) every expression of every golden;
   - (b) every position-table probe (`packages/tsir/test/support/positions.ts`) with a fresh literal and with a shared local placed in each position;
   - (c) the shapes below.
   
   The list of inputs where a new predicate says fresh or owned and the old one did not is the **admitted set**. Record it in the handoff. It must include at least:

   | Shape | Old predicate that refused it | Code today |
   |---|---|---|
   | `const t = c ? [] : []; t.push(1)` | `isAllocation` (no `cond`) | TSL-E300 |
   | `const t = xs.slice(); t.push(1)` | `isAllocation` (no fresh-container result) | TSL-E300 |
   | `const t = [1, 2] as number[]; t.push(3)` | `isAllocation` (no `assumeCast`) | TSL-E300 |
   | `(c ? [] : [1]).push(2)` used as a value | none (`isFreshTemporary` has `cond`): negative control, stays accepted | — |
   | `([] as number[] \|\| [1]).push(2)` | `isFreshTemporary` (no `logic`) | TSL-E313 |
   | `touch(new Map())` with `touch` mutating its parameter | `isFreshAllocation` (no constructor) | TSL-E301 |
   | `touch(c ? [] : [1])` | `isFreshAllocation` (no `cond`) | TSL-E301 |
   | `touch([1] as number[])` | `isFreshAllocation` (no cast) | TSL-E301 |
   | `touch({ inner: a })` | none: stays **refused** (holds `a`: 55baac12), negative control | TSL-E301 |

   Any admitted input that is **not** a fresh top-level allocation holding only fresh or primitive values is a bug: stop and fix it.
3. **Implement the migration.** Follow the Deliverables:
   - `isAllocation` → `isFreshStorage`;
   - `isFreshTemporary` → `isFreshStorage`;
   - `isFreshAllocation` → `isUniquelyOwned`;
   - `scanExpr`'s value cases → `valueRoots`.
   
   Remove T-SRC-03's conservative clauses one at a time. Each removal is a widening, so it joins the admitted set and needs the same probes.
4. **Front tests.** In `packages/front/test/fixtures/fresh-shapes/input.ts`, write one exported function per admitted shape plus the two negative controls. Assert through extraction outcomes (`extractProgram`) in the owning test file:
   - `ownership-local.test.ts` for TSL-E300;
   - `receiver-mutation.test.ts` for TSL-E313;
   - `ownership-params.test.ts` for TSL-E301.
   
   Each test is named "admits <shape> (T-SRC-04; was <code>)". Each fails on `main` and passes on the branch.
5. **Node-vs-Lean rows.** In `packages/translate/test/fixtures/fresh-shapes/input.ts`, write the same shapes as functions that return an observable value, for example the pushed array or the mutated map's size. `fresh-shapes.test.ts` extracts and translates the fixture, imports the fixture module, computes each expected value in Node, emits one `#guard` per row (at least three rows per shape, including an empty input) and runs `lean` from `support/lean-probe.ts`.
   - **Required:** every guard holds, and the translation of every admitted shape elaborates.
   - **If a shape disagrees:** revert that shape's widening (keep it refused), record why, and continue. A disagreement is never waived (D-09).
6. **DRT.** Run `pnpm ts-lean drt --profile pr` → exit 0 (0 divergences, 0 flaky, 0 harness errors) over the regenerated corpus. If a corpus declaration newly extracts (a census/golden delta), also run `pnpm ts-lean drt --profile pr --only <its v: id>` for each one and record the case counts.
7. **The position sweep** (D-09 Open risks, T-P3-14 style). In `packages/front/test/value-sources.test.ts`, add a sweep over every position of `packages/tsir/test/support/positions.ts`. It places a fresh literal and a shared local in each position and asserts `isFreshStorage`/`isUniquelyOwned` against an expectation table keyed by kind. A new kind fails to compile.
8. **Regenerate** the goldens, the corpus and the census. For every delta against the claim-point baselines (not against a stale committed census: T-P0-64), write one line in the handoff: declaration, old outcome, new outcome, and which admitted shape explains it. Any newly *refused* declaration must be explained as a found bug, with a new finding filed.
9. **Spec 007:** define the two terms in §1, rewrite the fresh-shape lists of §4 and §4a to reference them, and add the Change History row with the CCR.
10. **Deletion checks,** then `pnpm check`, then hand off.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `value-sources.test.ts`: the position sweep, and a row per admitted shape for `isFreshStorage`/`isUniquelyOwned`;
  - the "admits …" outcome tests in `ownership-local.test.ts`, `receiver-mutation.test.ts` and `ownership-params.test.ts`;
  - `packages/translate/test/fresh-shapes.test.ts` (Node-vs-Lean).
- **Deleted as waste:** `receiver-mutation.test.ts`'s direct `isFreshTemporary` checks (the per-call census at `:153-166` that calls `isFreshTemporary(operand)`, and any other direct predicate case). Their inputs move to `value-sources.test.ts` as `isFreshStorage` rows; the corpus-wide "every receiver-mutating call of every extracted declaration is on fresh storage" assertion moves with them. The analysis-outcome tests stay.
- **Kept unchanged (regression guards):** the refusals the negative controls pin (`touch({ inner: a })`, shared locals and parameters as receivers); every `ownership-*.test.ts` case not about an admitted shape; `effects-trust.test.ts`.

## Acceptance criteria
- [ ] The old predicates are gone: `rg -n "\b(isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh)\b" packages/front/src packages/front/test` → no match. `rg -n "kept conservative until T-SRC-04" packages/front/src` → no match.
- [ ] One rule: `rg -n "isFreshStorage|isUniquelyOwned" packages/front/src` shows definitions only in `value-sources.ts`, with callers in `local.ts`, `params.ts`, `receiver-mutation.ts`, `effects.ts` and `exact.ts`.
- [ ] The admitted set is recorded in the handoff, and every entry has:
  - (a) an "admits …" front test that fails on `main` and passes here — `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/receiver-mutation.test.ts packages/front/test/ownership-params.test.ts` → all pass;
  - (b) Node agreement — `pnpm vitest run packages/translate/test/fresh-shapes.test.ts` → all pass, with every `#guard` holding;
  - (c) `pnpm vitest run packages/front/test/value-sources.test.ts` → all pass, including the position sweep.
- [ ] Negative controls stay refused: the `touch({ inner: a })` test and the shared-receiver tests pass unchanged.
- [ ] DRT is clean: `pnpm ts-lean drt --profile pr` → exit 0, 0 divergences. Every newly extracted corpus declaration is listed with its `--only` run.
- [ ] Every golden, corpus and census delta is listed and explained:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical to the committed regenerated goldens;
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical;
  - re-running `node scripts/tsl-census.mjs` reproduces the committed `qadi.json`;
  - no newly refused declaration unless it is filed as a finding.
- [ ] Spec 007 updated with a CCR: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **The contents of fresh storage are tracked separately.** `store(…, contents)` records what a fresh local holds. `isFreshStorage` says only that the *top-level* storage is new. Never use it where "holds nothing shared" is meant; that is `isUniquelyOwned` (R-UniqueParam; 55baac12).
- **A fresh-container result holds its source's *elements*.** `const t = xs.slice(); t[0].n = 1` writes into `xs`'s element. The contents rule must still see `xs` in `held` (a `held` source). Probe it as a negative control if the admitted set includes `xs.slice()`.
- **`isUniquelyOwned` ignores `part` roots (T-SRC-03 review).** For a returns-operand mutator the other operands are `part` sources, so `new Map().set(k, a)` and `[].fill(a)` are `isFreshStorage` with `held` empty and `opaque` false, i.e. `isUniquelyOwned` TRUE although the container now holds `a` (the call's `mutatingCallOf` store, which `local.ts` records via `store(root, …)`, is what keeps it sound today). Before any consumer treats `isUniquelyOwned` as "holds nothing shared" for such a chain, either make the `part` sources of an `is` operand count against it or keep the `store` contents authoritative; probe `new Map().set(k, a)`, `[].fill(a)` and `[b].concat(a)` as negative controls.
- **A returns-the-operand mutator's result IS its operand** (`is`, not `held`): `const y = arr.sort()` aliases `arr` (T-P0-49). `isFreshStorage(arr.sort())` is true only when `arr` is itself fresh.
- **The census baseline may be stale on `main`** (T-P0-64). Compare against the claim-point run, never the committed file, unless T-P0-64 is done.
- **Lean-side failures matter.** A widening that makes a declaration extract but not elaborate is a translator gap. Revert that shape and file a finding; never ship a corpus that does not build (`pnpm check` runs lake).

## Out of scope
- `flowExact` (T-FLOW-10, done earlier).
- The catalogue fact reader (T-BLT-02, done earlier).
- New ownership rules beyond the freshness predicates (Tier 2, P8).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T14:20Z · impl-T-SRC-04 (continuation) · in-progress → review
- Did:
  - `value-sources.ts`: `isFreshStorage`/`isUniquelyOwned` final (`isUniquelyOwned` also refuses a `part` or `view` root, so `new Map().set(k, a)`, `[].fill(a)`, `[b].concat(a)` are not owned); new `freshnessWitness(expr, params?)`; `callbackResults` (a fresh container built by a callback returning a reference holds an opaque value); a `spreadMerge` `when` test is no longer a held operand (read, not stored); `everyRoot` exported.
  - `ownership/local.ts`: `isAllocation`, `keptConservativeContents`, `holdsSharedValue` deleted; `scanExpr`'s `var`/`field`/`index` cases escape `everyRoot(valueRoots)`, and `cond`/`logic`/`assumeCast`/`array`/`object`/`spread*`/`lambda` escape their `is`/`held`/`captured` sources, an operand that is only read gets `scanCalls`; "locally allocated" is `allocatesStorage` = `isFreshStorage` and not a function value (a closure is fresh storage but has no slots: control `closureLocal`, found in this continuation).
  - `lower/receiver-mutation.ts` (`isFreshTemporary`, `chainsFresh` deleted; TSL-E313 calls `isFreshStorage`, message from `freshnessWitness`), `ownership/params.ts` (`isUniquelyOwned(arg)`), `effects.ts`, `ownership/exact.ts` (`isFreshStorage`).
  - Tests: `packages/front/test/fixtures/fresh-shapes/` (one export per admitted shape and per control), "admits <shape> (T-SRC-04; was <code>)" in `ownership-local`, `receiver-mutation`, `ownership-params` tests; `value-sources.test.ts` (ADMISSIONS table with the old predicates' answers, position sweep over `positions.ts`, `freshnessWitness` rows incl. a libConst row added here); `packages/translate/test/fresh-shapes.test.ts` + fixture (Node-vs-Lean, in `SPAWNING_TESTS`). Direct `isFreshTemporary` cases of `receiver-mutation.test.ts` moved to `value-sources.test.ts` rows.
  - Spec 007 (§1 two terms, §4/§4a by the rule, Change History CCR-EL-217; `spec/README.md` row), `.reports/tsl/census/qadi.json`, one golden, digest report hash, DRT reports' `tsirHash`.
- Admitted set (the new predicate says fresh/owned, the old one did not; every one is a fresh top-level allocation holding only fresh or primitive values, or fresh storage whose held values stay tracked by `store` contents): TSL-E300 `c ? [] : []`, `xs.slice()`, `[1,2] as number[]`, `xs.slice() || [1]`, `a.concat(b)`, `xs.map(x => x+1)`, `[3,1,2].sort()`, reassignment through a conditional of allocations, `{...(t ? {a:1} : {})}` (the `when` test is read); TSL-E313 `(xs.slice() || [1]).push(2)`, `(xs.slice() || [0]).sort()`, `(xs.slice() && xs.slice().reverse()).sort()`, plus `exact.ts` after a fresh mutation; TSL-E301 `touch(new Map())`, `touch(c ? [0] : [1])`, `touch([1] as number[])`, `touch([3,1].sort() || [0])`, `touch([3,1].sort())`, `touch(new Map().set("a", 1))`. Controls that stay refused/accepted (pinned): `touch({ inner: a })`, `c ? xs : []`, `xs as number[]`, `xs || [1]`, `xs.sort()`, `xs.slice()` element write (`t[0].n = 1`), `new Map().set(k, a)`, `[].fill(a)`, `[b].concat(a)`, `[1].map(f)` with a reference-returning callback, closure capturing `a`; `(c ? [] : [1]).push(2)` stays accepted.
- Acceptance (worktree ../tsl-T-SRC-04):
  - `rg -n "\b(isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh)\b" packages/front/src packages/front/test` exit 1 (no match); `rg -n "kept conservative until T-SRC-04" packages/front/src` exit 1.
  - `pnpm vitest run packages/front/test/{ownership-local,receiver-mutation,ownership-params,value-sources}.test.ts` exit 0, 2487 passed (+1 libConst row afterwards: value-sources 151 passed). On clean main (base worktree, same test files + fixture): 26 failed, every "admits ..." test among them.
  - `pnpm vitest run packages/translate/test/fresh-shapes.test.ts` exit 0, 7 passed.
  - `gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (129); `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0.
  - `gen-tsir-goldens.mjs --report`: identical to the claim-point report (no newly refused fixtures/apps declaration).
  - census: `node scripts/tsl-census.mjs` on the branch and on a clean main worktree at the SAME qadi checkout (d913a459) -> `cmp` exit 0 (byte-identical); no census delta from this task; the committed file differs from the previous commit only by qadi drift (sha and `DecisionCache`-style declaration counts) and is committed from the branch run. Wrote under `../qadi`: whatever `tsl-census.mjs` writes to `../qadi/node_modules/.cache` (T-TRK-16), nothing else.
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0 (586 PROVEN); the claims diff against `main:packages/cli/test/golden/corpus.report.digest.json` is empty (`diff` exit 0); only `report.sha256` moved (one golden, below).
  - `pnpm ts-lean drt --profile pr` exit 0: 86 functions, 16603 cases, divergences 0, flaky 0, harness 0; `--profile nightly` (last) exit 0: 1000070 cases, divergences 0, flaky 0, harness 0. No corpus declaration newly extracts (252 extracted both sides), so no `--only` runs.
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` exit 0.
  - `node scripts/check-plan.mjs` exit 0 (453 tasks; trackers stale on the branch by design, regenerated on main at merge).
  - `pnpm check` (diff touches vitest.config.ts) at load < 50 at start, twice: every step 10..90 and lake builds pass; vitest: only the 3 KNOWN-FAILURE evaluate-decision tests plus load-induced timeouts (the machine reached load 150-260 from other agents): run 1 `packages/cli/test/report.test.ts` F6 (135 s, passes alone: 56 passed), run 2 `packages/drt/test/tsrunner.test.ts` (4 timer-bound tests, passes alone: 130 passed). So `pnpm check` did not exit 0 in either run; each non-known failure passes alone.
- Tree: see the commit this entry lands in; base 019aba72 (main has since moved to 0b8a7702, needs a rebase by the merger/reviewer).
- Baseline-only: no
- Probes: 13 mutations over `value-sources.ts`, `local.ts`, `params.ts`, `receiver-mutation.ts`, tests `ownership-local/receiver-mutation/ownership-params/value-sources/ownership-exact/effects-trust`: every `every`->`some` in `isFreshStorage` (15 failed), drop the `part` / `held` / `opaque` check in `isUniquelyOwned` (drop `part`: 4 failed; drop `held`: 26; drop `opaque`: 4), params accepts `cond`/`var` (163), `allocatesStorage` without the function-value guard (1), `isFreshStorage(call.operand)` -> `false` in deep-mutation (7), `callbackResults` -> `[]` (1), `when` test counted held again (5), TSL-E313 check always accepts (15), `valueContents` only `same` roots (84), `freshnessWitness` parameter wording inverted (10), libConst wording (survived, then killed by a new libConst witness row). Survivors: none.
- Regenerated artifacts: changed: `fixtures/golden/tsir/apps__predicate-tree.tsir.json` (`ownedLocals` of one function gains `l:results`, `l:results#2`, `l:results#3`: results built by a fresh container call, admitted shape `xs.map(...)`/`concat`), `.reports/tsl/drt/{pr,nightly}.json` (`tsirHash` of `apps/predicate-tree.ts`), `packages/cli/test/golden/corpus.report.digest.json` (`report.sha256` only; claims-part diff vs main: empty), `lean/TsLeanCorpus/**` unchanged, census committed at the current qadi (no delta vs clean main).
- Flakes: `packages/cli/test/report.test.ts` F6 wide input (passed alone, load ~120), `packages/drt/test/tsrunner.test.ts` timer tests (passed alone, load ~50 after the run, 150-230 during).
- Evidence: branch `tsl/T-SRC-04-freshness-through-sources`; logs in the worktree `.tmp/` (not committed).
- Deviations: (1) `isUniquelyOwned` also refuses `part` and `view` roots (Pitfall 3 of the task: `new Map().set(k, a)`); (2) a function value is fresh storage but never makes its local "allocated" (spec 007 §1 says so); (3) the `when` test of a spread merge is no longer held (probed: ownership-local control); (4) callbacks returning a reference make a fresh container hold an opaque value (`callbackResults`); (5) `spec/README.md` added to the task's `touches`; (6) TSL-E300/E301 admissions run through Node and the front tests; the lowering still refuses mutation of locals and parameters in production, so Lean `#guard` rows exist for the TSL-E313 shapes that lower to the facade (`Array#sort`); `Map#set`/`Set#add` rows elaborate but are opaque externals with no value to compare; (7) `pnpm check` did not exit 0 for the load-induced reasons above.
- Open: `tests/vitest-projects.test.ts` SPAWNING_TESTS list is not alphabetical around `fresh-shapes` (harmless). No new finding needed: no declaration became newly refused.
- Next: reviewer rebases onto main (0b8a7702+), re-runs the generators in order (TSIR goldens -> Lean corpus -> digest) and the claims comparison, and regenerates both trackers on main.

### 2026-10-07T17:35Z · reviewer-T-SRC-04 · review → done
- Did: independent review. Read the diff against Deliverables / Out of scope / Pitfalls. Rebased onto main c9e756ff (one conflict, `spec/README.md`: kept both Change History rows, ours renumbered 1.217 (2026-10-07) above main's 1.216 CCR-EL-218; `CCR-EL-2*`: 216 T-OUT-03, 217 T-SRC-04, 218 T-BLT-09). Re-ran every acceptance command, wrote own probes at the `extractProgram` interface (main vs branch), ran 12 own mutations, regenerated in D-11 order, ran one full `pnpm check`.
- Deviations judged (all accepted): (1) `isUniquelyOwned` also refuses `part`/`view` roots: required by Pitfall 3 (`new Map().set(k, a)`, `[].fill(a)`, `[b].concat(a)`), the `view` clause is unreachable in practice (a fresh node cannot have a direct `view` source) so it is an equivalent mutant; (2) function value fresh storage but never "allocated": a closure has no slots, spec 007 §1 says so, control `closureLocal`; (3) spread-merge `when` test no longer held: a falsy spread adds nothing and the test value is never stored (own probe `{...(o ? {a:1} : {})}` with `o.n = 9` after: Node unaffected, now admitted; a `when` value operand still held, probe `{...(c ? {inner: o} : {})}` stays refused); (4) callback returning a reference makes a fresh container hold an opaque value (`[1].map(() => a)`, `map(getA)`, `flatMap`, `Array.from(.., cb)`: all refused, own probes); (5) `spec/README.md` in touches: required by the CCR row, fine; (6) E300/E301 shapes have no Lean row because production lowering still refuses a mutation of a local/parameter (TSL-E313/E314): they are Node + front tested, the E313 shapes are Node-vs-Lean (7 tests); this is the recorded limit of D-09 and is not a new gap. Spec 007 text matches the code (§1 two terms, §4 R-UniqueParam, §4a, Change History CCR-EL-217).
- Acceptance (worktree ../tsl-T-SRC-04, rebased):
  - deletion checks `rg ... isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh` and `kept conservative until T-SRC-04` -> exit 1 (no match); definitions of `isFreshStorage`/`isUniquelyOwned` only in `value-sources.ts`.
  - vitest ownership-local, receiver-mutation, ownership-params, value-sources -> exit 0, 2487 passed; translate `fresh-shapes.test.ts` -> exit 0, 7 passed.
  - all five `scripts/gen-*.mjs --check` (corpus-lean, tsir-goldens, loop-examples, lean-grids, lean-tokens) -> exit 0. Regeneration in D-11 order (goldens, corpus, then `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0, 586 PROVEN): no file changed. Claims diff vs main digest (`verdict, steps, summary, register, theorems`): empty (only `report.sha256` differs, from the one golden `apps__predicate-tree`).
  - `gen-tsir-goldens.mjs --report` branch vs clean main worktree: identical (no newly refused fixtures/apps declaration).
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` -> exit 0.
  - `pnpm ts-lean drt --profile pr` exit 0 (16603 cases, 0 divergences, 0 harness); `--profile nightly` (last) exit 0 (1000070 cases, 0 divergences); `.reports/tsl/drt/*` unchanged after the rebase.
  - census: `node scripts/tsl-census.mjs` on the branch and on a clean main worktree at the same qadi state -> `cmp` exit 0. NOTE ../qadi is a LIVE working tree (uncommitted edits by another session; HEAD 7af1e22 then): two main runs minutes apart differ from each other, so a committed census can never be reproduced later. The branch's committed `qadi.json` (qadi drift only, no task delta) was therefore replaced by main's committed file (commit 76e89fa7). Wrote under ../qadi: `node_modules/.cache/tsl-census*` and `.tsbuildinfo` files (known T-TRK-16); nothing else by me.
  - `pnpm check` (rebased tree 76e89fa7, 24m43s, machine load 20 at start, 170-210 during the vitest phase from other agents): every step except vitest ok; vitest 8598 passed, 8 failed = the 3 KNOWN-FAILURE evaluate-decision tests + 5 load-induced timeouts outside baseline: `packages/cli/test/analyze.test.ts` seeded-bug bench, `packages/cli/test/drt-gate.test.ts` leakySpin, `packages/cli/test/report.test.ts` F6 x3. Rerun alone: analyze 49 passed (load 32), drt-gate 34 passed (load 32), report.test.ts failed twice at load 31-70 (`40 wide mutations: expected 15298 to be less than 10000`, a wall-clock budget; clean main passed 56/56 at load 37-70 so I re-ran both back to back) then passed 56/56 on the branch at load 35 and at load 17. Not caused by this diff (nothing in report.ts touched); T-TRK-25 (report-wide-input-bounds) is the planned fix.
- Probes (own, `.tmp/probe*`, main vs branch worktree, `extractProgram` with `keepReceiverMutation`, ~230 shapes): E300 locals (fresh via cond/logic/cast/slice/map/concat/sort/fill/Map#set; aliasing through cond/logic/cast/array/object/closure/spread/`when` value/escape into param array, Map, field, `o.f = c ? t : []`; reverse direction: write through the SOURCE after a fresh container copy holds its elements, `slice/map/concat/flat/with/Object.values/entries`, `new Set(xs)`, `new Map(entries)`), E313 temporaries (`xs || [1]`, `(xs.slice() && xs)`, `c ? xs.slice() : xs`, sort chains over shared, `Object.assign` targets), E301 arguments (shallow callees: `a.push`, and deep `w.inner.n = 1` callees: `{inner: a}`, `c ? {inner: a} : ...`, `{...w}`, `Object.assign({...}, w)`, `[{inner:a}][0]`, `Map#set`, `[].fill(a)`, `[b].concat([a])`, `new Set([a])`, `[1].map(() => a)`, `Array.from`, `Array.of`, `new Object/Proxy/Object()`), param-mutation facts through `is`-operand results (`w.sort()[0]`, `Object.assign(w, ..)`, `w.concat(v)`, `c ? w : []`, `(v as T[]) || []`, `v.flat()`). Result: diff main -> branch contains ONLY newly extracted sound shapes (`c ? [] : []`, `xs.slice() || [1]` local and temporary, `[1,2].slice()`/`c ? [] : [1]`/`[3,1].sort() || [0]` arguments, `{inner:{n:0}} as Wrap` and `c ? {..} : {..}` arguments, `w.slice(); y.push(..)`, `v.flat(); y.push(..)`, a `cond` test that is only read); no newly refused shape; no admitted shape aliases a caller-visible value (every one checked against Node by reasoning on the JS semantics, none writes through a name the caller holds).
- Mutations (own, 12 over value-sources/local/params/receiver-mutation/effects, tests: the 4 front files + ownership-exact + effects-trust): killed: `every`->`some` (15 failed), drop `identical.length > 0` (635), allocatesStorage without the function guard (1), `callbackResults` never opaque (1), fresh result holds nothing (8), params accepts `isFreshStorage` (330), `assumeCast` as `part` (16), effects `flowOf` all-part (5), receiver-mutation accepts `logic` (6), `cond` arms `some` (16). Survivors: (a) dropping the `view` check of `isUniquelyOwned`: equivalent (a fresh node cannot carry a direct view root: `view` is a non-fresh relation and `is` only reaches fresh nodes; any container holding a view has it as `held`/`part`); (b) dropping `logic` from `local.ts#isValueBuilder`: falls back to `scanChildren`, which escapes more (precision only, the safe direction); no soundness effect, and `logicFresh` still admitted. Both justified, not killed.
- Findings: none blocking. Gaps (state, not blocking): (i) E300/E301 admissions have no Lean-vs-Node row because production refuses mutation of locals/parameters at lowering (recorded in the test and handoff); (ii) `isUniquelyOwned` is conservative on primitive-element copies (`touch(xs.slice())`, `Object.keys(o)` stay refused, held operand); (iii) `tests/vitest-projects.test.ts` SPAWNING_TESTS not alphabetical (implementer note, harmless); (iv) a live `../qadi` makes the committed census irreproducible (T-P0-64 / T-TRK-16 territory).
- Trackers regenerated on merge (`node scripts/check-plan.mjs --write`), `--check-trackers` exit 0.
