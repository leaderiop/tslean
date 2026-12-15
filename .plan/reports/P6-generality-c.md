# P6 generality library C: zod, measurement before proofs (T-P6-03c)

> **Task:** [T-P6-03c](../phases/P6-generality/tasks/T-P6-03c-generality-proofs-c.md) · **Library:** zod, `colinhacks/zod@ca42965` (D-13, H-14; vendored by T-P6-01b at `fixtures/generality/zod@ca42965`, gate config: both clause-(e) flags off) · **Date:** 2026-12-15 · **Status:** no PROVEN property; the task waits on human gate H-19 ([DECISIONS-NEEDED](../DECISIONS-NEEDED.md))

## Command

```sh
pnpm -s ts-lean extract --project fixtures/generality/zod@ca42965/tsconfig.ts-lean.json --json
```

Run on the branch `tsl/T-P6-03c-generality-proofs-c` at `main` `824ab2933` (every `depends_on` done, T-P6-29 included). Exit 1 (refusals present); summary line `extract: 303 declarations, 6 extracted, 176 refused, 214 error diagnostics`. Outcomes: 176 refused, 106 type-only, 15 re-exports, 6 extracted. The fixture is unchanged (D-13 C6).

The 6 extracted declarations are `OK__null`, `OK__str`, `OK__undef` (the monomorphic instances of `parseUtil.ts#OK`, `(value) => ({ status: "valid", value })`), the two regex-source constants `_emojiRegex` and `dateRegexSource`, and the type `Class`. None of them is in the D-13 §6 core, and a property of `OK` is the definition read back (the task's Pitfall: no trivial properties).

## The D-13 §6 core, measured

D-13 §6 registered the core `ZodType.safeParse` → `_parse` of `ZodString`, `ZodNumber`, `ZodBoolean`, `ZodLiteral` (`src/types.ts`), with `parseUtil`'s `OK`/`INVALID`. Every declaration on that path is refused:

| Declaration | Outcome | Root cause (first diagnostic) |
| --- | --- | --- |
| `t:helpers/parseUtil.ts#ParseInput` | refused `TSL-E100` | `data: any` (L66), explicit `any`: ADR-EL-006 clause (d), never verified |
| `v:helpers/util.ts#getParsedType` | refused `TSL-E100` | `(data: any)` (L166), explicit `any` |
| `t:types.ts#ParseInputLazyPath` | refused `TSL-E121` | mutable field `parent` (and `_cachedPath`); also `data: any` |
| `t:helpers/parseUtil.ts#ParseStatus` | refused `TSL-E121` | mutable field `value` (`dirty()`/`abort()` write it, TSL-E311) |
| `v:helpers/parseUtil.ts#addIssueToContext` | refused `TSL-E103` | `ctx.common.issues.push(issue)`: mutates a shared context |
| `v:helpers/parseUtil.ts#INVALID` | refused `TSL-E244` | module state `ParseStatus` (not extracted) can write |
| `v:helpers/parseUtil.ts#DIRTY`, `#isValid` | refused `TSL-E122` | generic, no monomorphic call site resolves (callers refused) |
| `t:types.ts#ZodType` (and `safeParse`) | refused `TSL-E122` / `TSL-E107` | generic abstract class with defaulted parameters `Output = any, Def, Input = Output`; the default `any` maps to no verified type |
| `t:types.ts#ZodString`, `#ZodNumber`, `#ZodBoolean`, `#ZodLiteral` | refused `TSL-E121` | heritage from the generic base `ZodType<…>` the record model does not instantiate |
| `v:types.ts#stringType`, `#numberType`, `#booleanType`, `#literalType` | refused `TSL-E213` | consequences: `ZodString.create` etc. are not collected |

Two independent kinds of cause:

1. **Written `any` on the parse input.** `ParseInput.data: any` (`parseUtil.ts:66`), `ParseInputLazyPath.data: any` and `getParsedType(data: any)`; every `_parse` of the four classes reads `input.data` or calls `getParsedType`. Under ADR-EL-006 as amended by H-14 clause (d) these stay refused by design, so no construct task can make the core extract. `safeParse` itself takes `data: unknown`; the `any` is zod's internal carrier.
2. **Constructs not yet in the subset** (each could be filed as a task, none removes cause 1): instantiation of a generic abstract base with defaulted type parameters (`ZodType`), classes with mutable fields (`ParseStatus`, `ParseInputLazyPath`), mutation of a shared context array (`addIssueToContext`, `ctx.common.issues.push`), and the `input.data = String(input.data)` write in the coercing parsers.

The plan predicted cause 1 in the task's 2026-12-01 entries ("if the re-measurement after T-P6-29 confirms it, the case goes to the owner (PROTOCOL §10; hard KPI-GATES P6 row 3), not to a soundness relaxation"). This measurement confirms it.

## Not proven, and why

- D-13 §6.1-§6.4 (`z.string()`, `z.number()` on NaN, `z.literal`, `z.boolean()` through `safeParse`): every property is stated on `safeParse` → `_parse`, refused for both causes above.
- Substitutes from the same upstream tests: none extracts. The extracted `OK__*` instances give only definitional statements; D-13 §6 forbids replacing the registered properties by ones chosen after seeing extraction results.
- DRT TESTED / SMT BOUNDED: not reachable (nothing in the core translates).

The decision this needs (KPI-GATES P6 row 3 is hard, and only the owner waives a hard row, PROTOCOL §13) is filed as H-19 with the options and a recommendation.

## Appendix (2026-12-15): H-19 panel substitution measurement and outcome

> Appended on `main` by the plan commit that records [D-18](../../.tasks/decisions/D-18-zod-row3-waiver.md). The text above is the branch's report (`tsl/T-P6-03c-generality-proofs-c`, commit `5a334b399`), unchanged.

**Question measured.** H-19's option (a) proposed amending ADR-EL-006 clause (d) for written `any` "whose every value comes from an `unknown`-typed entry". That premise is true of zod (`safeParse`/`parse`/`safeParseAsync`/`parseAsync` take `data: unknown`), but it is not what blocks verification. The `_parse` bodies use `input.data: any` as an already-narrowed type, with no narrowing `tsc` can see: `ZodBoolean._parse` returns `OK(input.data)` as `ParseReturnType<boolean>` (`types.ts:1766`), `ZodString` reads `input.data.length` (`types.ts:694`), `ZodNumber` compares `input.data < check.value`. The only guard is the runtime tag `getParsedType(input.data)` (`util.ts:166`).

**Substitution.** On a scratch copy of `fixtures/generality/zod@ca42965` (the fixture itself is unchanged), retype the four written `any` sites of the parse input as `unknown` and run the repository's pinned `tsc` (7.0.2) on `tsconfig.ts-lean.json`:

| Site | Change |
| --- | --- |
| `src/helpers/parseUtil.ts:62` (`ParseContext.data`) | `readonly data: any` → `readonly data: unknown` |
| `src/helpers/parseUtil.ts:67` (`ParseInput.data`) | `data: any` → `data: unknown` |
| `src/types.ts:63` (`ParseInputLazyPath.data`) | `data: any` → `data: unknown` |
| `src/helpers/util.ts:166` (`getParsedType`) | `(data: any)` → `(data: unknown)` |

| Tree | `tsc` errors |
| --- | --- |
| baseline (as vendored) | **0** |
| substituted | **85**: 76 in `src/types.ts`, 9 in `src/helpers/util.ts` |

By code: TS18046 36, TS2345 21, TS2322 12, TS18048 4, TS2339 4, TS2488 3, TS2769 3, TS2407 2. (Measured by the H-19 panel, wf_c500faeb-881; reproduced by the plan editor before this commit with the same four sites and the same counts.)

**Reading.** Retyping `any` as `unknown` makes the parse bodies fail `tsc`, so an amendment of clause (d) limited to "written `any` fed from `unknown`" admits nothing: the bodies rely on tag-correlated narrowing (`getParsedType`'s runtime tag decides the static type), which is the gradual `dyn`/JsValue type with tag-correlated casts that H-14 rejected for P6.

**Outcome.** H-19 is resolved as option (b), amended ([D-18](../../.tasks/decisions/D-18-zod-row3-waiver.md)): KPI-GATES P6 row 3 is waived for zod@ca42965 only, at the P6 exit, and the waiver lapses if any D-13 §6 core declaration extracts at the exit commit (T-P6-EXIT re-measures). zod stays scored in TSL-C3 with every refusal counted (288 of 525 denominator declarations, 20 end to end, 6.94 %); rows 1 and 5 are unaffected. T-P6-03c is `dropped`, and this report is its measurement record. No property listed above is proven, and the extracted `OK__*` instances and regex constants are never counted as demo properties.
