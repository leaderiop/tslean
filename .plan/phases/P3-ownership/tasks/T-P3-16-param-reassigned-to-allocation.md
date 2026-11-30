---
id: T-P3-16
title: "A parameter reassigned to an allocation and then written: refuse it (TSL-E300), never a pending parameter of a backward function"
phase: P3
lane: front
status: done
owner: wf14-impl-T-P3-16
claimed_at: "2026-11-30T10:36:38Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-16 — A parameter reassigned to an allocation and then written

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-63 (wf9-impl-T-P0-63 handoff, "Open (pre-existing)"; confirmed identical on `main` by its reviewer, deviation 3). Filed by wf13-hygiene for T-P3-05's area (backward functions over owned parameters).

## Goal

A write through a parameter that a whole-parameter reassignment to an ALLOCATION can precede is refused with `TSL-E300` by `analyzeLocalMutation` (`packages/front/src/ownership/local.ts`), exactly like the T-P0-44 reviewer's rule already refuses it after a reassignment to a non-allocation. The parameter is no longer reported in `pendingParams` for that write.

## Why

`escapeFinding` (`local.ts`) marks a parameter `pending` (its interior is written: T-P3-05's backward functions update the caller's argument) and refuses a write only when a rebinding in `facts.rebinds` or an escape can precede it. A depth-0 `assign` whose value `allocatesStorage` (an object or array literal, a `spreadUpdate`) goes to `storeAllocation` instead and is NOT pushed to `rebinds` (`scanBody`, the `statement.k === "assign"` branch, `depth === 0`), so a later write through the parameter is accepted and the parameter is pending, although the write no longer reaches the caller's argument (or reaches only part of it):

```ts
// 1. the write is to a fresh object; the caller's argument is untouched in JS
function reset(p: { n: number }): void {
  p = { n: 0 }
  p.n = 1
}
const a = { n: 5 }; reset(a); a.n   // JS: 5. A backward function returns p' = { n: 1 } and the caller rebinds a: 1.

// 2. a rebuild that keeps part of the argument: the deep write DOES reach the caller's a.inner,
//    but the backward function hands back the rebuilt object, which drops every other field
function touch(p: { inner: { n: number }; tag: string }): void {
  p = { inner: p.inner, tag: "x" }   // or p = { ...p }, p = { inner: p.inner }
  p.inner.n = 1
}
```

Today `analyzeLocalMutation` returns no violation and `pendingParams = [p]` for both (T-P0-63 implementer and reviewer, reproduced on `main`: `p = { n: 0 }; p.n = 1` → no violation, pending `[l:p]`). It is latent, not live: the lowering refuses the interior write first (`TSL-E314`, "`b.n = 5` on a parameter"; `TSL-E313` for a mutating built-in such as `p = []; p.push(1)`). It becomes a silent wrong translation (the caller sees a write JavaScript never made, or loses fields) as soon as a task narrows `TSL-E313`/`TSL-E314` for parameters (T-P2-31 and successors), so the rule must be in place first.

## Read first

