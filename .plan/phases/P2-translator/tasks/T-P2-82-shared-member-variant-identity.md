---
id: T-P2-82
title: "Two unions with a structurally identical member: a narrowed value of the second is typed at the FIRST union's variant record, so its reads are emitted as projections on the union that do not elaborate"
phase: P2
lane: front
status: done
owner: wf37-impl-T-P2-82
claimed_at: 2026-12-03T05:33:52Z
size: S
priority: normal
depends_on: [T-P6-14]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/shared-member-variants.test.ts"
  - "packages/translate/test/fixtures/shared-member-variants/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-82 — A narrowed member is the variant record of its own union

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf33-impl-T-P6-14 (2026-12-02) while adding the F3 fixture of T-P6-14; reproduced on `main` 5c61a995.

## Goal

A value of a union `N` narrowed to one of its members is typed at `N`'s own variant record, even when another union declared earlier has a member of the same shape, so the translator narrows it (`tsAs_<tag>`) and the module elaborates.

## Why

On `main` 5c61a995:

```ts
export type S = { _tag: "A"; data: number } | { _tag: "B"; error: string }
export function a(u: S): number { return u._tag === "A" ? u.data : -1 }
export type N = { _tag: "A"; data: number } | { _tag: "B"; error: string; note?: string }
export function b(u: N): number { return u._tag === "A" ? u.data : -1 }
```

The TSIR of `b` types the narrowed `u` at `t:…#SA`, the variant record of `S`, not `NA`. The translator's `narrow` then finds no union match (the declared union is `N`), the TSL-E500 guard sees a record, and `u.data` is emitted on `Union_N`: "Invalid field `data`: The environment does not contain `…Union_N.data`". The same holds for boolean tags (`{ success: true; data: number }` in two unions, T-P6-14). Loud, never silent. A separately declared interface of the same shape (`interface SafeTrue { success: true; value: number }`) does not trigger it; two anonymous union members do.

## Read first

- `packages/front/src/types.ts`: how a narrowed member type is mapped to a variant record (`variantRecordOf`, `objectRecordOf`), and T-P2-77 (the order of union and alias collection).

## Deliverables

- the narrowed member mapped to the variant record of the union the value is declared at (or, failing that, refused at the construct), never to another union's
- a test: the probe above, string and boolean tags, both declaration orders, rows against Node in real Lean

## Instructions

1. Test first: red on `main`.
2. Fix the identity; `gen-tsir-goldens --check` and `gen-corpus-lean --check` stay byte-identical, or list and justify the changes (§8 R1).

## Acceptance criteria

- [x] `pnpm vitest run packages/translate/test/shared-member-variants.test.ts` → exit 0 (rows agree with Node in real Lean)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or the regeneration is justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P2-77 changes the same identity rule (`objectRecordOf`); whichever lands second rebases onto the other.

## Out of scope

- A property path (T-P2-80) and the optional-chain tag read (T-P2-81).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf33-impl-T-P6-14 · created
- Probe above on a detached worktree of `main` 5c61a995: `b` extracted, `lean` exit 1 with the error quoted; `a` elaborates.

