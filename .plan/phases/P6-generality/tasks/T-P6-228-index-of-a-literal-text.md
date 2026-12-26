---
id: T-P6-228
title: "An index read of a text whose type is a literal is emitted as an array read and rejected by Lean"
phase: P6
lane: translate
status: in-progress
owner: wf189-impl-T-P6-228
claimed_at: 2026-12-26T12:09Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-223, T-P6-227, T-P6-234]
human_gate: null
touches:
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/base-type.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/fixtures/index-of-a-literal-text/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-228 — `text[0]` of `const text = "xyz"` is `TsLean.Array.getIndex`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
An index read of a text is `TsLean.JsString.get`, whatever text type the checker gives the receiver.

## Why
```ts
export const text = "xyz"                       // type "xyz"
export const first = (text[0] ?? "").length + 1
export function lit(s: "xyz"): string | undefined { return s[0] }
```
Both are emitted with `TsLean.Array.getIndex`, and Lean answers `Application type mismatch`: `B has type JsString but is expected to have type List`. With `const text: string = "xyz"` the read is `TsLean.JsString.get`. The index emission picks the function by `receiver.k === "str"`, and a string literal type is `lit`.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, the choice of `fn`
- `packages/translate/src/model-run.ts`: `Run.stored`, the same test on `list.k === "str"`

## Instructions
1. Record the Lean error red for a constant, a parameter, an optional receiver and a record field.
2. Decide it by the kind of the type, in one place, not by a second case for `lit`. Look at the other tests of `k === "str"` in `expr.ts` and `model-run.ts` for the same confusion.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An index read of a union of literals (`"abc" | "de"`), which is an enum in Lean and is refused.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T18:58Z · wf181-impl-T-P6-228 · todo → todo (plan note: not claimed)
- Not claimable for 2 h 34 min: `model-run.ts` held by T-P6-222, `stmt.ts` by T-P6-223, the hub `translate/src/expr.ts` full (T-P6-223, T-P6-216). Both are in `depends_on` now: T-P6-222 also repairs the constants of this task (`(typed[0] ?? "").length + 1` over a plain `string` meets Lean's recursion limit on main too).
- `touches` widened after the probe (estimate miss: 4 more `src` files, a second package). The same question is asked in five places: the element read and its stored type (`expr.ts`), the stored type of the reference run (`model-run.ts`), `for…of` (`expr.ts`, `stmt.ts`; a literal or a union of literals was refused TSL-E500), and the type of its binding (`tsir/src/flows.ts`; a written binding was converted as `unknown` and rejected by Lean).
- Drafted rule: `baseTypeOf(type, decls)` and `indexedElementOf(receiver, decls)` in `tsir/src/decls.ts`; every place keeps its `k === "str"` and asks it of that answer. The draft is NOT merged and NOT gated: `/tmp/claude-1002/-home-yopu-Project-Perso-tslean/5961cda1-59b7-4084-82de-ee83dde22b4b/scratchpad/wf181-impl-T-P6-228-fix/T-P6-228-draft.patch` (apply with `git apply --3way`), mutants in `mut.py` beside it. On the tree of bedff4706: corpus text byte-identical, 2296 of 2297 tests of 34 affected files green (the one red row holds the three constants that wait for T-P6-222), 18 of 18 mutants killed. `fixtures/README.md` conflicts on main by position only.
- Looked at and left: `primitive` in `stmt.ts#usesFixResult` (a literal costs an ascription Lean did not need, the direction its comment allows); the key test of a plain object in `convert.ts` and `unknown-match.ts` (the front maps `Record<"a", V>` to a record, so no program reaches it).
- Filed: T-P6-229 (the front refuses an index of, and a key of, a union of literals), T-P6-230 (a constant that loops over a text), T-P6-231 (`[...s]`).

### 2026-12-26T03:37Z · wf183-impl-T-P6-228 · todo → todo (plan note: not claimed, draft rebased)
- Not claimable for 2 h: `model-run.ts` held by T-P6-227 (in `depends_on`, changes requested at 02:04Z), `stmt.ts` by T-P6-234 (in `depends_on` now), the hub `translate/src/expr.ts` full (T-P6-225, T-P6-234).
- The draft is `/home/yopu/.local/state/tslean-drafts/T-P6-228/T-P6-228-draft-2.patch` (base d8e61cf04, `git apply --3way`), its mutants `mut-2.py` beside it. It replaces `T-P6-228-draft.patch`. NOT merged, NOT reviewed.
- New since the first draft: `hasProperty` asks `lengthRowOf`; the receiver test of T-P6-244 in `emitIndex` asks `baseTypeOf`; `kindTruthiness` is deleted, because `truthiness` tests a literal as its kind since T-P6-191 (a union of primitives is then tested by the applied `match`). M21 and M22 of `mut-2.py` mutate the deleted function and no longer apply.
- Run on the draft: `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts packages/tsir/test/base-type.test.ts` → exit 0, 9 passed, the three constants that waited for T-P6-222 included; `pnpm typecheck:packages` → exit 0; 25 files of truthiness, logic and expression rows → 338 passed; 21 of 23 mutants killed, run before `kindTruthiness` was deleted (the two survivors, M21 and M22, are why it was).
- Trial merge with T-P6-227 at e648d9b29 and T-P6-234 at 8aa0c5be0: 20 files of constants and of the reference run → 990 passed. The conflicts are the import line of `model-run.ts` and appended lines. T-P6-225 conflicts in the import line of `expr.ts`.
- Left for the claim: the rebase, the affected files again, the generators' `--check`, the check-steps and the source guards. None of these was run.
- Probed: 34 functions over literals, unions of literals, templates and aliases, by reading the emission; Lean named no error but the externals the probe did not declare, and no value was compared with Node. Filed: T-P6-271 (a built-in method of a union of literals is an assumed external).