- `packages/front/src/ownership/local.ts`: `scanBody` (the `assign` branch: `reassigned`, `storeAllocation`, `reboundElsewhere`, `rebinds`), `escapeFinding` (the `isParam` block: "A parameter rebound to another value before the write"), the header comment (the rebinding rule, "reviewer of T-P0-44")
- `packages/front/test/ownership-local.test.ts`: "a write through a parameter rebound to another value: TSL-E300, directly or through a for-of binding" (the T-P0-44 reviewer's rule; extend it, do not layer a new file)
- spec 007 §3 R-Escape and the paragraph "A whole-parameter assignment (`x = x + 1`) rebinds the callee's own name and is not a parameter mutation" (a write AFTER such a rebinding is not a write of the caller's argument either)
- T-P0-63 handoff ("Open (pre-existing)"), T-P3-05 (backward functions)

## Deliverables

- `local.ts`: a whole-parameter reassignment to an allocation is ordered like a rebinding for the parameter rule: a write through the parameter (direct, field-deep, element, or through a `for...of` binding over it) that such a reassignment can precede is `TSL-E300` with the existing message family ("mutation of parameter … after it was rebound …", reworded to cover an allocation), and the parameter is not pending for that write. The locals rule (a `let` local reassigned to an allocation stays owned and writable, T-P0-44/T-P0-63) does not change.
- tests in `ownership-local.test.ts`: both examples above (and `p = []; p.push(1)` at the analysis level, `keepReceiverMutation`), each `TSL-E300` with an empty `pendingParams` for `f`; controls: the reassignment AFTER the write (accepted, pending `[p]`), the reassignment inside a loop body after the write (`TSL-E300`: it precedes the next pass), a reassignment in the other arm of an `if` (accepted, T-P0-63 arm exclusivity), and a `let` local reassigned to an allocation then written (accepted).

## Instructions

1. Red first: add the tests and show they fail on `main` (no violation, pending `[l:f_p]`).
2. Make the minimal change in `local.ts`: e.g. also record a depth-0 reassignment of a PARAMETER in `rebinds` (or a parameter-only list) whatever its value, keeping `storeAllocation` for the contents bookkeeping; check that the per-field contents rule and the T-P0-63 rebuild rule (`spreadUpdate` / one root spread) still see the store.
3. Refusing is the sound choice here. Accepting case 1 as a write to a fresh local (owned, not pending) would be precise, but it needs a "parameter becomes a local" state on every path; that is out of scope.

## Acceptance criteria

- [x] the new tests fail on `main` and pass on the branch; every T-P0-44 / T-P0-63 test still passes — `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-integration.test.ts packages/front/test/ownership-params.test.ts` → exit 0
- [x] corpus unaffected (the case is masked by `TSL-E313`/`TSL-E314` today) — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical
- [x] mutation probe: revert the `local.ts` change with the new tests in place → at least the two Goal examples fail
- [x] `pnpm check` exits 0 (reviewer's full run, PROTOCOL §9)

## Pitfalls

- `reassigned` already makes an element chain unattributed (`facts.reassigned.has(root)` in the chain walk); do not double-report. Messages are deduplicated per declaration.
- `T-P3-10` (todo) also touches `packages/front/src/ownership/**`; the two are not run concurrently (§3.4).
- Do not change `effects.ts`'s `mutatesParams` here: a refused declaration leaves the program (spec 007 §13), so its summary is not consumed.

## Out of scope

- Narrowing `TSL-E313`/`TSL-E314` for parameters (T-P2-31 and the P8 heap model).
- Accepting case 1 precisely (the parameter as a fresh owned local after the reassignment).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T11:55Z · wf14-impl-T-P3-16 · in-progress → review
- Did: `packages/front/src/ownership/local.ts`: `collect` (the depth-0 `assign` branch) also pushes a whole-PARAMETER reassignment to an allocation onto `rebinds` (`storeAllocation` still records the contents, so the per-field contents rule and the T-P0-63 rebuild rule see the store unchanged; locals are untouched: only `params.includes(root)` is pushed); `escapeFinding` computes `rebound` before the pending mark and does not mark a parameter pending when a rebinding can precede the write (`paramRebound`); the refusal message is reworded ("mutation of parameter … after it was rebound to another value (an allocation, or a value allocated elsewhere): the write does not reach the caller's argument"); the header comment and the `Facts.rebinds` doc name the new rule. `packages/front/test/ownership-local.test.ts`: one new `it` next to the T-P0-44 reviewer's rebinding test ("a write through a parameter reassigned to an allocation: TSL-E300, and the parameter is not pending (T-P3-16)"): Goal example 1 (`p = { n: 0 }; p.n = 1`), example 2 in three shapes (`p = { inner: p.inner, tag }`, `p = { inner: p.inner }`, `p = { ...p }` as `spreadUpdate`, then `p.inner.n = 1`), `p = []; p.push(1)` (synthetic `extCall`, the analysis level as under `keepReceiverMutation`), a `for...of` binding over the reassigned parameter; each `TSL-E300` with empty `pendingParams`; controls: reassignment after the write (accepted, pending `[l:f_p]`), inside a loop after the write (`TSL-E300`), in the other `if` arm (accepted, pending `[l:f_p]`), a `let` local reassigned to an allocation then written (accepted, nothing pending).
- Acceptance:
  - red first: `pnpm vitest run packages/front/test/ownership-local.test.ts -t T-P3-16` on commit 364a7a71 (tests only, `local.ts` = `main`) → exit 1, 1 failed (received `codes: []`, `pending: ["l:f_p"]`)
  - `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-integration.test.ts packages/front/test/ownership-params.test.ts` → exit 0, 3 files, 2372 passed
  - `pnpm vitest run packages/front` → exit 0, 94 files, 6986 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (547 tasks valid, 1 warning: stale tracker, expected on a branch)
  - `pnpm check`: not run by the implementer (§7: the diff touches no scripts/config/schema); it is the reviewer's full run (§9)
- Tree: 2743c49dbe3305840d0ab1a17fc9eabae1a927be (before this handoff commit); base f3a5e63a (main has since moved to 8588c7c3; reviewer rebases)
- Baseline-only: n/a (no full run by the implementer)
- Probes: (1) `local.ts` reverted to `main`, new tests in place, every `expect` made `expect.soft` → the assertions at lines 915 (example 1), 918/919/920 (example 2, three shapes), 923 (`p.push`), 926 (for-of), 931 (loop control) fail; the controls (930, 932, 937) pass on `main`, as they should. (2) only the `rebinds.push` for parameters removed → killed (test fails). (3) only the pending guard removed (`if (isParam) pending.add(root)`) → killed (test fails on `pending`). 3 mutations, 3 killed, 0 survivors.
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; the corpus is masked by TSL-E313/E314, as the task predicted)
- Flakes: none (load average 25-33 during the runs)
- Evidence: commits 364a7a71 (red tests), e0318db9 (fix)
- Deviations: (1) the pending change also applies to the pre-existing non-allocation rebinding (`o = p; o.n = 1`): a parameter is no longer pending for any write a rebinding of it can precede. The Deliverable asks that "the parameter is not pending for that write"; one rule for both rebinding kinds is simpler and consistent (in both, the write does not reach the caller's argument), and the declaration is refused anyway (spec 007 §13). No existing test asserted pending on that refused shape; all pass. Accept or reject.
- Open: none. The Goal examples stay masked in production by TSL-E313/TSL-E314 until T-P2-31 narrows them; this rule is now in place first.
- Next: reviewer: rebase onto main, run the three acceptance vitest files, both generator `--check`s, the mutation probe, then the single full `pnpm check`.

### 2026-11-30T12:40Z · wf14-rev-T-P3-16 · review → done
- Reviewed (§9, in order) the diff `main...tsl/T-P3-16-param-reassigned-to-allocation` against Goal, Deliverables, Out of scope, Pitfalls and §7: only `touches` plus this task file changed; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `rebinds` is read only by `escapeFinding`; the new push is guarded by `params.includes(root)`, so the locals path (`precedes(root, rebound)` for a local root) is unchanged; `storeAllocation` still runs first, so the per-field contents and T-P0-63 rebuild rules see the store. No double report (messages deduplicated per declaration; the element-chain `reassigned` path returns before the parameter block). `effects.ts` untouched (Pitfall). Side effect noted, not a defect: a parameter that is no longer pending and not escaped now lands in `borrowedLocals` of a REFUSED declaration, which leaves the program (spec 007 §13).
- Acceptance (re-run by the reviewer, not taken from the implementer's log):
  - red first: `local.ts` replaced by `main`'s with the new tests in place (`expect` → `expect.soft`), `pnpm vitest run packages/front/test/ownership-local.test.ts -t T-P3-16` → 1 failed; failing assertions at lines 915 (example 1), 918/919/920 (example 2, three shapes), 923 (`p.push`), 926 (for-of), 931 (loop control); the other controls pass on `main` as they should. Restored, tree clean.
  - `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-integration.test.ts packages/front/test/ownership-params.test.ts` → exit 0, 3 files, 2372 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical
  - mutation probe of the acceptance (revert `local.ts`): see the red-first line: both Goal examples fail
- Mutations (implementation; the three acceptance files each time): M1 push every allocation reassignment (locals too) onto `rebinds` → killed (6 failed); M2 drop the parameter push → killed (1); M3 pending unconditional for a parameter → killed (1); M4 never return the rebound refusal → killed (2); M5 `paramRebound` ignores order (`rebound.length > 0`) → killed (2); M6 never mark pending → killed (166). Tests: the three controls (reassignment after the write, other `if` arm, `let` local) each flipped to expect the refusal → each fails (controls are not vacuous). 9 mutations, 9 killed, 0 survivors.
- Public-interface probe (throwaway fixture through `extractProgram` with `keepReceiverMutation`, then `analyzeLocalMutation`; deleted after): `p = []; p.push(1)` → TSL-E300, not pending (main: no violation, pending `[l:p]`); `p = q; p.push(1)` → TSL-E300, not pending (main: TSL-E300 and pending); `p.push(1)` and `p.push(1); p = []` → no violation, pending `[l:p]` on both; `let o = [0]; o = [1]; o.push(2)` → accepted.
- Deviation 1 (pending also dropped for the non-allocation rebinding): ACCEPTED. Reproduced above (`rebind`): the declaration is refused on both main and branch, only its pending mark differs; the Deliverable's "not pending for that write" reads naturally as one rule for every rebinding, and a refused declaration's summary is not consumed (spec 007 §13).
- Deviation 2 (base moved): rebased onto `main` c00361c7 (new commits: plan files only, no code); clean rebase.
- R4: the task lists no regenerated artifact; both generators byte-identical (above).
- Cheap gates (branch, before rebase): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (547 tasks valid, 1 warning: stale tracker, expected on a branch).
- Full run: `pnpm check` on the rebased tree 2f8a0ac9 → exit 0, "run-check: all steps passed"; vitest 3 failed | 12082 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes. Load average 30-32 at start, 17 at end; no flakes.
- Open: none.

### 2026-11-30T13:05Z · wf14-rev-T-P3-16 · done (re-checks after main moved)
- The first `--ff-only` merge failed: `main` moved to 1a3273af (T-TRK-37, T-PS-09, T-TRK-16, T-P2-42, T-FLOW-35 filing; they touch `packages/translate`, `packages/cli`, `scripts/tsl-census.mjs`, `vitest.config.ts`, `lean/TsLean/Examples/EmittedLoops.lean`, spec and plan files, nothing in `packages/front`). Rebased cleanly onto 1a3273af and re-ran what those commits can affect (§9): `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (549 tasks valid, stale-tracker warning only); `pnpm vitest run packages/front packages/translate tests/tsl-census-readonly.test.ts` → exit 0, 189 files, 8081 passed; `pnpm vitest run packages/cli` → exit 0, 26 files, 836 passed. Load average 15-20.
- Main moved again to a18ea798 (plan-only: T-BLT-21 task file and `.tasks/TRACKER.md`); rebased cleanly; `node scripts/check-plan.mjs` → exit 0 (549 tasks valid). Nothing else can be affected.
