---
id: T-P0-63
title: "Ownership escape precision II: branch-aware order, per-element sharing, element writes over local arrays, partial field escapes"
phase: P0
lane: front
status: done
owner: wf9-impl-T-P0-63
claimed_at: 2026-11-30T02:52:48Z
size: M
priority: normal
depends_on: [T-P0-44]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
  - "packages/front/test/ownership-integration.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-63 — Ownership escape precision II (loud over-refusals only)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Found by:** T-P0-44 (claude-impl-p044 handoff; filed by its reviewer, 2026-09-30).

## Goal

T-P0-44 made spec 007 R-Escape order-sensitive ("an escape that can PRECEDE the write"). It left five loud over-refusals (TSL-E300 on programs that are legal per spec). Nothing here is a silent hole. Remove each one that can be removed soundly, and keep a test that pins every refusal that stays.

## Why

Today the lowering refuses every in-place write (TSL-E313/E314, T-P0-47). `local.ts` is the net for when T-P2-31 / T-P0-48 relax that. Each over-refusal below becomes a user-visible TSL-E300 then.

## Read first

- `packages/front/src/ownership/local.ts`: the module header, `timeline`, `canPrecede` and `escapeFinding`.
- The T-P0-44 task file: its handoff "Open" list and the reviewer entry.
- `spec/components/007-ownership-tier1.md` §2–§3.

## Deliverables (each with a red-then-green test)

1. **Branch-aware order.** An escape in one arm of an `if` / `switch` does not precede a write in the other arm unless a loop back-edge joins them. Today order is source order over both arms.
2. **Element writes through a binding over a LOCAL array.** For example `const xs = [{ n: 0 }]; for (const it of xs) it.n = 1; return xs`. The write is accepted when `xs` holds only fresh elements, i.e. nothing was stored twice (no `fill`, `copyWithin`, `push(xs[i])` or self store) and no element escaped before the write. Today this stays TSL-E300.
3. **Per-slot or per-element interior sharing.** Today `stores` / contents are one boolean per root: a shared value stored in `w.a` refuses a deep write to `w.b.n`. Track contents per first field / slot where that is sound.
4. **Self-copying rebuild.** `out = [...out, x]` marks `out` as holding a shared value. Later deep writes of `out` are then TSL-E300 even though `x` is fresh. Make it precise.
5. **`const e = o.a` is a whole escape of `o`.** Make it an escape of `o.a`'s interior only, so a later `o.b.n = 1` is accepted and a later `o.a.n = 1` still refuses.

## Acceptance criteria

- [x] Each deliverable has a test that was red on the T-P0-44 code, plus a control that still refuses the unsound neighbour — `pnpm vitest run packages/front` → 0 failures.
- [x] Every T-P0-44 refusal test still passes (none removed or weakened).
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical, or any change is explained and the verify gate is re-run with its digest.
- [x] `pnpm check` exits 0.

## Pitfalls

- Every relaxation here is a *soundness* risk (the translator gives value semantics). Before accepting a shape, write the Node counter-probe for its unsound neighbour.
- A loop joins both arms of a branch through its back-edge. `try` / `catch` is not a branch: the catch runs after a prefix of the try body.
- Live views (`values` / `keys` / `entries`, `valueOf`) see the receiver's own slots (reviewer of T-P0-44). Keep them whole escapes.

## Out of scope