### 2026-12-03T07:45Z · wf37-impl-T-P2-82 · in-progress → review
- Did: `packages/front/src/types.ts`: a journaled cache `memberUnions` (checker symbol id of a union member's type literal → the unions that registered it), filled by `registerMemberUnion` when `mapDiscriminatedUnion` registers a union, and when an inline union resolves to a named one through `namedUnionOf` (its members become that union's). `mapObject` passes the object's own unions (`memberKey` = `typeSymbol` id) to `objectRecordOf` → `variantRecordOf`, which asks them first (`claimantOf`, the old lowest-rank loop, over the own unions) and falls back to every union only when none of them claims the fields. `namedUnionOf` breaks a tie between several covering named unions by the one union that has one of the members as its own (`Q | undefined` beside a same-variant `P` is `Q`). The symbol, not the type object, is the key (the checker hands out a type object per acquisition path); the fields check stays the definition, so a shared symbol (every Schema struct instance has the library's generic one) never forces a wrong union. New test `packages/translate/test/shared-member-variants.test.ts` (+ `SPAWNING_TESTS` entry, membership-only per §8) with fixtures `fixtures/shared-member-variants/input.ts` (the task's probe S/N, string tags in the other order M/L, boolean tags T/U and V/W, fully identical P/Q, literals built against the second union `mkN`/`mkU`/`mkQ`, `viaQ`, `maybeQ: Q | undefined`, `mixQ` (an inline union with one `Q` member), `inlineN` (an inline union of fresh members = `N`)) and `schema/input.ts` (the Schema shared-symbol fallback).
- Red on `main`: the test with `main`'s `types.ts` → 3 failed (3) (TSIR of `nData`, `lW`, `uData`, `wValue`, `qN`, `qS` name the first union's variant; Lean: `Invalid field data … Union_N.data`). `inlineN` was red on the first fix too (SA) and is fixed by registering the members at `namedUnionOf`.
- Acceptance:
  - `npx vitest run packages/translate/test/shared-member-variants.test.ts` → exit 0, 4 passed (TSIR identities; 58 Node rows as `#guard`s in real Lean; control guard rejected with "did not evaluate to `true`"; the Schema module elaborates)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical (no regeneration)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or schema; `vitest.config.ts` only gains a `SPAWNING_TESTS` entry)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (642 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/shared-member-variants.test.ts` → exit 0, 11 passed.
- Pre-review gate (final tree): `npx vitest run packages/front` → exit 0, 119 files, 7583 passed; `npx vitest run packages/translate` → exit 0, 145 files, 2751 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each exit 0 (all steps passed).
- Tree: `1e07c593552e50e673550de6930d109a4f6dc5f3` (before this handoff commit); base `5bcdf97e` (main has since moved to `d583fc88`; the reviewer rebases).
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, each against `shared-member-variants.test.ts` unless noted):
  - remove `registerMemberUnion(ctx, members, identity.id)` → killed (3 failed)
  - `variantRecordOf` ignores `ownUnions` → killed (3 failed)
  - `mapObject` passes `undefined` own unions → killed (3 failed)
  - `namedUnionOf` tie-break returns `undefined` (the pre-fix rule) → killed (2 failed: `maybeQ`/`mixQ` get a second same-shape union)
  - tie-break `some` → `every` → killed (2 failed: `mixQ`)
  - `matches.length <= 1` → `< 1` → killed (2 failed: `inlineN`)
  - remove `registerMemberUnion(ctx, members, named)` at `namedUnionOf` → killed (2 failed: `inlineN` narrowed to `SA`)
  - no fallback when the own unions do not claim (`return own`) → killed (1 failed: the Schema test, `kOf` becomes an anonymous `Record_tagK` instead of `KK`)
  - `certain(...)` removed from `memberKey` → killed by `packages/front/test/lower-panic.test.ts` (the source scan "every contained read of the swept files is certain"); under fault injection alone (`PANIC_SITE=src/types.ts:893 PANIC_STATIC=0`) it survives, as for the other wraps the doc pins by the scan
  - survivors, equivalent on every input: (a) dropping the `!known.includes(union)` dedupe: a repeated union id changes neither `claimantOf` (same decl, same rank, same record) nor `includes`; (b) dropping `if (key === undefined) continue` in `registerMemberUnion`: an `undefined` key is never looked up (`mapObject` and `namedUnionOf` both require a defined key), and the mutant does not typecheck
  - fallback reachability: instrumented over the front + translate suites (10333 tests), the TSIR goldens and the corpus generator, the fallback is reached once (a Schema struct of `synthesized-names`, no claimant: same result); the Schema fixture reaches it with a claimant.
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; the digest's inputs did not change).
- Flakes: none. The first full `packages/front` run failed `lower-panic.test.ts` (named kill `const symbol = certain(() => ctx.adapter.typeSymbol(type))` read 91): my new wrap had the same line text as an existing one, and the sweep keys wraps by text; renamed to `literalSymbol` (commit `T-P2-82: the member-key wrap has its own line text`), then 284 passed.
- Deviations: (1) beyond the probe, the same identity rule fixes `Q | undefined` beside a same-variant `P` and an inline union that resolves to a named union (`inlineN`, the same bug through `namedUnionOf`): both are narrowings of a value declared at the second union, inside the Goal and inside `touches`. (2) `vitest.config.ts` gains one `SPAWNING_TESTS` entry, which §8 exempts from `touches`.
- Open: an inline union whose members come from two same-variant named unions (`Extract<P, …> | Extract<Q, …>`) stays an anonymous union whose narrowed member is typed at the lowest-rank own union (`P`'s record, not the anonymous union's): pre-existing on `main`, contrived, still loud (Lean error), not filed. A literal built against the second union (`mkN`) still maps to the first union's record in TSIR and is converted by the translator; its rows agree with Node.
- Next: reviewer: rebase onto `main`, re-run the generators' `--check` (expected byte-identical), the test above and the pre-merge gate; T-P2-77's pitfall is moot (it landed first; this change is on top of its `pendingVariantRecordOf`).


### 2026-12-03T08:10Z · wf37-rev-T-P2-82 · review → review (approved (train))
- Rebased onto `main` d583fc88 (clean; the 8 new commits touch only `scripts/check-steps/65-mutation.mjs`, `scripts/mutation-equivalents.mjs` and another `SPAWNING_TESTS` entry, no package this task touches). Reviewed tree `cf0d4c38`.
- §9.1 diff: inside `touches` plus the membership-only `SPAWNING_TESTS` hunk (§8); tracker diff vs `main` empty; no §7 exception (a)/(b), not an exit, `normal` priority: the merge train applies, no solo run.
- Deviations judged: (1) `Q | undefined` and `inlineN` are the same narrowing of a value declared at the second union, inside the Goal; reproduced (TSIR names `Q`/`QP`, `N`/`NA`). (2) `SPAWNING_TESTS` entry: §8 exempt, `tests/vitest-projects.test.ts` green. (3) `literalSymbol` rename: needed by the panic sweep, harmless.
- Acceptance (re-run on the rebased tree):
  - `npx vitest run packages/translate/test/shared-member-variants.test.ts` → exit 0, 4 passed; with `main`'s `types.ts` → 3 failed (`Invalid field data … Union_N.data`, `Union_Q.n`, `Union_U.data`): red on `main` reproduced
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical (R4: the task lists no regenerated artifact; nothing to regenerate)
  - `pnpm check` exits 0: left to the merge train (§9.1 step 4 ticks it)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → exit 0 (642 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/shared-member-variants.test.ts` → exit 0, 11 passed.
- Pre-merge gate (rebased tree): `npx vitest run packages/front` → exit 0, 119 files, 7583 passed; `npx vitest run packages/translate` → exit 0, 145 files, 2751 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each exit 0. Load 2–4.5 throughout; no flakes.
- Independent mutations (against the new test): `variantRecordOf` asks every union before the own ones → killed (3 failed); tie-break counts any registration (`get(key) !== undefined`) instead of `includes(union)` → killed (2 failed). Survivors, judged: (a) tie-break `own.length === 1` → `>= 1`: differs only on an inline union whose members come from two same-variant unions (`Extract<P,…> | Extract<Q,…>`), which is broken (loud Lean error) either way: the implementer's Open item; (b) `memberUnions` unjournaled: a stale entry names a rolled-back union, which `decls.get` drops and `namedUnionOf` only consults for live matches: equivalent on the reached inputs, journaling kept as the right design; (c) only the last own union asked: differs only where one symbol is registered by several unions that all claim (shared declaration, below), broken either way.
- Throwaway probes (branch vs `main`, extracted + elaborated, then deleted): functions declared before both unions, a field `b.inner` of the second union, a narrowed member passed on, a `for…of` over `readonly N[]` → all now name `N2A` and elaborate (all failed on `main`); a generic union `R<T>` beside a same-shape plain union, and a Schema union beside a plain named union of its variants → identical to `main`, elaborate. No regression found.
- Open (reviewer, not filed: for the orchestrator to file): a member SHARED by declaration between two unions still narrows to the first union's record, identical on `main`, loud (Lean `Invalid field`): (1) `type Mem = { _tag: "A"; data: number }; type SM = Mem | …; type NM = Mem | …` → `nm` names `SMA`; (2) one Schema struct in two `Schema.Union`s (`SS = [SA, SB]`, `SS2 = [SA, SC]`) → `ss2Data` is typed at `SS`'s record; (3) the `Extract<P,…> | Extract<Q,…>` case. The member type alone cannot decide these: the union the value is declared at is needed. Also seen, separate and pre-existing: a union whose member is an `interface` (`type SI = IA | {…}`) fails to elaborate even with one union (`Union_SI.data`).
- Baseline-only: n/a (no full run; the train's gate decides).
- Verdict: approved (train)
train: ready

### 2026-12-03T08:40Z · wf37-train-7 · review → done
- Train wf37-train-7 (§9.1), carrying T-P2-82 alone; boarded `cf7faff4` on `main` d583fc88 (`train: ready` verified). Stack: detached `../tsl-train-wf37-7` at `main`, the branch applied cleanly (already on d583fc88). R4: the task lists no regenerated artifact; nothing regenerated.
- full gate: train wf37-train-7, `pnpm check` on the stack top `cf7faff4` → exit 1; 92 of 93 steps ok, vitest 4 failed | 14647 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and `packages/front/test/scale-sweep.test.ts > 10,000 interfaces, each with an object literal of its record, are extracted within 20 s` (23239 ms, load 58 to 95 during the run). That test reproduces on `main` alone (§9.1 step 5, §11 rule 10): interleaved solo runs at load 68 to 75, `main` d583fc88: 19518 ✓, 18140 ✓, 19955 ✓, 18885 ✓, 24962 ✗ ms; stack: 20126 ✗, 19192 ✓, 18795 ✓, 20637 ✗, 22095 ✗ ms (means 20.3 s vs 20.2 s, no regression from the extra `typeSymbol` per object). Load flake, not the train's. baseline-only: yes (baseline plus a load flake reproducing on `main`).
- Main moved during the gate (d583fc88 → 104ef2ff, 14 plan-only commits under `.plan/` and `.tasks/`, no package): §9 step 3 rule → rebased (clean; the tree delta equals `main`'s delta) and re-ran `node scripts/check-plan.mjs` → exit 0 (642 tasks valid, stale-tracker warnings on the branch by design); the strict `--check-trackers` runs on the merge result.
- `pnpm check` exits 0: ticked from the train's gate above.

