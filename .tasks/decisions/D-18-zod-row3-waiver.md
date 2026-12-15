---
id: D-18
title: "H-19: zod's pre-registered core cannot extract; KPI-GATES P6 row 3 is waived for zod only, ADR-EL-006 clause (d) unchanged"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-15 (wf_c500faeb-881): proposers and a judge, under the owner's standing delegation of open gates to an agent panel; open to the human owner's veto"
date: 2026-12-15
epics: []
adrs: [ADR-EL-006]
reopens: ["H-19 row (2026-12-15): its description of option (a) is corrected (the `unknown`-entry premise is true but does not unblock verification)", "T-P6-EXIT acceptance line 'every hard P6 row ✅' (reworded to admit an owner waiver with a recorded reason, PROTOCOL §13)"]
human_gate: H-19
---

# D-18 — KPI-GATES P6 row 3 is waived for zod@ca42965 at the P6 exit; clause (d), D-13 §6, the corpus and row 1 are unchanged

> Resolves [H-19](../../.plan/DECISIONS-NEEDED.md) (option (b), amended; see the 2026-12-15 resolution-log row). Decided by an owner-delegated agent panel (wf_c500faeb-881), **open to the human owner's veto**. The measurement record is [`.plan/reports/P6-generality-c.md`](../../.plan/reports/P6-generality-c.md) (T-P6-03c's report, merged to `main` with this decision, with the panel's substitution appendix).

## Question

H-19 (filed by T-P6-03c): zod's pre-registered core (D-13 §6: `ZodType.safeParse` → `_parse` of `ZodString`, `ZodNumber`, `ZodBoolean`, `ZodLiteral`, with `OK`/`INVALID`) cannot extract. Every `_parse` reads `ParseInput.data: any` or calls `getParsedType(data: any)`, which ADR-EL-006 clause (d) refuses by design (`TSL-E100`, H-14). KPI-GATES P6 row 3 (≥ 3 PROVEN properties per generality library) is hard, and only the owner waives a hard row (PROTOCOL §13). Options: **(a)** keep row 3 hard for zod and file a clause-(d) amendment plus the construct tasks; **(b)** waive row 3 for zod at the P6 exit; **(c)** re-open the corpus choice for library C.

## Facts (2026-12-15, checked by the panel)

| Fact | Source |
|---|---|
| `extract` on zod: 303 declarations, 6 extracted (`OK__null`, `OK__str`, `OK__undef`, `_emojiRegex`, `dateRegexSource`, type `Class`), none in the D-13 §6 core. | `.plan/reports/P6-generality-c.md` |
| Every value reaching `ParseInput.data` is indeed a subset of `unknown`: `safeParse`/`parse`/`safeParseAsync`/`parseAsync` take `data: unknown`; other values reach it through public `_parse`, `ParseInputLazyPath` (`ctx.data[key]`), `ZodEffects` preprocess output, `ZodDefault.defaultValue()`, `ZodPipeline` and coercion writes. | zod@ca42965 sources |
| The bodies use the `any` as an already-narrowed type with no narrowing `tsc` sees: `ZodBoolean._parse` returns `OK(input.data)` as `ParseReturnType<boolean>` (`types.ts:1766`), `ZodString` reads `input.data.length` (`types.ts:694`), `ZodNumber` compares `input.data < check.value`. The only guard is the runtime tag `getParsedType(input.data)` (`util.ts:166`). | zod@ca42965 sources |
| Retyping the four written-`any` sites of the parse input as `unknown` (`parseUtil.ts:62`, `parseUtil.ts:67`, `types.ts:63`, `util.ts:166`) takes `tsc` from **0** errors to **85** (76 in `types.ts`, 9 in `util.ts`). | panel substitution measurement, reproduced by the plan editor; appendix of the report |
| On objects, `getParsedType` reads `data.then` (`util.ts:194`), so a throwing getter or a Proxy makes `safeParse` throw. The failure path calls user and global error maps (`let overrideErrorMap` in `errors.ts`, set by `setErrorMap`, is mutable module state), and `handleResult` throws when no issue was recorded. `TsLean.Unknown` (`lean/TsLean/Value.lean:365`) models objects as plain field lists, with no getters or proxies. | zod@ca42965 sources; `lean/TsLean/Value.lean` |
| zod is 288 of the 525 TSL-C3 denominator declarations (about 55 %), 20 end to end (6.94 %); std-semver is 89 and tempo 148. | census (T-P6-29 / T-P6-33 definition) |

