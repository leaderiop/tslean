# AR2 filing plan: the panel decision on the architecture review of 2026-12-23

> **Input to Commit B; binding only once D-23..D-28 are committed.** This file is the durable record of the owner-delegated agent panel's decision on how to file the architecture review of 2026-12-23. Commit A (the gap tasks T-TRK-51..56, the T-TRK-EXIT, T-P6-111 and T-P6-119 amendments, and T-P6-121) is filed from it. Commit B (decisions D-23..D-28, `.tasks/FINDINGS-R2.md`, epics ARC, PAN, VERD, FORM, ORCL, CARR and their tasks) is written from it after T-P6-121 merges, with the challenge's fixes below applied. Until then nothing in the programme-2 sections binds an implementer: the decision records do.
>
> - **Date:** 2026-12-24 (panel run on 2026-12-23/24).
> - **Run id:** wf_0b6026d1-bd4 (owner-delegated agent panel: three proposals, a synthesis, an adversarial challenge; verdict of the challenge: **accept-with-fixes**).
> - **Review:** `/tmp/claude-1002/s/323511946075/scratchpad/architecture-review-20261223-233010.html`. Not committed, by the T-TRK-EXIT convention (its Deliverables: the review HTML is linked, not committed; its path and date are recorded).
> - **Base:** `main` `3adfc98b2`. Every file:line below was verified there by the synthesizer or the challenger, unless marked as re-measured by a task.
> - **Authority:** the owner delegated decisions to agent panels (2026-12-02, decision by agent panel; 2026-12-01, take the recommendation). Precedents for panel-decided D-NN records with `human_gate: null`: D-15, D-16, D-19, D-20, D-22 (not D-14, whose `decided_by` is the human owner; challenge note).

## 1. Lens of the synthesis

Synthesis. The base is proposal 1 (soundness first): a separate register for programme 2, candidate 1 as new work under a decision that supersedes D-09, the D-08 Verification gap, and a structural-rules gate. Grafts come from proposal 2: the 14-site catch inventory, the C04.2 regrowth, one containment helper, area files per package layer so D-03's rejected Option B stays rejected, and a rule that ends the programme. Grafts from proposal 3 add the arch-metrics baseline, manual catch-removal evidence in place of Stryker, the lenient-read count guard, the T-P5-EXIT edge for ADR-EL-016, and a stop rule for any verdict change.

I re-checked every contested fact at main 3adfc98b2. That turned up regrowths that none of the proposals listed in full:
- per-form branches in ownership/lowering: ownership/exact.ts:147, ownership/realm.ts:116-117, lower/unknown-uses.ts:456, lower/receiver-mutation.ts:651, lower/visited-set.ts:136, lower/expr.ts:2120;
- the translate/expr.ts:1685 filter branch;
- the partial smt ROUNDING map at smt/encode.ts:165-171.

I also found citation errors in all three proposals:
- the constant path's mutation check is at module.ts:1826, not :1823;
- PENDING_NARROWINGS is declared at expr.ts:3304 and set at :3268;
- extract.ts has 6 refuseAfterLowering calls, not 7;
- the TEST ONLY flags are at context.ts:56-59, and also at ExtractOptions extract.ts:94 and module.ts:127,131;
- front/src/registry/ already exists as the §8 append-only library extension point, which FORM must build on rather than add a new registry.

D-03:163 allows several FormId tables if they are 'closed, compile-time-exhaustive'. So the model-run gap is fixed with a total mapped REFERENCE type in model-run.ts and does not need a FACADE shape change.

## 2. Classification of the review's candidates (q1)

### Candidate 1: new

FINDINGS.md:259 C09.5 describes the try/catch re-implemented at three sites, and that is closed. Today's fallback-by-default is exactly D-09's decided invariant: D-09:344 'No query throws on a checker panic', with the interface notes at D-09:322 and :327 '(caller decides)'. The code implements it: contain at tsapi.ts:329-343, certain at tsapi.ts:385-399. Reversing it is a PROTOCOL §15 superseding decision (D-24), not a §6(a) gap, so it does not block T-TRK-EXIT.

