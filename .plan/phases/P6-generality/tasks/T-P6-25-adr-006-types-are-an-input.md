---
id: T-P6-25
title: "Amend ADR-EL-006 to \"Types are an input\" (clauses a to e) and rewrite the matching spec text (008 project loader, subset 002 Type input, 014 reference) under one CCR"
phase: P6
lane: process
status: done
owner: wf18-impl-T-P6-25
claimed_at: "2026-12-01T05:28:36Z"
size: M
priority: critical-path
depends_on: []
human_gate: H-14
touches:
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/decisions/index.yaml"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
  - "spec/scripts/check-subset-rules.mjs"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-262
---

# T-P6-25 — Amend ADR-EL-006 to "Types are an input"

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** critical-path · Human gate: **H-14** (Resolved 2026-12-01, [DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** —
> **Filed by:** wf17-plan-H14 (H-14 plan change 2). The owner approved the amendment text below on 2026-12-01; this task lands it through the spec change-control process (a CCR reserved at claim, PROTOCOL §8), which a plan commit cannot do.
> **Unblocks:** [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md), [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

ADR-EL-006 carries the owner-approved amendment "Types are an input" (clauses (a) to (e)), and the spec text that today disagrees with it (ADR-EL-006:15 says the loader checks `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`; spec 008:87-90 says their absence is a `compilerOption` assumption) is rewritten to the single clause-(e) rule. Subset 002 states the rule as a normative "Type input" section, and spec 014 references clause (e).

## Why

H-14 (owner, 2026-12-01). The decision (P6 judge panel, approved by the owner) is summarised in DECISIONS-NEEDED H-14 and D-13; the amendment text below is the approved text of its §1. ADR-EL-006 is Accepted (P0 exit, CCR-EL-130), so it changes only by an amendment with a CCR; the status stays **Accepted** (the owner approved the amendment, no phase exit is needed to accept it).

## Read first

- [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md), [spec 008](../../../../spec/components/008-tsl-diagnostics.md) lines 85-92 (the project-loader paragraph) and rows `TSL-E002`, `TSL-E100`
- [subset 002](../../../../spec/subset/002-supported-subset-v1.md) §R-2, §R-4; [spec 014](../../../../spec/components/014-jsarray-semantics.md) §3 (`a[i]` out of range is `none`)
- [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) (the corpus rule built on this amendment)
- `packages/front/src/project.ts:175-204` (`compilerOptionAssumptions`, `strictOptionError`: today's behaviour, changed by T-P6-26 and T-P6-27, not here)

## Deliverables

- ADR-EL-006: the Decision paragraph (line 15) rewritten, and an `## Amendment (2026-12-01, H-14): Types are an input` section with clauses (a) to (e) as below; the `> **Change:**` line gains the new CCR; the title in `spec/decisions/index.yaml` updated if the ADR title changes (recommended title: "Types are an input: only checked, sound-configured types are evidence; error-category diagnostics refuse; plugin suggestions are advisory")
- spec 008: the project-loader paragraph (lines 87-90) rewritten to clause (e); the `TSL-E002` row states it is raised per strict-family flag (the message names the flag); the `TSL-E100` row states that `any` of every origin (written, JSDoc, `.d.ts`, implicit) and the checker's error type are refused and the message names the origin (T-P6-04 implements the origin); the flag-dependent located codes are **not** allocated here (T-P6-27 allocates them in its lane block)
- subset 002: a normative "Type input" section (after R-1, or as R-0) restating clauses (a) to (e) with their codes
- spec 014: one sentence in §3 that, when `noUncheckedIndexedAccess` is off, an index read whose use needs the element is refused at its site or lowered option-typed per clause (e) of ADR-EL-006
- the CCR row (spec/README.md Change History) and a citation in at least one other touched doc

## Instructions

1. Reserve the next free `CCR-EL-NNN` in the claim commit (PROTOCOL §8).
2. Replace ADR-EL-006's Decision paragraph (line 15) with:

   > The project loader requires every strict-family flag of the TypeScript compiler (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`) for every verified project, and refuses the project configuration when any one of them is off, even when `strict: true` is set. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are not required at project level; the constructs whose translation depends on them are handled per construct (clause (e) of the 2026-12-01 amendment). Syntactic, binding, and semantic diagnostics in the TypeScript `Error` category refuse affected input before lowering. Diagnostics from plugins and all non-error categories are reported as advisory information and do not change the verification verdict.

   and the `missing required strict flag` line of the code block with `strict-family flag off            -> refuse project configuration (TSL-E002, per flag)`.
3. Append the amendment section, verbatim in substance (wording may be tightened, meaning may not change):

   > ## Amendment (2026-12-01, H-14): Types are an input
   >
   > A checker type is evidence only where the pinned checker actually checked it, and only under a configuration that makes it sound.
   >
   > **(a) Per-flag strict gate.** The project gate checks each strict-family flag on its own. If any one is off, the gate refuses with `TSL-E002`, naming the flag, even when `strict: true` is set.
   >
   > **(b) JavaScript sources.** `allowJs` without `checkJs` refuses the project configuration.
   >
   > **(c) Accepted type sources.** TypeScript syntax, checker inference inside checked files, and JSDoc in checked JavaScript. A `.d.ts` or `@types` file types only external or ambient boundaries, through the assumption path; it never types an implementation body.
   >
   > **(d) `any`.** `any` is never verified, whatever its origin (written, JSDoc, `.d.ts`, implicit). The checker's error type is refused with it. `TSL-E100` records the origin.
   >
   > **(e) `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.** They are not refused at project level and are not an assumption. When a flag is off, the checker types it weakens are not evidence: the result type of an index read (`a[i]`, `o[k]` through an index signature) for the first, the presence/`undefined` distinction of optional properties for the second. Each construct whose translation would rest on such a type is lowered from the model's own semantics or refused at its site with a located code. For an index read the model is option-typed (EL-COMP-014: out of range is `none`); a read whose checker type omits `undefined` and whose use needs the element is refused, unless a later ADR-EL-001 construct discharges an in-range obligation. For an optional property, a key-presence observation (`in`, `Object.hasOwn`, `Object.keys`, spread) on an optional field is refused when `exactOptionalPropertyTypes` is off. When a flag is on, the checker type is evidence. The `compilerOption` assumption is retired: no claim is ASSUMED because of these flags.
   >
   > No new trust point is created and no dynamic type is added. The rejected alternative above ("Allow non-strict projects and record one broad assumption") now holds construct by construct: the model represents those runtime cases or refuses them; a broad assumption never stands in for them.
4. Rewrite spec 008 lines 87-90 to: "`strict` and every strict-family flag are required; a flag that is off emits `TSL-E002` at the project config, naming the flag. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are handled per construct (ADR-EL-006 clause (e)): with a flag off, a construct whose translation rests on a type the flag weakens is lowered from the model or refused at its site; no `compilerOption` assumption is recorded." Keep the remaining sentences of the paragraph.
5. Write subset 002's "Type input" section with clauses (a) to (e) as checkable rules, each naming its code (`TSL-E002`, the `allowJs` refusal code T-P6-04 registers, `TSL-E100`, and "the located code T-P6-27 registers" for (e)).
6. Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.

## Acceptance criteria

- [x] ADR-EL-006 carries the rewritten Decision paragraph and the amendment section; its status stays Accepted — `grep -n 'Amendment (2026-12-01, H-14)' spec/decisions/006-type-valid-input-only.md` → one hit
- [x] ADR-EL-006 and spec 008 no longer disagree: neither says the two flags are checked at project level or recorded as a `compilerOption` assumption — `grep -n 'compilerOption' spec/decisions/006-type-valid-input-only.md spec/components/008-tsl-diagnostics.md` → only the sentence saying it is retired
- [x] subset 002 has the Type input section; spec 014 references clause (e)
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with the CCR reserved at claim (PROTOCOL §8)
- [x] `node scripts/check-plan.mjs` → exit 0
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- This task changes text, not code. The code follows in T-P6-26 (clause a), T-P6-04 (b, d), T-P6-27 (e); until they land the spec is ahead of the code, which is the normal order for an approved ADR amendment. Say so in the CCR narrative.
- Do not re-open the decision: the branches "refuse the two flags at project level" and "keep the `compilerOption` assumption" were rejected by the owner (H-14).
- `spec/components/005-tsir-v0.md` and `013-tsl-report.md` still list the `compilerOption` assumption kind; T-P6-27 decides whether the schema keeps the literal, and edits those two.

## Out of scope

- Implementing any clause (T-P6-26, T-P6-04, T-P6-27)
- PRD.md (H-14 leaves it unchanged; a Generality subsection is a separate human gate via T-P7-04/H-3)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T06:35Z · wf18-impl-T-P6-25 · claimed → in-progress → review
- Did: ADR-EL-006 Decision paragraph rewritten (per-flag strict gate; the two flags per construct), code block line `strict-family flag off -> refuse project configuration (TSL-E002, per flag)`, and the `## Amendment (2026-12-01, H-14): Types are an input` section with clauses (a)-(e) verbatim plus a short provenance note (status stays Accepted; spec ahead of code: (a) since CCR-EL-259/T-P6-26, (b)(d) T-P6-04, (e) T-P6-27). Title retitled to the recommended one in the ADR and `spec/decisions/index.yaml`; the `> **Change:**` line gains CCR-EL-262 and keeps the former title. Spec 008 rev 1.55: loader paragraph rewritten to clause (e) (clause (a) wording kept from CCR-EL-259, which already made the `TSL-E002` row per flag); `TSL-E100` row covers `any` of every origin and the checker's error type, message names the origin (T-P6-04). Subset 002 rev 1.4: normative `R-0 Type input` (SUB-R-301..305, each naming its code). Spec 014 rev 1.10: §3 "Unchecked index reads" paragraph citing clause (e). CCR-EL-262 row in spec/README.md (rev 1.261), cited in ADR-EL-006, 008, 002, 014.
- Deviations (for the reviewer):
  1. **Touches amended (§6.3): `spec/scripts/check-subset-rules.mjs`.** Instruction 5 requires subset 002 to name `TSL-E002`, but that DoD-10 gate (STATIC_PRE of `pnpm check`) scans the doc with `/E0\d\d/` and fails `rule document names E002 but src/extract.ts never raises it` (verified). The scan now uses `/(?<!TSL-)E0\d\d/`: TSL registry codes are not legacy extractor codes. Not a weakening: every bare legacy `E0xx` is still checked both ways (probe: appending `E099 and TSL-E099` to the doc → exit 2, `names E099` only). No in-flight task touches the file. It is under `spec/scripts/`, not root `scripts/**`, so §7 exception (a) does not apply; no implementer full check.
  2. The strict-family list in the ADR Decision paragraph and SUB-R-301 includes `strictBuiltinIteratorReturn` (9 flags, the list T-P6-26 implemented and spec 008 states since CCR-EL-259); the task text listed 8. Same meaning ("every strict-family flag"), tightened for consistency.
  3. Acceptance 2's grep yields two hits, one per file, both retirement statements: ADR clause (e) "The `compilerOption` assumption is retired" and spec 008 "no `compilerOption` assumption is recorded" (the instruction-4 text verbatim). Change-history entries spell it "compiler-option" to keep the grep clean.
  4. The old ADR title still appears in `.plan/decisions/README.md`, `spec/traceability.md`, `spec/behaviors/002-p0-extract-pipeline.md` (outside touches; no gate compares them; check-registries/links pass). Left as is.
- Acceptance:
  - `grep -n 'Amendment (2026-12-01, H-14)' spec/decisions/006-type-valid-input-only.md` → 1 hit (line 39); status line still `Accepted`
  - `grep -n 'compilerOption' spec/decisions/006-type-valid-input-only.md spec/components/008-tsl-diagnostics.md` → 006:53 (retired) and 008:101 (not recorded) only
  - subset 002 `## R-0 Type input` (SUB-R-301..305); spec 014 §3 cites "clause (e) of ADR-EL-006"
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 196 links OK; 257 registered, 257 cited); CCR-EL-262 reserved in claim commit 69827932
  - `node scripts/check-plan.mjs` → exit 0 (575 valid; warnings: T-P2-16 overlap on spec/README.md, append-only cell; stale tracker on branch, by design)
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node spec/scripts/check-subset-rules.mjs` → 134 rules, 32 diagnostics, OK; `node spec/scripts/check-doc-examples.mjs` → OK; `node scripts/check-builtin-ids.mjs` → ok (reads spec 014); `npx vitest run tests/check-builtin-ids.test.ts` → 31 passed; `npx vitest run tests/spec-gate.test.ts` → 3 passed. No generator output can change (text only).
- Pre-review gate: no `packages/<pkg>/` in the diff, so no package suite; no check-step 71-76 input changes (no code, refusal codes or TSIR). The STATIC_PRE spec gates above were run one at a time.
- Implementer mutations: lookbehind removed from `check-subset-rules.mjs` → the gate fails on subset 002 (`names E002`, exit 2) — killed by the STATIC_PRE gate itself. Text changes add no guard/branch otherwise.
- `git diff --stat main...HEAD` → 8 files, all in touches (incl. the amendment); no tracker edits.
- Open: none. Next: T-P6-27 (clause e, located codes; decides the assumption literal in 005/013), T-P6-04 (b, d).

### 2026-12-01T06:50Z · wf18-rev-T-P6-25 · review → in-progress (changes requested)
- Reviewed in /home/yopu/Project/Perso/tsl-T-P6-25 at 1a321e25 (merge-base = main = 69827932, no rebase needed).
- §9.1: diff vs Deliverables / Out of scope / Pitfalls is as described; 8 files, all in touches (incl. the §6.3 amendment); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No code, PRD, 005/013 untouched. Deviations 2 (9 flags, matching spec 008 and `STRICT_FAMILY_FLAGS`), 3 (two retirement hits) and 4 (old title in three docs outside touches) are accepted. Deviation 1 (`check-subset-rules.mjs` lookbehind) is accepted: the gate is not weakened (probes below).
- §9.2 acceptance re-run: `grep -n 'Amendment (2026-12-01, H-14)' …006…` → 1 hit (l.39); `grep -n compilerOption` → 006:53, 008:101, both retirement statements; subset 002 `## R-0` l.21, spec 014 cites clause (e) l.86-88; `check-registries && check-links && check-ccr` → exit 0 (5 registries; 196 links; 257/257); `node scripts/check-plan.mjs` → exit 0 (575 valid, 2 warnings: T-P2-16 append-only overlap on spec/README.md, stale tracker on branch).
- §9.3 reviewer mutations on `spec/scripts/check-subset-rules.mjs` / subset 002: lookbehind removed → exit 2 `names E002` (killed); bare `E099` appended → exit 2 (killed); `TSL-E099` appended → exit 0 (intended); legacy `E013` removed from the doc → exit 2 `E013 is raised … but has no rule row` (killed); lookbehind widened to `(?<![A-Z]-)` → exit 0 (survivor, equivalent on the current doc: no other `X-E0xx` spelling occurs).
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-builtin-ids` → ok; `npx vitest run tests/check-builtin-ids.test.ts tests/spec-gate.test.ts` → 34 passed; `check-subset-rules` → 134 rules OK; `check-doc-examples` → OK; `check-ir-doc`, `check-source-maps`, `check-contracts` → 0; check-steps 10, 11, 83 → 0.
- §9.5 full run (load 23.3 at start): `pnpm check` → **exit 1** at check-step 13: `idiom-freeze: SUB-R rule count grew: 134 > 129 (ADR-EL-001 freezes idiom rounds; …)`. Reproduced alone: `node --input-type=module -e '<run>' ./scripts/check-steps/13-idiom-freeze.mjs` → exit 1 on the branch; main has 129 `| SUB-R-` rows. Not a baseline failure; baseline-only: no. The gate aborts there, so steps after 13 were not exercised.

Findings (checklist):
- [ ] **F1 (blocking): check-step 13-idiom-freeze fails.** The five R-0 rows start with `| SUB-R-30x |`, and step 13 counts every line starting `| SUB-R-` in subset 002 against the frozen max 129 (`scripts/idiom-freeze-baseline.json`). Fix inside touches: give the R-0 rows ids outside the frozen legacy `SUB-R-` series (e.g. `TYPE-IN-1` … `TYPE-IN-5`), and update the ids where they are cited: the subset 002 rev 1.4 Change History ("the `SUB-R-30x` series") and the spec/README.md CCR-EL-262 row. Do not raise the idiom-freeze baseline: R-0 states ts-lean front-end rules (`TSL-E` codes), not a legacy idiom round, and the baseline file is outside touches (and `scripts/**` would trigger §7 exception (a)). Reviewer probe: renaming the five ids to `TYPE-IN-1..5` → step 13 exit 0 (`SUB-R rules 129/129`), `check-subset-rules` exit 0 (129 rules), registries/links exit 0. Add check-step 13 to the pre-review gate (its input, subset 002, changes) and cite it.
- [ ] **F2 (non-blocking, recommended in the same pass): SUB-R-305 narrows clause (e).** The ADR says a read whose checker type omits `undefined` and whose use needs the element is refused "unless a later ADR-EL-001 construct discharges an in-range obligation"; the subset row drops that exception, so the restatement is stricter than the ADR it restates. Add the exception (or say the row restates clause (e) without it until such a construct exists).
- Note for the next reviewer: the worktree's `.lake` held only `config` (the implementer removed the nested copy); the reviewer copied `/home/yopu/Project/Perso/tslean/.lake/build` into it before the full run.

### 2026-12-01T07:40Z · wf18-impl-T-P6-25 · in-progress → review
- Did (findings of wf18-rev-T-P6-25):
  - [x] **F1 fixed:** the five R-0 rows of subset 002 renamed `SUB-R-301..305` → `TYPE-IN-1..5` (outside the legacy `SUB-R-` series the ADR-EL-001 idiom freeze counts). Citations updated: subset 002 rev 1.4 Change History (was "the `SUB-R-30x` series") and the spec/README.md CCR-EL-262 entry (was "rules SUB-R-30x"). The idiom-freeze baseline is untouched. Earlier handoff entries that say `SUB-R-30x` are historical and left as written.
  - [x] **F2 fixed:** `TYPE-IN-5` now carries the ADR clause (e) exception: "… is refused at its site, unless a later ADR-EL-001 construct discharges an in-range obligation."
  - No new touches; no code, no `scripts/**` change (no §7 exception).
- Pre-review gate / cheap gates (load 22.4 at start):
  - `node --input-type=module -e '<run>' ./scripts/check-steps/13-idiom-freeze.mjs` → exit 0, `SUB-R rules 129/129, extract.ts 5108/5108 lines, codes 32/32`
  - `node spec/scripts/check-subset-rules.mjs` → exit 0, `129 rules, 32 diagnostics, bidirectional OK`
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (`check-ccr: 257 registered, 257 cited`)
  - `node spec/scripts/check-doc-examples.mjs` → exit 0
  - `npx vitest run tests/spec-gate.test.ts` → 3 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning only, by design on a branch)
  - No `packages/<pkg>` in the diff, so no package vitest suite applies.
- Mutation: restoring one row id `| TYPE-IN-1 |` → `| SUB-R-301 |` → step 13 exit 1 (`SUB-R rule count grew: 130 > 129`): killed by check-step 13. F2 is prose (no guard).
- `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
- `git diff --stat main...HEAD` → 8 files, all in touches.

### 2026-12-01T08:55Z · wf18-rev-T-P6-25 · review → done (approved)
- Reviewed the fix commit (F1, F2) and the whole diff again, in /home/yopu/Project/Perso/tsl-T-P6-25.
- §9.1: 8 files, all in touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1: the five R-0 rows are `TYPE-IN-1..5`; `grep -c '^| SUB-R-'` subset 002 → 129, the same as main; `scripts/idiom-freeze-baseline.json` unchanged; the subset 002 rev 1.4 and spec/README.md CCR-EL-262 citations updated. F2: TYPE-IN-5 carries "unless a later ADR-EL-001 construct discharges an in-range obligation", which matches ADR clause (e). Deviations 1-4 stay accepted (see the previous review). ADR clause text matches instruction 3. The anchor `#amendment-2026-12-01-h-14-types-are-an-input` matches the heading slug (checked by hand).
- §9.2 acceptance re-run: `grep -n 'Amendment (2026-12-01, H-14)'` → 1 hit; `grep -n compilerOption` 006/008 → 006:53 and 008:101 only, both retirement statements; subset 002 `## R-0 Type input`, spec 014 §3 cites clause (e); `check-registries && check-links && check-ccr` → exit 0 (5 registries; 196 links; 257/257); `node scripts/check-plan.mjs` → exit 0 (warnings: T-P2-16 append-only overlap on spec/README.md; stale tracker on the branch).
- §9.3 reviewer mutations: `TYPE-IN-3` → `SUB-R-130` → step 13 `SUB-R rule count grew: 130 > 129` (killed); TYPE-IN-1 code cell `TSL-E002` → bare `E002` → check-subset-rules exit 2 (killed); lookbehind `TSL-` → `TSX-` → exit 2 (killed); CCR-EL-262 row removed from spec/README.md → check-ccr `CCR-EL-262 cited but not in the Document History register` (killed). Survivors, both from existing gate limits (pre-existing, not this task's): a broken link anchor in subset 002 → check-links still passes (it does not check anchors; the slug was checked by hand); a changed ADR-EL-006 title in index.yaml → check-registries still passes (the titles were compared by hand and match).
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-builtin-ids` → ok; `npx vitest run tests/spec-gate.test.ts tests/check-builtin-ids.test.ts` → 34 passed; `check-subset-rules` → 129 rules OK; check-step 13 → `SUB-R rules 129/129`; `check-doc-examples` → OK.
- §9.5: rebased onto main 90c61118 (no spec/ or subset changes on main; no regenerated artifacts listed, so R4 has nothing to do). `pnpm check` (load 22.0 at start) → **exit 0**, `run-check: all steps passed`; vitest 3 failed | 12391 passed, and the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. **baseline-only: yes.**
- Main moved during the run (T-P2-60, ae631eac: packages/translate test files and its task file only). I rebased onto it and re-ran: `pnpm typecheck:packages` → 0; `npx vitest run packages/translate/test/index-semantics.test.ts` → 3 passed; the spec gates and check-subset-rules → 0. The full gate was not re-run because T-P2-60 touches no package or file of this task.
- Verdict: approved; status done.