## Decision

1. **Option (b), amended.** KPI-GATES P6 row 3 (demo properties) is waived for **zod@ca42965 only**, at the P6 exit, under the conditions below. Options (a) and (c) are rejected for P6.
2. **Scope of the waiver.** It covers only P6 row 3 for zod@ca42965. Row 1 (TSL-C3 ≥ 60 %, hard, H-15) and row 5 (refusal transparency) stay as they are. H-19 must not be cited as a waiver or re-baseline of row 1.
3. **zod stays scored.** All of its refusals stay in the TSL-C3 denominator: today 288 of 525 declarations, 20 end to end, 6.94 %. Nothing is excluded or reclassified, and no "any-free core" denominator is introduced.
4. **D-13 §6 stays unchanged.** No substitute property is chosen after seeing extraction results. The extracted `OK__null`/`OK__str`/`OK__undef` instances and the two regex-source constants are never counted as demo properties.
5. **The measurement is the record.** `.plan/reports/P6-generality-c.md` (branch `tsl/T-P6-03c-generality-proofs-c`, commit `5a334b399`) is brought to `main` by this decision's plan commit, before T-P6-03c changes status, with the panel's substitution measurement as an appendix.
6. **T-P6-03c is `dropped`**, not `done`, with the reason (H-19 (b), this record) and the report linked in its handoff log. The same plan commit removes it from T-P6-EXIT's `depends_on` (PROTOCOL §4: dependents are re-planned) and adds explicit instructions to T-P6-EXIT.
7. **The waiver depends on re-measurement.** T-P6-EXIT re-runs `ts-lean extract` on zod at the exit commit and puts the core table in the exit report. If any D-13 §6 core declaration (`safeParse`/`_parse` of `ZodString`/`ZodNumber`/`ZodBoolean`/`ZodLiteral`, `OK`/`INVALID`) extracts by then, **the waiver lapses** and ≥ 3 PROVEN properties are owed.
8. **Reporting.** The exit report shows row 3 as "waived by owner (H-19)" for zod, with the reason, not as a pass: zod's parse core is refused by design under ADR-EL-006 clause (d) (written `any`), and the core also needs out-of-subset constructs. T-P6-EXIT's acceptance line "every hard P6 row ✅" is reworded to "✅ or owner-waived with recorded reason (PROTOCOL §13)". The DECISIONS-NEEDED resolution row carries the same reason.
9. **Option (a) corrected; the finding is kept.** The H-19 row's description of (a) is corrected in the resolution log (see Soundness risks, first item). The "any-tag narrowing" pattern is kept as a real generality finding, filed as a post-P6 research/ADR-candidate item ([T-P8-03](../../.plan/phases/P8-heap/tasks/T-P8-03-tag-correlated-any-narrowing-memo.md)), not P6 work and not a T-P6-EXIT dependency. H-14 stays closed for P6.
10. **Row 1 arithmetic is stated, not waived.** T-P6-EXIT's instructions state zod's weight on row 1: even at 100 % end to end for std-semver (89) and tempo (148), the corpus needs 315/525 (60 %), so zod must reach at least 78/288 (about 27 %); with realistic coverage of the other two it needs about 50-60 %. If row 1 fails at exit, that is a new owner gate, filed separately and not folded into H-19.

## Rejected

- **Option (a)** (keep row 3 hard for zod; amend clause (d) for written `any` fed from `unknown`, plus construct tasks). The premise is true, but it does not unblock verification: the bodies would not typecheck with `unknown` (0 → 85 `tsc` errors). The amendment (a) really needs is the gradual `dyn`/JsValue type with tag-correlated casts, which H-14 rejected for P6, so (a) reopens a closed soundness line rather than making a narrow amendment. Its cost, for 3 demo properties on one library, is one XL soundness change plus 8-9 construct tasks, several XL in the ownership area (see "Costed construct list"). The H-17/D-17 precedent backed doing the work because it added sound, explicit realm assumptions inside existing policy; here the blocker is the policy itself (clause (d)), so that precedent does not carry over.
- **Option (c)** (swap library C). Swapping after seeing zod fail is the result-driven selection D-13 (Rationale, Open risks) was written to prevent; valita and jsonc-parser were measured before the rule, so choosing one now would be biased.

## Soundness risks (accepted, with mitigations)

