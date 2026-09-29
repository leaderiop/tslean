---
id: T-P0-25
title: "Front-end/translator: object literals with several spreads and optional-field override across spreads"
phase: P0
lane: front
status: done
owner: omp-front-p0-25
claimed_at: 2026-09-29T09:00:00Z
size: M
priority: normal
depends_on: [T-P0-24, T-P0-23]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/smt/src/encode.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".plan/reports/P2-corpus-frontier.md"
kpis: [TSL-S5, TSL-S1]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-142
---

# T-P0-25 — Object literals with several spreads, and optional-field override across spreads

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-24](T-P0-24-object-shorthand-dropped.md) (introduced the refusal), [T-P0-23](T-P0-23-extcall-receiver.md) (same schema/emitter files; merge order)
> **Unblocks:** `hasRelationship` and `hasSignature` of `fixtures/apps/policy-relationship-signature.ts` (translated instead of refused) and any faithful proof about them.

## Goal

`{ ...a, ...b }` (two or more spreads, with or without properties between them) lowers to a TSIR node that keeps **every** source in JS order and is emitted with the JS precedence (later wins), or is refused with a TSL diagnostic when the override cannot be expressed exactly. Today it is refused (TSL-E214, "object literal with more than one spread"), so `policy-relationship-signature` is **green in `lake build TsLeanCorpus` with two functions missing**: it is a type-check result over a partial module and MUST NOT be counted as translated or proved.

## Why

`spreadUpdate` has one `base`. Before T-P0-24 the front-end kept only the last spread and dropped the earlier ones silently (a wrong program, not a refusal). The single-base shape cannot state the JS semantics of `{ ...depthKey(d), ...fieldsKey(f) }`, where each source is a record with optional fields:

- precedence: for a key present in both sources, the later wins; a later source that does not carry an OPTIONAL key leaves the earlier value in place (`{ ...{k: 1}, ...({} as {k?: number}) }` keeps `k`);
- the encoding: an optional record field is `Option` in Lean, so "absent" and "present with `undefined`" are the same `none`. With `exactOptionalPropertyTypes` (the project requires it) the two cannot be told apart in the source either, so a later `none` means "absent" and must fall through to the earlier source; if a source may hold an explicit `undefined` the override is NOT expressible and must be refused;
- a property written before a later spread (`{ a, ...s }`) is overridden by `s` when `s` may carry `a` (T-P0-24's reviewer fix refuses that case; this task may lift it once sources are ordered).

## Read first

- `packages/front/src/lower/expr.ts` `lowerObjectLiteral` (`spreadMayOverride`, the "more than one spread" refusal)
- `packages/tsir/src/schema.ts` (`spreadUpdate`), spec `005-tsir-v0.md` §8 (version policy: T-P0-23 keeps optional additive keys in `tsir/0`; a required or meaning-changing shape is `tsir/1`; decide which this is and say why in the CCR)
- `packages/translate/src/expr.ts` `case "spreadUpdate"`
- `fixtures/apps/policy-relationship-signature.ts` (`hasRelationship`, `hasSignature`), `.plan/reports/P2-corpus-frontier.md` (findings)
- `packages/front/src/ownership/exact.ts` (`originExact` of `spreadUpdate`: several bases)

## Deliverables

- a TSIR shape holding an ordered list of sources (bases and property groups) with a CCR-EL row and spec 005 update; the ownership passes (`exact`, `local`, `params`) updated for several bases;
- lowering that keeps source order; a refusal (registered TSL-E2xx) for the cases the emitter cannot express (a source that may carry an explicit `undefined`, non-record sources);
- emitter: later-wins per key; for an optional key in a later source, `match later.k with | some v => some v | none => earlier.k`;
- goldens and corpus regenerated; `hasRelationship` and `hasSignature` present in the golden and the corpus and the module still builds; frontier report updated (remove the "refused, absent" finding, or narrow it to what is still refused).

## Acceptance criteria

- [x] unit tests: `{ ...a, ...b }` (disjoint keys), overlapping required key (later wins), overlapping optional key (falls through on `none`), `{ a, ...s }` (spread overrides), `{ ...s, a }`, three spreads; each asserted on the TSIR and on the emitted Lean text
- [x] a `#guard`/`example` (or a `lake env lean` check on the generated pair) pins the precedence for the optional-field case
- [x] `hasRelationship` and `hasSignature` appear in `fixtures/golden/tsir/apps__policy-relationship-signature.tsir.json` and in the module's manifest outcome as `extracted`
- [x] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0 (run twice)
- [x] `lake build TsLeanCorpus` and per-module builds 47 / 47; `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0

## Out of scope

- Spread of arrays and of non-record values; computed keys; getters (still refused).
- Modelling `Object.assign` and `structuredClone` (adapters).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T23:55Z · omp-reviewer · created (todo)
- Did: created by the T-P0-24 review (protocol §6.5): T-P0-24 turned the silent first-spread drop into a TSL-E214 refusal, which leaves `hasRelationship` and `hasSignature` absent from the corpus; this task translates them faithfully.
- Open: `policy-relationship-signature` is green only because those two functions are absent. Never count it as translated or proved before this task is `done`.

### 2026-09-29T10:40Z · omp-front-p0-25 · claimed → review
- Did: new TSIR node `spreadMerge` (CCR-EL-142; spec 005 rev 1.3, 008 rev 1.9, README rev 1.144) with sources `props` / `spread` / `when` in JS order.
  Semantics (spec 005 §6): later source wins per key; a required key of a spread source always overrides; an OPTIONAL key of a spread source overrides only when `some` (absent falls through); an explicit property overrides even with `undefined` (`none`, the model's only undefined/absent state); `when` is the spread of a conditional, its test evaluated after every earlier source and before every later one; `...{ a: 1 }` is flattened into `props`.
  Refusal `TSL-E216` (new, registered): a spread of a non-record value, or of a source whose optional key is declared `k?: T | undefined` (an explicit `undefined` overrides in JS and an `Option` cannot tell it from absence; detected on the property's written type annotation through the symbol's declaration; anything unprovable counts as "may"). Not lifted into a general policy: a `spreadUpdate` is kept where it is exact (one spread, earlier properties disjoint AND total/pure, so the reordering is unobservable); everything else is a `spreadMerge`.
  Version decision (CCR-EL-142, spec 005 §8): a new node kind that only occurs where the front-end used to refuse (TSL-E214) keeps the `tsir/0` spelling: no persisted document changes meaning, and an older consumer fails to decode the new node (refusal, not reinterpretation).
  Translator (packages/translate/src/expr.ts, `emitSpreadMerge`): per-key fold over the sources; `when` splits the rest of the literal into two branches emitted separately (a fallible term of the untaken branch never runs; bindings keep JS order). Second translator change, needed for `hasSignature` to build: a `field` read of an optional record field at a non-option type (checker-narrowed `o.k` after `=== undefined`) is unwrapped with `getDM (failModel .unsupported)` like a narrowed local (1 site in the corpus; sound: a wrong narrowing is a model failure). Ownership `exact`/`local`/`params` and `smt` encode updated for the new node.
- Acceptance (branch `tsl/T-P0-25-multi-spread`, worktree ../tsl-T-P0-25):
  - unit tests: `packages/front/test/spread-merge.test.ts` (disjoint/overlap/optional/`{a,...s}`/`{...s,a}`/three spreads/`when`/flatten/refusals; lowering), `packages/translate/test/spread-merge.test.ts` (14 precedence cases, each emitted AND run in Lean), `ownership-exact.test.ts` (+1), `wellformed.test.ts` (+1) → `pnpm vitest run` 99 files, 713 tests passed.
  - Lean pin: the 14 cases (required overlap, optional falls through on none / overrides on some, explicit undefined overrides, property before/after a spread, three spreads, `when`) are `#guard`s compiled by `lake env lean` inside `spread-merge.test.ts`; negative-checked (a wrong expected value fails the build).
  - `hasRelationship` / `hasSignature` are in `fixtures/golden/tsir/apps__policy-relationship-signature.tsir.json` and `manifest.json` (both `extracted`; `hasCustom` stays refused, TSL-E101).
  - `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` exit 0, run twice (48 goldens, 49 corpus files byte-identical).
  - per-module `lake build TsLeanCorpus.Apps.<M>`: 47 / 47 green before (main `ddde19a`, reviewer's measurement in the frontier report) and 47 / 47 after, 0 errors; the module now builds WITH the two functions. Root `lake build TsLeanCorpus`: ok; `node scripts/check-lean-axioms.mjs TsLeanCorpus`: 49 source files, 1650 declarations, clean.
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (warns about an active touch overlap with T-P2-09-F4 on translate/expr.ts and the corpus, see below).
  - `pnpm check` exit 0.
- Only ONE corpus file changed (`Apps/PolicyRelationshipSignature.lean`) and one golden plus the manifest; no other module's emitted Lean moved (the narrowing unwrap fired once).
- touches added: `packages/front/src/diagnostics.ts` (TSL-E216 row), `packages/smt/src/encode.ts` (explicit unsupported case for the new node), `spec/components/008-tsl-diagnostics.md`, `spec/components/016-construct-coverage.md` (ObjectLiteralExpression row).
- Open / for the reviewer: (1) translate/src/expr.ts overlaps T-P2-09-F4 (`emitSpreadMerge`, the `field` narrowing branch and the `spreadMerge` case are additive; no record-declaration code touched; expect a trivial rebase). (2) The result record of the two functions is a synthesized structural record (`Record_Record_tagDepthFieldsRelation`, `Record_Record_tagFieldsMeaningScopeSignerRole`), not the declared `RelationshipPolicy` / `SignaturePolicy`: cross-module/structural record identity is T-P2-09-F4's, not settled here. (3) Pre-existing gap noticed, not fixed: `ownership/exact.ts` `walkExpr` only descends into children that carry a `k`, so a reflective call inside an `object`/`props` field VALUE (an `ExprField`, which has no `k`) is not visited. (4) Extra runtime keys of a structural subtype spread into a literal are not in the static record type (as everywhere in v0).

### 2026-09-29T02:40Z · omp-reviewer · review → done
- Verdict: APPROVED, merged ff-only after a rebase onto `main` (T-P0-26 merged first). Conflicts: only `.plan/reports/P2-corpus-frontier.md` (table rows and one sentence, kept both). Goldens/corpus were NOT hand-merged: `--check` proved the auto-merged manifest and `PolicyRelationshipSignature.lean` byte-identical to the generators' output (48 / 49 files, run twice).
- Semantics judged against ECMA-262 §13.2.5.5 / CopyDataProperties: later source wins per key (fold in source order, verified on the 14 `#guard` cases by hand); only own enumerable data properties (a getter / method / accessor member in the literal is refused TSL-E214, a spread of a non-record value including `T | undefined`, arrays and strings is refused TSL-E216, accessor/Proxy realm points are the existing T-P3-06 assumptions); an explicit `undefined` overrides (`none`, the model has one absent/undefined state, so `"k" in o` differs and is documented in spec 005 §6); an optional key of a spread source overrides only when present and is exact only if its written type has no `| undefined` (checked on the declaration's type node, through the checker for references, refusing when unprovable, e.g. `Partial<..>` is refused rather than guessed); `when` evaluates its test after every earlier source and before every later one and only the taken branch's fallible terms run (asserted on emitted text). Pure props are reordered only for `spreadUpdate` and only when total and pure (`isTotalPure`). Real pair: `hasRelationship` (`depthKey`, `fieldsKey` order kept) and `hasSignature` (test, then `fieldsKey`; `signerRole := none` in the empty branch; the narrowed `options.signerRole` unwrap fails as a model failure if the narrowing were wrong) read correctly against the source.
- Schema policy point (CCR-EL-141 follow-up): CONFIRMED that an unknown node KIND is rejected, unlike an unknown key: `main`'s `TsirModule` decoder run on this branch's `apps__policy-relationship-signature.tsir.json` fails with `Expected {k:"lit"...} | ... | {k:"spreadUpdate"...} | ...` at `functions[2].body[0].value`; the old goldens (`permission-key`, `authorization-service`) decode with the new schema and every unchanged golden is byte-identical with its stored content hash (`gen-tsir-goldens --check`). So the `spreadMerge` claim in spec 005 §8 ("an older consumer fails to decode") is TRUE, while CCR-EL-141's optional `receiver` key is still forward-unsafe (default excess-property policy ignores it); that policy point stays open for the owner. The `tsir/0.1` bump remains the clean alternative for both.
- CCR: `CCR-EL-142` reserved once in the claim commit, registered once in `spec/README.md` (rev 1.144) and cited in specs 005 (rev 1.3), 008 (rev 1.9, TSL-E216 row) and 016; `check-ccr` 140 / 140. 141 was already merged; no other task holds 142.
- `#guard` liveness: perturbing one expected value (`required overlap` R(2,20) -> R(2,21)) makes `spread-merge.test.ts` fail ("not to contain 'error'", the Lean `#guard` error); restored, 4 passed.
- Acceptance re-run on the rebased branch: unit tests (front spread-merge 4, translate spread-merge 4 incl. 14 Lean-run cases, ownership-exact, wellformed); `pnpm check` -> exit 0 (the FIRST run failed one unrelated test, `packages/cli/test/analyze.test.ts` "writes the report into a nested --out directory", a 5 s timeout while the machine's load average was 43-82 with other agents running; the test passes alone and the full `pnpm check` rerun exited 0); `lake build TsLeanCorpus` -> 65 jobs OK; `check-lean-axioms TsLeanCorpus` -> 49 files, 1673 declarations, clean; per-module builds over 47 app modules -> 47 / 47; `check-registries` 5, `check-links` 176, `check-ccr` 140 / 140 OK; `check-plan` valid.
- Open: (1) `ownership/exact.ts` `walkExpr` does not descend into `ExprField` values (pre-existing, recorded by the implementer). (2) `spreadMerge` is `unsupported` in smt (explicit case), so no SMT analysis of merged literals. (3) `Record_Record_tag...` synthesized records: identity is settled by T-P2-09-F4 (next).