- Parameter uniqueness at call sites (`params.ts`, T-P3-05 / T-P0-43).
- Lifting TSL-E313/E314 (T-P2-31, T-P0-48).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T04:10Z · wf9-impl-T-P0-63 · in-progress → review
- Did (`packages/front/src/ownership/local.ts`). All five T-P0-44 over-refusals are removed. Each new acceptance is paired with its unsound neighbour, which stays TSL-E300. Every neighbour was probed in Node first, and the probes are quoted in the new describe block's header.
  1. **Branch-aware order.** `timeline` records the `if` / `switch` arms around each occurrence (TSIR switch cases never fall through). `canPrecede` drops the source-order clause for occurrences in different arms of one branch. The back-edge clause (a loop, or a function value around the branch) still joins them. A function value created before the branch still escapes on every call.
  2. **Element writes over a local array.** A write through a for-of binding whose root is a local array now goes through that array's own checks instead of being refused outright. The array must be allocated by its initializer and not rebound before the write. No escape of the array or of an element may precede the write, and it must hold nothing stored twice or shared. Self stores (`push(xs[0])`, `xs[1] = xs[0]`), `fill`, `copyWithin` and stored locals still refuse. So do copies (`slice`, spread, `map`, `filter`, `concat`, `Array.from`; probed).
  3. **Per-field contents.** Each store records the first field it fills: `w.a = p`, the fields of an object literal (initializer or reassignment), and `w.a.push(p)`. An element store or a whole-value writer (`Object.assign(o, …)`) fills any slot. A deep write under field `f` only meets stores under `f` or under any slot.
  4. **Self-copying rebuild.** `out = [...out, x]` (exactly one spread of the root) and `o = { ...o, b: x }` carry the old slots over once and are no longer self stores. Still refused: `[...out, out[0]]`, `[...out, ...out]`, a shared `x`, an old value that escaped before the rebuild, and a copy into another name.
  5. **Part escapes.** `const e = o.a` / `xs[i]` escapes only what is below that slot (`part` on the escape). A write into the root's own slots, or below another field, is accepted. The rule only applies when the root's slots hold distinct values (`allocated` and not `selfStored`). A part read of a parameter, a binding, or a local that holds itself or one value twice is still a whole escape (Node: `o.self = o`; `f({ a: s, b: s })`).
- Tests: a new describe block "ownership escape precision II (T-P0-63)" in `ownership-local.test.ts` has 5 synthetic `it`s (D1–D5) and 6 fixture functions extracted from TS (`publishOrBump`, `publishOrBumpInLoop`, `bumpLocal`, `bumpLocalTwice`, `writeOtherField`, `writeReadField` in `fixtures/ownership-local/input.ts`). On the T-P0-44 code 9 of them were red; the 2 refusal fixtures passed there too.
- Deviation (acceptance 2): one T-P0-44 assertion pinned D2's own over-refusal: a local array `[{}]`, element written through a binding, expected E300. I replaced it with its unsound neighbour (the same array after `xs.push(xs[0])`, still E300) and renamed the `it` to say so. No other T-P0-44 test changed. `ownership-integration.test.ts` (in touches) did not need a change.
- Acceptance:
  - [x] each deliverable red then green, with controls: `pnpm vitest run packages/front` → 90 files, 5987 passed (run before the fixtures were added). After the fixtures: `pnpm vitest run packages/front/test/ownership-local.test.ts` → 1492 passed. Old `local.ts` with the new tests → 9 failed.
  - [x] T-P0-44 refusal tests still pass: all of them, apart from the one replaced as described above.
  - [x] `gen-tsir-goldens.mjs --check` → 50 goldens byte-identical. `gen-corpus-lean.mjs --check` → 135 corpus files byte-identical. The verify digest is not affected.
  - [x] `pnpm check` (detached, in the worktree) → exit 0, "run-check: all steps passed". The only failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes. Load average was about 20–40 during the run.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 527 valid, with 1 warning: the tracker is stale on the branch, as expected. `git diff --stat main...HEAD` shows only the touches plus this task file. No tracker edits.
- Mutations (all killed): no arm exclusivity (2 tests fail); no self-store guard on distinct slots (1); part escapes ignore the slot (2); a rebuild with two root spreads counts as clean (1).
- Open (pre-existing, outside the deliverables, not reachable today because the lowering refuses in-place writes, TSL-E313/E314): a parameter reassigned to an ALLOCATION and then written (`p = {}; p.n = 1`, `p = { a: p.a }; p.a.n = 1`) is marked pending with no violation. The T-P0-44 reviewer's rebinding rule only covers a rebinding to a non-allocation. The backward function would write the caller's argument. It is identical on `main`; I recommend filing it for T-P3-05 / the param pass. Branch arms of the `cond` / `logic` expressions are still ordered by source order (loud), and index slots are not told apart (loud).

