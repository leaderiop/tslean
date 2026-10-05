---
id: T-CHK-08
title: "Externals record their checker-resolved parameter types, or the empty params are made normative"
phase: CHK
lane: front
status: claimed
owner: impl-CHK-08
claimed_at: 2026-10-05T07:02Z
size: S
priority: normal
depends_on: [T-CHK-04, T-BLT-03]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-register.test.ts"
  - "packages/front/test/externals-params.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C09.6]
fulfils: []
relates: [T-BUG-06, T-CHK-01]
---

# T-CHK-08 — Externals record their checker-resolved parameter types, or the empty params are made normative

## Goal
`TsirModule.externals[].params` either lists the checker-resolved parameter types of the external's signature (spec 005 §2: "each with its origin and checker-resolved signature"), or the spec says `params` is deliberately empty and the field is documented as such. The choice is made in this task, with evidence, and recorded in the handoff. Never leave spec and code disagreeing.

## Why
- **C09.6.** `collectExternals` (`lower/module.ts`) builds `params` by reading `getText` off `parameter.declarations[0]`. That value is a `NodeHandle` and never has `getText`, so the loop records nothing: `params` was always `[]`, before T-BUG-06 and after it. T-CHK-01 migrated the function and kept `params: []` explicitly, because outputs had to stay byte-identical.
- `packages/translate/src/externals.ts:63` records the consequence: the goldens' `externals[].params` are empty, so the translator derives each external's Lean signature from the call site instead (`externalSignature`). `renderExternal` (the FunsExternal template) renders `params` and therefore prints a result-only signature.
- Spec 005 §2 (rev 1.12, CCR-EL-185): an external "has a stable origin and signature".

## Findings addressed
- **C09.6:** closed in full, by recording the parameters or by amending the spec.

## Decision
- **D-09 Rules 2 and 3 (CHK):** the parameter types come from `adapter.callSignatures`/`resolvedSignature` + `signatureShape(...).parameters` + `parameterType`, never from a hand-read handle member. After T-CHK-04 the lowering is on the adapter; this task adds no query to `tsapi.ts` (a missing one is a PROTOCOL §6.3 amendment).
- **D-11:** the goldens, the Lean corpus and the digest are regenerated artifacts. If `params` is recorded they change; the digest's claims part must not change, and the handoff justifies every delta.

## Read first
- `packages/front/src/lower/module.ts#collectExternals` (after T-BLT-03 and T-CHK-04, which move and migrate it; re-locate by name).
- `packages/translate/src/externals.ts` (`renderExternal`, `externalSignature`, the comment at the corpus-externals block) and every reader of `.params` on a `TsirExternal` (`rg -n "externals" packages/translate packages/cli packages/smt packages/drt`).
- Spec 005 §2; `.tasks/epics/BUG/tasks/T-BUG-06-externals-register-complete.md` (the register's invariant).

## Deliverables
- **Option A (record):** `collectExternals` fills `params` from the resolved signature (an unresolvable parameter type stays `opaque`, as the comment says); a test `externals-params.test.ts` asserts the recorded parameters for `s.slice(1)`, `Number.isInteger(n)` and a package call; the readers in `translate` are checked to stay correct with a non-empty `params` (`renderExternal` prints a full signature that the FunsExternal template, `opaque f : A → B`, must still elaborate); goldens, corpus and digest regenerated.
- **Option B (document):** spec 005 §2 says an external's `params` is empty and the signature is derived at the call site; the field's doc comment in `tsir/src/schema.ts` says so; `collectExternals` drops the dead loop. One CCR.
- Pick one. Choose A unless a reader of `params` makes the change unsound or the Lean template stops elaborating; then B, naming the reader.

## Instructions
1. List every consumer of `TsirExternal.params`; run the corpus with `params` populated in a scratch tree to see what changes.
2. Implement the chosen option; keep `externals-register.test.ts` (the id-set invariant) unchanged and green.
3. Regenerate in order: TSIR goldens, Lean corpus, digest. Justify each delta in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/externals-params.test.ts` (option A) pinning the recorded parameters at `extractProgram`.
- **Kept unchanged (regression guards):** `externals-register.test.ts`, `lower-module.test.ts:80-100`, `effects-trust.test.ts:46-55`.

## Acceptance criteria
- [ ] Option A: `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` → pass, and for every golden external `params.length` equals the resolved signature's parameter count; or option B: spec 005 §2 and the schema comment agree with the code, and `rg -n "declarations\?\.\[0\]" packages/front/src/lower/module.ts` → no match.
- [ ] Regenerated artifacts: `gen-tsir-goldens --check`, `gen-corpus-lean --check` → identical after regeneration; the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) is unchanged, or each change is justified.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- Parameter declarations are lazy handles; use the adapter, not `declarations[0]`.
- A generic external's parameter types mention type parameters; map them as the result type already is (opaque on failure).
- `renderExternal` joins `params` with ` → `; an external with a rest parameter needs a decision (list type).

## Out of scope
- Deriving external signatures at call sites (T-P2-09-F2, already done) and the catalogue (BLT).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
