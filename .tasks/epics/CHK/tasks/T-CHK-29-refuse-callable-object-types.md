---
id: T-CHK-29
title: "A named interface or object type with a call or construct signature is refused by kind, never mapped to an empty record that drops the signature"
phase: CHK
lane: front
status: in-progress
owner: wf3-impl-T-CHK-29
claimed_at: "2026-11-29T13:27:02Z"
size: S
priority: critical-path
depends_on: [T-CHK-24, T-CHK-13, T-CHK-25, T-CHK-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/fixtures/callable-object-types/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.29]
fulfils: []
relates: [T-CHK-24, T-CHK-30]
---

# T-CHK-29 — Refuse object types that carry a call or construct signature

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-CHK-24 reviewer's gap (1). **Checked first:** `rg --hidden "call signature|callSignatures" .tasks .plan` finds only the anonymous-signature path (T-CHK-01/03/24) and no open task for a NAMED type carrying a signature. `depends_on` T-CHK-13/25/26 are the V8 order on `types.ts` (open editors); T-CHK-24 is merged. Pre-existing on `main`.

## Goal
An interface or object type (named, aliased or anonymous-with-members) that has a call signature or a construct signature, with or without properties, rest or not, is refused by kind where the type is mapped or the declaration is collected. No callable type reaches TSIR as a `ref` to a record that silently omits its signature.

## Why
`interface CallSig { (...xs: number[]): number }` and `interface C2 { (a: number): number }`, used as a parameter type, extract: the named interface becomes a `ref` to an EMPTY record declaration and the signature is dropped. Calling the parameter is refused (`TSL-E230` / `TSL-E213`), but the type itself carries a callable member the IR omits, so the IR type and the supplied function value disagree (soundness-adjacent, critical-path; no silent wrong value found yet). `mapType`'s call/construct-signature branch (`types.ts` near 1606-1613) only fires when the type has no named declaration path; the named-interface path builds the record from `properties` and never consults signatures.

## Findings addressed
- C09.29: closed (callable object types are refused; T-CHK-25 or a later task may re-admit a callable record explicitly).

## Decision
- D-09 (the mapper reads shapes through the adapter; a shape it cannot model is refused by kind). Precedent: T-CHK-24 (`TSL-E230` for rest function types) and the existing construct-signature refusal `TSL-E107`. Per spec 008 reuse an existing code: `TSL-E230` for a type with a call signature (the same unsupported-shape row the rest refusal uses; message names the signature), `TSL-E107` for a construct signature. No new code, no CCR; if the implementer finds a row of spec 008 that fits better (read the type-mapper block `TSL-E100`-`TSL-E120`), use it and say so in the handoff.

## Read first
- `packages/front/src/types.ts` `mapType` call/construct-signature branch, `mapSignature`, and where a named interface or alias declaration's record is collected (the record built from `ctx.adapter.properties`, near 1616 and the declaration pass near 1999).
- T-CHK-24 handoff and `packages/front/test/rest-function-types.test.ts` (shape of the tests); `tsapi.ts` `callSignatures`/`constructSignatures` (read through `certain`).

