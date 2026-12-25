---
id: T-P6-223
title: "A field that a type predicate adds to a record (`b is B & { z: number }`) is emitted as a projection Lean rejects"
phase: P6
lane: translate
status: in-progress
owner: wf178-impl-T-P6-223
claimed_at: 2026-12-25T14:14Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-223 — field added by a predicate

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-220, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A read of a field that the record a place is stored as does not have is a located refusal at the function that reads it, not a rejected module.

## Why
```ts
interface B { readonly v: number | undefined }
function isExtra(b: B): b is B & { readonly z: number } { return true }
export function extra(b: B): number { return isExtra(b) ? b.z : 0 }
```

is emitted as `if isExtra b then b.z else 0`, and Lean rejects it: "Invalid field `z`: The environment does not contain `….z`". Every other declaration of the module is lost with it. `expr.ts#storedReceiver` (T-P6-197) keeps the claimed record as the type of the receiver when the stored one has no field of that name; T-P6-197 and T-P6-203 record the limit in their handoff logs only.

## Read first
- `packages/translate/src/expr.ts`: `storedReceiver`, `storedType`, the `field` case, `memberFieldReceiver` (the same refusal for a union, T-P6-42)
- The handoff logs of T-P6-197 and T-P6-203

## Instructions
1. Red first: the function above; the field read through a parameter, a local, a nested field, an element and a `?.`; a field added at type `unknown`.
2. Decide at the place that finds the stored receiver: the field is not in the record Lean holds, so the read is refused `TSL-E500`. A program that gives the value (the object does own `z`) has no such value in the model either.
3. An open record that keeps its other keys (T-P6-160) is another case: say whether it has the field.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claim that changes the type of a field the record has (T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T15:04Z · wf178-impl-T-P6-223 · in-progress → review
- Did:
  - `packages/translate/src/expr.ts`: one rule over what the stored record declares, `heldRecord`: the record the Lean value is where a predicate claims it is more. A place holds the record of its declared type; a conditional, `&&`, `||`, `??` and a cast hold what their branches hold. Every use asks it. A field it does not declare is refused (`storedReceiver`, and `requireField` for the base of a spread, a merge of spreads and a `_tag` test). A value that lands where such a field is declared is refused (`checkHeldRecord`, in `emitExpr`). A name holds the stored record (`namedType`), and a value assigned to that name lands at it (`assignedType`).
  - `packages/translate/src/stmt.ts`: the `let` and the assignment to a local ask those two.
  - `packages/translate/test/mutation-expr-s03.test.ts`: one row pinned `s.foo` of a string as a projection, which Lean rejects: it is the refusal now. The record `R` of that file declares the `length` its rows read.
  - New: `field-added-by-predicate.test.ts` and its fixtures (one module of functions compared with Node, one of refused functions), a provenance row, a `SPAWNING_TESTS` entry.
- **Silent wrong value on `main`, fixed here.** The task says "loud, never a wrong value". That is false when the added field is a tag: the Lean record of a variant leaves its tag out, so `b is A` with `A = { _tag: "A"; v }` and `b: { v }` has one Lean type before and after the claim, and `b._tag` was the constant "A" where Node gives `undefined`; so was a call `tagOf(b)`. Also `s._tag === "A"` was `true` for any `s: { _tag: string; v }` claimed to be an `A`. The first two are refused, and the last reads the tag the record holds. Rows `tag`, `tagPassed`, `tagWidened` (refused) and `tagTest` (`_tag: "Q"`).
- Instruction 3: an open record (T-P6-160) has the fields of all its members, each optional, and no other key. A field of a member is in the record (`TSL-E305` or the declared field, as before); a field a predicate adds is not, although the front-end types the receiver as the open record itself. Rows `ofOpen`, `ofOpenBranch`.
- Newly emitted: `b.v` after a claim that `b` is a tagged union (`besideTag`, `unionName`), refused before.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, 3 passed; with `main`'s `expr.ts` and `stmt.ts`, 3 failed. Both modules elaborate in real Lean, and a control guard with the claimed tag is rejected.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, no file changed.
  - `pnpm check` exits 0: NOT run, deferred to the sentinel (§9.2). Unticked.
- Mutations (§7), on the final tree: 48 applied, 48 killed, each by `field-added-by-predicate`, `array-claimed-nils`, `mutation-expr-s03` or `untagged-record-union`. They remove or invert every guard, branch and fallback of the diff. Three survived the first round and got a row each: the claimed-names filter of `checkHeldRecord` (`variantWidened`), its call in `namedType` (`retypedElement`), the stored type of an optional tag (`optionalTagTest` with no tag).
- Affected tests on the final tree: 41 files → exit 0, 830 passed (task, claims, `mutation-expr-s*`, constants, `model-run*`, `tests/vitest-projects`, every `*guard*` file). One rebase earlier (before T-P6-220): 125 files, 1479 passed, 1 failed (`vitest-projects` (d), fixed by the `SPAWNING_TESTS` entry).
- Cheap gates and steps: `pnpm typecheck:packages`, `check-front-hygiene`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0; the ten static steps of §9.2 → exit 3 (their pass). Before the rebase: `gen-tsir-goldens --check`, steps `71-census-freshness`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → exit 0. `check-plan.mjs --touches-diff T-P6-223` → exit 0.
- Hub `packages/translate/src/expr.ts`: clean with T-P6-210 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only, §8).
- Tree: a7ac474ac3e8d32c9f70624c4fb5913f35a713f4 (base 0f58da142); after it only this entry.
- Baseline-only: n/a (no full check, §9.2). Flakes: none.
- Regenerated artifacts: unchanged.
- Deviations:
  1. `touches` amended twice on `main` before the edits: `stmt.ts` (a name given to the value hides the stored record otherwise) and `mutation-expr-s03.test.ts`.
  2. **Three shapes that Lean accepted are refused now**: `[b]`, `() => b` and `xs.map((x) => (isExtra(x) ? x : null))` where nothing reads the added field. The value lands at an element or a result typed with the field. Filed as **T-P6-225**.
