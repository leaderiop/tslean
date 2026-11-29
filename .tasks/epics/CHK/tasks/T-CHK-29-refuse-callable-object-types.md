---
id: T-CHK-29
title: "A named interface or object type with a call or construct signature is refused by kind, never mapped to an empty record that drops the signature"
phase: CHK
lane: front
status: done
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

### 2026-11-29T14:20Z · wf3-impl-T-CHK-29 · in-progress → review
- Did (the four review findings):
  - [x] **`plain-allows-construct` / `construct-before-call`.** Fixture cases `takeCallCtor(f: { (a: number): number; new (a: number): Point })` and `takeAliasCallCtor(f: AliasCallCtor)` (alias of the same shape): each refused `TSL-E230` at the parameter, no `TSL-E107` on that line, never extracted. Code choice: a type with both kinds of signature gets `TSL-E230`, because the call signature is the part `main` read first (it mapped the type to `fn` through it and never reached the construct check) and the part a plain-function admission would keep; `TSL-E107` stays the code of a type whose only signatures are construct signatures (`Ctor`, `CtorWithProps`), as on `main`.
  - [x] **`plain-allows-index`.** Fixture case `takeCallIndex(f: { (a: number): number; [k: string]: number })`: refused `TSL-E230` at the parameter, never extracted.
  - [x] **Cross-module inconsistency: refused consistently.** `mapObject` now reads a type whose symbol is a declared interface (`symbolFacts` has `interface`, new helper `declaredInterfaceName`, `typeSymbol` read `certain`-wrapped) as a record (`callableShape(…, readAsRecord = true)`), and names it in the message (`interface Remote with a call signature`). A same-module interface still refuses at pass 1 and through the name cache (unchanged); one from another module reaches `mapObject` unregistered and now refuses the same way. Two-module fixture: new `fixtures/callable-object-types/other.ts` (added to the fixture tsconfig `files`) declares `Remote { (a: number): number }`, `RemoteProps { (a: number): number; k: number }`, `RemoteExt extends Remote { z: number }`; `input.ts` imports them (`import type … from "./other.ts"`) and uses each as a parameter (`takeRemote`, `takeRemoteProps`, `takeRemoteExt`). Each use is refused `TSL-E230` at the parameter naming the interface, and each declaration is refused `TSL-E230` in `other.ts`. On `main` all three uses extracted as `fn` (`Remote` faithfully, `RemoteProps`/`RemoteExt` dropping the property); on the previous branch commit `takeRemote` still extracted as `fn`. The handoff claim "a declared interface is never treated as a plain function type" now holds across modules. Side effect: the `GenericCall<number>` use is now named `interface GenericCall with a call signature` (was `an object type …`), test updated.
  - [x] **Overload sets: recorded as a deviation (refusal kept).** What flips: an object type with more than one call signature, e.g. `takeOv(f: { (a: number): number; (a: string): string })` and `takeTypeofOv(f: typeof ov)` with `ov` an overloaded declaration, extracted on `main` as `fn` of the FIRST signature (the old `callSignatures[0]` branch, C09.30) and is refused `TSL-E230` on the branch, because `callableShape` admits a plain function type only with exactly one call signature. Why kept: it is the sound direction (the `fn` silently dropped every later overload) and the T-CHK-29 helper cannot admit them without reintroducing that drop. Evidence that nothing the corpus reaches flips this way: the five generators `--check` exit 0 (goldens and corpus byte-identical) and the census flips (previous entry, reproduced by the reviewer) contain no overload set. The previous entry's "Overloads stay T-CHK-30" was inaccurate: the refusal of overload sets as a type is already here; T-CHK-30 keeps its tests, its fixture and the call-site/lowering checks. The message was wrong for `typeof ov`: `callableObjectRefusal` now refuses `calls > 1` first with `<label> with N call signatures: an overload set is outside v0 (one signature per function type)`. No overload tests added (T-CHK-30 owns them). **Note for T-CHK-30:** its mutation "drop the check" is masked by `callableObjectRefusal` (an overload set is never `plainCall`, so it refuses with `TSL-E230` anyway) unless T-CHK-30's own count check runs before `callableShape` in `mapObject` or its tests pin the message; equally the mutation `calls.length === 1` → `>= 1` in `callableShape` survives here (`plain-allows-overloads`, below) and must be killed by T-CHK-30's tests.