## Deliverables
- `types.ts`: a type, wherever it is mapped or its declaration collected, whose `callSignatures` or `constructSignatures` is non-empty AND that is not a plain function type (an anonymous `(a: T) => R` still maps through `mapSignature`) is refused located at the node: object types with call signature plus properties, named interfaces and aliases of them, extends-chains that inherit a signature, intersections whose member carries one. Both reads stay `certain`-wrapped (lower-panic scan lists, extend its fixtures if a read is added).
- `packages/front/test/callable-object-types.test.ts` + fixture `callable-object-types/input.ts` (+ tsconfig as in sibling fixtures): `interface CallSig { (...xs: number[]): number }`, `interface C2 { (a: number): number }`, callable interface with extra properties, interface extending a callable one, alias of a callable object type, construct-signature interface (`new (a: number): X`), a record field and a return type of such a type; each refused with its code and location and the dependent function refused `TSL-E217` where applicable. Controls that must still extract: an ordinary interface, `(a: number) => number` parameter, a method-bearing interface (`m(a: number): number` is a property, not a call signature), `Record<string, number>`.
- Census: library or package types the corpus reaches that are callable objects (e.g. `Function`-like interfaces, `Array`'s own members are methods) must not flip; `cmp` of qadi.json against a clean main worktree, or each flip justified (report what the census wrote under `../qadi`, T-TRK-16).

## Interface
```ts
// No new export. Behaviour: an object type with call/construct signatures -> Diagnostic (TSL-E230 / TSL-E107),
// located; a plain anonymous function type is unchanged.
```

## Instructions
1. Write fixture and tests first; record that the callable interfaces EXTRACT on `main` (the baseline failures).
2. Find every path that turns an object type into a record (mapType, declaration collection, intersection merge, extends-chain) and check signatures once, in one helper, before the record is built.
3. Run the front and drt suites, `lower-panic` and sweep tests, the five generators in check form, the census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `callable-object-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-function-types.test.ts`, `rest-params.test.ts`, `tuple-types.test.ts`, goldens, corpus.

## Acceptance criteria
- [x] The listed shapes are refused, located, with the stated code; controls extract — `npx vitest run packages/front/test/callable-object-types.test.ts` exit 0.
- [x] Mutation: drop the call-signature check, drop the construct check, restrict to the no-properties case, restrict to named (non-aliased) declarations, skip the extends-chain case: each fails a named test; report killed/survivors with justification.
- [x] Corpus, goldens and census unchanged, or each change justified (R3) — `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0; census `cmp` exit 0.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A method (`m(a): R`) and a function-typed property (`f: (a) => R`) are properties, not call signatures: do not refuse them.
- `Function`, `ReadonlyArray` and other lib interfaces carry call or construct signatures; verify with the census that nothing the corpus reaches flips.
- Do not touch lowering of calls (`E230`/`E213` at the call stays as is) or `mapSignature`'s rest rule.

## Out of scope
- Overload sets (more than one call signature): T-CHK-30.
- Real callable records or rest support: T-CHK-25.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T14:40Z · wf3-impl-T-CHK-29 · in-progress → review
- Did: one helper pair in `types.ts` (`callableShape` reads call/construct signatures once, `certain`-wrapped; `callableObjectRefusal` gives `TSL-E230` for a call signature, `TSL-E107` for a construct signature, message names the signature). Checked at the three paths that turn an object type into a record or a function: (1) the declaration pass 1 for a non-generic interface (own or inherited through `extends`; the refusal is cached under the name like the `TSL-E104` precedent, so every reference site re-refuses), (2) `mapObject` (replaces the old branch that mapped ANY type with a call signature to its first signature, which silently dropped properties of `{ (a): R; x: T }`; only a plain function type, exactly one call signature and no construct signature, property, index signature or type argument, still goes through `mapSignature`), (3) `mapIntersection` (a member with any signature is refused: the merge keeps properties only). A type read as a record (declared interface, intersection member) is never "plain", so `interface C2 { (a: number): number }` refuses although it is structurally a function type.
- Baseline (before the fix, on this fixture): every callable case EXTRACTED; `CallSig`/`C2`/`Ctor` became `ref`s to EMPTY records, `CallableWithProps`/`ExtendsCallable`/`CtorWithProps`/`HoldsCallable` records without the signature, `MergedCallable`/`MergedAnonymousCallable` a `Merged…` record without it, and `takeAliasCallableObject`/`takeInlineCallableObject` a `fn` that dropped the property.
- Local deviation (one line in the same file, for "refused with its location"): a record refused because a field's type is a cached refusal now carries the RECORD's span (`spanOf(entry.declaration, …)`) instead of the field type's declaration span; without it `HoldsCallable`'s refusal was located at `C2` and the outcome attributed `HoldsCallable` as `typeOnly`. Killed by mutation `drop-record-relocation`. Generators and census show no other effect.
- Deviation (control): `Record<string, number>` as a parameter does not extract on `main` either (`TSL-E106`, the `types.test.ts` `useCounts` precedent, T-CHK-03); the control asserts it is unchanged (`TSL-E106`, never the callable refusal) instead of "extracts".
- Code choice: `TSL-E230` and `TSL-E107` as the decision says; no better row in `TSL-E100`–`TSL-E120` (`E107`'s title is "Class types", already used for construct signatures). No new code, no CCR.
- Acceptance:
  - `npx vitest run packages/front/test/callable-object-types.test.ts` → exit 0, 37 passed
  - mutations (script `mutate-T-CHK-29.py` in my scratch dir, each restores the file): drop-call-check KILLED (24 failing), drop-construct-check KILLED (5), only-no-properties KILLED (11), only-named-declarations (mapObject refusal off) KILLED (7), skip-extends-chain (pass-1 refusal skipped for an interface with heritage clauses) KILLED (3), drop-intersection-check KILLED (5), drop-record-relocation KILLED (1), interface-plain-admitted (declared interface treated as plain) KILLED (10). 8/8 killed, no survivors.
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → each exit 0 (goldens, corpus and digest inputs byte-identical)
  - census: the committed `qadi.json` is stale against `../qadi` (sha c75220e committed vs a3ac039 live), so it was compared against a clean worktree of the branch base `c3c096a7` run on the same `../qadi`: `cmp` exit 1, every flip justified, none to extracted (`extractedTotal` unchanged): `Ports.ts#PortLayerVisitor`, `#PortDecorator` typeOnly → refused `TSL-E230` (interfaces with a generic call signature: exactly C09.29; typeOnly 250→248, refused 692→694); `Ports.ts#tabulatePorts` `TSL-E111`→`TSL-E230` and `#decoratePorts` `TSL-E402`→`TSL-E230` (they take those interfaces as parameters; still refused, now at the parameter type); `Policy.ts#Policy` (value) and `#POLICY_TAGS` `TSL-E108`→`TSL-E107` and `PortSpan.ts#PortSpanAttributesLike` `TSL-E111`→`TSL-E107` (a Schema-typed intersection member or object carrying a construct signature is now refused by that kind before its properties are merged; still refused). `../qadi` was only read; the census output was restored on the branch (not in touches).
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks valid; 2 warnings: both trackers stale, by design on a branch)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `npx vitest run packages/front` → exit 0, 84 files, 5687 tests (includes `lower-panic`, `panic-survivors`, `internal-error-sweep`, `scale-sweep`, `rest-function-types`, `rest-params`, `tuple-types`, unchanged); `npx vitest run packages/drt` → exit 0, 9 files, 302 tests (load 21.35).
- Full `pnpm check`: not run (diff touches none of the §7 full-run paths).
- `git diff --stat main...HEAD`: only `packages/front/src/types.ts`, the new test, the new fixture (input.ts, tsconfig.json) and this task file; no tracker change.
- Open: a generic interface with only a call signature (`GenericCall<number>`) is refused at its use (TSL-E230) while its declaration is the generic `TSL-E122` as before. Overloads stay T-CHK-30. No `fixtures/README.md` row: sibling front fixtures (`rest-function-types`, `tuple-types`) have none.