Verified inventory:
- certain( has 510 occurrences on 494 lines in 25 files (expr 109, call-flows 74, module 48, module-init 42, map-type 35, effect 31, structural 29, naming 26, mono 26, async 14, ...).
- 14 `instanceof CheckerPanicError` sites in 7 files: mono.ts:527,597; types/collect.ts:59; literal-range.ts:102 (a lenient swallow that returns undefined); trust.ts:118; lower/module.ts:258,1368; lower/module-init.ts:356,853,1098,1128,1153,1220; adapters/effect.ts:309.
- BARE (lower-panic.test.ts:473-483) has exactly 8 MESSAGE_ONLY reads in types/naming.ts, types/map-type.ts and types/structural.ts.

Proposal 3's '451 of 459 adapter-query lines already wrapped' was not re-run by me. T-PAN-01 re-measures it.

Soundness gain: with throw-by-default, a forgotten wrap over-refuses. Today it silently falls back, a fallback the doc comment at tsapi.ts:383-390 says callers read as 'nothing there'.

Related: D-09:322,327,344 (superseded in part by D-24); C09.5, C09.11, C09.37, C09.39, C09.43, C09.50, C09.51 (closed, unchanged); ADR-EL-003 (unchanged, no panic text); T-P6-119, T-P6-120 (share lower-panic.test.ts)

### Candidate 2: gap-of-closed-finding

Split.

(a) §6(a) regrowth of C03.1 (FINDINGS.md:119, which names 'front-end lowering, four ownership passes and the translator') and C03.6 (FINDINGS.md:124), against D-03. D-03:163 says translator and SMT tables must be 'closed, compile-time-exhaustive'. D-03:169 says the translator's only library knowledge is the FACADE. D-03 Verification (D-03:459,466) requires 1 catalogue plus 1 FACADE and that removing an entry fails tsc. Verified regrowths:
- front lower/expr.ts:1773 REGEXP_ARGUMENT_FORMS, :1795 RECORD_OBJECT_FORMS, :1798 UNKNOWN_OBJECT_FORMS, :1879 DATE_HOST_STATICS, and :2120 `selected.form.id === "Array.isArray"`;
- ownership/exact.ts:147 (Object.entries:record), ownership/realm.ts:116-117 (Date.new:parse, Date.parse), lower/unknown-uses.ts:456 (Array.filter), lower/receiver-mutation.ts:651 (Map.new), lower/visited-set.ts:136 (Set.new);
- translate/src/model-run.ts:1219 switch with a runtime `default: throw new Undecided(... no reference row)` at :1495-1496 (added by T-OUT-17, 081f438fd, after D-03);
- translate/src/expr.ts:188, 1056, 1060, 1108, 1685, and builders.ts:52;
- smt/src/encode.ts:165-171 ROUNDING, a partial ReadonlyMap<FormId,...>.
Precedent T-TRK-47..49: the BLT exit is done, so the tasks go in TRK, cite C03.1/C03.6, and block T-TRK-EXIT.

The model-run lag is a completeness risk, not a soundness one: Undecided becomes a refusal (header comment at model-run.ts:1493-1494).

(b) New: one module per builtin family per package layer, the row-driven lowerCall ladder (front expr.ts:1951-2240, ref.owner branches at :1979, 2014, 2109, 2124, 2132, 2151, 2155, 2163), and the hub list change. This goes to epic FORM under D-25.

Related: C03.1, C03.6 (closed, regrown); D-03:134-140 (Option B rejected), :163, :169, :459-467; ADR-EL-004, ADR-EL-005, ADR-EL-002; T-P6-107 and T-P6-111 (hold model-run.ts)

### Candidate 3: new

No finding or spec fixes refusal precedence. spec 008 has no precedence rule, and C09.41 covered only E218. The order difference is verified:
- functions: mutation (module.ts:1576), then embedded (:1592), then unknown-use (:1595);
- constants: embedded (:1812), then unknown-use (:1821-1824), then mutation (:1826).
So the reported code depends on the kind of declaration, which is a wrong-refusal-code defect class.

extract.ts:143-193 has 6 refuseAfterLowering calls and a for(;;) fixpoint. There are 25 `new WeakMap` in front/src. The hand-off from PENDING_NARROWINGS (expr.ts:3304, set at :3268) to ARGUMENT_NARROWINGS (ownership/exact.ts:1248) is verified.

deferredType (expr.ts:72) is the one site sanctioned by C03.22's closure, so it is residue, not regrowth. VERD may still remove it.

The review's 9th candidate is folded in: TEST ONLY keepReceiverMutation/keepEffectComputations at context.ts:56-59, ExtractOptions extract.ts:94, module.ts:127,131 and used at module.ts:1576,1826 and extract.ts:152.

Related: C03.22 (closed; residue), C09.38, C09.41 (closed); ADR-EL-006, ADR-EL-012 unchanged; spec 008 needs a CCR

### Candidate 4: new

No finding names the missing carrier abstraction. C03.13-16 and C03.38-46 were closed as individual symptoms. D-02/C01.1 put *where* a conversion happens in convert.ts, and that still holds. The expr<->stmt cycle is verified (translate expr.ts:7, stmt.ts:10).

The draft FINAL §6(b)4 already routes 'largest files keep growing' to the next review. Open feature tasks T-P6-104, 105, 108 and 113 all change carrier rules in translate/src/expr.ts, so CARR is scheduled after them.

Related: ADR-EL-007, ADR-EL-006, D-02; T-P6-104/105/108/113

### Candidate 5: new

This is drift from ADR-EL-016 (spec/decisions/016-effect-library-adapter.md:13, status Proposed). Core lowering imports adapter functions (front lower/expr.ts:34, 37, 38) and fixes their precedence. Adapter WeakMaps: effect.ts 5, async.ts 2.

It is not a .tasks finding, and C09.1 is unrelated. packages/front/src/registry/ (index.ts, effect.ts) already exists as the §8 append-only library extension point, so the hook points extend it.

It uses the same lowerCall dispatch as 2(b), so it is merged into FORM. A phase-exit edge, T-P5-EXIT (todo) depends_on T-FORM-07, ensures ADR-EL-016 is accepted only once the code obeys it (D-01 §3 pattern).

Related: ADR-EL-016 (Proposed), ADR-EL-005; PROTOCOL §8 append-only packages/front/src/registry/<area>.ts; T-P5-EXIT

### Candidate 6: gap-of-closed-finding

Split.

(a) §6(a) regrowth of C04.2 (FINDINGS.md:171: 'Is type T encodable has three owners that disagree'; D-04 makes the codec the owner). The no-codec decision is taken again outside codec.form, at three sites with different coverage:
- translate/oracle.ts:170-173 checks unknown, RegExp, Date and Effect (plus :205 for Effect data);
- codec.ts:263-270 checks record fields for unknown, RegExp, Effect and Date;
- stmt.ts:650 checks RegExp only, before codec.form.
This is gap task T-TRK-55 and it blocks T-TRK-EXIT.

(b) New: one oracle protocol module. Oracle.lean:336-345 writes the answers and drt/compare.ts:130-185 parses them by hand. OracleEntry (translate/oracle.ts:45) and DrtFunction (drt/run.ts:54) are mapped field by field in cli/src/pipeline/drt-corpus.ts:39-66. This is epic ORCL under D-27. The silent risk is a new oracle flag that drt-corpus forgets to map, which changes which cases DRT compares.

Related: C04.2 (closed, regrown); C04.6, C06.6, C06.7 (closed, other layers); D-04, D-06, D-22; ADR-EL-014 (Proposed); EL-COMP-009 §7.2

### Candidate 7: defer

corpus.report.digest.json is in D-11's closed regenerated class (PROTOCOL §8 table, :211). R3 already compares only the claims part. The sha/bytes pin is specified by EL-COMP-013 §6 (verify.ts:817-839), and it is the only committed pin on the non-claims evidence (per-declaration outcomes and codes).

Dropping it without an equal-strength replacement weakens a gate (§11). The benefit is churn only: proposal 3 measured 4 of the last 15 digest commits as sha-only.

Goes to the next review with a precondition: any proposal must add a two-run byte-determinism test and pin every evidence-bearing field, under a decision superseding D-11 R3 and a CCR on EL-COMP-013 §6.

Related: D-11 (closed class, R3), D-08, D-13, D-15; EL-COMP-013 §6

### Candidate 8: defer

The evidence is false. stmt.ts:439 calls ctx.lean.local before mangleIdent at :440, and :932/:944 mangle a name obtained from ctx.lean.local at :927. D-05 decision 4 keeps mangleIdent as an internal seam.

The only residue is the `|| stmt.name` fallback at stmt.ts:439. It goes to the next review as a card, together with the names.ts fold.

Related: D-05; C05.4, C05.5 (closed)

## 3. Corrections to the review (verified at 3adfc98b2)

Corrections to /tmp/claude-1002/s/323511946075/scratchpad/architecture-review-20261223-233010.html, verified at 3adfc98b2:

1. Candidate 1 is framed as completing decision 003. In fact it reverses D-09's decided invariant (.tasks/decisions/D-09-checker-adapter-and-value-sources.md:344, 'No query throws on a checker panic'; notes at :322 and :327), so it needs a superseding decision (D-24). ADR-EL-003 says nothing about panics.

2. Candidate 1 counts:
   - CheckerPanicError is caught at 14 sites in 7 files, not 7: mono.ts:527,597; types/collect.ts:59; literal-range.ts:102; trust.ts:118; lower/module.ts:258,1368; lower/module-init.ts:356,853,1098,1128,1153,1220; adapters/effect.ts:309.
   - literal-range.ts:102 is a lenient swallow (it returns undefined).
   - certain( appears on 494 lines (510 occurrences) in 25 files.
   - The named lenient reads are exactly the 8 MESSAGE_ONLY BARE entries (lower-panic.test.ts:473-483).
   - 'Test run drops to seconds' holds only for a bounded seeded sample; an exhaustive fault run still costs about the same.

3. Candidate 2 is partly a §6(a) regrowth of closed C03.1/C03.6, not only new drift:
   - front lower/expr.ts:1773, 1795, 1798, 1879, 2120;
   - ownership/exact.ts:147, ownership/realm.ts:116-117, lower/unknown-uses.ts:456, lower/receiver-mutation.ts:651, lower/visited-set.ts:136;
   - translate model-run.ts:1219 switch with a runtime default at :1495-1496 (T-OUT-17, after D-03);
   - translate expr.ts:188, 1056, 1060, 1108, 1685, and builders.ts:52;
   - smt encode.ts:165-171, a partial ROUNDING map.
   Model-run lag is a completeness risk, not a soundness one: Undecided becomes a refusal. 'One module per family' holding both selection and the Lean term would revive D-03's rejected Option B (D-03:134-140), so it must be one area file per package layer.

4. Candidate 3 counts and lines:
   - refuseExpr( has 189 call sites, not about 370; all refuse*( helpers together have 357, per proposal 3.
   - extract.ts has 6 refuseAfterLowering calls plus a fixpoint, not 7 passes.
   - There are 25 `new WeakMap` in front/src, not 14.
   - The constant path's mutation check is at module.ts:1826.
   - PENDING_NARROWINGS is declared at expr.ts:3304 and set at :3268.
   - The 9th candidate's TEST ONLY flags are at context.ts:56-59, extract.ts:94 and module.ts:127,131.

5. Candidate 5:
   - ADR-EL-016 has status Proposed; its acceptance at T-P5-EXIT is the native lever.
   - packages/front/src/registry/ (index.ts, effect.ts) already exists as the §8 append-only library extension point, and the hook points must extend it.

6. Candidate 6: the no-codec part is a regrowth of closed C04.2 (D-04): oracle.ts:170-173, codec.ts:263-270 and stmt.ts:650 have different coverage. The review cites neither C04.2 nor D-04.

7. Candidate 7 omits three things:
   - corpus.report.digest.json is in D-11's closed regenerated class, and R3 already reviews only the claims part;
   - the sha pin is specified by EL-COMP-013 §6;
   - dropping it removes the only pin on non-claims evidence, which weakens a gate.
   Proposal 3 measured 4 of the last 15 digest commits as sha-only, not 6 or more.

8. Candidate 8's evidence is false. stmt.ts:439 and :927 call ctx.lean.local before mangleIdent at :440, :932 and :944. D-05 keeps mangleIdent as an internal seam.

9. 'The repo has no GLOSSARY.md' is wrong: .plan/GLOSSARY.md exists, is append-only (PROTOCOL §8), and epic exits extend it.

10. The review omits a filing obstacle. scripts/check-plan.mjs hard-codes EPIC_ORDER (:11), loads a single register (:216), and its V5 (:633-648) ties every finding closer to T-TRK-EXIT. New epics need T-P6-121 first.

11. The review omits items from the paused T-TRK-EXIT draft:
   - the failing D-08 Verification row (D-08:388 vs drt/src/schema.ts:140-160);
   - draft FINAL §6(b)2, 'one-owner searches are not gates', which explains T-TRK-47..49 and today's regrowths.
   Also, draft §6(b)1 (nesting limits) is stale since T-P6-82 (6ac5e6df9).

12. Ordering advice should name these conflicts:
   - T-P6-120 also touches lower-panic.test.ts;
   - T-P6-107 and T-P6-111 hold model-run.ts;
   - T-P6-103 and T-P6-108 hold front expr.ts and map-type.ts;
   - T-P6-104, 105, 108 and 113 hold translate expr.ts;
   - T-P2-160 (blocked, D-21) has a branch that edits tsapi.ts withApi/ApiSession. That region is disjoint from contain/certain, so add no edge.

13. Proposal 3 reports minor hot-file count drifts (front lower/expr.ts 107 commits in 30 days vs the review's 106). I did not re-run these; T-ARC-01 will record exact figures.

## 4. Structure (q2): programmes, register, epics, decisions

The second programme lives in the same federated .tasks root (D-01 §1) with its OWN register file, .tasks/FINDINGS-R2.md, and its own exit, T-ARC-EXIT. Nothing is added to FINDINGS.md: T-TRK-EXIT's acceptance requires a FINAL §2 row for every id in that file, and its §6(b) forbids adding new candidates to the old register.

Finding ids are R<cc>.<n>:
- cc is the candidate number of the 2026-12-23 review; R00 holds programme-level findings.
- They do not collide with B/T/C ids and cannot be mistaken for old-register ids. This is preferred over C12+, which passes the regex but reads as register 1.
- The row regex at check-plan.mjs:219 already matches the shape; FINDING_ID (:74) gains `R\d{2}\.\d+[a-z]?`.

Tooling prerequisite (verified): check-plan.mjs cannot hold a second programme today.
- EPIC_ORDER is hard-coded (:11), and an unknown README h1 is rejected (:179).
- Only FINDINGS.md is loaded (:216).
- V5 (:633-648) makes T-TRK-EXIT depend transitively on every finding closer.
So a .plan process task, T-P6-121, comes first. It is filed in P6 on the precedent of T-P6-119, so T-TRK-EXIT is not reopened. It adds:
- a PROGRAMMES table: {R1: FINDINGS.md, exit T-TRK-EXIT, the 13 epics} and {R2: FINDINGS-R2.md, exit T-ARC-EXIT, epics ARC PAN VERD FORM ORCL CARR};
- V5 checked per programme;
- finding ids unique across registers;
- an epic in no programme is an error;
- a programme column in the tracker.

New epic codes: ARC, PAN, VERD, FORM, ORCL, CARR.
- They are letters only, as the h1 regex at :175 requires.
- No collision with phases (M0, P0-P8, PS) or epics (BLT BUG CHK CLAIM FLOW NAME OUT PIPE REF RUN SRC TRK VAL).
- HOOK is folded into FORM to cut the number of exclusive holds on front expr.ts.

Decisions are all written in full template (two or more options, Verification, Consequences), status decided, human_gate null, in the filing commit:
- D-23 programme 2 integration (ARC). Contents:
  - one register and one exit per programme;
  - the R-id grammar and the epic codes;
  - the programme-termination rule: new friction found while programme 2 runs goes to the next review, never into FINDINGS-R2.md;
  - every epic exit commits its 'one owner' invariants as rows of the T-ARC-02 structural gate;
  - no acceptance requires Stryker (D-21);
  - waves of at most 4 after the dev-speed tasks;
  - any verdict change (not just a code change) found by a byte-identity task stops it under §10 with an H-gate in DECISIONS-NEEDED.md.
  It reopens D-01 §6 V5 and PROTOCOL §15 wording (reopens: list).
- D-24 panic-safe checker adapter (PAN). Supersedes D-09 Invariants bullet 1 (D-09:344) and the interface notes at :322 and :327, quoted under a 'Supersedes' heading. The rest of D-09 stands.
- D-25 library form families and the library registry (FORM: candidates 2b and 5). It extends D-03:
  - each family has one area file per package layer: tsir selection and refusal; translate Lean facade and reference evaluation; smt encodability stays an smt table, total over FormId;
  - no Lean name enters tsir, so D-03 Option B stays rejected (D-03:134-140);
  - ADR-EL-002 holds: no seventh package;
  - it implements the ADR-EL-016 registry on packages/front/src/registry;
  - it changes the PROTOCOL §8 append-only list, and the §8.1 hub list only if the measured join criterion no longer holds.
- D-26 declaration verdict and refusal precedence (VERD), with a CCR adding a precedence section to spec 008.
- D-27 oracle protocol module in tsir (ORCL), with a CCR on EL-COMP-009 §7.2 naming the owner.
- D-28 translate carrier module (CARR), building on ADR-EL-007 and D-02.

In scope:
- candidate 1 → PAN;
- 2(b) and 5 → FORM;
- 3 plus the 9th candidate → VERD;
- 4 → CARR;
- 6(b) → ORCL;
- R00 programme findings → ARC.

Gap tasks in TRK (old programme, they block T-TRK-EXIT): 2(a) as T-TRK-51..54, 6(a) as T-TRK-55, and the failing D-08 Verification row as T-TRK-56. The row is verified: D-08:388 greps for quoted level words in drt/smt, and drt/src/schema.ts:140,143,155-160 spell "ASSUMED" and "validated".

Deferred: candidate 7 (D-11 closed class; dropping the sha weakens a gate) and candidate 8 (false evidence). Both go to the next review through T-TRK-EXIT FINAL §6(b) and T-ARC-EXIT.

FINDINGS-R2.md rows (id | finding | evidence | epic):
- R00.1 | The 'one owner' invariants of D-02..D-10 are rg proofs in exit reports, not pnpm check gates; closed findings grew back (T-TRK-47..49, and now T-TRK-51..56) | T-TRK-EXIT handoff 2026-12-22; .tasks/epics/TRK/tasks/T-TRK-EXIT-programme-exit.md:126-130 | ARC
- R00.2 | No reproducible baseline for architecture metrics; the review's counts differ from main (catch points 7 vs 14, refuseExpr ~370 vs 189, WeakMaps 14 vs 25) | the review HTML vs rg at 3adfc98b2 | ARC
- R01.1 | Panic safety is a caller obligation: a read outside certain() turns a contained panic into a fallback read as 'nothing there'; 494 certain( lines in 25 files | tsapi.ts:329-343, :383-399; rg -c 'certain\(' packages/front/src | PAN
- R01.2 | The only enforcement is a source scan keyed by file|text#ordinal with per-read fault injection: ~800 s per run, 1683 lines, breaks on unrelated edits | packages/front/test/lower-panic.test.ts:473-486; T-P6-119 Why | PAN
- R01.3 | 14 hand-written CheckerPanicError catch points in 7 files with no shared helper and no rule for who may catch; literal-range.ts:102 swallows to undefined | mono.ts:527,597; types/collect.ts:59; literal-range.ts:102; trust.ts:118; lower/module.ts:258,1368; lower/module-init.ts:356,853,1098,1128,1153,1220; adapters/effect.ts:309 | PAN
- R01.4 | The legitimately lenient reads (8 message-only typeText/symbolName/stringLiteralText reads) are not typed as lenient; they are listed by source text in a test | lower-panic.test.ts:473-483 | PAN
- R02.1 | lowerCall is a ladder of per-builtin special cases (ref.owner branches), so each built-in edits the front hub | front lower/expr.ts:1951-2240; ref.owner === at :1979,2014,2109,2124,2132,2151,2155,2163 | FORM
- R02.2 | Selection and per-builtin refusal reasons for every family sit in one 1631-line hub | tsir/src/builtins/forms.ts:572 constructorRefusalReason, :1461 selectForm | FORM
- R02.3 | The Lean facade (562 lines) and the reference evaluation (1590 lines) are monoliths, not per family; adding a built-in edits facade.ts, forms.ts and front expr.ts | translate/src/facade.ts; translate/src/model-run.ts; git show --stat of T-P6-44/52/55 (re-measured by T-ARC-01) | FORM
- R05.1 | Core lowering imports library adapters and fixes their precedence in code, against ADR-EL-016 | front lower/expr.ts:34,37,38; spec/decisions/016-effect-library-adapter.md:13 | FORM
- R05.2 | Adapter state is held in module WeakMaps rather than run state | adapters/effect.ts (5 WeakMaps), adapters/async.ts (2) | FORM
- R03.1 | Functions and constants run the end-of-declaration checks in different orders, so the reported code depends on the declaration kind | lower/module.ts:1576,1592,1595 vs :1812,1824,1826 | VERD
- R03.2 | Whole-program refusals are 6 refuseAfterLowering calls plus a for(;;) fixpoint, ordered only by comments; spec 008 states no precedence | front/src/extract.ts:143-193; spec/components/008-tsl-diagnostics.md | VERD
- R03.3 | Lowering hands judgements to later passes through WeakMap side channels, and deferredType keeps a Diagnostic in a TsirType slot | lower/expr.ts:3304,3268 to ownership/exact.ts:1248; lower/expr.ts:72; rg -c 'new WeakMap' packages/front/src = 25 | VERD
- R03.4 | TEST ONLY flags in production LowerContext and ExtractOptions switch off TSL-E313/E314/E400 refusals | lower/context.ts:56-59; extract.ts:94,152; lower/module.ts:127,131,1576,1826 | VERD
- R06.1 | Oracle answer forms are written in Lean and hand-parsed in DRT, with no shared definition | lean/TsLean/Oracle.lean:336-345; drt/src/compare.ts:130-185 | ORCL
- R06.2 | The runnable-function record exists twice and is joined field by field; a new oracle flag must be mapped by hand | translate/src/oracle.ts:45; drt/src/run.ts:54; cli/src/pipeline/drt-corpus.ts:39-66 | ORCL
- R04.1 | Carrier rules (isOptionType/isNilType/Nilable/typeofUnionOf) are spread over about 8 translate files | rg -c over packages/translate/src (expr 57, convert 14, stmt 9, ...; re-measured by T-ARC-01) | CARR
- R04.2 | emitExprInner is 806 lines, and most of its recent churn is carrier rules | translate/src/expr.ts:584-1390; T-P6-56, 92, 97, 100 | CARR
- R04.3 | translate expr.ts and stmt.ts import each other | translate/src/expr.ts:7; stmt.ts:10 | CARR

## 5. Decisions and gates (q5)

No ADR in spec/decisions changes text or status, and no human gate is required. Nothing is written to DECISIONS-NEEDED.md at filing.

Why no human gate:
- No §11.2 topic is touched (PRD, licence, rename, corpus choice).
- No hard KPI is waived and no gate is weakened. Candidate 7 is deferred precisely so that D-11's closed class and R3 stay intact.
- The precedents for panel-decided D-NN records with human_gate null are D-11, D-14, D-16, D-19 and D-22.
- The owner has delegated decisions to the panel.

Decision records to write, all status decided, in the full template:
- D-23 (programme 2). Reopens D-01 §6 V5 and the PROTOCOL §15 wording, made effective by T-P6-121.
- D-24 (PAN). Supersedes in part D-09 Invariants bullet 1 (D-09:344) and the notes at :322 and :327, quoted under a 'Supersedes' heading.
  - D-09 keeps status decided, because its SRC part and the rest of CHK still bind.
  - Add a one-line forward pointer at D-09:344.
  - ADR-EL-003 (Accepted) has no panic text, so it is completed, not changed.
- D-25 (FORM). Extends D-03:163/169 to per-family rows, keeps D-03 Option B rejected, and implements ADR-EL-016 (Proposed) on the existing registry. ADR-EL-002, 004 and 005 stand.
  - It changes the PROTOCOL §8 append-only list, and the §8.1 hub list only under the measured join rule (T-FORM-08, a plan commit with check-plan tests).
  - It adds the phase-exit edge T-P5-EXIT depends_on T-FORM-07, so ADR-EL-016 moves to Accepted only once core lowering no longer imports adapters (D-01 §3 pattern).
- D-26 (VERD). Needs a CCR, reserved at the T-VERD-01 claim, for a 'refusal precedence' section in spec/components/008-tsl-diagnostics.md. ADR-EL-006 and 012 are unchanged.
- D-27 (ORCL). Needs a CCR on EL-COMP-009 §7.2 naming the protocol module as owner. ADR-EL-014 (Proposed) is unchanged.
- D-28 (CARR). New; ADR-EL-007 is unchanged.

The gap tasks T-TRK-51..56 restore D-03, D-04 and D-08 as written. They need no superseding decision.

Unchanged on purpose:
- D-11 and R3, and EL-COMP-013 §6 (candidate 7 deferred).
- D-05 (candidate 8 deferred).
- D-21: no acceptance anywhere requires Stryker. Manual catch-removal kills (T-PAN-03) and seeded guard violations replace it.
- D-22: ORCL and T-TRK-55 must keep `drt-mutation --check-fresh` at exit 0. If it fails, the hours-long M2/M3 regeneration is allowed (it is not Stryker) but must be scheduled.

Conditional human gate (D-23 rule): if any byte-identity task (PAN, T-TRK-51..55, FORM, CARR) or VERD finds a verdict change, as opposed to a reported-code change in VERD's probe class, it stops under §10 and records an H-gate in DECISIONS-NEEDED.md.

The owner should be told plainly, in the filing commit and in the report, that D-24 reverses D-09's 'no query throws' invariant. Under a checker panic, non-display reads now refuse instead of falling back. That is over-refusal only, and byte-identical goldens are required.

Challenge notes that bind the decision records (applied in Commit B):
- D-24 uses the template field `reopens:` (`.tasks/templates/DECISION.md:9`) to name the D-09 parts it overturns (D-09 Invariants bullet 1 at D-09:344, the interface notes at :322 and :327), as D-14 does for D-11; a 'Supersedes' body heading alone is not enough. D-23 likewise lists D-01 §6 V5 (and the PROTOCOL §15 wording) in `reopens:`.
- Panel precedents for `human_gate: null`: D-15, D-16, D-19, D-20, D-22 (not D-14).
- D-24 states plainly why throw-by-default is a new failure mode (a silent fallback) introduced by D-09's decided design, and therefore not §6(a) residue of C09.5 (FINDINGS.md:259: 'A new caller must remember it, or a native panic escapes'; today a new caller must remember `certain()`).
- D-25 says explicitly that adding T-P5-EXIT depends_on T-FORM-07 makes the whole FORM chain (8 tasks, 4 serial exclusive windows on front `lower/expr.ts`) a prerequisite of phase P5's exit and therefore of T-P7-01. Alternative recorded by the challenge: make ADR-EL-016's acceptance a T-FORM-EXIT deliverable, so the P7 start does not wait on a refactor programme. Commit B chooses one and records why.

Decision summary (all `status: decided`, full template, `human_gate: null`):

| Id | Epic | Subject | Reopens / supersedes |
|---|---|---|---|
| D-23 | ARC | Programme 2 integration: one register and one exit per programme; R-id grammar; epic codes; termination rule (new friction goes to the next review, never into FINDINGS-R2.md); every epic exit commits its 'one owner' invariants as rows of the T-ARC-02 gate; no acceptance requires Stryker (D-21); waves of at most 4 after the dev-speed tasks; a verdict change found by a byte-identity task stops it under §10 with an H-gate in DECISIONS-NEEDED.md | `reopens:` D-01 §6 V5; PROTOCOL §15 wording (made effective by T-P6-121) |
| D-24 | PAN | Panic-safe checker adapter: queries throw on a contained panic; a closed `display` lenient set; one boundary helper; `certain()` deleted | `reopens:` D-09 Invariants bullet 1 (D-09:344) and the notes at :322, :327; one-line forward pointer at D-09:344 ('Superseded in part by D-24'); D-09 stays `decided`; ADR-EL-003 unchanged (no panic text) |
| D-25 | FORM | Library form families (one area file per package layer) and the library registry (ADR-EL-016 on `packages/front/src/registry`) | extends D-03:163/169 (pointer in D-03 §Decision); D-03 Option B stays rejected (D-03:134-140); ADR-EL-002, 004, 005 stand; amends PROTOCOL §8 append-only list, §8.1 hub list only by the measured join rule; T-P5-EXIT depends_on T-FORM-07 (or the alternative above) |
| D-26 | VERD | Declaration verdict and refusal precedence | CCR (reserved at the T-VERD-01 claim) adds a 'refusal precedence' section to spec/components/008-tsl-diagnostics.md; ADR-EL-006, 012 unchanged |
| D-27 | ORCL | Oracle protocol module in tsir | CCR on EL-COMP-009 §7.2 naming the owner; within D-04, D-06, D-22; ADR-EL-014 (Proposed) unchanged |
| D-28 | CARR | Translate carrier module | new; builds on ADR-EL-007, ADR-EL-006, D-02 |

## 6. Finding register FINDINGS-R2.md (rows for Commit B)

| Id | Finding | Evidence | Epic |
|---|---|---|---|
| R00.1 | The 'one owner' invariants of D-02..D-10 are rg proofs in exit reports, not pnpm check gates, so closed findings grew back (T-TRK-47..49, and now T-TRK-51..56). | .tasks/epics/TRK/tasks/T-TRK-EXIT-programme-exit.md:126-130; this review's regrowths | ARC |
| R00.2 | There is no reproducible baseline for the architecture metrics, and the review's counts differ from main. | review HTML vs rg at 3adfc98b2 (catch points 7 vs 14; refuseExpr ~370 vs 189; WeakMaps 14 vs 25) | ARC |
| R01.1 | Panic safety is a caller obligation: a read outside certain() turns a contained panic into a fallback read as 'nothing there'; 494 certain( lines (510 occurrences) in 25 files. | packages/front/src/tsapi.ts:329-343, :383-399; rg -c 'certain\(' packages/front/src | PAN |
| R01.2 | The only enforcement is a source scan keyed by file\|text#ordinal with per-read fault injection: about 800 s per run, 1683 lines, and it breaks on unrelated edits. | packages/front/test/lower-panic.test.ts:473-486; T-P6-119 Why | PAN |
| R01.3 | There are 14 hand-written CheckerPanicError catch points in 7 files with no shared helper and no rule for who may catch; literal-range.ts:102 swallows the panic to undefined. | mono.ts:527,597; types/collect.ts:59; literal-range.ts:102; trust.ts:118; lower/module.ts:258,1368; lower/module-init.ts:356,853,1098,1128,1153,1220; adapters/effect.ts:309 | PAN |
| R01.4 | The 8 legitimately lenient (message-only) reads are not typed as lenient; a test lists them by source text. | lower-panic.test.ts:473-483 (types/naming.ts, types/map-type.ts, types/structural.ts) | PAN |
| R03.1 | Functions run mutation, then embedded, then unknown-use. Constants run embedded, then unknown-use, then mutation. So the reported code depends on the kind of declaration. | packages/front/src/lower/module.ts:1576,1592,1595 vs :1812,1824,1826 | VERD |
| R03.2 | Six refuseAfterLowering calls plus a for(;;) fixpoint run in an order stated only in comments; spec 008 states no precedence. | packages/front/src/extract.ts:143-193; spec/components/008-tsl-diagnostics.md | VERD |
| R03.3 | Lowering hands judgements to later passes through WeakMap side channels, and deferredType keeps a Diagnostic in a TsirType slot. | lower/expr.ts:3304 (declared), :3268 (set) to ownership/exact.ts:1248; lower/expr.ts:72; rg -c 'new WeakMap' packages/front/src = 25 | VERD |
| R03.4 | TEST ONLY flags in production LowerContext and ExtractOptions switch off the TSL-E313/E314/E400 refusals. | lower/context.ts:56-59; extract.ts:94,152; lower/module.ts:127,131,1576,1826 | VERD |
| R02.1 | lowerCall is a ladder of per-builtin special cases (ref.owner branches), so every built-in edits the front hub. | packages/front/src/lower/expr.ts:1951-2240; ref.owner === at :1979,2014,2109,2124,2132,2151,2155,2163 | FORM |
| R02.2 | Selection and per-builtin refusal reasons for every family sit in one 1631-line hub. | packages/tsir/src/builtins/forms.ts:572 (constructorRefusalReason), :1461 (selectForm) | FORM |
| R02.3 | The Lean facade and the reference evaluation are monoliths, not per family; adding a built-in edits facade.ts, forms.ts and front expr.ts. | translate/src/facade.ts (562 lines), translate/src/model-run.ts (1590 lines); per-task file counts re-measured by T-ARC-01 | FORM |
| R05.1 | Core lowering imports library adapters and fixes their precedence in code, against ADR-EL-016. | packages/front/src/lower/expr.ts:34,37,38; spec/decisions/016-effect-library-adapter.md:13 (Proposed) | FORM |
| R05.2 | Adapter state lives in module WeakMaps, not in run state. | packages/front/src/adapters/effect.ts (5 WeakMaps), adapters/async.ts (2) | FORM |
| R06.1 | Oracle answer forms are written in Lean and hand-parsed in DRT, with no shared definition. | lean/TsLean/Oracle.lean:336-345; packages/drt/src/compare.ts:130-185 | ORCL |
| R06.2 | The runnable-function record exists twice and is joined field by field, so a new oracle flag must be mapped by hand or DRT compares the wrong cases. | packages/translate/src/oracle.ts:45; packages/drt/src/run.ts:54; packages/cli/src/pipeline/drt-corpus.ts:39-66 | ORCL |
| R04.1 | Carrier rules are spread over about 8 translate files. | rg -c 'isOptionType\|isNilType\|Nilable\|typeofUnionOf' packages/translate/src (expr 57, convert 14, stmt 9, model-run 7, types 6, typeof-unions 3, codec 3, funs 2; re-measured by T-ARC-01) | CARR |
| R04.2 | emitExprInner is 806 lines, and most of its recent churn is carrier rules. | packages/translate/src/expr.ts:584-1390; T-P6-56, 92, 97, 100 | CARR |
| R04.3 | translate expr.ts and stmt.ts import each other. | packages/translate/src/expr.ts:7; packages/translate/src/stmt.ts:10 | CARR |

## 7. Epics and tasks of programme 2

Every task below is filed in Commit B with `status: todo`, `owner: null`, `claimed_at: null`, `human_gate: null`, `ccr: null` (a CCR, where noted, is reserved at claim), `kpis: []`, `adrs: []`, `evidence: []`, `fulfils: []`, and `decision:` the epic's decision. Fields as decided by the panel; the challenge fixes of §9 and §10 change some of them; each affected task carries a **Commit B fixes** line naming them.

### Epic ARC

- **Goal.** Run architecture programme 2 as a second programme of the .tasks root: a reproducible metrics baseline, one table-driven structural-rules gate so 'one owner' invariants cannot regrow, and the programme exit. Prerequisite (not in this epic): .plan T-P6-121 teaches check-plan.mjs per-programme registers and exits.
- **Decision.** D-23 (programme 2 integration; reopens D-01 §6 V5 and PROTOCOL §15 wording; status decided; human_gate null)
- **Review candidates.** none (programme-level)
- **Findings.** R00.1, R00.2

#### T-ARC-01: One script prints the architecture metrics every programme-2 exit compares; baseline committed at the filing SHA

- phase: ARC; lane: process; size: S; priority: normal
- depends_on: []
- touches:
  - `scripts/arch-metrics.mjs`
  - `tests/arch-metrics.test.ts`
  - `.tasks/reports/ARC-baseline.md`
- hub_exclusive: []
- findings: [R00.2]
- decision: [D-23]
- Deletes:
  Nothing.
- Tests:
  tests/arch-metrics.test.ts runs the script on a fixture git repo and pins its JSON shape.
- Acceptance:
  `node scripts/arch-metrics.mjs --json --at <sha>` reports, at any commit:
  - 30-day churn and line counts of the 4 §8.1 hubs, model-run.ts and lower-panic.test.ts;
  - src files touched per built-in task matching a grep;
  - counts of certain(, `instanceof CheckerPanicError`, `new WeakMap` in front/src, refuseExpr(, refuseAfterLowering(, and form-literal branches outside facade/catalogue;
  - carrier mentions per translate file, the expr<->stmt cycle (0/1), the lowerCall line span, and exports of front lower/expr.ts used only by tests.
  ARC-baseline.md records the output at the filing SHA. Wall-time figures are taken at 1-minute load below 8, with /usr/bin/time -v CPU time recorded next to them. npx vitest run tests/arch-metrics.test.ts exits 0; TSL_CHECK_PROFILE=ci pnpm check exits 0 (train).

#### T-ARC-02: One table-driven structural-rules gate in pnpm check holds every 'one owner' invariant of D-02..D-10; each programme-2 epic adds its own rule file

- phase: ARC; lane: process; size: M; priority: critical-path
- depends_on: [T-TRK-EXIT]
- touches:
  - `scripts/check-structure.mjs`
  - `scripts/structure-rules/D-02-to-D-10.mjs`
  - `scripts/check-steps/NN-structure.mjs`
  - `tests/check-structure.test.ts`
  - `tests/declaration-lens-guard.test.ts`
  - `tests/id-grammar-guard.test.ts`
- hub_exclusive: []
- findings: [R00.1]
- decision: [D-23]
- **Commit B fixes:** N-6 (real check-step number; DoD row in touches); §12 open point 1 (guard files of T-TRK-51..56 in touches)
- Deletes:
  Guard tests whose rule becomes a table row (declaration-lens-guard, id-grammar-guard, and the T-TRK-51..56 guards), deleted only after the row is shown to fail on the same seeded violation.
- Tests:
  One seeded violation per rule (a scratch file that breaks it) gives exit 1. The self-test derives its coverage list from the loaded rule files, not a hard-coded list (lesson of C09.13).
- Acceptance:
  Every invariant-stating rg proof in FINAL.md §2 is a row. scripts/structure-rules/*.mjs are auto-loaded, one file per decision, so epic exits do not overlap. node scripts/check-structure.mjs exits 0 on main and 1 on each seed. The NN-structure step runs in pnpm check. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-ARC-EXIT: Close programme 2: re-walk the touched areas, prove every R finding closed, before/after metrics

- phase: ARC; lane: process; size: M; priority: normal
- depends_on: [T-ARC-01, T-ARC-02, T-PAN-EXIT, T-VERD-EXIT, T-FORM-EXIT, T-ORCL-EXIT, T-CARR-EXIT]
- touches:
  - `.tasks/reports/FINAL-R2.md`
- hub_exclusive: []
- findings: []
- decision: [D-23]
- Deletes:
  Nothing.
- Tests:
  None (report task).
- Acceptance:
  Same shape as T-TRK-EXIT:
  - every FINDINGS-R2.md id has a row with a code-level proof and its structure-rule file;
  - D-23..D-28 Verification tables;
  - arch-metrics before/after: hub churn and files per built-in must drop against ARC-baseline; vitest-phase wall time is reported;
  - residuals (a)/(b), with (b) going to the next review (termination rule).
  node scripts/check-plan.mjs --check-trackers exits 0; TSL_CHECK_PROFILE=ci pnpm check exits 0; no Stryker.

### Epic PAN

- **Goal.** The checker adapter owns panic safety. Every query throws CheckerPanicError (InfiniteLiteralTypeError for the infinite literal) on a contained panic. Only a closed `display` set of message-only reads is lenient, and adapter-internal compositions stay lenient inside the adapter. Containment happens only through one boundary helper at declaration boundaries. certain() is deleted, and the line-keyed sweep is replaced by adapter tests, boundary tests and a run-time fault property sweep.
- **Decision.** D-24 (supersedes in part D-09 Invariants bullet 1 at D-09:344 and the notes at :322 and :327; ADR-EL-003 unchanged; human_gate null). Verdict-preserving by construction: every wrapped read already throws, and the 8 BARE reads move to the display namespace.
- **Review candidates.** 1
- **Findings.** R01.1, R01.2, R01.3, R01.4

#### T-PAN-01: Adapter queries throw on a contained panic; message-only reads use a named `display` lenient namespace; certain() becomes a pass-through

- phase: PAN; lane: front; size: M; priority: critical-path
- depends_on: [T-P6-103]
- touches:
  - `packages/front/src/tsapi.ts`
  - `packages/front/src/types/naming.ts`
  - `packages/front/src/types/map-type.ts`
  - `packages/front/src/types/structural.ts`
  - `packages/front/test/checker-adapter-panic.test.ts`
  - `packages/front/test/lower-panic.test.ts`
- hub_exclusive: []
- findings: [R01.1, R01.4]
- decision: [D-24]
- **Commit B fixes:** F-6 (depends_on += T-P6-119); N-2 (display count equals the committed lenient list; third inventory class with a stop rule)
- Deletes:
  contain()'s fallback return on public queries. lower-panic.test.ts is touched only to re-key the 8 BARE entries to their display.* text.
- Tests:
  checker-adapter-panic.test.ts:
  - for every key of CheckerAdapter, through a compile-checked list (`satisfies Record<keyof CheckerAdapter, ...>`), including lazy FactSet members and signatureShape fields, probeNativeReads makes the native read throw and the test asserts CheckerPanicError (InfiniteLiteralTypeError for 1e999);
  - each display query returns its named placeholder;
  - adapter-internal compositions (typeArgumentsOf, mentionsTypeParameter, lazy tuple/array facts) are asserted to stay lenient internally.
- Acceptance:
  The handoff inventories every adapter query call outside certain() in packages/front/src: re-measure proposal 3's 459/451/8 split, and classify each read as now-throwing under a catch point or as display. rg -n 'display\.' packages/front/src counts 8, equal to the committed lenient list with reasons. gen-tsir-goldens --check and gen-corpus-lean --check are byte-identical, and the digest claims part is unchanged (R3 jq compare). lower-panic.test.ts stays green (re-keyed only). Any verdict change stops the task under §10 with an H-gate in DECISIONS-NEEDED.md. npx vitest run of the changed test files exits 0; TSL_CHECK_PROFILE=ci pnpm check exits 0 (train). No Stryker.

#### T-PAN-02: A run-time fault property sweep replaces the line-keyed sweep; lower-panic.test.ts is deleted

- phase: PAN; lane: front; size: M; priority: critical-path
- depends_on: [T-PAN-01]
- touches:
  - `packages/front/test/panic-fault-sweep.test.ts`
  - `packages/front/test/lower-panic.test.ts`
  - `packages/front/test/panic-survivors.test.ts`
- hub_exclusive: []
- findings: [R01.2]
- decision: [D-24]
- **Commit B fixes:** F-6 (touches += the lower-panic shards T-P6-119 creates; deletes them); N-8 (seed rule)
- Deletes:
  lower-panic.test.ts (the source scan, the BARE/UNREACHED/SURVIVORS/NAMED_KILLS/MONO_EQUIVALENT registers, and the ordinal keys), plus panic-survivors cases that only pin wraps. Every deleted test's full name is mapped to its replacement in the handoff.
- Tests:
  panic-fault-sweep.test.ts runs over every former sweep fixture. For a fault injected at dynamic adapter read #k:
  - extractProgram never throws;
  - each declaration is either byte-identical to the unfaulted run or refused TSL-E241/E218, never extracted with a different TSIR.
  In pnpm check it runs a bounded seeded sample: the seed is derived from the HEAD tree hash, so it is reproducible and coverage rotates across commits. PANIC_EXHAUSTIVE=1 runs every k. The effect fixtures are included (the C09.37/C09.39 class). catch-panic-not-defect.test.ts stays.
- Acceptance:
  The exhaustive run is executed once and is green, with its result in the handoff. The bounded sweep finishes in at most 60 s wall time at load below 8, and CPU time is recorded next to the before value of lower-panic.test.ts. npx vitest run of the new file exits 0; TSL_CHECK_PROFILE=ci pnpm check exits 0, with vitest-phase wall time recorded before and after. No Stryker.

#### T-PAN-03: One declaration-boundary containment helper; the 14 catch points use it; literal-range's swallow becomes a display read or a refusal

- phase: PAN; lane: front; size: M; priority: critical-path
- depends_on: [T-PAN-02, T-P6-120]
- touches:
  - `packages/front/src/panic-boundary.ts`
  - `packages/front/src/mono.ts`
  - `packages/front/src/types/collect.ts`
  - `packages/front/src/literal-range.ts`
  - `packages/front/src/trust.ts`
  - `packages/front/src/lower/module.ts`
  - `packages/front/src/lower/module-init.ts`
  - `packages/front/src/adapters/effect.ts`
  - `packages/front/test/panic-boundary.test.ts`
- hub_exclusive: []
- findings: [R01.3]
- decision: [D-24]
- Deletes:
  14 hand-written instanceof checks; the silent `return undefined` at literal-range.ts:102.
- Tests:
  panic-boundary.test.ts has one fixture per catch site (the 14 listed in R01.3). A panic reaching that site refuses exactly the owning declaration (TSL-E241/E218), and its siblings are unchanged.
- Acceptance:
  rg -n 'instanceof CheckerPanicError' packages/front/src matches only panic-boundary.ts. The implementer removes each of the 14 boundary uses by hand in turn and records in the handoff that a named panic-boundary test fails each time (14/14 manual kills, no Stryker). Goldens, corpus and digest claims are byte-identical, or each reported-code change is named with a CCR on spec 008. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-PAN-04: Lowering outside the hub reads the adapter directly: certain() wraps removed from lower/*

- phase: PAN; lane: front; size: M; priority: normal
- depends_on: [T-PAN-03]
- touches:
  - `packages/front/src/lower/call-flows.ts`
  - `packages/front/src/lower/module.ts`
  - `packages/front/src/lower/module-init.ts`
  - `packages/front/src/lower/context.ts`
  - `packages/front/src/lower/stmt.ts`
  - `packages/front/src/lower/default-params.ts`
  - `packages/front/src/lower/gen.ts`
- hub_exclusive: []
- findings: [R01.1]
- decision: [D-24]
- Deletes:
  181 certain( lines: call-flows 74, module 48, module-init 42, context 6, stmt 5, default-params 5, gen 1.
- Tests:
  None new; the PAN-01..03 tests cross the interface.
- Acceptance:
  rg -c 'certain\(' packages/front/src/lower -g '!expr.ts' gives 0. Goldens, corpus and digest claims are byte-identical. The bounded fault sweep is green. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-PAN-05: Types, adapters, mono, origin, literal-range and trust read the adapter directly

- phase: PAN; lane: front; size: M; priority: normal
- depends_on: [T-PAN-03]
- touches:
  - `packages/front/src/types/map-type.ts`
  - `packages/front/src/types/structural.ts`
  - `packages/front/src/types/naming.ts`
  - `packages/front/src/types/classes.ts`
  - `packages/front/src/types/brand.ts`
  - `packages/front/src/types/collect.ts`
  - `packages/front/src/types/codes.ts`
  - `packages/front/src/types/substitution.ts`
  - `packages/front/src/types/schema.ts`
  - `packages/front/src/types/context.ts`
  - `packages/front/src/adapters/effect.ts`
  - `packages/front/src/adapters/async.ts`
  - `packages/front/src/adapters/json.ts`
  - `packages/front/src/mono.ts`
  - `packages/front/src/origin.ts`
  - `packages/front/src/literal-range.ts`
  - `packages/front/src/trust.ts`
- hub_exclusive: []
- findings: [R01.1]
- decision: [D-24]
- **Commit B fixes:** F-1 (depends_on += T-P6-103)
- Deletes:
  204 certain( lines.
- Tests:
  None new.
- Acceptance:
  rg -c 'certain\(' packages/front/src -g '!lower/**' gives 0 outside tsapi.ts. Goldens, corpus and digest claims are byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-PAN-06: The front lowering hub reads the adapter directly

- phase: PAN; lane: front; size: S; priority: normal
- depends_on: [T-PAN-04, T-TRK-51]
- touches:
  - `packages/front/src/lower/expr.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R01.1]
- decision: [D-24]
- **Commit B fixes:** F-1 (depends_on += T-P6-103)
- Deletes:
  109 certain( lines.
- Tests:
  Byte-identity only.
- Acceptance:
  rg -c 'certain\(' packages/front/src/lower/expr.ts gives 0. Goldens and corpus are byte-identical. The task is claimed only when no other expr.ts holder is active (§8.1 rule 1). TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-PAN-07: Delete certain(); the D-24 structure rules reject it, a CheckerPanicError catch outside panic-boundary.ts, catch-alls around adapter reads, and display reads beyond the committed list

- phase: PAN; lane: front; size: S; priority: critical-path
- depends_on: [T-PAN-05, T-PAN-06]
- touches:
  - `packages/front/src/tsapi.ts`
  - `tests/checker-panic-guard.test.ts`
- hub_exclusive: []
- findings: [R01.1, R01.3, R01.4]
- decision: [D-24]
- Deletes:
  certain() and its panic counters as a caller API.
- Tests:
  tests/checker-panic-guard.test.ts seeds four violations: a certain import, a CheckerPanicError catch in a non-boundary file, a bare catch{} around an adapter read, and a 9th display read. Each gives a failure. T-PAN-EXIT moves these rules into scripts/structure-rules/D-24.mjs.
- Acceptance:
  rg -n '\bcertain\b' packages/front/src finds no code hits. The guard test passes on main and fails on each seed. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-PAN-EXIT: PAN exit: D-24 Verification, D-24 structure rules, glossary (lenient read, panic boundary)

- phase: PAN; lane: process; size: S; priority: normal
- depends_on: [T-PAN-07, T-ARC-01, T-ARC-02]
- touches:
  - `.tasks/reports/PAN-exit.md`
  - `scripts/structure-rules/D-24.mjs`
  - `.plan/GLOSSARY.md`
- hub_exclusive: []
- findings: []
- decision: [D-24]
- Deletes:
  tests/checker-panic-guard.test.ts once its rows exist in D-24.mjs and fail on the same seeds.
- Tests:
  Seeded violations per D-24 rule.
- Acceptance:
  The exhaustive fault sweep is run once and is green. arch-metrics before/after shows certain( 494 to 0, catch sites 14 to 1 helper, and the vitest-phase wall time. The generality census --check exits 0. TSL_CHECK_PROFILE=ci pnpm check exits 0.

### Epic VERD

- **Goal.** Lowering returns its judgements as data. One declaration-verdict module applies the end-of-declaration checks in one documented precedence, shared by functions and constants, and owns the whole-program refusal passes and their fixpoint. Judgement WeakMap side channels and TEST ONLY refusal switches are deleted.
- **Decision.** D-26 (refusal precedence and the declaration verdict; CCR adds a 'refusal precedence' section to spec/components/008-tsl-diagnostics.md; ADR-EL-006 and ADR-EL-012 unchanged; human_gate null). Verdicts (refused vs extracted) must not change. Only the reported code of declarations that trip two or more checks may change, each change listed and justified per D-11 R3.
- **Review candidates.** 3
- **Findings.** R03.1, R03.2, R03.3, R03.4

#### T-VERD-01: One declaration-verdict module applies the end-of-declaration checks in D-26's precedence for functions and constants

- phase: VERD; lane: front; size: M; priority: critical-path
- depends_on: [T-PAN-04]
- touches:
  - `packages/front/src/lower/verdict.ts`
  - `packages/front/src/lower/module.ts`
  - `spec/components/008-tsl-diagnostics.md`
  - `packages/front/test/declaration-verdict.test.ts`
- hub_exclusive: []
- findings: [R03.1]
- decision: [D-26]
- Deletes:
  The two inline check sequences in module.ts.
- Tests:
  A precedence table on hand-built TSIR judgements: for each pair and triple of causes, a function and a constant report the same code. A probe table of real sources (function vs constant with mutation plus unknown-use, and mutation plus embedded) records codes on main before the change.
- Acceptance:
  The CCR is reserved in the claim commit. The TSIR golden diff is limited to codes in the probe class, and each change is listed in the handoff. gen-tsir-goldens, gen-corpus-lean and the digest are regenerated per R2/R3, with every claims change justified. Verdicts are unchanged; a verdict change stops the task under §10. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-VERD-02: Lowering returns pending judgements (narrowings, deferred type diagnostics) as values; the judgement WeakMaps in lower/ and ownership/ go

- phase: VERD; lane: front; size: M; priority: critical-path
- depends_on: [T-VERD-01, T-PAN-06]
- touches:
  - `packages/front/src/lower/expr.ts`
  - `packages/front/src/lower/verdict.ts`
  - `packages/front/src/lower/stmt.ts`
  - `packages/front/src/lower/context.ts`
  - `packages/front/src/ownership/exact.ts`
  - `packages/front/test/declaration-verdict.test.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R03.3]
- decision: [D-26]
- **Commit B fixes:** F-1 (depends_on += T-P6-103); F-3 (depends_on += T-TRK-52)
- Deletes:
  PENDING_NARROWINGS (expr.ts:3304) and ARGUMENT_NARROWINGS (exact.ts:1248); deferredType's cast (expr.ts:72); every lower/ WeakMap the handoff classifies as a 'channel'. Memo caches stay, each named.
- Tests:
  Judgements are asserted as values returned by lowering on small sources, through the verdict interface, not through full extraction.
- Acceptance:
  The handoff classifies all 25 front/src WeakMaps as cache or channel. rg -n 'as unknown as TsirType' packages/front/src finds nothing. The channel count in lower/ and ownership/ is 0. Goldens are byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-VERD-03: The whole-program refusal passes and their fixpoint move into the verdict module with one documented order

- phase: VERD; lane: front; size: M; priority: critical-path
- depends_on: [T-VERD-02]
- touches:
  - `packages/front/src/extract.ts`
  - `packages/front/src/lower/verdict.ts`
  - `spec/components/008-tsl-diagnostics.md`
  - `packages/front/test/declaration-verdict.test.ts`
- hub_exclusive: []
- findings: [R03.2]
- decision: [D-26]
- Deletes:
  The six inline refuseAfterLowering calls in extract.ts.
- Tests:
  Pass order and fixpoint termination are pinned on hand-built programs where two passes refuse the same declaration.
- Acceptance:
  rg -c 'refuseAfterLowering\(' packages/front/src/extract.ts is at most 1. Goldens are byte-identical, or each change is justified under the same CCR. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-VERD-04: Delete the TEST ONLY flags; tests pass a verdict policy or read pending judgements instead of disabling refusals

- phase: VERD; lane: front; size: M; priority: critical-path
- depends_on: [T-VERD-03]
- touches:
  - `packages/front/src/lower/context.ts`
  - `packages/front/src/extract.ts`
  - `packages/front/src/lower/module.ts`
  - `packages/front/src/lower/verdict.ts`
  - `packages/front/test/**`
- hub_exclusive: []
- findings: [R03.4]
- decision: [D-26]
- **Commit B fixes:** F-4 (explicit file list; depends_on += T-FORM-06 or reorder; acceptance grep)
- Deletes:
  keepReceiverMutation and keepEffectComputations from LowerContext (context.ts:56-59, 151-152, 169-170), BuildOptions (module.ts:127,131,206-207,293-294) and ExtractOptions (extract.ts:94-98,121,152).
- Tests:
  The tests that used the flags (about 18 files; the claim commit narrows the glob to the rg -l list per §5.1) assert on judgements or pass a test-only policy object that lives in test code.
- Acceptance:
  rg -n 'keepReceiverMutation|keepEffectComputations|TEST ONLY' packages/front/src finds nothing. Full test names before and after are mapped in the handoff. Goldens are byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-VERD-EXIT: VERD exit: D-26 Verification, D-26 structure rules, glossary (judgement, declaration verdict)

- phase: VERD; lane: process; size: S; priority: normal
- depends_on: [T-VERD-04, T-ARC-01, T-ARC-02]
- touches:
  - `.tasks/reports/VERD-exit.md`
  - `scripts/structure-rules/D-26.mjs`
  - `.plan/GLOSSARY.md`
- hub_exclusive: []
- findings: []
- decision: [D-26]
- Deletes:
  Nothing.
- Tests:
  Seeded violations per D-26 rule: a WeakMap channel, a Diagnostic cast, an inline refusal sequence.
- Acceptance:
  The probe table gives the same code for a function and a constant. arch-metrics before/after for WeakMaps and refuse sites. TSL_CHECK_PROFILE=ci pnpm check exits 0.

### Epic FORM

- **Goal.** One built-in family has one area file per package layer, all keyed by FormId and compile-checked total: tsir holds selection and refusal reasons, and translate holds the Lean facade and the reference evaluation. front lowerCall only resolves the origin and hands off to the row or to the library registry (packages/front/src/registry). Effect, async and JSON register through four hook points with precedence as data. Afterwards forms.ts and facade.ts stop being where features land.
- **Decision.** D-25. It extends D-03:
- D-03:163/169 are restated as per-family rows assembled into closed tables;
- Option B stays rejected (D-03:134-140): no Lean name in tsir;
- ADR-EL-002 holds: no new package;
- it implements ADR-EL-016 on the existing registry;
- it amends the PROTOCOL §8 append-only list, and the §8.1 hub list only by the measured join criterion (precedent: front types.ts left the list via T-TRK-43);
- human_gate null.
- **Review candidates.** 2, 5
- **Findings.** R02.1, R02.2, R02.3, R05.1, R05.2

#### T-FORM-01: tsir: one selection module per family under builtins/forms/<area>.ts; forms.ts keeps the selection engine and the FormId union

- phase: FORM; lane: front; size: M; priority: normal
- depends_on: [T-TRK-52, T-ARC-01]
- touches:
  - `packages/tsir/src/builtins/forms.ts`
  - `packages/tsir/src/builtins/forms/`
  - `packages/tsir/test/forms-families.test.ts`
  - `scripts/check-builtin-ids.mjs`
- hub_exclusive: [packages/tsir/src/builtins/forms.ts]
- findings: [R02.2]
- decision: [D-25.]
- **Commit B fixes:** N-5 (glob `packages/tsir/src/builtins/forms/**`)
- Deletes:
  Per-family branches of selectForm and constructorRefusalReason in forms.ts.
- Tests:
  Table tests per family on TSIR call shapes, with no checker fixture, plus a completeness test that every catalogue form resolves to exactly one area file.
- Acceptance:
  The catalogue golden and TSIR goldens are byte-identical. FormId stays a closed union, with no tsir version bump (if one is needed, D-10's rule applies). wc -l forms.ts is recorded before and after. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-02: translate: FACADE is assembled from per-family facade/<area>.ts rows, total over FormId

- phase: FORM; lane: translate; size: M; priority: normal
- depends_on: [T-FORM-01, T-TRK-54]
- touches:
  - `packages/translate/src/facade.ts`
  - `packages/translate/src/facade/`
  - `packages/translate/test/facade.test.ts`
- hub_exclusive: [packages/translate/src/facade.ts]
- findings: [R02.3]
- decision: [D-25.]
- **Commit B fixes:** N-5 (glob `packages/translate/src/facade/**`)
- Deletes:
  The monolithic FACADE body.
- Tests:
  Per-row facade emission table tests keyed by family.
- Acceptance:
  Removing a row from an area file fails tsc (shown once in the handoff). gen-corpus-lean --check is byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-03: translate: the reference evaluation moves into the family rows next to its Lean term; Lean/reference agreement is tested per row

- phase: FORM; lane: translate; size: M; priority: normal
- depends_on: [T-FORM-02, T-TRK-53, T-P6-111]
- touches:
  - `packages/translate/src/model-run.ts`
  - `packages/translate/src/facade/`
  - `packages/translate/test/family-rows.test.ts`
- hub_exclusive: []
- findings: [R02.3]
- decision: [D-25.]
- **Commit B fixes:** F-1 (depends_on += T-P6-107); N-5 (glob `packages/translate/src/facade/**`)
- Deletes:
  T-TRK-53's REFERENCE record in model-run.ts (merged into the family rows); model-run.ts keeps only the evaluator engine.
- Tests:
  family-rows.test.ts: per row, the reference evaluation agrees with the Lean grid expectation where one exists.
- Acceptance:
  Removing a row's reference fails tsc. The number of forms marked Undecidable does not grow. The Lean corpus and digest claims are unchanged. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-04: front lowerCall constructor path is row-driven (no per-owner branches)

- phase: FORM; lane: front; size: M; priority: normal
- depends_on: [T-FORM-01, T-VERD-02]
- touches:
  - `packages/front/src/lower/expr.ts`
  - `packages/front/test/form-lowering.test.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R02.1]
- decision: [D-25.]
- **Commit B fixes:** F-1 (depends_on += T-P6-103)
- Deletes:
  The Map/Set/Date constructor branches near lower/expr.ts:2109-2140.
- Tests:
  form-lowering.test.ts at the hand-off interface.
- Acceptance:
  Goldens and corpus are byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-05: front lowerCall static and instance paths are row-driven; the test-only exports of lower/expr.ts are deleted and their tests moved to row tables

- phase: FORM; lane: front; size: M; priority: normal
- depends_on: [T-FORM-04]
- touches:
  - `packages/front/src/lower/expr.ts`
  - `packages/front/test/form-lowering.test.ts`
  - `packages/front/test/lower-expr.test.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R02.1]
- decision: [D-25.]
- **Commit B fixes:** F-1 (depends_on += T-P6-103); F-5 (acceptance scope)
- Deletes:
  The Object.is, Array.isArray, JSON.stringify, Date, String/Number global branches (:1979, 2014, 2151, 2155, 2163) and the exports of lower/expr.ts used only by tests (the review counts 5; re-measured by arch-metrics).
- Tests:
  The rewritten tests cross the hand-off interface.
- Acceptance:
  rg -n 'ref\.owner ===' packages/front/src/lower/expr.ts finds nothing. The arch-metrics count of test-only exports is 0. Byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-06: The library registry gains four hook points (call, member read, type at node, block owner); JSON and async register through registry area files

- phase: FORM; lane: adapters; size: M; priority: normal
- depends_on: [T-FORM-05, T-PAN-05, T-PAN-04]
- touches:
  - `packages/front/src/registry/index.ts`
  - `packages/front/src/registry/json.ts`
  - `packages/front/src/registry/async.ts`
  - `packages/front/src/lower/expr.ts`
  - `packages/front/src/lower/stmt.ts`
  - `packages/front/src/adapters/async.ts`
  - `packages/front/src/adapters/json.ts`
  - `packages/front/test/library-registry.test.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R05.1, R05.2]
- decision: [D-25.]
- **Commit B fixes:** F-1 (depends_on += T-P6-103)
- Deletes:
  The async and JSON imports in core lowering (expr.ts:37,38); the async.ts WeakMaps.
- Tests:
  Core lowering tests run with a stub library registered. Precedence is asserted as data.
- Acceptance:
  rg -n 'adapters/(async|json)' packages/front/src/lower finds nothing. Goldens are byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-07: Effect registers through the library registry; precedence is registry data; adapter state is registry-owned run state

- phase: FORM; lane: adapters; size: M; priority: normal
- depends_on: [T-FORM-06, T-VERD-04]
- touches:
  - `packages/front/src/adapters/effect.ts`
  - `packages/front/src/registry/effect.ts`
  - `packages/front/src/registry/index.ts`
  - `packages/front/src/lower/expr.ts`
  - `packages/front/src/lower/module.ts`
  - `packages/front/src/lower/gen.ts`
  - `packages/front/src/lower/stmt.ts`
  - `packages/front/test/library-registry.test.ts`
- hub_exclusive: [packages/front/src/lower/expr.ts]
- findings: [R05.1, R05.2]
- decision: [D-25.]
- **Commit B fixes:** F-1 (depends_on += T-P6-103)
- Deletes:
  Effect imports in lower/expr.ts:34, stmt, module and gen; the effect.ts WeakMaps.
- Tests:
  Precedence table test. Effect goldens unchanged.
- Acceptance:
  rg -n 'from "../adapters/' packages/front/src/lower finds nothing. Goldens and Effect-adapter goldens are byte-identical. The filing commit already added T-FORM-07 to T-P5-EXIT depends_on. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-FORM-08: Plan commit: family area files become §8 append-only extension points; forms.ts and facade.ts leave the §8.1 hub list only if the measured join criterion no longer holds

- phase: FORM; lane: process; size: S; priority: normal
- depends_on: [T-FORM-03, T-FORM-07]
- touches:
  - `.plan/PROTOCOL.md`
  - `scripts/check-plan.mjs`
  - `tests/check-plan.test.ts`
- hub_exclusive: []
- findings: [R02.2, R02.3]
- decision: [D-25.]
- Deletes:
  Nothing.
- Tests:
  tests/check-plan.test.ts asserts PROTOCOL §8 names every append-only entry (existing rule).
- Acceptance:
  npx vitest run tests/check-plan.test.ts exits 0. A dry-run built-in on a scratch branch (Array#prototype.findIndex) touches only area files, the Lean facade and its grid, re-measuring D-03's 'cost of adding a built-in'. The hub list changes only with the §8.1 numbers recorded in the commit.

#### T-FORM-EXIT: FORM exit: D-25 Verification, D-25 structure rules, glossary (family area file, library hook)

- phase: FORM; lane: process; size: S; priority: normal
- depends_on: [T-FORM-08, T-ARC-01, T-ARC-02]
- touches:
  - `.tasks/reports/FORM-exit.md`
  - `scripts/structure-rules/D-25.mjs`
  - `.plan/GLOSSARY.md`
- hub_exclusive: []
- findings: []
- decision: [D-25.]
- Deletes:
  The T-TRK-51..54 guard tests, once their rows are in D-25.mjs.
- Tests:
  Seeded violations: a FormId literal set outside builtins, `ref.owner ===` in lowering, an adapter import in lower/.
- Acceptance:
  arch-metrics before/after for files per built-in and hub churn. TSL_CHECK_PROFILE=ci pnpm check exits 0.

### Epic ORCL

- **Goal.** One oracle-protocol module in tsir owns the answer union, its strict parser and printer, and the runnable-function record shared by translate's oracle and DRT. Oracle.lean is round-trip tested against it.
- **Decision.** D-27 (oracle protocol; within D-04, D-06, D-22 and ADR-EL-014 (Proposed); CCR on EL-COMP-009 §7.2 naming the owner; human_gate null)
- **Review candidates.** 6
- **Findings.** R06.1, R06.2

#### T-ORCL-01: tsir oracle protocol: answer union, strict parser and printer; DRT's compare reads it

- phase: ORCL; lane: drt; size: M; priority: normal
- depends_on: [T-ARC-01]
- touches:
  - `packages/tsir/src/oracle-protocol.ts`
  - `packages/tsir/src/index.ts`
  - `packages/drt/src/compare.ts`
  - `packages/tsir/test/oracle-protocol.test.ts`
  - `packages/drt/test/compare.test.ts`
- hub_exclusive: []
- findings: [R06.1]
- decision: [D-27]
- Deletes:
  parseLeanLine's private grammar in compare.ts.
- Tests:
  Parser and printer round-trip property over the union. drt's strict-parse tests move to the protocol interface.
- Acceptance:
  The DRT corpus run gives identical verdicts and case counts before and after. node scripts/drt-mutation.mjs --check-fresh exits 0 (D-22). TSL_CHECK_PROFILE=ci pnpm check exits 0. No Stryker.

#### T-ORCL-02: One runnable-function record; the drt-corpus field mapping is deleted

- phase: ORCL; lane: drt; size: M; priority: normal
- depends_on: [T-ORCL-01, T-TRK-55]
- touches:
  - `packages/tsir/src/oracle-protocol.ts`
  - `packages/translate/src/oracle.ts`
  - `packages/drt/src/run.ts`
  - `packages/cli/src/pipeline/drt-corpus.ts`
  - `packages/tsir/test/oracle-protocol.test.ts`
- hub_exclusive: []
- findings: [R06.2]
- decision: [D-27]
- Deletes:
  The OracleEntry to DrtFunction mapping in drt-corpus.ts:39-66; one of the two record types.
- Tests:
  A type-level test that every oracle flag reaches DRT. A seeded test where a missing flag fails to compile.
- Acceptance:
  The DRT report is unchanged. drt-mutation --check-fresh exits 0. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-ORCL-03: Lean round-trip: every answer form Oracle.lean writes parses to the protocol union, and every union case has a Lean writer

- phase: ORCL; lane: lean; size: M; priority: normal
- depends_on: [T-ORCL-01]
- touches:
  - `lean/TsLean/Tests/OracleProtocol.lean`
  - `lean/TsLean/Tests.lean`
  - `packages/tsir/test/oracle-protocol-lean.test.ts`
- hub_exclusive: []
- findings: [R06.1]
- decision: [D-27]
- Deletes:
  Nothing.
- Tests:
  A real-Lean test, through the T-P6-114 probe cache, emits each answer form, and the TS parser decodes it back to the same case.
- Acceptance:
  lake build of the test module exits 0. Removing a union case or a Lean writer makes the test fail (shown once). TSL_CHECK_PROFILE=ci pnpm check exits 0. If Oracle.lean itself must change, amend touches per §5 and keep the Lean corpus byte-identical.

#### T-ORCL-EXIT: ORCL exit: D-27 Verification, structure rules

- phase: ORCL; lane: process; size: S; priority: normal
- depends_on: [T-ORCL-02, T-ORCL-03, T-ARC-01, T-ARC-02]
- touches:
  - `.tasks/reports/ORCL-exit.md`
  - `scripts/structure-rules/D-27.mjs`
  - `.plan/GLOSSARY.md`
- hub_exclusive: []
- findings: []
- decision: [D-27]
- Deletes:
  Nothing.
- Tests:
  Seeded violation: an answer-form literal parsed outside oracle-protocol.ts.
- Acceptance:
  D-27 Verification measured. TSL_CHECK_PROFILE=ci pnpm check exits 0.

### Epic CARR

- **Goal.** One translate carrier module answers each value operation (nil test, truthiness, ??, ?., element read, narrow-read, conversion) for each carrier (option, Nilable, unknown, typeof-union, plain). It takes carrier churn out of emitExprInner and breaks the expr<->stmt import cycle. convert.ts keeps where a conversion happens; carrier.ts decides how.
- **Decision.** D-28 (carrier module; builds on ADR-EL-007, ADR-EL-006 and D-02; human_gate null)
- **Review candidates.** 4
- **Findings.** R04.1, R04.2, R04.3

#### T-CARR-01: carrier.ts answers every carrier-by-operation cell, tested per cell (new module, no callers yet)

- phase: CARR; lane: translate; size: M; priority: normal
- depends_on: [T-ARC-01]
- touches:
  - `packages/translate/src/carrier.ts`
  - `packages/translate/test/carrier.test.ts`
- hub_exclusive: []
- findings: [R04.1]
- decision: [D-28]
- Deletes:
  Nothing yet.
- Tests:
  One test per matrix cell, including the C03.13-16 and C03.38-46 regressions as cells, on hand-built TSIR without Lean.
- Acceptance:
  carrier.test.ts exits 0 and covers every D-28 cell. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-CARR-02: emitExprInner delegates nil test, truthiness, ?? and ?. to carrier.ts

- phase: CARR; lane: translate; size: M; priority: normal
- depends_on: [T-CARR-01, T-TRK-54, T-P6-104, T-P6-105, T-P6-108, T-P6-113]
- touches:
  - `packages/translate/src/expr.ts`
  - `packages/translate/src/carrier.ts`
- hub_exclusive: [packages/translate/src/expr.ts]
- findings: [R04.1, R04.2]
- decision: [D-28]
- Deletes:
  The matching carrier branches in expr.ts. End-to-end snapshots that a carrier cell now covers are replaced, not layered.
- Tests:
  Existing translate tests plus the carrier cells.
- Acceptance:
  gen-corpus-lean --check is byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-CARR-03: Element reads and narrowed reads delegate; unknown-match and typeof-unions ask the carrier

- phase: CARR; lane: translate; size: M; priority: normal
- depends_on: [T-CARR-02]
- touches:
  - `packages/translate/src/expr.ts`
  - `packages/translate/src/carrier.ts`
  - `packages/translate/src/unknown-match.ts`
  - `packages/translate/src/typeof-unions.ts`
- hub_exclusive: [packages/translate/src/expr.ts]
- findings: [R04.1, R04.2]
- decision: [D-28]
- **Commit B fixes:** F-1 (depends_on += T-P6-104)
- Deletes:
  Carrier helpers duplicated in unknown-match.ts and typeof-unions.ts.
- Tests:
  Carrier cells.
- Acceptance:
  The Lean corpus is byte-identical. The emitExprInner line span is recorded. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-CARR-04: Conversions and statements go through the carrier; the expr<->stmt import cycle is gone and the import check rejects it

- phase: CARR; lane: translate; size: M; priority: normal
- depends_on: [T-CARR-03, T-TRK-55]
- touches:
  - `packages/translate/src/convert.ts`
  - `packages/translate/src/stmt.ts`
  - `packages/translate/src/types.ts`
  - `packages/translate/src/expr.ts`
  - `packages/translate/src/carrier.ts`
  - `scripts/check-translate-imports.mjs`
  - `tests/check-translate-imports.test.ts`
- hub_exclusive: [packages/translate/src/expr.ts]
- findings: [R04.1, R04.3]
- decision: [D-28]
- **Commit B fixes:** F-1 (depends_on += T-P6-104)
- Deletes:
  The expr<->stmt mutual imports; carrier helpers in convert/stmt/types.
- Tests:
  The import check rejects a seeded cycle.
- Acceptance:
  check-translate-imports rejects any cycle among translate/src. Carrier mentions outside carrier.ts reach the D-28 target. The corpus is byte-identical. TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-CARR-EXIT: CARR exit: D-28 Verification, structure rules, glossary (carrier)

- phase: CARR; lane: process; size: S; priority: normal
- depends_on: [T-CARR-04, T-ARC-01, T-ARC-02]
- touches:
  - `.tasks/reports/CARR-exit.md`
  - `scripts/structure-rules/D-28.mjs`
  - `.plan/GLOSSARY.md`
- hub_exclusive: []
- findings: []
- decision: [D-28]
- Deletes:
  Nothing.
- Tests:
  Seeded violation: an isNilType call outside carrier.ts.
- Acceptance:
  arch-metrics before/after, including translate expr.ts churn. TSL_CHECK_PROFILE=ci pnpm check exits 0.

## 8. Gap tasks in old epics (Commit A) and ordering (q4)

### 8.1 Gap tasks as decided by the panel

#### T-TRK-51: The FormId sets and form-id branch that grew back in front lowering become catalogue form facts

- Epic TRK; finding C03.1; blocks T-TRK-EXIT: yes
Front matter:
- phase TRK; lane front; size M; priority normal; decision [D-03]; findings [C03.1]; human_gate null;
- depends_on: [] (the front expr.ts hub is held shared, with no wait per §8.1 rule 7);
- touches: packages/front/src/lower/expr.ts (shared), packages/tsir/src/builtins/forms.ts, packages/tsir/test/forms-site-facts.test.ts, tests/builtin-facts-guard.test.ts;
- hub_exclusive: [packages/tsir/src/builtins/forms.ts] (the form row type gains a field).

Scope: front lower/expr.ts:1773 REGEXP_ARGUMENT_FORMS, :1795 RECORD_OBJECT_FORMS, :1798 UNKNOWN_OBJECT_FORMS, :1879 DATE_HOST_STATICS, and the :2120 `selected.form.id === "Array.isArray"` branch. They were added after T-BLT-EXIT by T-P0-45, T-P6-07, T-P6-32 and T-P6-46. They become facts on the catalogue form rows.

Guard: tests/builtin-facts-guard.test.ts has no FormId-set literal and no `form.id ===` outside packages/tsir/src/builtins.

Acceptance: TSIR goldens and corpus byte-identical; TSL_CHECK_PROFILE=ci pnpm check exits 0.

Precedent: T-TRK-47..49.

#### T-TRK-52: Per-form branches in the ownership and lowering passes read catalogue facts

- Epic TRK; finding C03.1; blocks T-TRK-EXIT: yes
Front matter:
- lane front; size M; priority normal; decision [D-03]; findings [C03.1];
- depends_on: [T-TRK-51] (forms.ts and the guard file);
- touches: packages/front/src/ownership/exact.ts, packages/front/src/ownership/realm.ts, packages/front/src/lower/unknown-uses.ts, packages/front/src/lower/receiver-mutation.ts, packages/front/src/lower/visited-set.ts, packages/tsir/src/builtins/forms.ts, tests/builtin-facts-guard.test.ts;
- hub_exclusive: [packages/tsir/src/builtins/forms.ts].

Scope:
- ownership/exact.ts:147 (Object.entries:record);
- ownership/realm.ts:116-117 (Date.new:parse and Date.parse read local time);
- lower/unknown-uses.ts:456 (Array.filter keeps element);
- lower/receiver-mutation.ts:651 (Map.new builder);
- lower/visited-set.ts:136 (Set.new).
Each becomes a catalogue fact, or a named exemption in the guard with a reason when it is a construction-shape match rather than a fact. The guard extends to `form (===|!==) "` in packages/front/src outside builtins.

Acceptance: byte-identical goldens and corpus; TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-TRK-53: Every call form's reference evaluation and SMT encodability are compile-checked total tables; an unclassified form is a tsc error, not a runtime Undecided

- Epic TRK; finding C03.1; blocks T-TRK-EXIT: yes
Front matter:
- lane translate; size M; priority normal; decision [D-03]; findings [C03.1];
- depends_on: [T-P6-107] (claimed, holds model-run.ts; V10);
- touches: packages/translate/src/model-run.ts, packages/smt/src/encode.ts, packages/translate/test/model-run-forms.test.ts, packages/smt/test/encode-rounding.test.ts.

Scope:
- model-run.ts:1219 `switch (form)` with `default: throw new Undecided(... no reference row)` at :1495-1496 (T-OUT-17, 081f438fd, after D-03) becomes `REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable }`, where Undecidable carries a reason;
- smt/encode.ts:165-171 ROUNDING (a partial ReadonlyMap) becomes a total mapped type with an explicit not-encoded marker.
This restores D-03:163 'closed, compile-time-exhaustive tables' and D-03:466.

Plan amendment in the same commit: T-P6-111 (todo, model-run.ts) depends_on += T-TRK-53.

Acceptance:
- deleting any REFERENCE entry fails `pnpm -r exec tsc --noEmit` (shown once);
- the Undecidable count is recorded and does not grow;
- Lean corpus and digest claims unchanged; TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-TRK-54: Per-form branches of translate/src/expr.ts and builders.ts become FACADE row properties

- Epic TRK; finding C03.1, C03.6; blocks T-TRK-EXIT: yes
Front matter:
- lane translate; size M; priority normal; decision [D-03]; findings [C03.1, C03.6];
- depends_on: [] (translate expr.ts is held shared beside the claimed T-P6-104, §8.1 rule 7);
- touches: packages/translate/src/expr.ts (shared), packages/translate/src/facade.ts, packages/translate/src/builders.ts, packages/translate/test/facade.test.ts;
- hub_exclusive: [packages/translate/src/facade.ts] (FacadeRow shape changes).

Scope: translate/src/expr.ts:188 (Date.now clock), :1056 (Array.flat tuple), :1060 (Array.concat tuple), :1108 (Map.new annotation), :1685 (Array.filter / filter:idx narrowing), and builders.ts:52 (Date setters).

Guard (tests/translate-form-guard.test.ts): rg -n 'form (===|!==) "' packages/translate/src outside facade.ts and model-run.ts gives 0.

Acceptance: one facade.test.ts row test per moved property; gen-corpus-lean --check byte-identical; digest claims unchanged; TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-TRK-55: The codec alone decides 'no tsl-value/0 codec'; the oracle, the throw encoder and record fields agree

- Epic TRK; finding C04.2; blocks T-TRK-EXIT: yes
Front matter:
- lane translate; size M; priority critical-path (a disagreement is a spurious DRT divergence); decision [D-04]; findings [C04.2];
- depends_on: [];
- touches: packages/translate/src/codec.ts, packages/translate/src/oracle.ts, packages/translate/src/stmt.ts, packages/translate/src/types.ts, packages/translate/src/regex-term.ts, packages/translate/test/no-codec-agreement.test.ts.

Scope: the three prechecks with different coverage become one call behind ctx.program.facts.codec.form, with one list of reasons:
- oracle.ts:170-173 checks unknown, RegExp, Date and Effect (plus :205 for Effect data);
- codec.ts:263-270 checks record fields for unknown, RegExp, Effect and Date;
- stmt.ts:650 checks RegExp only, before codec.form.
The reason constants are EFFECT_NO_CODEC (types.ts:160), UNKNOWN_NO_CODEC (oracle.ts:164), DATE_NO_CODEC (codec.ts:442) and REGEXP_NO_CODEC (regex-term.ts).

Tests: a probe table over {RegExp, Date, Effect value, Effect Option/Result, unknown} x {parameter, result, thrown value, record field} asserts the same verdict and reason on the oracle path and the throw path.

Acceptance:
- rg -n 'mentions(RegExp|Date|Effect|Unknown)\(' packages/translate/src hits only the owner and the definitions;
- any pre-existing disagreement is listed in the handoff;
- refusal texts byte-identical or justified per R3; corpus and oracle files unchanged;
- node scripts/drt-mutation.mjs --check-fresh exits 0; TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### T-TRK-56: DRT returns input-domain counts only; claims.ts alone spells ASSUMED or validated

- Epic TRK; finding C08.6; blocks T-TRK-EXIT: yes
Front matter:
- lane drt; size S; priority critical-path (claim level); decision [D-08]; findings [C08.6];
- depends_on: [];
- touches: packages/drt/src/schema.ts, packages/cli/src/claims.ts, packages/drt/test/schema-domain.test.ts, packages/cli/test/claims-input-domain.test.ts.

Scope: D-08's Verification row (D-08:388, `grep -rnE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/{smt,drt}/src` finds nothing) fails today at drt/src/schema.ts:140,143,155-160 (InputDomainDischarge.before/after spell "ASSUMED" and "validated"). The draft FINAL listed this as §6(b)3. A failing decision-Verification row is the T-TRK-48 pattern, so it is §6(a). dischargeInputDomain returns {cases, outside, schemaReachable, reason}, and claims.ts's judge maps those counts to the level.

Acceptance: the D-08:388 grep finds nothing; the claims part of the digest is byte-identical; TSL_CHECK_PROFILE=ci pnpm check exits 0.

#### Plan amendment: T-TRK-EXIT depends_on += T-TRK-51..56; status in-progress -> blocked

- Epic TRK; finding (T-TRK-EXIT itself); blocks T-TRK-EXIT: yes
Following T-TRK-EXIT §6(a) and the T-TRK-47..49 precedent (T-TRK-EXIT-programme-exit.md:126-130):
- add a blocker line: 'Blocker: T-TRK-51..56 (C03.1, C03.6, C04.2, C08.6 regrowths found by the architecture review of 2026-12-23). Unblocking condition: all six done.';
- when it resumes, FINAL.md §6(b) lists candidates 7 and 8 as next-review cards, and notes that draft §6(b)1 (nesting limits) is stale: T-P6-82 (6ac5e6df9) replaced the depth cutoffs with RelatedPairs at ownership/exact.ts:626.
The owner wf137-impl-T-TRK-EXIT keeps the claim. Its draft FINAL.md stays on branch tsl/T-TRK-EXIT-programme-exit.

### 8.2 Ordering (steps 0 to 9)

Binding constraints:
- dev speed first: T-P6-114..119 before feature waves; the paused tasks resume afterwards;
- waves of at most 4 tasks, and no wave while a full check runs;
- at most 16 agents and load at most 24;
- hub cap 2, an exclusive holder excludes all others, and no two exclusive holders in one train (§8.1 rules 1 and 5);
- one ci full check per train of at most 4 branches (§9.1).

Step 0. Commit A, a plan commit made now under the §5 lock with `npx vitest run tests/check-plan.test.ts` run first. It needs no tooling change, because all ids are valid today:
(a) File T-TRK-51..56 in TRK (decisions D-03, D-04 and D-08 exist; they cite existing finding ids).
(b) T-TRK-EXIT: depends_on += T-TRK-51..56, status blocked, plus the blocker line.
(c) T-P6-119 plan(amend): remove packages/front/test/lower-panic.test.ts from touches and from the Why paragraph ('superseded by T-PAN-01/02, which make panic safety structural and delete the line-keyed sweep'). The other five slow files (verify, report, oracle, pipeline, name-capture) stay.
(d) T-P6-111: depends_on += T-TRK-53.
(e) File .plan T-P6-121: check-plan programmes; lane process; size M; depends_on [T-P6-115, T-P6-116], because all three touch .plan/PROTOCOL.md. Touches: scripts/check-plan.mjs, tests/check-plan.test.ts, .plan/PROTOCOL.md, .tasks/README.md. Its tests must prove:
   - an uncovered R finding fails;
   - an R closer missing from T-ARC-EXIT's closure fails;
   - T-TRK-EXIT still covers every B/T/C finding;
   - an open programme-2 task does not enter T-TRK-EXIT's V5 closure, and a done T-TRK-EXIT stays valid next to open R closers;
   - an unknown epic is still rejected;
   - `--check-trackers` exits 0 on main.

Step 1. Dev-speed waves (unchanged):
- T-P6-114 and T-P6-115 are claimed.
- Next wave: T-P6-116, T-P6-118, T-P6-119 (amended), plus T-TRK-56 (drt/cli, disjoint).

Step 2. Next wave: T-P6-121, then resume the paused tasks T-P6-103, T-P6-104 and T-P6-107. T-P6-03b follows in the next wave to keep waves at 4 or fewer.

Step 3. Commit B, after T-P6-121 merges. One plan commit containing:
- D-23..D-28 (decided);
- a forward pointer line at D-09:344 ('Superseded in part by D-24');
- a pointer in D-03 §Decision to D-25;
- FINDINGS-R2.md;
- the six epic READMEs and every task above;
- T-P6-120 plan(amend): drop lower-panic.test.ts and its step 3, depends_on += T-PAN-02;
- T-P5-EXIT: depends_on += T-FORM-07.
Run tests/check-plan.test.ts and `node scripts/check-plan.mjs --check-trackers` before committing.

Step 4. The dev-speed tail, as the first programme-2 wave, before any new feature wave:
- T-PAN-01 (after T-P6-103; no hub);
- T-ARC-01;
- T-TRK-53 (after T-P6-107);
- T-TRK-55.
Then T-PAN-02, which deletes the ~800 s file, together with T-TRK-51 (forms.ts exclusive), T-TRK-54 (facade.ts exclusive, translate expr shared) and T-ORCL-01.

Candidate 1 vs T-P6-119: SUPERSEDE the lower-panic part of T-P6-119 by plan amendment. Do not merge the tasks and do not add a dependency between them.
- Sharding a file that T-PAN-02 deletes two waves later is wasted work.
- A .tasks task cannot fulfil part of a .plan task.
- T-P6-119 keeps its other five slow files, so its dev-speed value stays.
- T-P6-120 is ordered after T-PAN-02 and no longer edits the file.

Step 5. Feature work resumes alongside, with T-P6-105, 106, 108, 113 and 120 at claim time. Then:
- T-TRK-52 (after T-TRK-51);
- T-PAN-03 (after T-PAN-02 and T-P6-120);
- T-ORCL-02 and T-ORCL-03.
T-TRK-EXIT resumes when T-TRK-51..56 are done. T-ARC-02 follows it.

Step 6. PAN-04 and PAN-05 run in parallel after PAN-03 (no hubs). VERD-01 follows PAN-04 (module.ts). CARR-01 (a new file) can run any time after ARC-01.

Step 7. The exclusive windows on front lower/expr.ts are serial and never in one train: T-PAN-06, then T-VERD-02, then T-FORM-04, T-FORM-05, T-FORM-06, T-FORM-07. T-TRK-51 holds the hub shared and precedes T-PAN-06. Feature tasks on that hub (T-P6-108) are scheduled between windows.

Step 8. The other hubs:
- forms.ts exclusive: T-TRK-51, then T-TRK-52, then T-FORM-01;
- facade.ts exclusive: T-TRK-54, then T-FORM-02;
- translate expr.ts exclusive: T-CARR-02, T-CARR-03, T-CARR-04, only after T-P6-104, 105, 108 and 113 are done.
If the §8.1 rule 6 kill switch trips, the cap drops to 1 and these orders are unchanged.

Step 9. VERD-03 and VERD-04 follow VERD-02. FORM-07 waits for VERD-04 (module.ts). FORM-08 then the epic EXITs. T-ARC-EXIT comes last.

**Changed by the challenge (fix F-6):** step 0(c) is not applied. `packages/front/test/lower-panic.test.ts` stays in T-P6-119, limited to: measure, share the per-fixture extraction, then shard, with no assertion removed. The 'superseded by T-PAN-01/02' argument of step 4 and of 'Candidate 1 vs T-P6-119' is withdrawn: T-PAN-02 depends on a paused feature task and on Commit B, so the dev-speed win would wait; step 1 of T-P6-119 (share one run among the tests that only read it) also benefits T-PAN-02's fault sweep. Step 4's label 'the dev-speed tail' for T-PAN-01 is withdrawn too.

## 9. Challenge: blocking fixes that apply to Commit B

The challenge's verdict was **accept-with-fixes**. Each fix below is applied in Commit B; the evidence is the challenger's, at `3adfc98b2`.

### F-1. Direct V10 edges to in-flight `.plan` tasks

V10 needs a direct `depends_on` entry (`scripts/check-plan.mjs:709-717`: `(task.depends_on ?? []).includes(inFlight.id)`); the transitive closure does not count, and `orderingOverlaps` (`:388-391`) counts a hub as soon as one side lists it in `hub_exclusive`. Add: T-P6-103 to T-PAN-05 (map-type.ts, context.ts), T-PAN-06, T-VERD-02, T-FORM-04, T-FORM-05, T-FORM-06, T-FORM-07 (front `lower/expr.ts` exclusive); T-P6-104 to T-CARR-03 and T-CARR-04 (translate `expr.ts` exclusive; only T-CARR-02 has one); T-P6-107 to T-FORM-03 (`model-run.ts`). Run `node scripts/check-plan.mjs --check-trackers` on the Commit B tree before committing. Re-check at Commit B which `.plan` tasks are then claimed, in progress or in review: the list above is the state of 2026-12-24.

### F-2. Claim-time edges for the scheduled feature tasks

Claiming a todo `.plan` feature task makes every todo programme-2 task that touches the same non-shared file, or a hub it holds exclusively, a V10 error, so the claim commit fails check-step 10. Pairs: T-P6-106 (`module.ts`, `types/collect.ts`) vs T-PAN-03, T-PAN-04, T-PAN-05, T-VERD-01, T-VERD-04, T-FORM-07; T-P6-120 (`module.ts`) vs T-PAN-04, T-VERD-01, T-VERD-04, T-FORM-07; T-P6-108 (`map-type.ts`, front `expr.ts`, translate `expr.ts`, `typeof-unions.ts`) vs T-PAN-05, T-PAN-06, T-VERD-02, T-FORM-04..07, T-CARR-03, T-CARR-04; T-P6-105 and T-P6-113 (translate `expr.ts`) vs T-CARR-03, T-CARR-04. T-P6-111 (`model-run.ts`) vs T-FORM-03 is already an edge. Add an edge for every pair at filing: either the `.tasks` task depends_on the `.plan` task (matching the intended order 'features first, then the CARR/FORM/VERD windows'), or the `.plan` task depends_on the programme-2 task where the refactor goes first. Prove it with a check-plan dry run that flips each of those `.plan` tasks to claimed (with `claimed_at` set).

### F-3. T-VERD-02 depends_on T-TRK-52 (V8)

Both touch `packages/front/src/ownership/exact.ts` (T-TRK-52 at :147, T-VERD-02 at :1248 `ARGUMENT_NARROWINGS`), and neither reaches the other: VERD-02's closure is VERD-01 → PAN-04 → PAN-03 → {PAN-02 → PAN-01 → T-P6-103, T-P6-120} plus PAN-06 → {PAN-04, TRK-51}. `check-plan.mjs:687-697` reports 'unordered overlap … (D-01 V8)'. Fix: T-VERD-02 depends_on += T-TRK-52.

### F-4. T-VERD-04: explicit files, order, acceptance

The glob `packages/front/test/**` overlaps (V8) FORM-04/05 (`form-lowering.test.ts`, `lower-expr.test.ts`) and FORM-06 (`library-registry.test.ts`), which reach VERD-02 but not VERD-04; and (V10, immediate and permanent while D-21 holds) the claimed mutation tasks T-P2-124, T-P2-135, T-P2-151, T-P2-152 (`packages/front/test/mutation-*…*.test.ts`). `rg -l` shows two translate tests also use the flags: `packages/translate/test/literal-node-text.test.ts` and `local-builder-rebinding.test.ts`, not in touches. The acceptance `rg 'TEST ONLY' packages/front/src` finds nothing would also need a third flag the plan never names, `reportOwnershipOnly` at `extract.ts:95-100` (T-P3-08); the cited 'extract.ts:94-98' straddles `keepReceiverMutation` (:92-94) and `reportOwnershipOnly` (:95-100); `module.ts:128` says `keepEffectComputations` has had no effect since T-P5-03b. Fix: replace the glob with the explicit `rg -l` file list (about 16 front tests, plus fixture inputs if edited, plus the 2 translate tests); add depends_on T-FORM-06, or order FORM-04..06 after VERD-04; either add `reportOwnershipOnly` to R03.4 and the deletes list, or narrow the acceptance grep to the two named flags.

### F-5. T-FORM-05 acceptance scope

`rg -n 'ref\.owner ===' packages/front/src/lower/expr.ts` also hits :2169 (the GLOBAL_OWNER TSL-E214 refusal inside `lowerCall`) and :4256 (the Array instance check, outside `lowerCall`). Neither is in FORM-04 or FORM-05 deletes, nor in R02.1's evidence (:1979, 2014, 2109, 2124, 2132, 2151, 2155, 2163). Fix: either add :2169 and :4256 to R02.1 and to the FORM-05 deletes, or scope the acceptance grep to the `lowerCall` span measured by arch-metrics.

### F-6. lower-panic.test.ts stays in T-P6-119; T-PAN-01 depends on it

The plan's step 0(c) took the ~800 s file out of the dev-speed task, so the win would wait for a feature task and two refactors (T-PAN-02 → T-PAN-01 → T-P6-103, a paused feature task; both PAN tasks filed only in Commit B, after T-P6-121, after T-P6-115 and T-P6-116). Fix, applied in Commit A: T-P6-119 keeps the file, limited to measure, share the per-fixture extraction, then shard, with no assertion removed. In Commit B: T-PAN-01 depends_on += T-P6-119 (both edit the file); T-PAN-02 deletes the shards and lists them in its touches when filed; the T-P6-120 amendment stays (drop the file and its step 3, depends_on += T-PAN-02).

Verbatim blocking issues of the challenge (for audit):

1. **Issue.** V10 errors at Commit B. Several programme-2 tasks touch files that in-flight .plan tasks hold, but they reach those tasks only transitively. V10 needs a direct depends_on entry.
   - **Evidence.**
     scripts/check-plan.mjs:709-717 requires `(task.depends_on ?? []).includes(inFlight.id)`; the transitive closure does not count. In-flight now: T-P6-103 (claimed) touches front lower/expr.ts (shared), types/map-type.ts and types/context.ts. T-P6-104 (claimed) touches translate/src/expr.ts. T-P6-107 (claimed) touches model-run.ts. Step 2 resumes all three before Commit B, so they are very likely still in flight when Commit B lands. orderingOverlaps (:388-391) counts a hub as soon as one side lists it in hub_exclusive. The failing tasks:
     - T-PAN-05: map-type.ts and context.ts vs T-P6-103; its depends_on is only T-PAN-03.
     - T-PAN-06, T-VERD-02, T-FORM-04, T-FORM-05, T-FORM-06, T-FORM-07: each holds front expr.ts exclusively and has no direct edge to T-P6-103.
     - T-CARR-03, T-CARR-04: hold translate expr.ts exclusively, no direct edge to T-P6-104 (only T-CARR-02 has one).
     - T-FORM-03: model-run.ts, no direct edge to T-P6-107.
   - **Fix.**
     Add the direct edges:
     - T-P6-103 to PAN-05, PAN-06, VERD-02 and FORM-04..07;
     - T-P6-104 to CARR-03 and CARR-04;
     - T-P6-107 to FORM-03.
     Run `node scripts/check-plan.mjs --check-trackers` on the Commit B tree before committing.
2. **Issue.** Claiming the scheduled feature tasks will break the gate. When step 5 claims a todo .plan feature task, every todo programme-2 task that touches the same non-shared file, or a hub it holds exclusively, gets a V10 error. So the claim commit fails check-step 10.
   - **Evidence.**
     - T-P6-106 (todo; module.ts, types/collect.ts) vs PAN-03, PAN-04, PAN-05, VERD-01, VERD-04, FORM-07.
     - T-P6-120 (todo; module.ts) vs PAN-04, VERD-01, VERD-04, FORM-07.
     - T-P6-108 (todo; map-type.ts, front expr.ts, translate expr.ts, typeof-unions.ts) vs PAN-05, PAN-06, VERD-02, FORM-04..07, CARR-03, CARR-04.
     - T-P6-105 and T-P6-113 (translate expr.ts) vs CARR-03 and CARR-04.
     - T-P6-111 (model-run.ts) vs FORM-03, which does depend on it directly; that pair is fine.
     Step 5 explicitly runs T-P6-105, 106, 108, 113 and 120 while these programme-2 tasks are still todo.
   - **Fix.**
     At filing, add an edge for every such pair. Either the .tasks task depends_on the .plan task (matching the intended order 'features first, then the CARR/FORM/VERD windows'), or the .plan task depends_on the programme-2 task where the refactor should go first. Prove it with a check-plan dry run that flips each of those .plan tasks to claimed.
3. **Issue.** V8 unordered overlap: T-TRK-52 and T-VERD-02 both touch packages/front/src/ownership/exact.ts, and neither reaches the other.
   - **Evidence.**
     T-TRK-52 touches ownership/exact.ts (:147, Object.entries:record). T-VERD-02 touches ownership/exact.ts (:1248, ARGUMENT_NARROWINGS). VERD-02's closure is VERD-01 → PAN-04 → PAN-03 → {PAN-02 → PAN-01 → T-P6-103, T-P6-120} plus PAN-06 → {PAN-04, TRK-51}, which never reaches TRK-52. TRK-52 depends only on TRK-51. check-plan.mjs:687-697 reports 'unordered overlap ... add a depends_on edge (D-01 V8)'.
   - **Fix.**
     T-VERD-02 depends_on += T-TRK-52.
4. **Issue.** T-VERD-04's glob touches `packages/front/test/**` overlaps unordered tasks and in-flight claims. The glob also misses files the task must edit, and its acceptance cannot be met within its scope.
   - **Evidence.**
     V8: pathsOverlap (:314-323) matches the glob against FORM-04/05 (form-lowering.test.ts, lower-expr.test.ts) and FORM-06 (library-registry.test.ts). Those tasks reach VERD-02 but not VERD-04, and VERD-04 does not reach them.

     V10: the glob also overlaps the claimed mutation tasks T-P2-124, T-P2-135, T-P2-151 and T-P2-152 (`packages/front/test/mutation-*…*.test.ts`). These stay claimed while D-21 holds, so the error is immediate and permanent.

     Scope: rg -l shows two translate tests also use the flags, packages/translate/test/literal-node-text.test.ts and local-builder-rebinding.test.ts, and they are not in touches.

     Acceptance: `rg 'TEST ONLY' packages/front/src finds nothing` would also need a third flag the plan never names, `reportOwnershipOnly` at extract.ts:95-100 (T-P3-08). The cited 'extract.ts:94-98' straddles keepReceiverMutation (:92-94) and reportOwnershipOnly (:95-100). module.ts:128 also says keepEffectComputations has had no effect since T-P5-03b.
   - **Fix.**
     - Replace the glob with the explicit rg -l file list: about 16 front tests, plus fixture inputs if they are edited, plus the 2 translate tests.
     - Add depends_on T-FORM-06, or order FORM-04..06 after VERD-04.
     - Either add reportOwnershipOnly to R03.4 and the deletes list, or narrow the acceptance grep to the two named flags.
5. **Issue.** T-FORM-05's acceptance cannot be met within its stated deletes.
   - **Evidence.**
     rg -n 'ref\.owner ===' packages/front/src/lower/expr.ts also hits :2169 (the GLOBAL_OWNER TSL-E214 refusal inside lowerCall) and :4256 (the Array instance check, outside lowerCall). Neither is in FORM-04 or FORM-05 deletes, nor in R02.1's evidence list (:1979, 2014, 2109, 2124, 2132, 2151, 2155, 2163).
   - **Fix.**
     Either add :2169 and :4256 to R02.1 and to the FORM-05 deletes, or scope the acceptance grep to the lowerCall span measured by arch-metrics.
6. **Issue.** The plan breaks the owner's dev-speed-first order. It takes lower-panic.test.ts (about 800 s, the single largest per-file cost, added to T-P6-119 on the same day 'so measure it first') out of the dev-speed task. That win then has to wait for a feature task and two refactors.
   - **Evidence.**
     Commit 3adfc98b2 (2026-12-23) added the file to T-P6-119, whose body says 'measure it first'. The plan's step 0(c) removes it. The replacement, T-PAN-02, depends on T-PAN-01, which depends on T-P6-103 (a paused feature task that only resumes after the dev-speed tasks). Both PAN tasks can only be filed in Commit B, after T-P6-121, which itself waits for T-P6-115 and T-P6-116. Step 4 also calls PAN-01 'the dev-speed tail', which it is not. The 'wasted work' argument does not hold: step 1 of T-P6-119 is 'remove the repetition first (share one run among the tests that only read it)', which is cheap and also benefits T-PAN-02's fault sweep.
   - **Fix.**
     Keep lower-panic.test.ts in T-P6-119, limited to measure, share the per-fixture extraction, then shard, with no assertion removed. Add T-PAN-01 depends_on T-P6-119, since both edit the file. T-PAN-02 later deletes the shards; list them in its touches when filing. Keep the T-P6-120 amendment (drop the file, depend on T-PAN-02).

## 10. Challenge: non-blocking notes

### N-1

Verified correct at 3adfc98b2:
- certain( on 494 lines (lower 181, others 204, expr 109; the PAN-04/05 touches cover every file);
- 14 `instanceof CheckerPanicError` sites in 7 files, with literal-range.ts:102 returning undefined;
- 25 `new WeakMap`; 189 refuseExpr(; 6 refuseAfterLowering( in extract.ts;
- module.ts :1576/1592/1595 vs :1812/1821-1824/1826;
- expr.ts :72, :3268 (set), :3304 (declared); exact.ts:1248;
- D-09 :322/:327/:344; D-03 :134/:163/:169/:466/:467;
- FINDINGS C03.1:119, C03.6:124, C04.2:171, C09.5:259;
- D-08:388 fails at drt/src/schema.ts:140,143,154-159;
- model-run.ts:1219 and :1495-1496; smt encode.ts ROUNDING at 165-171;
- translate expr.ts :188/1056/1060/1108/1685 and builders.ts:52;
- oracle.ts:170-173/205, codec.ts:263-270, stmt.ts:650;
- stmt.ts:439/927 call ctx.lean.local before mangleIdent (candidate 8's evidence is indeed false);
- imports at front expr.ts:34/37/38 and translate expr.ts:7 / stmt.ts:10;
- file sizes forms.ts 1631, facade.ts 562, model-run.ts 1590, lower-panic.test.ts 1683.
No id collides: T-TRK-50, D-22 and T-P6-120 are the current maxima; ARC/PAN/VERD/FORM/ORCL/CARR are new codes. Adding T-P5-EXIT → T-FORM-07 creates no cycle; I checked the dependency closures of T-P6-103/104/107/111/120.

### N-2

T-PAN-01's '8 display reads' is too rigid. BARE lists only reads the sweep reached and flagged as message-only. A per-line rg still finds about 60 typeText/symbolName/stringLiteralText reads not wrapped in certain(, in 15 files: origin.ts 5, adapters/effect.ts 4, async.ts 3, call-flows.ts 3, and others. Some are multi-line wraps or UNREACHED entries. After throw-by-default, any of them outside a declaration boundary becomes a whole-run crash (the C09.37 class). Change the acceptance to 'display count equals the inventory's committed lenient list'. Add a third inventory class, 'outside any boundary', with a stop rule: amend touches per §5, or stop under §10.

### N-3

The D-24 records should use the template's front-matter field `reopens:` (.tasks/templates/DECISION.md:9) to name the D-09 parts they overturn, as D-14 does for D-11. A 'Supersedes' body heading alone is not enough. D-23 likewise lists D-01 §6 V5 in `reopens:`.

### N-4

Q5 cites D-14 as a precedent for a panel-decided record. D-14's decided_by is 'human owner (approved 2026-12-01…)'. Use D-15, D-16, D-19, D-20 and D-22 as the precedents instead.

### N-5

Use globs instead of bare directory strings in touches: `packages/tsir/src/builtins/forms/`, `packages/translate/src/facade/`. pathsOverlap (:314-323) treats a bare string as a literal file name, so later tasks that touch files inside those directories are never serialised against them. Write `…/forms/**` and `…/facade/**`; V11 lets a glob through while its directory does not exist yet. Also consider building FORM-01 on the existing append-only `packages/tsir/src/builtins/es/<area>.ts` extension point (PROTOCOL §8 :209) instead of a parallel `forms/<area>.ts` tree.

### N-6

T-ARC-02 touches the placeholder `scripts/check-steps/NN-structure.mjs`. Pick the real number (the steps currently end at 90). A new check step also adds a DoD merge-gate row in spec/process/definitions-of-done.md (PROTOCOL §8), which is append-only; list it in touches.

### N-7

T-TRK-52's extended guard regex `form (===|!==) "` also matches adapters/effect.ts:637 and :953, which test the Effect port form, not a FormId. Name both as exemptions in the filing so the guard does not fail on first run.

### N-8

T-PAN-02 seeds the bounded sweep from the HEAD tree hash. A bug introduced at commit X can then surface only at a later, unrelated commit Y, so the failure is attributed to Y's author (flake-like). Prefer one fixed committed seed, plus an exhaustive run at named gates (PAN-02, PAN-EXIT, and optionally a nightly), or a seed derived from the diff's touched files.

### N-9

Adding T-P5-EXIT depends_on T-FORM-07 makes the whole FORM chain (8 tasks, 4 serial exclusive windows on front expr.ts) a prerequisite of phase P5's exit and therefore of T-P7-01. Say this explicitly in D-25. Alternatively make ADR-EL-016's acceptance a T-FORM-EXIT deliverable, so the P7 start does not wait on a refactor programme.

### N-10

Step 0(b) flips T-TRK-EXIT to blocked from the filing commit while wf137-impl-T-TRK-EXIT owns it and holds a draft branch. The 2026-12-22 precedent had the owner write the blocked handoff itself. Append a handoff-log entry in template form, and expect a rebase conflict on the task file in the owner's branch.

### N-11

Candidate 1 classification: C09.5's text is 'A new caller must remember it, or a native panic escapes' (FINDINGS.md:259). Today a new caller must remember certain(). State plainly in D-24 why this is a new failure mode (a silent fallback) introduced by D-09's decided design, and therefore not §6(a) residue of C09.5. Otherwise a reviewer will read it as a misclassified gap.

### N-12

T-TRK-56 changes the InputDomainDischarge shape in drt/src/schema.ts. If that shape is in the DRT report schema, note the schema or version impact and the non-claims digest change (allowed under R3).

## 11. Risks (synthesis)

1. Tooling first. T-P6-121 changes V5. If the per-programme scope is wrong, finding coverage would silently stop being enforced, which weakens a gate. Its negative tests (listed in q4 step 0) are mandatory. D-23..D-28 and the R-register cannot be committed before it merges, because EPIC_ORDER and FINDING_ID would reject them.

2. D-24 crash surface. Throwing by default enlarges the set of reads that can throw. A read outside every declaration boundary (the C09.37/C09.39 class: module-level collection, effect serviceTable) would turn a fallback into a whole-run crash. That failure is loud, not silent, but it is still a regression. Mitigations:
   - T-PAN-01's inventory;
   - T-PAN-02's property sweep ('extractProgram never throws'), which must include the effect fixtures;
   - T-PAN-03's 14/14 boundary kills;
   - adapter-internal compositions (typeArgumentsOf, mentionsTypeParameter, lazy FactSet members) stay lenient inside the adapter; only the public queries become strict.

3. Coverage between T-PAN-02 and T-PAN-07. Deleting the line-keyed sweep removes per-read exhaustive fault injection from pnpm check. The structural default makes a forgotten wrap harmless, and a seed rotating with the HEAD tree plus exhaustive runs at PAN-02 and PAN-EXIT replace it. Do not shrink PAN-02 to 'delete the file'.

4. Over-refusal under panic. Goldens are byte-identical, so no corpus verdict changes. Re-run the generality census at PAN-EXIT.

5. VERD-01 intentionally changes reported codes for declarations that trip several checks. That means TSIR golden and possibly digest-claims changes, each justified under R3 with a CCR. A verdict change stops the task.

6. Hub contention. Six serial exclusive holds on front expr.ts (PAN-06, VERD-02, FORM-04..07), three on translate expr.ts (CARR-02..04), and the forms.ts and facade.ts chains (TRK-51, TRK-52, FORM-01; TRK-54, FORM-02) will slow P6 features on those hubs. Keep each S/M, schedule between feature waves, never put two holders in one train, and watch the §8.1 rule 6 kill switch.

7. T-TRK-EXIT moves out by about 2-3 waves (T-TRK-51..56; T-TRK-53 waits on the claimed T-P6-107). That is the honest reading of §6(a); tell the owner. Filing candidate 1 as a regrowth instead (proposal 3) would have added 5 more tasks and a decision reversal to the old exit.

8. Double work. T-TRK-53's REFERENCE record and T-TRK-54's FACADE properties are later redistributed into family rows by FORM-02/03. This is accepted, because the gap tasks must restore D-03 so the old programme can close truthfully. Keep them minimal.

9. Programme growth. Programme 1 grew from 83 to 273 findings. D-23's termination rule (new friction goes to the next review, not FINDINGS-R2.md) must be enforced in every epic exit.

10. Measurement noise. Every before/after timing is taken at 1-minute load below 8, with CPU time recorded. 'About 800 s' comes from T-P6-115 under 4-16 workers, not from a committed per-file timing report.

11. Counts move. The certain( split (459/451/8), files per built-in and carrier mentions come from proposal 3 and were not all re-run by the synthesizer. Hot files change daily (front expr.ts: about 107 commits in 30 days), so implementers re-measure at claim time and claim commits narrow globs per §5.1 (e.g. T-VERD-04 test files, the FORM directory touches).

12. Deferring candidate 7 leaves the digest churn, a small dev-speed cost, in place. This is deliberate, to keep the report pin.

## 12. Commit A as filed (2026-12-24)

Filed under PROTOCOL §6 step 5 by the orchestrator, on `main` `3adfc98b2`:
- T-TRK-51..56 in `.tasks/epics/TRK/tasks/`, `relates: [T-TRK-EXIT]`, listed in `.tasks/epics/TRK/README.md`; T-TRK-EXIT depends_on += T-TRK-51..56, `status: blocked` (owner kept: wf137-impl-T-TRK-EXIT), with a handoff entry naming the blocker and the FINAL §6(b) notes (candidates 7 and 8; draft §6(b)1 stale since T-P6-82, 6ac5e6df9).
- T-P6-111 depends_on += T-TRK-53. T-P6-119 keeps `lower-panic.test.ts` (fix F-6) and gains one sentence naming T-PAN-02. T-P6-121 filed (depends_on T-P6-115, T-P6-116; both edit `.plan/PROTOCOL.md`) and added to T-P6-EXIT's depends_on (as T-P6-119 was).
- Differences from §8.1, found while re-verifying at `3adfc98b2`:
  - T-TRK-51: the guard covers `packages/*/src` outside `packages/tsir/src/builtins/`; `es/date-regexp.ts` added to touches (the `DATE_HOST_STATICS` fact may sit on the member rows). The `Array.isArray` branch (`lower/expr.ts:2120`) dates from T-BLT-03, not from a later task.
  - T-TRK-52: three more FormId sets of the same kind, verified: `lower/unknown-uses.ts:54` `INSPECTING_FORMS` (T-P0-45), `:72` `PASSTHROUGH_FORMS` (T-P6-74), `ownership/realm.ts:112` `LOCAL_TIME_FORMS` (`ReadonlySet<string>`, T-P6-54). The guard names `adapters/effect.ts:637` and `:953` (Effect port form) as exemptions (challenge N-7). Touches add `packages/tsir/test/forms-site-facts.test.ts`.
  - T-TRK-54: touches add the guard file `tests/translate-form-guard.test.ts`.
  - T-TRK-56: touches are `packages/drt/src/schema.ts`, `packages/drt/test/schema.test.ts` (the existing `describeDischarge` assertions at :200-257) and a new `tests/claim-level-words-guard.test.ts`; `packages/cli/src/claims.ts` is not changed (`judgeInputDomain`, claims.ts:223-234, already maps the DRT report's counts to the level). Checked for challenge N-12: the DRT report `tsl-drt-report/1` stores `DrtInputDomain` (`run.ts:757-764`), which has no `before`/`after`, so its schema and version do not change; the verify report's `discharge` is built by `claims.judgeInputDomain` (`verify.ts:501`), so the digest is expected byte-identical in both parts (a non-claims change would be allowed under R3 if justified).

Open points for Commit B, found while filing Commit A (not decided by the panel; Commit B settles them):
1. T-ARC-02 deletes 'the T-TRK-51..56 guards' and T-FORM-EXIT deletes 'the T-TRK-51..54 guard tests'. Only one task can delete each file: assign each guard (`tests/builtin-facts-guard.test.ts`, `tests/translate-form-guard.test.ts`, `tests/claim-level-words-guard.test.ts`) to one deleter, and list it in that task's touches.