- Scope: all edits inside `touches` (`types.ts`, the test, `fixtures/callable-object-types/**`; `other.ts` is under that glob). No §6.3 amendment.
- Acceptance and re-runs (worktree `/home/yopu/Project/Perso/tsl-T-CHK-29`, `TMPDIR=$PWD/.tmp`):
  - `npx vitest run packages/front/test/callable-object-types.test.ts` → exit 0, 52 passed (37 → 52). Against `main`'s `types.ts`: 43 failed, 9 passed (every new case except the controls extracts or carries another code on `main`).
  - Mutations (`mutate-chk29-fix.py`, my scratch dir, restores the file): main-baseline KILLED (43); plain-allows-construct KILLED (4); plain-allows-index KILLED (2); construct-before-call (call refusal only when no construct signature) KILLED (4); mapObject-interface-not-record (`readAsRecord` false in `mapObject`) KILLED (2: `takeRemote`); mapObject-interface-label-dropped KILLED (4); plain-allows-overloads (`calls.length >= 1`) SURVIVED, deliberate: overload tests belong to T-CHK-30 (see the note above). The first entry's 8 mutations and the reviewer's 7 killed ones are untouched by this diff (same lines, same tests, plus more).
  - Generators `--check`: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` → each exit 0.
  - Census on the same `../qadi` (a3ac039, only read): `node scripts/tsl-census.mjs` with this commit's `types.ts` and with the previous branch commit's (`55e24743`) → `cmp` exit 0 (byte-identical), so this fix adds no flip to the ones listed and reproduced in the entries above. Committed `.reports/tsl/census/qadi.json` restored (not in touches).
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks valid; 2 warnings: both trackers stale, by design on a branch).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `npx vitest run packages/front` → exit 0, 84 files, 5702 tests (load 19.17); `npx vitest run packages/drt` → exit 0, 9 files, 302 tests (load 19.53).
- Full `pnpm check`: not run (no §7 full-run path in the diff); the reviewer's §9 step 5 run is pending. baseline-only: n/a.
- `git diff --stat main...HEAD`: only `packages/front/src/types.ts`, the test, `fixtures/callable-object-types/{input.ts,other.ts,tsconfig.json}` and this task file; no tracker change.

### 2026-11-29T14:40Z · wf3-rev-T-CHK-29 · review → done
- Re-review of `6fbf9312` (the four findings of the 15:10Z entry) in the task worktree, clean tree; tracker diff vs `main` empty; `git diff --stat main...HEAD` inside `touches` (types.ts, the test, `fixtures/callable-object-types/{input.ts,other.ts,tsconfig.json}`, this file).
- Findings verified closed: `takeCallCtor`/`takeAliasCallCtor` refused `TSL-E230` (no `TSL-E107` on the line), `takeCallIndex` refused `TSL-E230`, cross-module `Remote`/`RemoteProps`/`RemoteExt` refused `TSL-E230` at the use and at their declaration in `other.ts`; the overload-set refusal is recorded as a deviation with its own message, and the T-CHK-30 note is present. Deviations 1 (overload sets refused, sound direction, no corpus/golden/census flip) and 2 (cross-module callable interfaces refused) accepted against reproduced evidence below; the first-round deviations stand.
- Acceptance re-run:
  - `npx vitest run packages/front/test/callable-object-types.test.ts` → exit 0, 52 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → each exit 0
  - census: `node scripts/tsl-census.mjs` on `../qadi` (a3ac039, only read) with `main`'s and the branch's `types.ts`: `extractedTotal` unchanged; flips exactly the listed ones (Ports.ts `PortLayerVisitor`/`PortDecorator` typeOnly → `TSL-E230`, typeOnly 250 → 248, refused 692 → 694; `tabulatePorts` E111 → E230, `decoratePorts` E402 → E230; module 34's two `TSL-E108` → `TSL-E107` (Policy); `PortSpanAttributesLike` E111 → E107); committed `qadi.json` restored
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks; 2 stale-tracker warnings, by design on a branch)
- Throwaway probes (two-module fixture, deleted after), branch vs `main`: still extract on both: a cross-module function type alias, `typeof` a single-signature function, a cross-module method-bearing interface, `readonly number[]`, a generic alias `type GA<T> = { (a: T): T }` used as `GA<number>` (`fn`, faithful); now refused `TSL-E230` (extracted on `main`): a cross-module callable interface as a return type, a generic cross-module callable interface `RemoteGen<number>`, a cross-module record whose field is a callable interface, a local record with such a field, `RemoteCall & { z: number }`.
- Reviewer mutations (`rev2-mutate.py`, my scratch dir, test file only, file restored): iface-name-undefined KILLED (5), mapObject-readAsRecord-false KILLED (2), intersection-readAsRecord-false KILLED (5), early-return-calls-only KILLED (5), call-only-when-no-construct KILLED (4), plain-allows-props KILLED (4), pass1-label-generic KILLED (6), pass1-readAsRecord-false KILLED (11), mapObject-refusal-skipped KILLED (19), drop-record-relocation KILLED (1). SURVIVED: drop-overload-branch (the `calls > 1` message; overload tests belong to T-CHK-30, as recorded), plain-allows-typeargs (now equivalent in reachable code: a type with type arguments and a call signature reaching `mapObject` is an interface instantiation, already read as a record; a generic alias instantiation carries no type arguments there and maps to a faithful `fn` with or without the conjunct; non-blocking, the conjunct is redundant).
- Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `npx vitest run packages/front` 84 files / 5702 passed; `npx vitest run packages/drt` 9 / 302 passed (load 20.46).
- Rebased onto `main` `6c6a849a` (clean). R4: the task lists no regenerated artifact; the generators' `--check` ran inside the full gate.
- Full `pnpm check` on the rebased tree (`2abfea70`), once: exit 1; 90 steps, only the vitest step failed: 10510 tests, 6 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `oracle.test.ts` "no request that Node diverged on … old 20 s window (T-TRK-03)" (the diagnosed latent timing assumption fixed by T-TRK-36), and two load flakes in `packages/cli`, neither reached by this diff: `drt.test.ts` "the right version but `lake build tsl-oracle` fails …" (stderr empty) and `drt-gate.test.ts` "leakyExit (shared worker, 3 cases) …". Each re-run alone once: passed (load 15.13 24.20 25.45). All other check-steps passed.
- baseline-only: no (baseline plus the known T-TRK-03 timing test plus two load flakes that pass alone, recorded above).
- `main` moved after the full run (`8ded1f5f`: T-BLT-26 in `packages/tsir/src/schema.ts` + its test, plan claims; no `packages/front` change). Rebased onto it and re-ran what those commits can affect: `pnpm typecheck:packages` exit 0; the five generators `--check` exit 0; `npx vitest run packages/tsir packages/front/test/callable-object-types.test.ts` → exit 0, 1839 passed (load 13.86). Full gate not re-run (the new commits touch another package).