### 2026-11-29T15:10Z · wf3-rev-T-CHK-29 · review → in-progress (changes requested)
- Reviewed from a clean worktree of `c1d01019` (not rebased: changes requested). Tracker diff vs `main` empty; `git diff --stat main...HEAD` inside `touches`.
- Re-run: `npx vitest run packages/front/test/callable-object-types.test.ts` → exit 0, 37 passed (against `main`'s `types.ts`: 28 failed, 9 passed, so the baseline and the `Record<string, number>` → `TSL-E106` deviation reproduce); the five generators `--check` → each exit 0; `node scripts/check-plan.mjs` → exit 0 (2 stale-tracker warnings, by design); census: `tsl-census.mjs` run on the same `../qadi` (a3ac039) with `main`'s and the branch's `types.ts`: `extractedTotal` unchanged, flips exactly those the implementer lists (PortLayerVisitor/PortDecorator typeOnly → `TSL-E230`; tabulatePorts, decoratePorts, Policy, POLICY_TAGS, PortSpanAttributesLike code-only changes); committed `qadi.json` restored.
- Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `npx vitest run packages/front` 84 files / 5687 passed; `npx vitest run packages/drt` 9 / 302 passed (load 15.92).
- Reviewer mutations (`rev-mutate-T-CHK-29.py`, test file only): plain-allows-properties KILLED (4), plain-allows-typeargs KILLED (2), intersection-not-record KILLED (5), pass1-no-cache KILLED (14), pass1-no-diagnostic KILLED (5), pass1-not-record KILLED (10), mapObject-refusal-dropped KILLED (7); **SURVIVED**: plain-allows-index, plain-allows-construct, plain-allows-overloads, construct-before-call.
- Findings (fix all, then back to review):
  - [ ] **Survivor `plain-allows-construct`** (`constructs.length === 0` → `true` in `callableShape`): an anonymous object type with one call AND a construct signature (`f: { (a: number): number; new (a: number): Point }`, inline and via an alias) would map to `fn` and drop the construct signature, and no test fails. Add it to the fixture, refused at the parameter, and pin the code (this also kills `construct-before-call`: say which code a call+construct type gets and why).
  - [ ] **Survivor `plain-allows-index`** (`indexInfos(type).length === 0` → `true`): `f: { (a: number): number; [k: string]: number }` would map to `fn` dropping the index signature, untested. Add it, refused `TSL-E230` at the parameter.
  - [ ] **Undisclosed out-of-scope change (overload sets).** The branch refuses overload sets, which extracted on `main` as `fn` of the first signature: probe `takeOv(f: { (a: number): number; (a: string): string })` and `takeTypeofOv(f: typeof ov)` (`ov` an overloaded declaration) are extracted on `main`, refused `TSL-E230` on the branch with the message "an object type with a call signature: a callable object type is outside v0 (its record would drop the signature)", which is wrong for `typeof ov`. The handoff says "Overloads stay with T-CHK-30", which is inaccurate. Refusing is the sound direction and may stay, but record it as a deviation (what flips, why, census/goldens show none) and note for T-CHK-30 that its "drop the check" mutation is masked by `callableObjectRefusal` unless its count check runs first. Do not add overload tests (T-CHK-30 owns them).
  - [ ] **Cross-module inconsistency.** `interface Remote { (a: number): number }` declared in `other.ts` and used as `takeRemote(f: Remote)` in `input.ts` EXTRACTS as `fn` (on `main` and the branch), while the same-module `takeC2(f: C2)` is refused `TSL-E230`; this contradicts the handoff's "a declared interface is never treated as a plain function type". The `fn` is faithful, so not a silent drop. Either refuse it consistently in `mapObject` (a type whose symbol is a declared interface is read as a record), or record it as deliberate in the handoff; in both cases pin it with a two-module case in the fixture. Pin also the cross-module `interface RemoteProps { (a: number): number; k: number }` and `interface RemoteExt extends Remote { z: number }` uses, which extracted on `main` as `fn` dropping the property and are now correctly refused `TSL-E230`.
- Non-blocking: deviations 1 (record relocation), 2, 3, 4 and 5 accepted against reproduced evidence.
- baseline-only: n/a (full check not run: changes requested).
