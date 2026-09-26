# EL-COMP-008 — TSL diagnostic registry

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-008 |
> | Revision | 1.1 |
> | Effective Date | 2026-09-26 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-26): CCR-EL-100 enforces the TypeScript category boundary: error-category diagnostics emit `TSL-E001`, missing `strict` emits `TSL-E002`, and non-error plugin diagnostics remain advisory. Recommended compiler options are recorded as assumptions rather than refusals. |
> | Change History | 1.0 (2026-09-26): Loader diagnostic block, source-span contract, and stable text format established by CCR-EL-097. |

This document is the allocation authority for `TSL-E###` diagnostics. A code
has one meaning for its lifetime. Producers add a row here in the same change
that begins emitting a code; reserved rows MUST NOT be emitted.

## Source and formatting contract

Every diagnostic contains a repository-relative `/`-separated file path,
UTF-16 `start` and `end` offsets, and one-based `line` and `column` values. The
start points at the first token, excluding leading trivia. Human-facing output
uses this exact shape:

```text
file:line:column: TSL-E### message
```

Messages state what was refused and why. The registered fix hint tells the
author what valid input to write instead. Error-category diagnostics prevent
the affected input from being lowered; advisory diagnostics remain evidence
and do not change the verification verdict, as required by ADR-EL-006.

The project loader MUST classify native TypeScript diagnostics by
`DiagnosticCategory`, not by numeric-code range. Each native error becomes a
`TSL-E001` refusal retaining its TypeScript code and located file span. Warnings,
messages, suggestions, and language-service plugin diagnostics are advisory.
`strict` is required and its absence emits `TSL-E002` at the project config;
missing `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` is recorded
as a `compilerOption` assumption. API-backed checker and program handles are
valid only inside the synchronous project callback; the loader closes their
native process on both normal and exceptional callback exits.

## Loader block (`TSL-E001`–`TSL-E010`)

| Code | Block | Meaning | Example | Fix hint |
| --- | --- | --- | --- | --- |
| `TSL-E001` | loader | The file has an error-category TypeScript diagnostic. | `Type 'string' is not assignable to type 'number'.` | Fix every error-category TypeScript diagnostic before extraction. |
| `TSL-E002` | loader | A required compiler option is missing or disabled. | `strict must be enabled.` | Enable `strict` and every required strictness option in `tsconfig.json`. |
| `TSL-E003` | loader | The selected `tsconfig.json` is missing or invalid. | `Cannot read tsconfig.json.` | Pass an existing, valid `tsconfig.json` file. |
| `TSL-E004` | loader | A requested file is outside the selected TypeScript project. | `src/example.ts is not included by the project.` | Include the file in the selected project or select its owning `tsconfig.json`. |
| `TSL-E005` | loader | Reserved. | — | Do not emit. |
| `TSL-E006` | loader | Reserved. | — | Do not emit. |
| `TSL-E007` | loader | Reserved. | — | Do not emit. |
| `TSL-E008` | loader | Reserved. | — | Do not emit. |
| `TSL-E009` | loader | Reserved. | — | Do not emit. |
| `TSL-E010` | loader | Reserved. | — | Do not emit. |
