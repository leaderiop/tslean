---
id: T-P0-48
title: "Re-admit the unaliased interior assignment (`o.f = v`, `xs[i] = v` on a `let` local nobody else holds) as a rebinding; TSL-E314 refuses every interior assignment until then"
phase: P0
lane: front
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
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
