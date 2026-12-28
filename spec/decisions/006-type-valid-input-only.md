# ADR-EL-006: Types are an input: only checked, sound-configured types are evidence; error-category diagnostics refuse; plugin suggestions are advisory
> **Status:** Accepted — accepted at the P0 exit (CCR-EL-130, `.plan/reports/P0-exit.md`); amended 2026-12-01 (H-14, owner-approved; CCR-EL-262), status unchanged.
> **Date:** 2026-09-26
> **Extracted-from:** [EV-05](../../.research/evidence/EVIDENCE-LOG.md#ev-05-the-extractor-accepts-code-that-tsc-rejects) and [EV-20](../../.research/evidence/EVIDENCE-LOG.md#ev-20-semantic-diagnostics-include-effect-language-service-suggestions)
> **Change:** CCR-EL-092, CCR-EL-262 (2026-12-01: the H-14 amendment "Types are an input", clauses (a) to (e); the Decision paragraph rewritten to match; the former title "Only type-valid input is verified: error-category diagnostics refuse; plugin suggestions are advisory; `strict` is required"); CCR-EL-528 (2026-12-28, T-P6-538: clause (b) is decided by the files the program holds, not by the setting `allowJs`)
> **Planned change (CCR-EL-415):** [ADR-EL-018](./018-checked-any.md) (Proposed) narrows clause (d) to the uses of `any` when T-P11-20 lands, and replaces it, with "no dynamic type is added", when T-P13-02 lands. [ADR-EL-023](./023-contracts-with-a-witness.md) (Proposed) changes clause (c) for results of external calls when T-P11-26 lands. Until then this text holds in full.

## Context

The legacy extractor accepts declarations and annotations without consulting the checker. EV-05 found strict type errors in 10 of 47 accepted fixtures, including wrong Effect error channels, unsatisfied service requirements, unsafe indexing, and optional/required mismatches. Proofs over those translations can therefore describe a declared type that the TypeScript program does not inhabit.

Not every diagnostic should block verification. On a type-valid real project, the checker API also returned Effect language-service suggestions in the 377xxx range while `tsc --noEmit` exited successfully (EV-20). Treating every diagnostic as an error would reject clean projects for advisory style or API guidance.

## Decision

The project loader requires every strict-family flag of the TypeScript compiler (`noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictBuiltinIteratorReturn`, `strictPropertyInitialization`, `noImplicitThis`, `useUnknownInCatchVariables`, `alwaysStrict`) for every verified project, and refuses the project configuration when any one of them is off, even when `strict: true` is set. `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are not required at project level; the constructs whose translation depends on them are handled per construct (clause (e) of the 2026-12-01 amendment). Syntactic, binding, and semantic diagnostics in the TypeScript `Error` category refuse affected input before lowering. Diagnostics from plugins and all non-error categories are reported as advisory information and do not change the verification verdict.

```text
DiagnosticCategory.Error          -> refuse before TSIR lowering
Warning/Suggestion/Message        -> retain as advisory evidence
strict-family flag off            -> refuse project configuration (TSL-E002, per flag)
```

The gate uses the pinned compiler's own category and code data; it does not infer severity from numeric ranges or message text. Assertions, unchecked boundaries, and other accepted trust points are handled separately in the assumption register and never used to excuse a type error.

## Alternatives considered

- **Continue syntax-only extraction and trust declared annotations.** This lost because EV-05 demonstrates accepted programs whose declared Effect and object types contradict the checker.
- **Refuse on every diagnostic returned by the API.** This lost because EV-20 shows advisory Effect suggestions coexist with a clean `tsc` result and are not evidence of an ill-typed program.
- **Allow non-strict projects and record one broad assumption.** This lost because unchecked indexed access, optional properties, and nullability directly change runtime cases that the translated model must represent.

## Consequences

**Positive**: verification starts from programs accepted by the configured TypeScript compiler; incorrect annotations and missing strictness cannot silently narrow the modeled behavior; advisory tooling remains usable.

**Negative**: projects must remediate type errors and adopt the required strictness options before verification; some currently accepted fixtures will be refused until fixed.

**Trade-off accepted**: the tool covers fewer inputs initially so that a PROVEN claim is never built on a program the TypeScript checker rejects.

## Amendment (2026-12-01, H-14): Types are an input

> Owner-approved 2026-12-01 (H-14, [DECISIONS-NEEDED](../../.plan/DECISIONS-NEEDED.md); the P6 judge-panel decision, carried with the corpus rule by [D-13](../../.tasks/decisions/D-13-generality-corpus-readmission.md)). Change: CCR-EL-262. The status stays **Accepted**. The code follows in T-P6-26 (clause (a)), T-P6-04 (clauses (b) and (d)) and T-P6-27 (clause (e)); until each lands, this text is ahead of the code, the normal order for an approved amendment.

A checker type is evidence only where the pinned checker actually checked it, and only under a configuration that makes it sound.

**(a) Per-flag strict gate.** The project gate checks each strict-family flag on its own. If any one is off, the gate refuses with `TSL-E002`, naming the flag, even when `strict: true` is set.

**(b) JavaScript sources.** A JavaScript file that the checker did not check refuses the project. (CCR-EL-528: decided by the leader on 2026-12-28 under the owner's standing delegation, reported to the owner; replaces the sentence approved in H-14: "`allowJs` without `checkJs` refuses the project configuration.")

**(c) Accepted type sources.** TypeScript syntax, checker inference inside checked files, and JSDoc in checked JavaScript. A `.d.ts` or `@types` file types only external or ambient boundaries, through the assumption path; it never types an implementation body.

**(d) `any`.** `any` is never verified, whatever its origin (written, JSDoc, `.d.ts`, implicit). The checker's error type is refused with it. `TSL-E100` records the origin.

**(e) `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.** They are not refused at project level and are not an assumption. When a flag is off, the checker types it weakens are not evidence: the result type of an index read (`a[i]`, `o[k]` through an index signature) for the first, the presence/`undefined` distinction of optional properties for the second. Each construct whose translation would rest on such a type is lowered from the model's own semantics or refused at its site with a located code. For an index read the model is option-typed (EL-COMP-014: out of range is `none`); a read whose checker type omits `undefined` and whose use needs the element is refused, unless a later ADR-EL-001 construct discharges an in-range obligation. For an optional property, a key-presence observation (`in`, `Object.hasOwn`, `Object.keys`, spread) on an optional field is refused when `exactOptionalPropertyTypes` is off. When a flag is on, the checker type is evidence. The `compilerOption` assumption is retired: no claim is ASSUMED because of these flags.

No new trust point is created and no dynamic type is added. The rejected alternative above ("Allow non-strict projects and record one broad assumption") now holds construct by construct: the model represents those runtime cases or refuses them; a broad assumption never stands in for them.
