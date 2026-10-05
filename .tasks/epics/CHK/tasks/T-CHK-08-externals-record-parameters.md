---
id: T-CHK-08
title: "Externals record their checker-resolved parameter types, or the empty params are made normative"
phase: CHK
lane: front
status: done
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
  - "packages/front/test/fixtures/externals-params/**"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/guard.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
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
- [x] Option A: `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` → pass, and for every golden external `params.length` equals the resolved signature's parameter count; or option B: spec 005 §2 and the schema comment agree with the code, and `rg -n "declarations\?\.\[0\]" packages/front/src/lower/module.ts` → no match.
- [x] Regenerated artifacts: `gen-tsir-goldens --check`, `gen-corpus-lean --check` → identical after regeneration; the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) is unchanged, or each change is justified.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- Parameter declarations are lazy handles; use the adapter, not `declarations[0]`.
- A generic external's parameter types mention type parameters; map them as the result type already is (opaque on failure).
- `renderExternal` joins `params` with ` → `; an external with a rest parameter needs a decision (list type).

## Out of scope
- Deriving external signatures at call sites (T-P2-09-F2, already done) and the catalogue (BLT).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T09:20Z · impl-CHK-08 · in-progress → review
- Did: Option A. `lower/module.ts#collectExternals` now fills `params` through new `externalParameters` from the adapter (`resolvedSignature` + `signatureShape(...).parameters` + `parameterType`), one entry per declared parameter of the RESOLVED signature (generic callee instantiated), `opaque{origin}` when the mapper does not take the type, a rest parameter recorded as `array{elem, readonly:false}` (checker's `getParameterType` at the rest index answers the ELEMENT type). The dead `declarations[0]` loop is gone. The receiver of a member call is not a signature parameter and stays in `extCall.receiver` (documented in the doc comment). Reader check: the only reader of `TsirExternal.params` is `translate/src/externals.ts#renderExternal` (corpus `External.lean` derives from call sites via `externalSignature`, unaffected). With params non-empty the old `renderTsirType` rendered `JsResult.Effect.Anonymous` (not a Lean name) for opaque/fn parameters, so `opaque f : <anon> → Bool` would NOT have elaborated; `renderExternal` now uses the corpus vocabulary (`generalisedType`: `{ε : Type} {α0 : Type} : P → TsLean.JsResult ε R`, unnameable types become universe variables) and `renderTsirType` (dead, only user) is deleted. Elaboration checked by hand: golden externals + a rest (`List JsString`) + a callback (`JsNum → JsResult ε α0`) case under `lake env lean` with TsLean on the path -> exit 0 (scratch file, not committed; no committed gate elaborates the template, guard.test pins the strings).
- Acceptance:
  - `pnpm vitest run packages/front/test/externals-params.test.ts packages/front/test/externals-register.test.ts` -> exit 0, 4 passed (golden test: every golden external has >= 1 recorded parameter; fixture asserts slice [option,option], isInteger [opaque(unknown)], concat [array], map [fn,opaque], package `expect.assertions` [num])
  - `pnpm vitest run packages/front packages/translate packages/tsir tests/test-tree-purity.test.ts` -> exit 0, 134 files, 6294 passed (includes lower-module, effects-trust regression guards)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> exit 0 (after regeneration, 48 byte-identical); `gen-corpus-lean.mjs --check` -> exit 0 (129 byte-identical)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` -> exit 0, verdict pass, 586/586 PROVEN
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (tracker stale warnings: branch by design); `rg -n "declarations\?\.\[0\]" packages/front/src/lower/module.ts` -> no match
  - `pnpm check` NOT run: diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, tsir/src/schema.ts (PROTOCOL §7 cheap gate + affected vitest).
- Tree: base 9426c6b6 (claim commit on main).
- Baseline-only: not applicable (full gate not run).
- Probes: 5 mutations, 5 killed, 0 survivors: no rest wrap; always-opaque; drop last parameter; `params = []` (all killed by externals-params.test.ts); renderExternal drops params (killed by guard.test.ts).
- Regenerated artifacts: TSIR goldens: changed, exactly 1 of 48 (`apps__number-guard-erasure.tsir.json`: its 4 externals `Number.isInteger/isFinite/isNaN` go from `params: []` to `[opaque{lib origin}]` because the lib parameter is `unknown`, which the mapper refuses -> opaque); all other goldens have no externals. Lean corpus: unchanged (corpus signatures derive from call sites). Digest: unchanged byte-for-byte (claims part identical).
- Flakes: none (test-tree-purity passed in the group run; load 5.7).
- Evidence: this entry; touched files: packages/front/src/lower/module.ts, packages/translate/src/externals.ts, packages/translate/test/guard.test.ts, packages/front/test/externals-params.test.ts, packages/front/test/fixtures/externals-params/**, the one golden.
- Deviations: (1) `touches` extended (translate/src/externals.ts, guard.test.ts, fixture dir, regenerated artifacts) because renderExternal could not stay as it was (see Did); no overlapping open task. (2) `guard.test.ts` expectation for the template string changed (new vocabulary), a deliberate pin update, not a regression guard of the task's list. (3) Package-call coverage uses `expect.assertions(n: number)` from vitest (an Effect-package call is refused E401 by the adapter, others returned types too deep for the mapper); its id contains a content-hashed chunk name so the test finds it by `origin.k === package && export === assertions`.
- Open: `Number.isInteger(n)` records `opaque` for `unknown` (the type cannot be mapped in v0); none new. The `FunsExternal` template remains unconsumed by any gate (pre-existing).
- Next: nothing blocks. Reviewer: run R4 after rebase (goldens -> corpus -> digest).

### 2026-10-05T09:45Z · reviewer-CHK-08 · review → done
- Did: independent review of the Option A diff against Deliverables / Out of scope / Pitfalls; rebased onto main ebbc0726 (main moved by plan/tasks files only; code and artifacts unaffected), ff-merged. Verified: `externalParameters` reads `resolvedSignature` (the checker's chosen overload, generic callee instantiated) + `signatureShape.parameters` (which excludes the `this` parameter and the member receiver) + `parameterType`; optional parameter -> `option`, an unmappable type (union, `unknown`, `any`) -> `opaque{origin}`, rest -> `array`. The only reader of `TsirExternal.params` is `translate/src/externals.ts#renderExternal` (ownership/params.ts, smt, drt, flows read ext ids only). Old-vs-new on the whole corpus: goldens 1/48 changed (as claimed), corpus + digest byte-identical, DRT pr/nightly byte-identical, qadi census byte-identical to a clean main worktree.
- Acceptance (all real exit codes, no pipes): `pnpm vitest run packages/front packages/translate packages/tsir tests/test-tree-purity.test.ts` exit 0 (134 files, 6294 passed); `pnpm vitest run packages/cli` exit 0 (19 files, 469 passed); `gen-tsir-goldens --check` exit 0 (48), `gen-corpus-lean --check` exit 0 (129), before and after rebase; `ts-lean verify --gate --digest` exit 0, verdict pass, 586/586 PROVEN, digest cmp-identical to the committed one; `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `check-plan` exit 0; `rg "declarations\?\.\[0\]" module.ts` no match (rg exit 1); `ts-lean drt --profile pr` exit 0 (pr.json + divergences.json: pr.json identical; divergences.json's only diff is the committed file being the nightly one) then `--profile nightly` exit 0, nightly.json and divergences.json cmp-identical; `pnpm check` (rebased tree d800b180, load 4.6 at end) exit 0, 7:15, exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential).
- Tree: rebased branch HEAD d800b180 on ebbc0726; see merge commit.
- Baseline-only: yes (only the 3 known evaluate-decision.differential failures).
- Probes: 14 mutations of the implementation run (the implementer's 5 plus: rest at index 0, optional dropped, receiver counted as a parameter, parameterType always index 0, opaque fallback becomes `num`, `(Array ..)` for `List`, params reversed, refusal not checked, epsilon binder dropped); 13 killed, 1 survivor: **rest at the wrong index** (`rest && index === 0` instead of last) survives because the only rest external in the fixture (`String.concat`) has a single parameter. (A first run of "opaque becomes num" also survived, but it hit the RESULT fallback; re-aimed at the parameter fallback it is killed.) Throwaway probes: 22 TsirType kinds x 4 positions rendered through `renderExternal` and elaborated under real `lake env lean` (exit 0), plus 7 real externals from source (concat, slice, replace overload -> [opaque,str], Map.get, join, fromCharCode, padStart) elaborated (exit 0). The renderer reuses the `generalisedType` of the gated corpus `External.lean`, so every type vocabulary item is already elaborated by `ts-lean verify`; only the arrow/binder assembly is new, and it was elaborated. Census: `node scripts/tsl-census.mjs` on branch and on a clean main worktree produce byte-identical qadi.json (both differ from the committed file, pre-existing drift); the census run rewrote 42 files under `../qadi/node_modules/.cache/tsl-census*` (listing of files unchanged) twice (T-TRK-16).
- Regenerated artifacts: goldens changed 1/48 (justified by the implementer entry and re-derived); corpus unchanged; digest unchanged (claims part identical).
- Flakes: none (test-tree-purity passed in the group run and in `pnpm check`).
- Evidence: this entry; merge commit.
- Deviations: (1) `touches` extension and guard.test.ts pin change: accepted (renderExternal could not stay). (2) `expect.assertions` package call found by origin: accepted.
- Open (gaps for the filer): (a) rest-after-fixed-parameters case is unpinned (mutation survivor): needs a fixture with a fixed+rest external; (b) `renderExternalTemplate`/`renderExternal` have no production caller (only guard.test.ts) so the FunsExternal template is dead and elaborated by no committed gate: delete it or add a committed `lake env lean` elaboration test; (c) the comment block at `translate/src/externals.ts:42-47` still says "the goldens' `externals[].params` are empty", now false; (d) distinct unmappable types of one external share one universe variable in the template (`opaque` with one origin: callback result, `thisArg: any` and result element are all alpha0) and `params[i]` loses which unmapped type it was; harmless for opaque but conflates; (e) a tuple-typed rest parameter (`...args: [A, B]`) is recorded as one `array` of `getParameterType(sig, index)`; not verified (no fixture reaches it), may record the wrong arity; (f) the census/`fixtures` sweep shows most `Math.*`, `Object.assign`, `Array.prototype.*` calls are catalogued so externals with `this`, destructured or default parameters cannot be exercised from a source fixture (needs a package `.d.ts` fixture).
- Next: nothing blocks.
