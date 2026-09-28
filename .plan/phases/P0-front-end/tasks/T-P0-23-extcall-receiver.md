---
id: T-P0-23
title: "Front-end: keep the receiver of member-call extCalls"
phase: P0
lane: front
status: done
owner: omp-front-p0-24
claimed_at: 2026-09-28T20:09Z
size: S
priority: critical-path
depends_on: [T-P0-14]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/ownership/local.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/**"
  - "spec/README.md"
  - ".plan/reports/P2-corpus-frontier.md"
kpis: [TSL-S5]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-141
---

# T-P0-23 — Front-end: keep the receiver of member-call extCalls

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** any faithful translation of a receiver-mutating or receiver-reading library call (`xs.find(f)`, `arr.push(x)`, `m.set(k, v)`) — the corpus externals (T-P2-09-F2) can only be receiver-less until this lands.

## Goal

`lowerCall` keeps the receiver of a member call routed to an `extCall`, exactly as it already does for `libCall`. Today `rules.find((r) => r.applies)` lowers to `extCall x:es/ReadonlyArray#prototype.find` with `args: [lambda]` and **no receiver**, so the collection searched is lost.

## Why

Found by T-P2-09-F2 while deriving the corpus externals from the call sites (fixtures `label-lattice`, `combining-algorithms`, `ledger-service`, `group-by-head`, …: 38 receiver-less extCalls in 47 modules). `packages/front/src/ownership/local.ts` already documents it as a "known v0 frontier: member-call receivers are dropped by the v0 lowering". It is a genuine defect, not a design choice: the translated function calls `find(f)` and can never mean `xs.find(f)`, so any proof about such a function is about a different program, and the ownership analysis has to refuse (TSL-E306) receiver mutation inside `for…of` bodies it cannot see.

## Read first

- `packages/front/src/lower/expr.ts` (the `libCall` branch keeps `receiver`; the `extCall` branch at the end of the member-call case does not)
- `packages/tsir/src/schema.ts` (`extCall` has no `receiver` field; `libCall` has `receiver: TsirExpr | null`)
- `packages/translate/src/externals.ts` (`externalSignature`: receiver-less today)
- `packages/front/src/ownership/local.ts`, `exact.ts`, `params.ts` (consumers of receiver-less extCalls)

## Deliverables

- TSIR: `extCall` gains `receiver: TsirExpr | null` (schema bump or additive optional field per ADR-EL-005's versioning rule; CCR if `spec/` changes).
- Lowering fills it; goldens regenerated (`node scripts/gen-tsir-goldens.mjs`).
- The ownership passes use the receiver instead of the conservative refusal where the receiver is a tracked local.
- Translator: `externalSignature` takes the receiver type as the first parameter (`p0`); corpus regenerated.

## Acceptance criteria

- [x] a unit test lowers `xs.find(f)` and asserts the extCall carries `receiver` = `xs`
- [x] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0
- [x] `pnpm check` exits 0

## Out of scope

- Modelling `find`/`map`/`filter`… as facade functions (they are `libCall` candidates, T-P5 adapters).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T23:00Z · omp-front-p0-24 · in-progress → review
- Base: this branch is based on `tsl/T-P0-24-shorthand-props` (1ee59fb), which is NOT merged yet; it needs T-P0-24's `Option.bind` fix, callee scoping and refusal net for the corpus to build, so merge T-P0-24 first (or rebase onto main after it lands; the only shared conflict-prone files are `packages/front/src/lower/expr.ts`, the two golden sets and the frontier report, which both edit).
- Did: TSIR `extCall` gains an OPTIONAL `receiver` (schema, `sample.tsir.json` with a receiver-carrying and a receiver-less extCall, EL-COMP-005 rev 1.2 table + §8, CCR-EL-141 in spec/README.md rev 1.143). Deviation to review: ADR/§8 literally reserves "required-shape change" for `tsir/1` and "additive" for a minor spelling `tsir/0.1`; an optional key whose absence keeps the old meaning was kept in the `tsir/0` family (a version bump touches every hard-coded `"tsir/0"` in tests, ADR-004 and behaviors), and §8 now says so explicitly. If the owner wants the minor spelling, it is one constant plus those literals. `lowerCall` fills it: a library member whose origin is `#prototype.` (instance) always, a static lib member (`Number.isFinite`) never, a package member unless its object is a namespace/module/class/enum/function qualifier (the corpus has no package extCalls; unit-tested on lib origins only). 38 extCalls in the corpus: 33 carry a receiver (the 38 in the task text included 5 static `Number.is*` calls, which correctly have none). Ownership: the live-iteration check (`hasMutatingExtCall`) attributes a receiver-mutating extCall to the receiver's root local: iterated array's root -> TSL-E306, another local -> accepted, no local root or no receiver -> still refused; non-local receivers are scanned like arguments. Translator: `externalSignature(id, args, result, receiver?)` puts the receiver type first (`p0`), `emitExpr` emits the receiver first and evaluates it first, `External.lean` header updated; keeping the receiver exposed one new corpus error (`visible-fields`: `[...new Set(..)].sort()` passed the Set to an external expecting a List), fixed by emitting `[...set]` as `List.filterMap (fun k => match k with | JsKey.<ctor> x => some x | _ => none) (JsSet.values s)`. Fixture `expr/input.ts`, `ownership-local/input.ts` gained cases.
- Acceptance: `npx vitest run packages/front/test/lower-expr.test.ts` asserts `xs.find(f)` lowers to extCall `x:es/ReadonlyArray#prototype.find` with `receiver` = var `l:xs`, chained `xs.slice(1).find(f)` nests the receiver, `Number.isFinite` has no `receiver` key; ownership-local (8 tests incl. push into another local accepted, call-result receiver refused); translate (103 tests incl. receiver-first signature, emission order, External.lean, Set spread); `node scripts/gen-tsir-goldens.mjs --check` 48 identical, `node scripts/gen-corpus-lean.mjs --check` 49 identical; `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` OK; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47 (46/47 before the Set-spread fix, `visible-fields`); root `lake build TsLeanCorpus` OK (65 jobs); `check-lean-axioms TsLeanCorpus` 49 files, 1624 declarations, clean; `pnpm check` exit 0 (see below).
- Open: (1) the externals stay OPAQUE: the receiver is now passed, but nothing constrains `ext_…find` to search it, so an `ext_*`-calling module (11 of 47) is still a type-check result, not a translation (frontier report updated to say exactly that). (2) Receiver-mutating calls (`push`, `set`) are not modelled as deep mutations of the receiver's root (pending params / escape rule): T-P3 work, would newly refuse `group-by-head`-shaped aliasing. (3) `schema-*-widening#segmentBrand` changed its refusal code TSL-E107 -> TSL-E208: its `.pipe` receiver `Schema.String.check(Schema.isPattern(/re/))` was dropped before and now surfaces the regex literal; still refused. (4) Multi-spread record literals (`hasRelationship`, `hasSignature`) remain refused: proposed T-P0-25.

### 2026-09-28T23:59Z · omp-reviewer · review → done
- Verdict: APPROVED. Rebased onto `main` after T-P0-24 merged (conflicts: `expr/input.ts` fixture and the task front matter only, resolved by keeping both sides; goldens and corpus were NOT hand-merged: `--check` proved them byte-identical after the rebase).
- Acceptance re-run on the rebased branch: `npx vitest run packages/front packages/translate packages/tsir` -> 349 passed (37 files); `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check`, each twice -> 48 / 49 byte-identical; `check-registries` 5 OK, `check-links` 176 OK, `check-ccr` 139 / 139 OK; `lake build TsLeanCorpus` -> Build completed (65 jobs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` -> 49 files, 1624 declarations, clean; per-module `lake build TsLeanCorpus.Apps.<M>` over all 47 -> 47 / 47 green; `pnpm check` -> exit 0. After the final rebase onto the plan-only commits of `main` the rest is unchanged code.
- Finding (c1), schema evolution (CCR-EL-141, spec 005 rev 1.2): verified BACKWARD compatible. `main`'s `sample.tsir.json` (receiver-less extCalls) decodes with the new schema, re-encodes to the identical canonical JSON and keeps its stored content hash; `receiver: null` is rejected (`Schema.optionalKey`, not `Nullable`), and `toCanonicalJson` (`JSON.stringify`) omits `undefined`, so absent and undefined hash the same and the lowering only ever emits the key with a value. The receiver is inside the hashed body, so two programs differing only in the receiver hash differently. It is NOT forward safe: the decoder uses the default excess-property policy (ignore), so a consumer built before the key exists decodes a receiver-carrying document as receiver-less, which is exactly the silent meaning loss this task fixes. The spec's own §8 says additive changes take the minor spelling (`tsir/0.1`, consumers state a range), and rev 1.2 adds a carve-out instead. Accepted because there is one producer/consumer version in this monorepo, every persisted document is regenerated by the gates in lockstep, and the carve-out is written down normatively and cites the CCR; recorded as an OPEN POLICY POINT for the owner rather than settled silently: either keep the carve-out and make the decoder reject unknown keys (`onExcessProperty: "error"`) so an old consumer refuses instead of dropping, or move to `tsir/0.1` (one constant plus the hard-coded `"tsir/0"` literals). Not blocking.
- Finding (c2), ownership: the live-iteration check attributes a receiver-mutating extCall (`push`, `set`, ...) to the receiver's root local: the iterated array's own root -> TSL-E306, another tracked local -> accepted, no local root (call result) or no receiver (old document) -> still refused; tests in `ownership-local.test.ts` cover push-into-other-local accepted and call-result receiver refused. It stays name-based (same aliasing rule as the index-write check) and is not a deep mutation model (T-P3), as the handoff and frontier report say.
- Finding (c3), `segmentBrand` E107 -> E208 in `schema-alias-widening` / `schema-struct-widening`: the `.pipe` receiver `Schema.String.check(Schema.isPattern(/re/))` was dropped before and now surfaces the regex literal (TSL-E208). Still refused (a refusal-code change, not a new acceptance), so no declaration appears or disappears; the manifest lists the E208 span twice per module (one refusal recorded per lowering pass), harmless for accounting.
- Finding (c4), `[...set]` -> `List.filterMap (fun k => match k with | JsKey.<ctor> x => some x | _ => none) (JsSet.values s)`: sound. `JsSet.values` is the insertion-ordered, duplicate-free entry list (`lean/TsLean/Set.lean`), so JS iteration order and uniqueness are preserved; the `match` only discards keys of a different constructor, which a `Set<T>` built through the same `setKey(T)` cannot hold. It also fixed a real defect: `visible-fields.unionFields` used to drop `a`/`b` entirely from `[...new Set([...a, ...b])].sort()`.
- Finding (c5), frontier report: states that externals stay OPAQUE (`opaque`, no body, no spec), that the receiver is passed but nothing says `ext_...find` searches it, that 11 of 47 modules contain `ext_*` calls (verified: `grep -l External.ext_ lean/TsLeanCorpus/Apps/*.lean` -> 11) and that such a module is well-typed only and must not be counted as translated or proved. The reviewer also replaced the stale "Order of work that reaches 47 / 47" paragraph and the class-6 row (F4 is no longer needed for 47 / 47).
- Open: T-P0-25 (multi-spread), T-P0-26 (imported callee by symbol), T-P2-09-F4 (gate flip, updated). Policy point (c1) for the owner.
