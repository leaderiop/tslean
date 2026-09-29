---
id: T-P0-42
title: "Mutation through a nested place whose intermediate value is a local that escaped into the container is accepted (`w.inner.n = 5` while `item` is also read)"
phase: P0
lane: front
status: done
owner: omp-front-own
claimed_at: 2026-09-29T18:20Z
size: M
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-42 — Escape into a container, then mutation through the container

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`local.ts` records that `item` escaped when it is stored into `w`, and refuses a mutation THROUGH THE NAME `item` afterwards. A mutation through the container (`w.inner.n = 5`, `arr[0].n = 5`) has the container as its root, which is allocated and not escaped, so it is accepted; JS changes the shared object and a later read of `item` sees it, the value model does not. Spec 007 §3 (R-Escape): a place is mutable only if no escape of the ROOTED VALUE (including the values it contains by reference) precedes the mutation.

## Probe (verified 2026-09-29 by T-P0-39)

```ts
type Item = { n: number }; type Wrap = { inner: Item }
export const viaWrap = (): number => { const item: Item = { n: 0 }; const w: Wrap = { inner: item }; w.inner.n = 5; return item.n }
// JS 5; analyzeLocalMutation: no violation. (`arr.push(item); arr[0].n = 5` is the same shape; `arr[0]!` is refused E215, use a checked read.)
```

## Deliverables

- track `flowsInto` (local -> the container roots it is stored into: let-binding initialisers, array/object literals, stores, retaining call receivers) and refuse (TSL-E300) a deep mutation of depth >= 2 (a step through an element / field, not only a slot of the root) whose root contains an escaped local, conservatively when the container is unknown;
- position tables through the total visitor; negative controls (`w.inner.n = 5` where `inner` is a fresh allocation, depth-1 stores, a container of primitives); census (goldens byte-identical expected).

### 2026-09-29T20:45Z · omp-front-own · todo → review
- Branch: `tsl/T-P0-42-container-escape`, STACKED on `tsl/T-P0-41-external-throw-sites` (→ T-P0-40 → T-P0-49; none merged; `main` merged in for the claim). `check-plan` overlap warnings are the stacking only.
- Did (`ownership/local.ts`): per-local CONTENTS (the task's `flowsInto`, kept on the container side): the locals, and a flag for values of unknown origin (a call result other than a fresh-container built-in, a module constant, `yield*`), stored into a local's storage by its allocating initializer, by a store into one of its places (`w.inner = item`), by a reassignment to an allocation, and by a mutating-table call (every other operand of `arr.push(item)`, `m.set(k, item)`, `Object.assign(w, …)`); primitives hold nothing, fresh parts hold nothing, a self-reference is ignored. Every deep mutation now carries its depth (an assignment: its place depth; a mutating call: its operand's field/index depth + 1, so `xs.push(x)` is like `xs[i] = x`). A mutation of depth ≥ 2 (a step below the root's own slots) of an allocated, unescaped local that holds anything is refused TSL-E300 ("mutation through w reaches a value it holds by reference (l:item)"), conservatively when the contents are unknown. Found while doing it, same file, same rule (spec 007 §1 "a local whose EVERY reaching definition allocates"): a `let` reassigned to a non-allocation stayed "allocated" (`let o = {n: 0}; o = p; o.n = 1` was accepted while it writes the caller's `p`); such a local is now not allocated (TSL-E300, "a name bound to a value allocated elsewhere").
- Probes (`$S/probe42`): main, extraction: `viaWrap` TSL-E314, `viaArr` TSL-E313, `viaReassign` TSL-E314 (loud at lowering since T-P0-47). main, pass level (`keepReceiverMutation`): `viaWrap` accepted (the task probe), `viaReassign` accepted (the new shape), `viaArr` (element bound to a local first) already TSL-E300. Branch, extraction: unchanged. Branch, pass level: all three TSL-E300; `viaReassign` also TSL-E301 (T-P0-40 marks `p` mutated through the alias; exported, unknown callers).
- Tests (failing first; local.ts at HEAD: 103 failed / 1351 passed): fixture `ownership-local/input.ts` gains `viaWrap`, `viaReassign`, `viaUnknown` (TSL-E300) and controls `freshInner`, `slotStore`, `primitiveContainer` (accepted); synthetic: every way into the contents (initializer, place store, reassignment, retaining call), a mutating call below vs on the root's own slots, unknown contents (call result, module constant), controls (fresh contents, slot store, primitive contents), reassignment to a non-allocation vs to an allocation, the deep write in every block position, a deep mutating call in every statement / expression position, a retaining store into the container in every statement position.
- Acceptance: `pnpm check` → exit 0 (vitest 3507 tests; load ≈ 18). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → 211 tasks valid (5 warnings: stacking overlaps). `gen-tsir-goldens.mjs --check` twice → 48 byte-identical; `gen-corpus-lean.mjs --check` twice → 97 byte-identical. Census (`$S/census.mjs`: both passes over every `fixtures/golden/tsir` module): main and branch both 90 functions, 0 local / 0 param violations, 0 backward functions.
- Deviations: the reassignment rule above goes beyond the listed deliverable (a silent gap in the same allocation fact). No file outside `touches`.
- Open: none new. Over-approximations (loud): a held value is refused even when the other holder is never read again; contents are flow-insensitive; T-P0-44 owns precision.
- Next: T-P0-43 (R-UniqueParam: an argument aliased or stored before the call) reads these escape and allocation facts.

### 2026-09-29T21:20Z · omp-reviewer · review → done
- Rebased onto `main` after the T-P0-41 merge (stacked commits skipped as applied).
- Failing first: `ownership/local.ts` at `main` → `ownership-local.test.ts` 103 failed / 1351 passed, as claimed.
- Probes (reviewer fixture `rv-c`, pass level): TSL-E300 for a value held by a `Map` then written through `m.get(k)`, by a `Set` then written through a `for...of` binding, by an array then written through a `for...of` binding, through `[[item]]` element reads, `[inner]` then `a0.push(…)` on the element, `m.set("k", arr)` then `m.get("k").push(…)`, and a returned container written below its slots (all accepted on `main`); a closure writing `w.inner.n` is TSL-E302 at lowering. Controls from the task (fresh inner, slot store, primitive container) stay accepted (tests). **Gap found (not closed by this branch):** a mutating call through a CALLBACK / function-value parameter (`aa.forEach((a) => { a.push(9) })`, `arr.forEach((v) => { v.items.push(1) })`, `aa.map((a) => { a.push(9); … })`, where `aa = [inner]`) writes the caller's local `inner` / `item` (Node: `inner.length` 1) and is accepted by `local.ts` (a lambda parameter is not a tracked root); refused at lowering today (TSL-E313), so it matters when T-P3-08 lifts the lowering refusals. The parameter side is covered by T-P0-40's `mutatesParams`. Closed by the reviewer amendment on T-P0-43 (the next stacked branch, same file), see there.
- Tests: `git diff main -- packages/front/test` removes one import line (widened); no T-P0-33/38/39/47 test changed.
- Gates on the rebased branch: `pnpm check` → exit 0 (153 s, vitest 3508 passed; load 3.6–5.2); `pnpm tsc -p packages/tsconfig.json` → 0; `check-plan` → 212 valid; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; census → 90 functions, 0 violations, 0 backward.
- Decision: approved, merged fast-forward.