- **Option (a) was framed wrongly in the H-19 row.** Every value reaching `ParseInput.data` is a subset of `unknown`, but the bodies use the `any` as an already-narrowed type guarded only by `getParsedType`'s runtime tag, which `tsc` cannot see. Retyping `any` as `unknown` makes these bodies fail `tsc`. Mitigation: the correction is recorded in the resolution log and in the report appendix; H-14 stays closed for P6.
- **D-13 §6.1/§6.4 as written (`success ↔ typeof x === "string"`) is false in real JS without hypotheses.** A throwing getter or Proxy on `then` makes `safeParse` throw; the failure path calls user and global error maps (mutable module state) and `handleResult` throws when no issue was recorded; `TsLean.Unknown` has no getters or proxies. Mitigation: any future attempt states explicit hypotheses openly (plain-data input, error maps that do not throw); recorded in T-P8-03 and in the D-13 note.
- **KPI dodge through scope creep** (using H-19 to soften row 1, marking T-P6-03c `done`, dropping zod from the denominator). Mitigation: decisions 2, 3 and 6 forbid all three; T-P6-EXIT states the row-1 arithmetic and a row-1 failure is its own gate.
- **Option (c) selection bias.** Rejected above.

## Costed construct list (reference only; not filed for P6)

These are **not** filed as P6 tasks because of H-19. If row-1 work later targets zod's declarations, they are filed under row 1's own analysis.

1. Clause-(d)/gradual-type ADR amendment plus front, translate and proof support (XL; contradicts H-14).
2. Instantiation of the generic abstract base with defaulted type parameters, `ZodType<Output = any, Def, Input = Output>` (TSL-E122/E107/E121 heritage; L).
3. Classes with mutable fields, `ParseStatus` and `ParseInputLazyPath` with getter caching (TSL-E121/E311; L).
4. Mutation of a shared aliased array, `ctx.common.issues.push` (TSL-E103; L-XL, ownership).
5. Writes to a parameter object, `input.data = String(...)` in the coercers (M-L).
6. Mutable module state read on the failure path, `overrideErrorMap`/`setErrorMap` (TSL-E244; M).
7. About 25 `this.m = this.m.bind(this)` rebindings in the constructor, plus the field initializer `spa = this.safeParseAsync` (M-L).
8. Object-literal getter with `(this as any)._error` caching in `handleResult`, plus `ZodError extends Error` (M).
9. Throw paths and calls to user error-map callbacks (M).

## Consequences for the plan

- **DECISIONS-NEEDED:** H-19 resolved (option (b), amended); resolution-log row 2026-12-15 with the reason, the conditions and the corrected description of (a).
- **Report:** `.plan/reports/P6-generality-c.md` lands on `main` (from `5a334b399`) with the substitution appendix.
- **T-P6-03c:** `status: dropped`, owner and `claimed_at` cleared, `human_gate: null`; handoff entry citing this record. Its worktree `../tsl-T-P6-03c` and branch stay.
- **T-P6-EXIT:** `depends_on` −= T-P6-03c; instructions += the zod core re-measurement with the lapse condition, row 3 reported as owner-waived for zod (rows 3a/3b normally for std-semver and tempo), zod's row-1 share and the 78/288 floor; acceptance line reworded.
- **KPI-GATES P6:** a note under the table: row 3 waived for zod@ca42965 by H-19 (owner-delegated panel), threshold unchanged for the other libraries, row 1 not affected.
- **D-13 §6:** an appended zod note (the text above it is unchanged).
- **New task:** [T-P8-03](../../.plan/phases/P8-heap/tasks/T-P8-03-tag-correlated-any-narrowing-memo.md), research memo / ADR candidate "Tag-correlated narrowing of written `any` (zod `getParsedType` pattern)", depends on T-P6-EXIT, not a P6 exit dependency.
- **Not edited:** PRD.md, ADR-EL-006, PROTOCOL.md, `docs/tslean-specforge-gsd.html`, the zod fixture.

## Verification

- `git show <this commit>:.plan/reports/P6-generality-c.md` contains the branch report byte-equal above its appendix.
- T-P6-EXIT's exit report contains zod's core table at the exit commit; if any core declaration extracts, row 3 for zod is reported as owed, not waived.
- T-P6-EXIT's exit report shows row 3 for zod as "waived by owner (H-19)" with the reason, and row 1 measured on the full scored corpus with zod's 288 declarations in the denominator.
