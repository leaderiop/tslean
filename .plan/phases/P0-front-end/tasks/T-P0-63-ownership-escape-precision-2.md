---
id: T-P0-63
title: "Ownership escape precision II: branch-aware order, per-element sharing, element writes over local arrays, partial field escapes"
phase: P0
lane: front
status: review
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