- Open: T-P6-225. An array claimed to hold such records (`xs.every(isExtra)`, `filter`, `find`) keeps its refusal of T-P6-197.
- Next: a new consumer of a record value asks `heldRecord`, or goes through `emitExpr` with a landing type.

### 2026-12-25T15:09Z · wf178-rev-T-P6-223 · review → in-progress (changes requested)
- Reviewed f794cfbf6 (base 0f58da142 = `main`). Re-run: `npx vitest run packages/translate/test/field-added-by-predicate.test.ts` → exit 0, 3 passed; `gen-corpus-lean.mjs --check` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan.mjs --touches-diff T-P6-223` → exit 0; no tracker in the diff. Reviewer mutants: 7 applied, 7 killed. Not run: package suite and pre-merge gate (no approval).
- Probes: about 130 functions, each run in Node and `#guard`ed in real Lean, on the branch and with the `expr.ts` and `stmt.ts` of `main`. No form is worse than on `main`, and the deviations are as described. Two parts of the same defect remain (all also on `main`). Types: `B = { v: number | undefined }`, `S = { _tag: string; v }`, `A = { _tag: "A"; v }`, `A1 = { _tag: "A"; v: number }`, `U1` a union of `A1` and a `"B"` variant, `isX` a predicate to `X`.
- [ ] **F1 (silent wrong value): the tag a predicate claims is still the claimed literal wherever the value is rebuilt as the variant's record.** The Lean record of a variant leaves its tag out, and neither rebuild asks for it. With `_tag: "Q"` Node gives "Q" (`false` for a test) and Lean gives "A" (`true`); with a stored `B`, which has no tag, Node gives `undefined`:
  - spread (`spreadUpdate` checks `recordOf(...).fields`, which has no tag): `if (isA(s)) { const c = { ...s }; return c._tag }`, the same with `c._tag === "A"`, and with `b: B`. Emitted `{ s with }` and `"A"`.
  - narrowing of contents (`contentsNarrowing`, record arm, which drops the tag): `xs.filter(isA).map((x) => x._tag)`, `.map((x) => x._tag === "A")`, `xs.find(isA)?._tag`, `if (xs.every(isA)) for (const x of xs) r += x._tag`, `xs[0]?._tag` of `xs is readonly A[]`, the same over `readonly B[]`; a tuple `p is readonly [A, number]`; a field `h is { s: A }` that is named (`const c = h; c.s._tag`), passed, or tested (`h.s._tag === "A"` is the literal `true`).
  - a claim that also changes a shared field (`claimedRecord` returns `undefined` when `!keepsFields`, so no rule looks at the tag): `isA1(s)` with `s._tag === "A"`, `tagOf(s)`, `const c = s; c._tag`, `(f ? s : t)._tag`, `s?._tag`; `isBA1(b)` with `b._tag === "A"`, `tagOf(b)`, `const c = b; c._tag`. The plain `s._tag` is right.
  - The handoff's sentence that an array claimed to hold such records "keeps its refusal of T-P6-197" is false for a tag: it is emitted. Expected: one rule for every rebuild of a record as a variant. Where the stored record declares the tag, it is checked against the variant's (a false claim is a model failure, as for any field T-P6-197 narrows) or read; where it does not, refused as here.
- [ ] **F2 (module rejected by Lean, the title's defect): a place stored as a union of kinds.** `x: boolean | B` (also `string | B`) after `typeof x !== "boolean" && isExtra(x)`: `x.z`, but also `x.v`, `const c = x; c.v`, passing or returning `x` as a `B`, are emitted on `Sum_BooleanOrB` ("Invalid field"); the same after `q(x: boolean | B): x is Extra`. `typeof x !== "boolean" ? x.v : 9` alone is right. For `x: boolean | S` the read `x._tag` after `isA(x)` is the constant "A" (F1 again). `heldRecord` and `storedReceiver` ask only for a stored type that is itself a record: the record member of the union is what the place holds after the claim.
- [ ] **F3 (same place, a union claimed with a changed field).** `isU1(s) ? s._tag : ""`, `s._tag === "A"` and `const c = s; c._tag` are emitted as `Union_U1.tsTag s` on a `Record_S`: Lean rejects the module. `isU(s)` with no changed field is right (`tagOfUnion`).
- [ ] Add a row for each, killed by a mutant of its rule, and correct the two sentences of the handoff (arrays keep a refusal; "silent wrong value fixed").
- Reproduce: probe sources and harness in the reviewer's scratch, `wf178-rev-T-P6-223/probe/`; the functions above are complete.
- Baseline-only: n/a. train: no.
