---
id: T-P0-48
title: "Re-admit the unaliased interior assignment (`o.f = v`, `xs[i] = v` on a `let` local nobody else holds) as a rebinding; TSL-E314 refuses every interior assignment until then"
phase: P0
lane: front
status: done
owner: wf12-impl-T-P0-48
claimed_at: 2026-11-30T06:40:44Z
size: S
priority: normal
depends_on: [T-P0-47]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/receiver-mutation/**"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "fixtures/golden/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-48 — Re-admit the unaliased interior assignment

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 · **Related:** T-P0-36 (whole-parameter assignment), T-P3-05 (backward functions), T-P2-31 (local builders)

## Why

Review of T-P0-47 (omp-reviewer, 2026-09-29) probed interior assignment and found it was NOT loud for a `let` local, contrary to the implementer's note. The emission is a rebinding of the root name (`o := { o with n := 2 }`); a `const` or parameter root is rejected by Lean ("Variable `o` cannot be mutated", loud), but a `let` root builds and the update reaches only that name:

```ts
export const aliasInterior = (): number => { let o = { n: 1 }; const p = o; o.n = 2; return p.n }            // JS 2, emitted Lean 1
export const aliasInteriorArr = (): number => { let a = [1, 2]; const b = a; a[0] = 9; return b[0] ?? 0 }   // JS 9, Lean 1
export const aliasParamLet = (q: { n: number }): number => { let o = q; o.n = 2; return q.n }               // JS 2, Lean q.n unchanged
export const aliasInLambda = (): number => { let o = { n: 1 }; const f = () => o.n; o.n = 5; return f() }   // JS 5, Lean 1
export const nested = (): number => { let o = { a: { n: 1 } }; const e = o.a; o.a.n = 7; return e.n }       // JS 7, Lean 1
```

Same class as the receiver mutation TSL-E313 refuses. The reviewer added the sound minimum to the T-P0-47 branch: **TSL-E314 refuses every interior assignment** (any root, any depth, compound forms), fixtures `interior*` in `packages/front/test/fixtures/receiver-mutation/input.ts`. Corpus census: 0 changes (`fixtures/apps` has none).

## Deliverables (optional narrowing; the soundness fix is already in)

- re-admit a depth-1 interior assignment on a `let` local that is initialised by a fresh temporary (`isFreshTemporary`), is never captured by a lambda, and whose every other occurrence is the base of a field/index read, the receiver of a read-only built-in, or the operand of `return` (no alias, no element view, no closure) — emitted as the `let mut` rebinding it already is, with Node-derived `#guard`s; every other shape stays TSL-E314;
- or, if T-P3-02's escape facts are wired first, use them instead of the syntactic rule.

## Acceptance criteria

- [x] each of the five probes above stays refused (TSL-E314), and the re-admitted shape `let o = { n: 0 }; o.n += 1; return o` evaluates to the ECMAScript value in Lean (`#guard`)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T07:27Z · wf12-impl-T-P0-48 · in-progress → review
- Did: `packages/front/src/lower/receiver-mutation.ts`: new `admittedInteriorAssignments(root)`; `findInteriorAssignments` (so `refuseInteriorAssignment` / `refuseInPlaceMutation`) skips the assignments it admits. Admitted: a DEPTH-1 FIELD place `o.f = v` / `o.f op= v` whose root `o` is a `let` (`mutable`) of a record type (`ref`) initialised by fresh storage (`isFreshStorage`), every occurrence of which is in the body that declares it (no lambda capture, no occurrence in a lambda or `genBlock` body) and is the base of a field/index read, the root of another such assignment, or the whole operand of `return o`. Anything else (bare `o` bound/passed/stored/compared, `o = …`, a deeper or index place rooted at `o`) leaves every interior assignment of `o` TSL-E314. Fixtures: `packages/front/test/fixtures/receiver-mutation/interior/` (6 re-admitted functions) and 10 `kept*` refusals in `receiver-mutation/input.ts`. Tests: `receiver-mutation.test.ts` (status of every probe; `interiorCompound` moved to admitted; 4 TSIR-surgery unit tests isolating the capture check, the body check and the index place); `packages/translate/test/fresh-shapes.test.ts` (Node-vs-Lean `#guard`s, 12 rows, plus a control that the pre-update value is rejected).
- Acceptance:
  - AC1: `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 48 passed: `interiorAliasField`, `interiorAliasIndex`, `interiorAliasParam`, `interiorAliasClosure`, `interiorNested` (the five probes) refused `[TSL-E314]`; `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed: `readmitBump` (`let o = { n: 0 }; o.n += 1; return o`) `#guard`s `v.n = 1` in Lean, the control `v.n = 0` fails to elaborate
  - AC2: `pnpm check` (detached, worktree, tree bda6863b) → exit 0, `run-check: all steps passed`; vitest 3 failed | 11909 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests (ratchet OK)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (534 valid, 1 warning: stale tracker on the branch, by design); `node scripts/check-translate-imports.mjs` → exit 0
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical (so the digest inputs are unchanged)
  - `pnpm vitest run packages/front packages/translate/test/{module-statements,tuples,fresh-shapes,funs,literal-node-text}.test.ts` → exit 0, 98 files, 6912 passed
- Tree: bda6863ba8a53970bd487009f07205024676c826 (HEAD 6b30b76d); base 5ab8c417 (main has since moved to c82bdbbe: T-P5-07 and plan commits, `packages/front/src/adapters/effect.ts`, `packages/drt/**`; not files of this diff)
- Baseline-only: yes
- Probes: 10 hand mutations of `admittedInteriorAssignments` against `receiver-mutation.test.ts` (no `mutable` check, no `ref` type check, no `isFreshStorage`, no bad-mark of a non-depth-1 place root, a bare `o` counted as allowed, no frame check, no capture check, index place admitted, lambda body in the same frame, any-depth field place): 9 killed; survivor `any-depth field place` is equivalent (a deeper place's `base` is no `local`, so its candidate local is never a declared one); `keptNested` pins the behaviour.
- Regenerated artifacts: unchanged (TSIR goldens and Lean corpus byte-identical; `fixtures/apps` has no interior assignment)
- Flakes: none (full run load average 44 at start)
- Evidence: commits d8a613d5, 86bcad9c, 6b30b76d
- Deviations:
  1. Scope amendment (§6.3): TSL-E314 lives in `packages/front/src/lower/receiver-mutation.ts` (called from `module.ts`), not in `stmt.ts`; added `receiver-mutation.ts`, `receiver-mutation.test.ts`, `fixtures/receiver-mutation/**` and `packages/translate/test/fresh-shapes.test.ts` to `touches`. No in-flight task touches them. `stmt.ts`, `lower-stmt.test.ts`, `fixtures/stmt/**` and `fixtures/golden/**` are unchanged. The Lean test sits in the existing spawning suite `fresh-shapes.test.ts` (a freshness admission checked against Node, its subject): a new file would need a `vitest.config.ts` SPAWNING_TESTS line, and `vitest.config.ts` is in the touches of the open .tasks task T-BLT-21, which `check-plan` then rejects (V10); a front test importing translator internals fails check-step 84.
  2. Narrower than the Deliverable, still sound (more refusals): (a) only FIELD places are re-admitted; `xs[i] = v` stays TSL-E314 because the translator has no emission for an index place (`packages/translate/src/stmt.ts` `placeText`, TSL-E500; that file is in T-P2-33's touches); `xs.length = n` stays refused (record types only). (b) "the receiver of a read-only built-in" is not an allowed occurrence (a record local is rarely one, and a built-in result relation `part`/`opaque` may be the operand itself). (c) the root must be of a record type (`ref`).
  3. `keptCapturedInLambdaBody` is refused earlier by TSL-E302 (a lambda writing its capture); the test pins that code. A closure created BEFORE the `let` is refused earlier by TSL-E213, so it is not a fixture; the deferred occurrence check covers it at the TSIR level.
- Open: none filed. An index-place emission (`xs := xs.set i v`) in the translator would let the same rule re-admit `a[i] = v`; that is translator work (a T-P2 task), not this one.
- Next: reviewer rebases onto main; R4 generators are unchanged (`fixtures/golden/**` untouched).

### 2026-11-30T07:33Z · wf12-rev-T-P0-48 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P0-48-interior-assignment` at a5ddc90c (base 5ab8c417), worktree `../tsl-T-P0-48`; §9 steps 1-4. Not rebased, no full run (the outcome is a change request).
- Step 1: diff is inside the amended `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1 (scope amendment, Lean test in `fresh-shapes.test.ts`), 2 (field places only, record roots only) and 3 (TSL-E302 / TSL-E213 earlier refusals) accepted: each only refuses more, and `check-plan` stays at exit 0.
- Step 2 (acceptance, re-run): `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 47 passed (the handoff says 48); `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped. AC2 (full run) not re-run.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch); `node scripts/check-translate-imports.mjs` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical.
- Step 3 (probes): 27 throwaway functions extracted with `extractTypeValid` (untracked probe fixture, removed). Correctly refused or correctly emitted: try/finally `return o` (TSL-E300), try/catch (TSL-E205), object-literal setter/getter/method with `this` (TSL-E214), classes (TSL-E121/E205), `Object.defineProperty(..., {writable:false})` and `new Proxy` (TSL-E310), `Object.create(frozen)` (TSL-E314); `const e = o.a; o.a = {…}; return e.n` and `{ ...q }` / `{ inner: q }` roots are extracted and their emission matches JS. One unsound admission, F1 below.
- Mutations of `admittedInteriorAssignments` (16, each run against `receiver-mutation.test.ts`, survivors also against `fresh-shapes.test.ts -t T-P0-48`): killed 11 (frame check, capture check, lambda frame, `mutable`, `ref` type, `isFreshStorage`, bare occurrence allowed, field read not recorded, non-depth-1 place not marked, `!admitted.has` dropped, `return o` marked bad (killed by fresh-shapes only)). Survivors: genBlock body in the enclosing frame; expression-held statement blocks in the enclosing frame; candidates left out of the frame check; place index expressions not visited; the `o[k]` key not visited (F2).
- Load: 30-32 (`/proc/loadavg`) during the probes.
- Findings:
  - [ ] **F1 (soundness, blocking): a frozen fresh object is admitted.** `export const f = (): number => { let o: { n: number } = Object.freeze({ n: 1 }); o.n = 2; return o.n }` is `extracted` on the branch (on main's `receiver-mutation.ts`: TSL-E314). Node: `TypeError: Cannot assign to read only property 'n'` (ES modules are strict). Emitted Lean: `let mut o := ← ext_es_ObjectConstructor_freeze … ; o := { o with n := 2 }; return o.n`, i.e. 2 whatever the extern returns. Same with a frozen conditional arm (`let o: { n: number } = c ? Object.freeze({ n: 1 }) : { n: 3 }`) and with `return o`. Cause: `isFreshStorage` follows the `is` source of `Object.freeze` (it returns its operand), so it answers "a fresh allocation nobody else holds", not "a plain writable data object". Fix: admit a root only when its initialiser reaches the allocation without passing through any call (`call`/`libCall`/`extCall`): an object literal, a spread literal, a conditional or cast of such; or otherwise exclude every value that went through a built-in or user call. Pin the three shapes above as `kept*` fixtures (TSL-E314). (`Object.seal`/`preventExtensions` keep existing fields writable; refusing them too is fine.)
  - [ ] **F2 (tests): three soundness conditions of the doc comment are not pinned by any test.** These mutants survive both suites: `visitStmts(s.body, frame)` for a `genBlock`; `visitParts(exprParts(e), frame, () => frame)` for an expression-held statement block; `[...occurrences]` in place of `[...occurrences, ...candidates]` (an assignment in another body is no longer checked against the declaring frame). Add a TSIR-surgery unit test for each, in the style of the existing four (for example, move the `interiorCompound` assignment into a `genBlock` body, and into an expression-held block, without a capture, and expect 0 admitted). The other two survivors (place index expressions and the `o[k]` key not visited) need either a test with a bare `o` in that position or a one-line note in the handoff explaining why they are equivalent.
  - [ ] Nit: the handoff's AC1 count is 48, the re-run gives 47 tests in `receiver-mutation.test.ts`; correct it in the next entry.
- Next: the implementer fixes F1 and F2; the next review repeats steps 1-4 on the new diff, re-runs the F1 probes and the F2 mutants, then rebases and runs the full gate once.

### 2026-11-30T08:46Z · wf12-impl-T-P0-48 · in-progress → review
- Did (review fixes):
  - [x] **F1** `packages/front/src/lower/receiver-mutation.ts`: the root's initialiser must now be a plain record allocation that passes through no call (`isPlainRecordAllocation`: `object`, `spreadUpdate`, `spreadMerge`, or a `cond` both of whose arms / an `assumeCast` whose operand is one); `isFreshStorage` is no longer consulted there (it follows the returned operand of `Object.freeze`). Every `call`/`libCall`/`extCall` result is refused, whatever its result relation (so `Object.seal`, `structuredClone`, … too: more refusals only). Fixtures `keptFrozen`, `keptFrozenArm` (`c ? Object.freeze({ n: 1 }) : { n: 3 }`), `keptFrozenReturned` (`return o`) in `receiver-mutation/input.ts`, asserted TSL-E314.
  - [x] **F2** `packages/front/test/receiver-mutation.test.ts`, TSIR surgery on `interiorCompound`: the assignment moved into a `genBlock` body (0 admitted); the assignment with a literal value moved into a lambda body with no capture (0 admitted; isolates the candidate frame check, since no occurrence of `o` is left in the other body); a bare `o` in the index of another place (`elsewhere[o] = 0`, 0 admitted); a bare `o` as the key of `o[o]` (0 admitted). The expression-held block mutant (`() => frame`) is EQUIVALENT: no TSIR expression other than `lambda` holds a statement block (`FIELD_SHAPES.expr`, and the nested `source`/`item`/`exprField` tables hold none), and `lambda` is handled before that line; a test now pins that invariant, so a future block-holding expression fails it first. Code comment says so.
  - [x] Nit: the previous entry's 48 was wrong; the file had 47 tests. It now has 52 (47 + 5 new).
- Acceptance:
  - AC1: `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed (five probes TSL-E314; `keptFrozen*` TSL-E314; `interiorCompound` extracted); `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped (the Lean `#guard`s of the re-admitted shapes, incl. `readmitConditionalInit`, still hold)
  - AC2: full `pnpm check` not re-run by the implementer (§7: diff touches no `scripts/**`, config, lockfile or `schema.ts`); the previous run on bda6863b was baseline-only. The reviewer's full run is pending.
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch, by design); `node scripts/check-translate-imports.mjs` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical
  - `pnpm vitest run packages/front packages/translate/test/{module-statements,tuples,fresh-shapes,funs,literal-node-text}.test.ts` → exit 0, 98 files, 6917 passed
- Probes: 8 mutants of `receiver-mutation.ts`, each against `receiver-mutation.test.ts`: genBlock body in the enclosing frame KILLED; candidates left out of the frame check KILLED; place index expressions not visited KILLED; `o[k]` key not visited KILLED; `isFreshStorage` in place of `isPlainRecordAllocation` KILLED (by `keptFrozen`); either `cond` arm suffices KILLED (by `keptFrozenArm`); any non-`var` expression admitted KILLED; expression-held block in the enclosing frame SURVIVED, equivalent (above).
- Load: 33-35 (`/proc/loadavg`); no flakes.
- Regenerated artifacts: unchanged.
- Deviations: none new (scope unchanged: every edited path is in `touches`).
- Next: reviewer repeats §9 steps 1-4 on the new diff (F1 probes, F2 mutants), then rebases and runs the full gate once.

### 2026-11-30T08:50Z · wf12-rev-T-P0-48 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P0-48-interior-assignment` at 9438b96c (base 5ab8c417), worktree `../tsl-T-P0-48`; §9 steps 1-4 on the review-fix diff. Not rebased, no full run (the outcome is a change request).
- Step 1: diff inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1 fix (`isPlainRecordAllocation`) and the F2 tests read correctly; the claimed equivalence of the expression-held block mutant holds (`FIELD_SHAPES.expr`: only `lambda` holds a block, pinned by the new test).
- Step 2 (acceptance, re-run): `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed; `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch); `node scripts/check-translate-imports.mjs` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical.
- Step 3 (probes, throwaway fixtures, removed): F1 shapes `keptFrozen*` refused TSL-E314; `Object.freeze({ n: 1 }) as { n: number }` and `(c ? Object.freeze({ n: 1 }) : { n: 3 }) as { n: number }` refused TSL-E314. Node-vs-Lean `#guard`s on 12 further admitted functions (15 rows: `o.n++`, cast init, `let` inside a loop body, `{ ...q }` / `{ ...q, n: 1 }` roots with `q` read after, self-reading updates, a literal field holding another local then replaced, `const e = o.a; o.a = …`, `switch`, early `return o.n`, `while (true) … break`, optional field `{}` then `o.n = 2`) → all agree, control guard rejected. Getter/setter literal members, `__proto__`, `delete`, assignment-as-expression, `===` on `o`, computed key read: refused earlier (TSL-E214/E215/E303). Side observation (not attributed to this branch, not a finding): `let o = { n: 1 }; o.toString = () => "x"` throws `ts-lean internal error: record slot toString not found` during lowering (a loud crash, place lowering is outside this diff).
- Mutations of `receiver-mutation.ts` (15, each against `receiver-mutation.test.ts`): killed 11 (genBlock frame, candidates out of the frame check, place exprs not visited, `o[k]` key not visited, `isFreshStorage` back, `cond` either arm, `default: return true`, no `mutable`, captures ignored, lambda body same frame, bare `o` not bad); `return o` marked bad survives that file but is KILLED by `fresh-shapes.test.ts -t T-P0-48`. Survivors: expression-held block in the enclosing frame (equivalent, pinned); no `ref` type check (plausibly equivalent: a non-record object literal is TSL-E214, a dict is refused earlier; not required); **`case "assumeCast": return true` (F3 below)**.
- Load: 34 at start, 11-31 later (`/proc/loadavg`); no flakes.
- Findings:
  - [ ] **F3 (tests, soundness pin, blocking): the cast arm of the F1 fix is untested.** Mutant `case "assumeCast": return true` in `isPlainRecordAllocation` survives `receiver-mutation.test.ts` (52 passed) and with it `export const f = (): number => { let o = Object.freeze({ n: 1 }) as { n: number }; o.n = 2; return o.n }` goes from TSL-E314 to `extracted` (verified with a throwaway fixture: refused on 9438b96c, extracted under the mutant), i.e. the F1 unsoundness (Node `TypeError`, Lean 2) comes back silently. Add `keptFrozenCast` (that function) to `fixtures/receiver-mutation/input.ts` and to the TSL-E314 list in `receiver-mutation.test.ts`; check the mutant then fails. Optional: an admitted cast row (`let o = { n: 1, m: 2 } as { n: number }; o.n = 5; return o.n`, Node 5, verified to agree in Lean) in `interior/input.ts` + `INTERIOR_ROWS`, so dropping the cast case is visible too.
- Next: the implementer adds the F3 fixture and test; the next review re-runs the receiver-mutation test, the F3 mutant and the cheap gates, then rebases and runs the full gate once.

### 2026-11-30T08:53Z · wf12-impl-T-P0-48 · in-progress → review
- Did (review fixes):
  - [x] **F3** `packages/front/test/fixtures/receiver-mutation/input.ts`: `keptFrozenCast` (`let o = Object.freeze({ n: 1 }) as { n: number }; o.n = 2; return o.n`) added and asserted TSL-E314 in `receiver-mutation.test.ts` (the T-P0-48 refusal list). Optional row taken too: `readmitCast` (`let o = { n: 1, m: 2 } as { n: number }; o.n = 5; return o.n`, Node 5) in `receiver-mutation/interior/input.ts` and `INTERIOR_ROWS` of `packages/translate/test/fresh-shapes.test.ts`, so dropping the cast case is caught too. No source change.
- Acceptance:
  - AC1: `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed (`keptFrozenCast` TSL-E314); `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped (Lean `#guard` of `readmitCast` = 5 holds)
  - AC2: full `pnpm check` not re-run by the implementer (§7: the diff touches only test fixtures and tests); the reviewer's full run is pending.
  - `pnpm vitest run packages/translate/test/fresh-shapes.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, 2 files, 60 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch, by design); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical
- Probes (each restored afterwards, `git diff` of `receiver-mutation.ts` empty): mutant `case "assumeCast": return true` → `receiver-mutation.test.ts` 1 failed | 51 passed (KILLED by `keptFrozenCast`: extracted instead of TSL-E314); mutant "`assumeCast` case removed" (falls to `default: return false`) → passes `receiver-mutation.test.ts` but `fresh-shapes.test.ts -t T-P0-48` fails (KILLED by `readmitCast`: refused instead of extracted).
- Load: 9-10 (`/proc/loadavg`); no flakes.
- Regenerated artifacts: unchanged.
- Deviations: none (every edited path is in `touches`).
- Next: reviewer re-runs the receiver-mutation test, the F3 mutant and the cheap gates, then rebases and runs the full gate once.

### 2026-11-30T07:53Z · wf12-rev-T-P0-48 · review → in-progress (changes requested)
- Reviewed: branch `tsl/T-P0-48-interior-assignment` at 05a60e01 (base 5ab8c417), worktree `../tsl-T-P0-48`; §9 steps 1-4 on the F3 diff (tests and fixtures only; `receiver-mutation.ts` unchanged since 9438b96c). Not rebased, no full run (the outcome is a change request).
- Step 1: diff inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `keptFrozenCast` and `readmitCast` are as described; `readmitCast`'s expected 5 is checked against the Node evaluation of the fixture, not only hard-coded.
- Step 2 (acceptance, re-run): `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed; `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped; whole `fresh-shapes.test.ts` → 8 passed.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch); `node scripts/check-translate-imports.mjs` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical.
- Step 3 (mutations of `isPlainRecordAllocation`, each restored, `git status` clean after): `case "assumeCast": return true` → KILLED (`receiver-mutation.test.ts` 1 failed, `keptFrozenCast`); `assumeCast` case removed → survives `receiver-mutation.test.ts`, KILLED by `fresh-shapes.test.ts -t T-P0-48` (`readmitCast` refused); `default: return true` → KILLED (2 failed); `cond` → else arm only → KILLED (`keptFrozenArm`); **`cond` → then arm only (`return isPlainRecordAllocation(expr.then)`) → SURVIVES** (52 passed), F4 below.
- Load: 11-18 (`/proc/loadavg`); no flakes.
- Findings:
  - [ ] **F4 (tests, soundness pin, blocking; same class as F3): the else arm of the `cond` case is untested.** Every `cond` fixture has its call in the THEN arm (`keptFrozenArm`: `c ? Object.freeze({ n: 1 }) : { n: 3 }`), so the mutant that checks only `expr.then` survives, and with it `export const keptFrozenElse = (c: boolean): number => { let o: { n: number } = c ? { n: 3 } : Object.freeze({ n: 1 }); o.n = 2; return o.n }` goes from TSL-E314 to `extracted` (verified with a throwaway copy of that fixture: refused on 05a60e01, `AssertionError: keptFrozenElse … expected … refused` under the mutant), i.e. the F1 unsoundness (Node `TypeError` for `c = false`, Lean 2) returns silently. Add `keptFrozenElse` (that function) to `fixtures/receiver-mutation/input.ts` and to the TSL-E314 list in `receiver-mutation.test.ts`; check that both one-arm mutants (then only, else only) then fail.
- Next: the implementer adds F4; the next review re-runs `receiver-mutation.test.ts`, the two one-arm `cond` mutants and the cheap gates, then rebases and runs the full gate once.

### 2026-11-30T09:48Z · wf12-impl-T-P0-48 · in-progress → review
- Did (review fixes; continuation of owner `wf12-impl-T-P0-48` by session wf14-impl-T-P0-48, no re-claim, owner and `claimed_at` unchanged):
  - [x] **F4** `packages/front/test/fixtures/receiver-mutation/input.ts`: `keptFrozenElse` (`let o: { n: number } = c ? { n: 3 } : Object.freeze({ n: 1 }); o.n = 2; return o.n`, the call in the ELSE arm) added and asserted TSL-E314 in the T-P0-48 refusal list of `receiver-mutation.test.ts`. No source change.
- Acceptance:
  - AC1: `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed (`keptFrozenElse` TSL-E314; the count is unchanged because it joins an existing loop test)
  - AC2: full `pnpm check` not re-run by the implementer (§7: the diff touches only a test fixture and a test); the reviewer's full run is pending.
  - `pnpm vitest run packages/front packages/translate/test/fresh-shapes.test.ts` → exit 0, 94 files, 6875 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch, by design); `node scripts/check-translate-imports.mjs` → 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical
- Probes (mutants of `isPlainRecordAllocation`'s `cond` case, each against `receiver-mutation.test.ts`, restored with `git checkout -- packages/front/src/lower/receiver-mutation.ts`, `git diff` of it empty afterwards):
  - then arm only (`return isPlainRecordAllocation(expr.then)`) → 1 failed | 51 passed, KILLED by `keptFrozenElse` (`AssertionError: keptFrozenElse: expected … to match object { status: 'refused', … }`)
  - else arm only (`return isPlainRecordAllocation(expr.else)`) → 1 failed | 51 passed, KILLED by `keptFrozenArm`
- Load: 10-13 during the gates, 77 at the end of the front vitest run (`/proc/loadavg`); no flakes.
- Regenerated artifacts: unchanged.
- Deviations: none (every edited path is in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty).
- Next: reviewer re-runs `receiver-mutation.test.ts`, the two one-arm `cond` mutants and the cheap gates, then rebases and runs the full gate once.

### 2026-11-30T10:36Z · wf14-rev-T-P0-48 · review → done (approved)
- Reviewed: branch `tsl/T-P0-48-interior-assignment` at e9a27290 (base 5ab8c417), worktree `../tsl-T-P0-48`; §9 steps 1-5, independently of the implementer's log.
- Step 1: diff inside `touches` (7 paths: task file, `receiver-mutation.ts`, its test, `fixtures/receiver-mutation/input.ts`, `fixtures/receiver-mutation/interior/{input.ts,tsconfig.json}`, `fresh-shapes.test.ts`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F4 (`keptFrozenElse`, call in the else arm) is as described; deviations 1-3 of the first entry stay accepted (each only refuses more). No spec, no CCR, no regenerated artifact changes.
- Step 2 (acceptance, re-run): AC1 `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → exit 0, 52 passed (the five probes TSL-E314, `keptFrozen*` TSL-E314); `pnpm vitest run packages/translate/test/fresh-shapes.test.ts -t T-P0-48` → exit 0, 1 passed | 7 skipped (Node-vs-Lean `#guard`s incl. `readmitBump` = `{ n: 1 }`). AC2: see step 5.
- Step 3 (mutations of `receiver-mutation.ts`, each against `receiver-mutation.test.ts` (+ `fresh-shapes.test.ts` for the last five), restored, `git status` clean): `cond` then-arm only → KILLED (`keptFrozenElse`); `cond` else-arm only → KILLED (`keptFrozenArm`); `cond` either arm (`||`) → KILLED (`keptFrozenArm`); index-read key not visited → KILLED; frame check reduced to `declared.has` → KILLED; any-depth field place admitted (root via `placeRoot`) → KILLED (`interiorNested`, `keptNested`); `spreadMerge` not admitted → SURVIVES (conservative: refuses more, not a soundness hole; no admitted `{ ...a, ...b }` row pins the admission. Nit, not blocking).
- Step 3 (throwaway probes at the extractor, removed): `[o] = [Object.freeze(…)]` / `({ o } = …)` TSL-E215; `for (o of …)` on an existing `let` TSL-E230; `for (k in o)` TSL-E233; `var o` TSL-E231; `typeof o` (bare `o`) TSL-E314; a shadowing inner `let o = Object.freeze(…) as …` TSL-E314; `o.n ??= 4` TSL-E214; `let o = { a: q }; o.a = { n: 3 }; return q.n + o.a.n`, `p.m = o.n; o.n = 9; return p.m`, `o["n"] = 2` extracted (each JS-equal under value semantics: no second name reaches the updated object).
- Step 4 (cheap gates, pre-rebase): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (534 valid, 1 warning: stale tracker on the branch, by design); `node scripts/check-translate-imports.mjs` → 0; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical.
- Step 5: rebased onto main 8c202d6c (104 commits, none in this diff's files) → 419afcd4; `pnpm install --offline --frozen-lockfile` ok; `.lake` refreshed from the primary checkout. R4: `fixtures/golden/**` listed; `gen-tsir-goldens.mjs --check` → 51 byte-identical, `gen-corpus-lean.mjs --check` → 138 byte-identical after the rebase (nothing to regenerate; the digest is not listed and its inputs are unchanged).
- Full run: `pnpm check` (detached, worktree, 419afcd4) → exit 1: every step through 79 ok; check-step 80-drt-pr FAILED with `divergences 0, flaky 0, harness 210` (`node runner: module did not load within 60000 ms`, `volume-quote.ts#total`/`#totalOrZero`), at load average 210 (`/proc/loadavg` 209.93 131.53 70.65); the gate aborted there. §11.10: step 80 re-run alone → `drt: PASS`, `divergences 0, flaky 0, harness 0` (load 116-161). The steps the abort skipped, run individually on the same tree: 80-lake-oracle, 81-lean-scenarios, 82-lean-seam, 83-builtin-ids, 84-translate-imports, 85-extract-callers, 90-report-claims → all status 0; `node scripts/run-check.mjs --vitest-only` → ratchet OK: 12084 tests, 3 failed (the 3 KNOWN-FAILURE `evaluate-decision.differential` tests), 0 unexpected, exit 3 (PARTIAL by design).
- Baseline-only: yes (the only non-baseline failure was the load-induced DRT harness timeout, which passes alone).
- Main moved after the run by 721318be (a plan commit: a task file and the trackers, no code); rebased onto it, nothing to re-run.
- Open: nit (not filed): an admitted `{ ...a, ...b }` row would pin the `spreadMerge` admission.