### 2026-11-30T05:05Z · wf9-rev-T-P0-63 · review → in-progress (changes requested)
- Reviewed `main...tsl/T-P0-63-ownership-escape-precision-2` at f12ba959 (main f88075df). Tracker diff on the branch: empty. Files changed: only `touches` plus this task file.
- Re-run: `pnpm vitest run packages/front` → 90 files, 5993 passed. Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected); `gen-tsir-goldens.mjs --check` → 50 byte-identical; `gen-corpus-lean.mjs --check` → 135 byte-identical. Full `pnpm check` not run (not approving).
- Mutations of `local.ts` (against `ownership-local.test.ts`, 1492 tests): `exclusiveArms` always false → 2 fail (killed); per-field `below` always true → 2 fail (killed); rebuild `spreads.length >= 1` → 1 fail (killed); `distinctSlots` always true → 1 fail (killed); self store not added to `selfStored` → 1 fail (killed); **chain walk keeps the binding's field `step` instead of `step = null` → 0 fail (SURVIVOR)**.
- Deviations: 1 (the replaced T-P0-44 assertion) is accepted: the old assertion pinned exactly the D2 shape and the replacement keeps its unsound neighbour. 2 accepted. 3 confirmed identical on `main` (`p = { n: 0 }; p.n = 1` → no violation, pending `[l:p]` on both); it should be filed, not fixed here. 4 and 5 accepted.
- Findings (blocking):
  - [ ] **F1, silent soundness hole (D2).** A store made THROUGH a for-of binding (`it.a = p`, `row.push(p)`, `it.a.k = p`) is recorded with `root` = the binding, but the held-contents rule in `escapeFinding` keeps only `facts.stores` with `st.root === root` after the chain walk resolves the write to the iterated array. Such stores are never seen, so a later deep write through a binding over the same local array is ACCEPTED. On `main` every one of these is TSL-E300. Reproduced from TS with `extractProgram(..., { keepReceiverMutation: true, reportOwnershipOnly: true })` + `analyzeLocalMutation`, each ACCEPTED on the branch; Node shows the divergence:
    - `(p) => { const xs = [{ a: { n: 0 } }]; for (const it of xs) { it.a = p } for (const it of xs) { it.a.n = 1 } return xs }` → the caller's `p.n` is 1;
    - the same with both statements in one body (`it.a = p; it.a.n = 1`) → `p.n` is 1;
    - `(p) => { const xs = [[]]; for (const row of xs) row.push(p); for (const row of xs) for (const c of row) c.n = 1; return xs }` → `p.n` is 1;
    - `() => { const xs = [{ a: { n: 0 } }, { a: { n: 0 } }]; const first = { n: 5 }; for (const it of xs) it.a = first; for (const it of xs) it.a.n += 1; return xs }` → `xs[0].a.n` is 7 (value semantics: 6);
    - `(p) => { const xs = [{ a: { k: { n: 0 } } }]; for (const it of xs) it.a.k = p; for (const it of xs) it.a.k.n = 1; return xs }` → `p.n` is 1.
    Fix: attribute a store whose target (or mutating-call operand) is rooted at a loop binding to the local the binding's chain resolves to (path `null`, as for any element), or resolve each store's root through `loopBindings` in the held-contents filter; the same audit applies to `selfStored` (a binding store of a part of the array, e.g. `it.a = xs[0].a`, is refused today only via an escape). Add these five shapes as red-then-green controls (at least one as a fixture extracted from TS).
  - [ ] **F2, test gap (mutation survivor).** Replacing `step = null` in the chain walk of `escapeFinding` with nothing (the binding's own first field is taken as the root's field) passes every test, yet makes `(p) => { const w = { a: [{ n: 0 }], b: [{ a: { n: 0 } }] }; w.b.push(p); for (const it of w.b) it.a.n = 1; return w }` ACCEPTED (it writes the caller's `p`; TSL-E300 on the branch as written). Add it (or an equivalent store under `w.b` with a write via a binding over `w.b` that names a field) as a control.
  - [ ] After the fix, re-run the five mutation probes above plus the F2 mutation and record them.
- baseline-only: n/a (no full run).

### 2026-11-30T04:03Z · wf9-impl-T-P0-63 · in-progress → review (date -u at writing; the two entries above carry later clock times)
- Did (review F1, F2). `store()` in `collect` (`packages/front/src/ownership/local.ts`) now also attributes a store made THROUGH a `for...of` binding (an assign target or a mutating-call operand rooted at the binding: `it.a = p`, `row.push(p)`, `it.a.k = p`) to the local that the binding's `elementOf` chain resolves to, with path `null` (any slot). It goes through the same `record` as a direct store, so `contents` (and `holdsShared` in `argumentOwnershipOracle`) and `selfStored` see it too: a binding store of a part of the array (`it.a = xs[0].a`) marks `xs` self-stored. The binding's own store is kept as before. A binding's `elementOf` is set before its loop body is walked, and mutating calls are recorded after the whole scan, so the chain is always known at the store.
- Tests (`ownership-local.test.ts`, block "ownership escape precision II (T-P0-63)"):
  - six new fixture functions extracted from TS in `fixtures/ownership-local/input.ts`, all TSL-E300: the five F1 shapes (`storeThenWriteViaBinding`, `storeAndWriteViaBinding`, `pushThenWriteViaBinding`, `storeLocalTwiceViaBinding`, `storeDeepViaBinding`) and the F2 shape (`pushFieldThenWriteViaBinding`).
  - a new `it` "D2 controls (review F1, F2)" with the five F1 shapes in synthetic form, a binding store of a part of the array (`selfStored`), the F2 shape, and a store through a binding over `w.b` followed by a direct write `w.b[0].a.n = 1`. That last control kills the mutation "binding store keeps the binding's field as the root's path". Three accepted neighbours: a fresh value stored through the binding, no store, and the F2 write with nothing pushed.
  - Red then green: on f12ba959 the five F1 fixtures and the new `it` failed (6 failed, 12 passed in the block). The F2 fixture passed there, as expected.
- Loud, recorded: a store of a non-fresh value through a binding (`for (const it of xs) it.a = p`) is now refused by itself. A later pass of its own loop writes below `xs`'s elements, which then hold `p`. A direct store in a loop (`while (c) xs[0].a = p`) is refused the same way on the branch and on `main`, and every such function is TSL-E300 on `main`. The analysis deduplicates identical messages, so the fixtures show one code. The `w.b` control stores a second local under `a` so that the store and the write give different messages, and it asserts two codes.
- Acceptance:
  - [x] `pnpm vitest run packages/front` → 90 files, 6000 passed.
  - [x] `pnpm vitest run packages/front/test/ownership-local.test.ts` → 1499 passed.
  - [x] `gen-tsir-goldens.mjs --check` → 50 goldens byte-identical. `gen-corpus-lean.mjs --check` → 135 corpus files byte-identical.
  - [ ] full `pnpm check`: not re-run for this fix. The diff stays inside `touches` and changes none of the paths that §7 says require a full run. It is left for the reviewer's full run (§9). The previous full run (on f12ba959) was baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected). No tracker edits. `git diff --stat main...HEAD`: only `touches` plus this task file.
- Mutations of `local.ts` against `ownership-local.test.ts` (1499 tests). Each mutation was applied alone and the file restored after it. All are killed:
  - `exclusiveArms` always false → 2 fail;
  - per-field `below` always true → 3 fail;
  - rebuild `spreads.length >= 1` → 1 fail;
  - `distinctSlots` always true → 1 fail;
  - self store not added to `selfStored` → 1 fail;
  - **F2**: `step = null` removed from the chain walk → 2 fail;
  - **F1**: no attribution of binding stores → 6 fail;
  - **F1**: binding store attributed with the binding's path instead of `null` → 1 fail.
  - Load average during the runs: about 19–29.
- Open: unchanged from my previous entry. The parameter reassigned to an allocation should be filed for T-P3-05.

### 2026-11-30T04:14Z · wf9-rev-T-P0-63 · review → in-progress (changes requested, round 2)
- Reviewed `main...tsl/T-P0-63-ownership-escape-precision-2` at 1274e8a9 (main b7575aec). Tracker diff on the branch: empty. Files changed: only `touches` plus this task file. The F1 fix (`store()` re-records a binding store against the local the binding's `elementOf` chain resolves to, path `null`) is correct as written: 20 throwaway TS-extracted probes (nested chains `g → row → c`, `it.a = it`, `Object.assign(it, …)`, `splice`/`unshift` through a binding, a call result stored through a binding, a direct write after a binding store, if-arm and loop variants) are all TSL-E300 where Node diverges; `plainBump` and a fresh store then write are accepted.
- Re-run: `pnpm vitest run packages/front` → 90 files, 6000 passed. `gen-tsir-goldens.mjs --check` → 50 byte-identical; `gen-corpus-lean.mjs --check` → 135 byte-identical. Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected). Full `pnpm check` not run (not approving). Load average 10–24.
- Deviations: deduplicated messages / two-code `w.b` control: accepted (reproduced). The `date -u` timestamp: accepted (the earlier entries used local time, UTC+1, labelled Z). The loud refusal of a lone non-fresh binding store: accepted (sound direction, identical on `main`). The open param-reassignment gap: still to be filed for T-P3-05 (not this task's scope).
- Independent mutations of the fix (`local.ts`, against `ownership-local.test.ts`, 1499 tests):
  - attribute with the binding's path instead of `null` → 1 fail (killed);
  - no attribution at all → 6 fail (killed);
  - **chain walk stops after one step (`break` after the first `target = element.root`) → 0 fail (SURVIVOR)**; it makes `(p) => { const g = [[{ a: { n: 0 } }]]; for (const row of g) for (const c of row) c.a = p; for (const row of g) for (const c of row) c.a.n = 1; return g }` ACCEPTED (Node: the caller's `p.n` is 1);
  - **binding store attributed only when `!value.unknown` → 0 fail (SURVIVOR)**; it makes `(ps) => { const xs = [{ a: { n: 0 } }]; for (const it of xs) it.a = pick(ps); for (const it of xs) it.a.n = 1; return xs }` with `pick = (xs) => xs[0] ?? { n: 0 }` ACCEPTED (Node: `ps[0].n` is 1);
  - binding store of the target's own part not marking `selfStored` (filter the target out of `value.locals`) → 0 fail (survivor, equivalent as far as I can find: the read `xs[0].a` is itself an escape of `xs` that precedes every binding write in the loop, so the `it.a = xs[0].a` control is refused by the escape, not by `selfStored`). Not blocking; correct the handoff claim that this control pins `selfStored`.
- Findings (blocking, tests only; no code change expected):
  - [ ] **F3, test gap.** Add a control for a store through a NESTED binding (two chain steps: `for (const row of g) for (const c of row) c.a = p`, then a write `c.a.n = 1` through the same nested chain), expected TSL-E300, so the one-step mutation fails. Preferably one fixture extracted from TS plus the synthetic form.
  - [ ] **F4, test gap.** Add a control for a store of a non-local (`unknown`) value through a binding (`it.a = pick(ps)`, a call result), then a deep write through a binding, expected TSL-E300, so the `!value.unknown` mutation fails.
  - [ ] Re-run the two mutations above and record them killed.
- baseline-only: n/a (no full run).

### 2026-11-30T04:22Z · wf9-impl-T-P0-63 · in-progress → review
- Did (review round 2, F3, F4 and the nit). Tests only. `local.ts` is unchanged.
  - **F3.** Fixture `storeThenWriteViaNestedBinding` in `fixtures/ownership-local/input.ts`, extracted from TS: `for (const row of g) for (const c of row) c.a = p`, then `c.a.n = 1` through the same nested chain → TSL-E300. The synthetic form is in the "D2 controls (review F1, F2)" `it`, plus an accepted neighbour: a fresh `{}` stored through the nested chain, then the same write → no violation.
  - **F4.** Fixture `storeCallThenWriteViaBinding` (helper `firstOr = (ps) => ps[0] ?? { n: 0 }`): `it.a = firstOr(ps)` (a call result with unknown contents) through a binding, then `it.a.n = 1` through a binding → TSL-E300. The synthetic form is in the same `it` (a call to `v:input.ts#firstOr`).
  - **Nit.** I was wrong in my previous entry: the `it.a = xs[0].a` control does not pin `selfStored`. The read `xs[0].a` is an escape of `xs`, and it precedes every binding write, so that escape is what refuses the control. I fixed the test comment to say so. The mutation "target filtered out of `value.locals` for the binding record" still survives (1501 passed). I found no shape that tells it apart. A part read of `xs` is always an escape that comes before the binding write, so I treat the mutation as equivalent.
- Mutations of `local.ts` against `ownership-local.test.ts` (1501 tests). Each was applied alone, by the script `mutate-p063.sh` in my private scratch dir, and the file was restored afterwards:
  - F3: `break` after `target = element.root; seen.add(target)` in `store()` → 2 failed (killed: the F3 fixture and the D2-controls `it`);
  - F4: `if (target !== root && !value.unknown) record(...)` → 2 failed (killed: the F4 fixture and the D2-controls `it`);
  - nit: target filtered out of `value.locals` → 0 failed (survivor, equivalent as above).
  - Load average during the runs: about 15–17.
- Acceptance:
  - [x] `pnpm vitest run packages/front/test/ownership-local.test.ts` → 1501 passed.
  - [x] `pnpm vitest run packages/front` → 6002 passed (load average about 14).
  - [x] `gen-tsir-goldens.mjs --check` → 50 goldens byte-identical. `gen-corpus-lean.mjs --check` → 135 corpus files byte-identical.
  - [ ] full `pnpm check`: not re-run. Only test files changed, and none of them is a path for which §7 requires a full run. The full run is left to the reviewer (§9). The last full run, on f12ba959, was baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 527 valid, 1 warning (the tracker is stale on the branch, as expected). No tracker edits. The diff touches only `touches` and this task file.
- Protocol conflict (reported, not resolved): the task text for this run says up to 10 agents share the machine, but PROTOCOL §14 caps concurrent task agents at 5. The protocol wins. This agent ran one heavy command at a time.
- Open: unchanged. The parameter reassigned to an allocation should be filed for T-P3-05.

### 2026-11-30T04:33Z · wf9-rev-T-P0-63 · review → in-progress (changes requested, round 3)
- Reviewed `main...tsl/T-P0-63-ownership-escape-precision-2` at 9f408d00 (main 544d89ff; not rebased, not approving). Round-3 diff: tests only (`input.ts` +2 fixtures, `ownership-local.test.ts`); `local.ts` unchanged. Tracker diff on the branch: empty. Files changed: only `touches` plus this task file.
- Re-run: `pnpm vitest run packages/front` → 90 files, 6002 passed. Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected); `gen-tsir-goldens.mjs --check` → 50 byte-identical; `gen-corpus-lean.mjs --check` → 135 byte-identical. Full `pnpm check` not run (not approving). Load average 18–25.
- Deviations: the nit (selfStored mutation equivalent) accepted: I found no distinguishing shape either. The §14 agent-cap conflict: noted, the protocol wins.
- Independent mutations of `local.ts` against `ownership-local.test.ts` (1501 tests), each alone, file restored after:
  - `break` after `seen.add(target)` (F3) → 2 fail (killed);
  - binding store attributed only when `!value.unknown` (F4) → 2 fail (killed);
  - binding store attributed with `path` instead of `null` → 1 fail (killed);
  - `record`: `unknown: value.unknown` (drop `|| self`) → 4 fail (killed);
  - `below`: drop `path === null` → 5 fail (killed);
  - held-contents filter without `precedes(root, [st.anchor])` → 3 fail (killed);
  - `stores.push` keeps `path` for a self store → 4 fail (killed);
  - **binding store attributed only when `value.locals.size > 0` → 0 fail (SURVIVOR).** The F4 control's value `firstOr(ps)` carries the local `ps` as well as `unknown`, so no test stores an unknown-only value through a binding. Under this mutation these TS-extracted shapes become ACCEPTED (TSL-E300 on the branch as written):
    `const shared: Item = { n: 0 }; const mk = (): Item => shared;` then `() => { const xs: Boxed[] = [{ a: { n: 0 } }]; for (const it of xs) it.a = mk(); for (const it of xs) it.a.n = 1; return xs }`, and the same with `it.a = shared`. Node: `shared.n` is 1 after one call (a later `mk()` sees it; value semantics: 0).
- Public-interface probes (TS-extracted, branch as written): a three-level nested binding store then write → TSL-E300; an `if` / `else` store and write through one binding inside the loop → TSL-E300 (back-edge joins the arms); a fresh literal stored through a binding then written → accepted.
- Findings (blocking, test only; no code change expected):
  - [ ] **F5, test gap (mutation survivor).** Add a control that stores a value with unknown contents and NO locals through a binding (a module-level constant, or a call with no local arguments such as `mk()` above), then writes below it through a binding, expected TSL-E300; preferably one fixture extracted from TS plus the synthetic form. Re-run the `value.locals.size > 0` mutation and record it killed.
- baseline-only: n/a (no full run).

### 2026-11-30T05:36Z · wf9-impl-T-P0-63 · in-progress → review
- Did (review round 3, F5). Tests only. `local.ts` is unchanged. Continued by session wf11-impl-T-P0-63 acting as owner wf9-impl-T-P0-63 (no re-claim; owner and `claimed_at` unchanged).
  - **F5.** Two fixtures in `fixtures/ownership-local/input.ts`, extracted from TS, over a module constant `sharedItem: Item = { n: 0 }` and `mkShared = (): Item => sharedItem`: `storeConstThenWriteViaBinding` (`for (const it of xs) it.a = sharedItem`, then `it.a.n = 1` through a binding) and `storeNullaryCallThenWriteViaBinding` (the same with `it.a = mkShared()`, a call with no local argument) → both TSL-E300 (Node: `sharedItem.n` is 1). The synthetic forms (a `var` of `v:input.ts#sharedItem`, and a call to `v:input.ts#mkShared` with no arguments, each stored through a binding then `it.a.n = 1`) are in the "D2 controls (review F1, F2)" `it`.
- Mutation of `local.ts` against `ownership-local.test.ts` (1503 tests), applied alone by the private script `mut-f5-wf11.sh`, file restored afterwards (`git diff` clean):
  - F5: `if (target !== root && value.locals.size > 0) record(target, value, anchor, null)` → 3 failed (killed: both F5 fixtures and the D2-controls `it`).
  - Load average during the run: about 79 (shared machine).
- Acceptance:
  - [x] `pnpm vitest run packages/front/test/ownership-local.test.ts` → 1503 passed (load average about 81).
  - [x] `pnpm vitest run packages/front` → 90 files, 6004 passed (load average about 69).
  - [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 50 goldens byte-identical. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 135 corpus files byte-identical.
  - [ ] full `pnpm check`: not run. Only test files changed, none a path for which §7 requires a full run; left to the reviewer (§9). The last full run, on f12ba959, was baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected). No tracker edits. The diff touches only `touches` and this task file.
- Open: unchanged. The parameter reassigned to an allocation should be filed for T-P3-05.

### 2026-11-30T06:16Z · wf11-rev-T-P0-63 · review → done (approved)
- Reviewed `main...tsl/T-P0-63-ownership-escape-precision-2` at 92fab029, then rebased onto main 9e03513b (clean, no conflicts; head before this entry 26c6b332). Round-4 diff: tests only (`input.ts` +2 fixtures `storeConstThenWriteViaBinding`, `storeNullaryCallThenWriteViaBinding`; 2 synthetic controls in the "D2 controls" `it`); `local.ts` unchanged since round 2. Tracker diff on the branch: empty. Files changed: only `touches` plus this task file. No deviations claimed in round 4; the session hand-over (wf11-impl acting as owner wf9-impl, no re-claim) is accepted: owner and `claimed_at` are unchanged, and no main commit was made.
- Re-run (before rebase): `pnpm vitest run packages/front/test/ownership-local.test.ts` → 1503 passed; `pnpm vitest run packages/front` → 6004 passed; `gen-tsir-goldens.mjs --check` → 50 byte-identical; `gen-corpus-lean.mjs --check` → 135 byte-identical. Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 527 valid, 1 warning (stale tracker on the branch, expected). Load average 33–57.
- Independent mutations of `local.ts` against `ownership-local.test.ts` (1503 tests). Each was applied alone by a private script, and the file was restored afterwards (`git status` clean). All are killed:
  - F5: binding store attributed only when `value.locals.size > 0` → 3 fail;
  - binding store skipped only for an unknown value with no locals → 3 fail;
  - F4: only when `!value.unknown` → 4 fail;
  - no binding attribution → 10 fail;
  - F3: chain walk stops after one step → 2 fail;
  - `exclusiveArms` dropped from `canPrecede` → 2 fail;
  - rebuild `spreads.length >= 1` → 1 fail;
  - `distinctSlots` always true → 1 fail;
  - `record` keeps `unknown: value.unknown` (drops `|| self`) → 4 fail.
- Public-interface probes (throwaway, extracted from TS with `keepReceiverMutation` + `reportOwnershipOnly`, then deleted): a module constant stored through a nested binding, then written → TSL-E300; `mkShared()` stored through a binding, then a direct write `xs[0].a.n = 1` → TSL-E300; a store and a write in the two arms of an `if` inside one loop → TSL-E300 (the back-edge joins them); `row.push(mkShared())`, then a write through a nested binding → TSL-E300; a fresh literal stored through a binding, then written → accepted. Node counter-probe of the F5 nullary shape: `sharedItem.n` is 1.
- R4: the task lists no regenerated artifact. The goldens and Lean corpus `--check` passed inside the full run.
- Full run, on the rebased tree: `pnpm check` (detached, in the worktree) → exit 0, "run-check: all steps passed". Vitest: 3 failed | 11898 passed (11901). The 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. No other failures, and no flakes to re-run. Load average about 35–45. **baseline-only: yes.**
- Open (carried over, not this task's scope): a parameter reassigned to an allocation, then written, should be filed for T-P3-05 / the param pass.
- Main moved (1): the first `--ff-only` failed. Main had gained T-P0-53, which adds a test in `packages/front/test/types.test.ts` (the same package), and plan commits. I rebased onto 58b1d274 (clean) and ran the full gate again, because the same package was touched: `pnpm check` → exit 0, "run-check: all steps passed". Vitest: 3 failed | 11899 passed (11902), the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only. Load average about 30–37. baseline-only: yes.
- Main moved (2): main then gained T-P4-14 (`packages/cli` drt command and `drt-gate.test.ts`, `packages/drt/src/run.ts` and `run.test.ts`, spec 009, a re-pinned `.reports/tsl/drt/pr.json`) and plan commits, up to 916e7dfc. It does not touch `packages/front`. I rebased (clean) and re-ran the affected gates: `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical (the TSIR is unchanged by this task, so the DRT pin stays fresh); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `pnpm vitest run packages/cli/test/drt-gate.test.ts packages/drt/test/run.test.ts` → 82 passed; `node scripts/check-plan.mjs` → 534 valid, 1 warning (stale tracker on the branch). Load average about 30.
