---
id: T-P3-17
title: "External contracts: a `modifies`/`captures` clause on the TSIR external record, read by R-External and the backward function"
phase: P3
lane: front
status: done
owner: wf39-impl-T-P3-17
claimed_at: 2026-12-03T15:09:02Z
size: M
priority: normal
depends_on: [T-P3-10]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/**"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
ccr: CCR-EL-285
evidence: []
---

# T-P3-17 — External contracts feed R-External and the backward function

## Goal

An external whose contract declares which argument places it may write (`modifies`) and retain (`captures`) is judged by that contract: a call that hands it a value at a place its contract does not name is accepted by R-External, and a declared `modifies` place is carried like a backward callee's written parameter (written back at the call site) instead of being refused.

## Why

Spec 007 §9 R-External states the precondition on the external's contract record, but the TSIR external record (`TsirExternal`, `packages/tsir/src/schema.ts`) has no contract field and the library registry entry none either, so T-P3-10 enforces R-External with every external uncontracted (`TSL-E309` on any non-fresh writable operand). T-P3-10's Deliverable 1, second half ("contracted `modifies` clauses feed the backward function"), needs that field; editing `schema.ts` is PROTOCOL §7 exception (a), so it was filed here (T-P3-10 handoff, 2026-12-02) rather than done there.

## Read first
- `spec/components/007-ownership-tier1.md` §9 R-External (the T-P3-10 enforcement paragraph) and §13 (backward functions, CCR-EL-216)
- `spec/components/005-tsir-v0.md` §2 (the external record)
- `packages/front/src/ownership/external.ts` (`externalHandOffViolations`, case 1)
- `packages/front/src/registry/index.ts` (`LibraryModelEntry`)

## Deliverables
- a `contract` field on `TsirExternal` (`modifies`, `captures`: argument positions), with a schema version bump and its migration, and on the registry entry that produces it;
- R-External case 1 reads it: an operand at a position the contract neither `modifies` nor `captures` is not refused; a `captures` position stays refused unless the operand is uniquely owned;
- a `modifies` position is carried as a written place of the call (the backward write-back), or refused with a registered code where the translator cannot carry it;
- tests for each, and spec 005/007 text.

## Acceptance criteria
- [x] a contracted external with `modifies: []` handed a parameter record is extracted; the same external uncontracted is `TSL-E309` — `npx vitest run packages/front/test/external-and-callback-mutation.test.ts`
- [x] a `modifies` position either agrees with Node in real Lean (written back) or is refused with a registered code
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `readonly` in a declaration file is not a contract (spec 007 §2): only an explicit contract clause is.
- A schema change is §7 exception (a): the implementer runs the full check once.

## Out of scope
- Non-ES receivers (T-P3-10 decided: refused as unmodelled).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf34-impl-T-P3-10 · filed (PROTOCOL §6 step 5)
- Filed from T-P3-10: Deliverable 1's second half needs a TSIR schema field (§7 exception (a)); the orchestrator directed filing it instead of editing `schema.ts` in T-P3-10.

### 2026-12-10T21:20Z · wf39-impl-T-P3-17 (continued by wf43-impl-T-P3-17-fix) · in-progress → review
- Did (commits 1520d5e2 … ed140b26, rebased onto main 000069ec; main had moved by plan commits only):
  - `packages/tsir/src/schema.ts`, `version.ts`: `ExternalPlace` (`"receiver"` | argument index), `ExternalContract { modifies, captures }`, optional `TsirExternal.contract`; `tsir/0.9` (`SCHEMA_VERSION`), `tsir/0.8` still accepted and read losslessly; the decoders refuse a contract in a document older than `tsir/0.9` and a contract out of its one spelling (`externalContractProblem`: each list distinct, in place order, receiver first), as a program and as a module.
  - `packages/front/src/registry/index.ts`: `LibraryModelEntry.contract`; the registry refuses it on a non-`opaque` entry, on an ES built-in (the catalogue's `writes` fact is exact) and out of its spelling.
  - `packages/front/src/lower/module.ts`, `extract.ts`: the lowering copies the origin's registry contract onto every external record (and through `widenExternals`); a `registry` option on both `extractProgram`s (default `libraryRegistry`), used by the tests.
  - `packages/front/src/ownership/external.ts`: R-External case 1 judges a contracted `extCall` place by place: a place in neither list is accepted; `captures` refused unless uniquely owned; `modifies` refused too (`TSL-E309`, naming the declared place), because the translator has no body to carry an external's post-state back to the call site. Uncontracted externals and every `libCall` keep the T-P3-10 rule.
  - Tests: `external-and-callback-mutation.test.ts` (+ fixture `input.ts`, `pkg-src/index.d.ts`): ten `contract*` declarations extracted with the default and with a contracted registry, the record copy, a strict `tsir/0.9` round trip, registry refusals; `version.test.ts`, `schema.test.ts`, `form-migration.test.ts`, `sample.tsir.json` / `generate-sample.mjs` (the sample carries a contracted external).
  - Spec: 005 §2/§8.1 (`tsir/0.9` external contract), 007 §9 R-External / §13 (judged by contract; `modifies` refused, not written back), `spec/README.md` CCR-EL-285.
  - Regenerated: `fixtures/golden/tsir/manifest.json` (schemaVersion + hash only), `corpus.report.digest.json`.
- Acceptance:
  - [x] 1: `npx vitest run packages/front/test/external-and-callback-mutation.test.ts` → exit 0, 196 passed (`contractPeekParam`: contracted → extracted, codes []; uncontracted → refused `TSL-E309`; test "acceptance: a contracted external with `modifies: []` …").
  - [x] 2: a `modifies` place is refused with the registered code `TSL-E309` (spec 008 row from T-P3-10); tests `contractFillParam`, `contractCopyIntoWrittenPlace`, `contractResetReceiver` (contracted registry, findings and through extraction). Written-back carrying is not implemented (the second option of the criterion).
  - [ ] 3: `pnpm check` exits 0 — deferred to §9 step 5 (reviewer's line). Because the diff touches `packages/tsir/src/schema.ts` (§7 exception (a)), the implementer ran it once: `pnpm check` (worktree, tree 93ff218c) → exit 0, "run-check: all steps passed"; vitest 3 failed | 14885 passed, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILUREs.
- Pre-review gate: `npx vitest run packages/tsir` → exit 0, 31 files, 1939 passed; `npx vitest run packages/front` → exit 0, 120 files, 7680 passed; packages/cli (digest only) covered by the full check above. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): 71-tsir-determinism exit 0, 72-tsir-goldens exit 0, 73-assumptions exit 0, 71-census-freshness exit 0, 74-corpus-lean exit 0.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (644 tasks valid, 5 warnings: stale trackers on a branch, by design); `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0 (280 registered, 280 cited); `node packages/tsir/test/generate-sample.mjs` reproduces `sample.tsir.json` byte-identically (git status clean); `git diff --stat main...HEAD`: 20 files, all inside `touches`.
- Tree: 93ff218c266bc68436f0e33cc3f6effd49f16f07 (HEAD ed140b26 before this entry); base 000069ec.
- Baseline-only: yes (the 3 known `evaluate-decision.differential` tests only).
- Probes (implementer mutations, each applied alone, targeted test file run, file restored; script outside the repo): M1 drop the read-place skip → `contractPeekParam (contracted registry, findings)`; M2 `modifies` ignored → `contractFillParam (contracted …)`; M3 `captures` ignored → `contractKeepParam (contracted …)`; M4 contract never looked up → `contractPeekParam (contracted …)`; M5 contracts map never filled → same; M6 lowering copies no contract → "the lowering copies the registry entry's contract …"; M7 `widenExternals` drops the contract → same; M8 registry status check removed → "a contract on a modelled entry is refused"; M9 builtin check removed → "a contract on an ES built-in is refused"; M10 registry spelling check removed → "a contract out of its one spelling is refused, naming the list"; M11 registry never validates → M8's tests; M12 `>=`→`>` (repeats allowed) → `{"modifies":[0,0]}` refused; M13 receiver ranks last → sample round trip; M14 version gate removed → "a tsir/0.8 document that carries a contract is refused"; M15 decoder spelling check removed → `{"modifies":[1,0]}` refused; M16 module decoder skips validation → M14's test (module half); M17 program decoder skips validation → same (program half); M18 `extract.ts` ignores `registry` → record-copy test; M19 lowering ignores `registry` → same; M20 `tsir/0.8` dropped from the accepted list → `version.test.ts` (66 failed). 20 run, 20 killed, 0 survivors.
- Regenerated artifacts: `fixtures/golden/tsir/manifest.json` changed (schemaVersion `tsir/0.9` and its sha256 only; no golden body changes, check-step 72 green); Lean corpus unchanged (74 green); digest changed outside the claims part only: `jq -S '{verdict, steps, summary, register, theorems}'` identical on main and branch.
- Flakes: none (load average 23–38 during the full check).
- Evidence: worktree logs `.tmp/full-check.log`, `.tmp/mutations.log` (gitignored scratch).
- Deviations: 1. A `modifies` place is refused (`TSL-E309`), not written back: the criterion's second option, chosen because an external is an opaque Lean constant with no post-state to return; spec 007 §13 records it. Accepted within the task's wording. 2. No registry area module carries a contract yet: the field is exercised by test registries only (a real library contract is data a later task adds).
- Open: none.
- Next: reviewer: §7 exception (a) applies (schema.ts), so §9 step 5 is solo or train per the orchestration prompt; R4 order TSIR goldens → Lean corpus → digest after rebasing.

### 2026-12-10T22:55Z · wf43-rev-T-P3-17 · review → done
- Verdict: **approved (solo, §7 exception (a): the diff touches `packages/tsir/src/schema.ts`)**. train: solo (§9 step 5 solo exception; not boarded).
- Step 1 (diff): 20 files, all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Deliverables met: `TsirExternal.contract` + `tsir/0.9` (0.8 still accepted), `LibraryModelEntry.contract` (opaque, non-ES-built-in, one spelling), lowering copy (incl. `widenExternals`), R-External case 1 place by place, spec 005/007 + CCR-EL-285. Places are sound for rest signatures: a rest call carries one packed `array` argument (spec 005 `tsir/0.6`), so an index names one argument. Pitfall (`readonly` is no contract): respected, the contract is only copied from the registry entry. Deviation 1 (`modifies` refused `TSL-E309`, not written back) is the criterion's second option, `TSL-E309` is registered (spec 008, `diagnostics.ts`); accepted. Deviation 2 (no area module carries a contract; test registries only): accepted, the Goal is the mechanism. Deviation 3: per §7 (a).
- Step 2 (acceptance, re-run): 1. `npx vitest run packages/front/test/external-and-callback-mutation.test.ts` → exit 0, 196 passed (incl. "acceptance: a contracted external with `modifies: []` …"). 2. `contractFillParam` / `contractCopyIntoWrittenPlace` / `contractResetReceiver` refused `TSL-E309` in the same run. `npx vitest run packages/tsir` → exit 0, 31 files, 1939 passed.
- Step 3 (reviewer mutations, independent; each alone, targeted file(s), restored): R1 `captures` checked before `modifies` → SURVIVED (message-only: a place in both lists is still refused `TSL-E309`, only the wording changes; spec 007 says "judged as `modifies`" and no test pins it; nit, not a bounce); R2 argument index +1 → killed (`contractFillParam`/`contractKeepParam`/`contractCopyIntoReadPlace`, contracted findings); R3 receiver place mapped to 0 → killed (`contractResetReceiver`, strict tsir/0.9 round trip); R4 version gate at 0.8 → killed ("a tsir/0.8 document that carries a contract is refused"); R5 spelling check on `modifies` only → killed (`captures` spelling cases); R6 `ExternalPlace` any number → killed (malformed `-1`, `0.5`); R7 `widenExternals` drops the contract → killed (record-copy test + 14); R8 `SCHEMA_VERSION` back to 0.8 → killed (22 in version + front tests); R9 every contracted place accepted → killed (9); R10 a `libCall` treated as contracted with an empty contract → SURVIVED, also over the whole `npx vitest run packages/front` (120 files, 7680 passed): no front test refuses a non-built-in `libCall`. The gap is pre-existing (T-P3-10's libCall path is unchanged by this diff, and the only changed front test adds extCall cases); recorded for a follow-up, not a bounce of this task. R11 registry ES-built-in check removed → killed; R12 receiver label → killed; tests: T1 `fill` contract emptied → killed; T2 `copyInto` modifies `[0]` → killed; T3 `reset` modifies `[]` → killed. 15 run, 13 killed, 2 survivors (R1 message-only, R10 pre-existing gap).
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` 0 (645 tasks valid, warnings: stale trackers on a branch, spec/README.md register overlap); `check-registries` 0, `check-links` 0, `check-ccr` 0 (280/280); `node packages/tsir/test/generate-sample.mjs` byte-identical; `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- Step 5: rebased onto main 3543e53b, then 04bdf86c (T-FLOW-37: packages/translate, scripts/check-regeneration.mjs) and cc686189 (T-P6-33: packages/cli verify, census; same package as the digest, so the full gate re-run). R4 after each rebase, in order: `gen-tsir-goldens` (51), `gen-corpus-lean` (138), `pnpm ts-lean verify --gate --report … --digest …` → verdict pass; nothing regenerated (no commit needed); digest claims part (`verdict, steps, summary, register, theorems`) identical to main's (`jq -S` diff empty); branch differs from main only by the manifest's `schemaVersion`+sha256 and the digest's non-claims part. (The tracked `.reports/tsl/verify/report.json` rewrite, `tsir/0.8`→`0.9` in its version fields only, is outside `touches` and ungated; restored, not committed.)
- Full gate: `pnpm check` (worktree, HEAD 643cc9c1, tree b638b6ab, on main cc686189) → exit 0, "run-check: all steps passed"; vitest 3 failed | 14906 passed, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILUREs. An earlier full run on main 3543e53b (tree 84edb057) was also exit 0, baseline-only. After 04bdf86c: typecheck 0, `npx vitest run packages/translate` 149 files/2815 passed, check-steps 72-tsir-goldens, 74-corpus-lean, 77-regeneration exit 0, `packages/cli/test/verify.test.ts` 33 passed.
- Main moved after the gate to 1a0e995f (T-P2-85: one packages/translate test file + plan files only): rebased; `pnpm typecheck:packages` 0; `npx vitest run packages/translate/test/mutation-expr-s03.test.ts` 40 passed.
- Baseline-only: yes. Load average 4–38 during the runs; no flakes.
- Follow-up (not filed here): a test that refuses a non-built-in `libCall` handed a non-unique writable operand (kills R10), and a test for a place listed in both `modifies` and `captures` (kills R1).
