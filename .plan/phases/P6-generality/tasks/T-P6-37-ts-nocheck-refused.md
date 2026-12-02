---
id: T-P6-37
title: "A source file under `@ts-nocheck` is never verified: refuse it"
phase: P6
lane: front
status: review
owner: wf36-impl-T-P6-37
claimed_at: 2026-12-02T13:28:33Z
size: S
priority: normal
depends_on: [T-P6-04]
human_gate: null
touches:
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/ts-nocheck.test.ts"
  - "packages/front/test/fixtures/ts-nocheck/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
ccr: CCR-EL-279
---

# T-P6-37 — a file the checker skips is refused

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-04 (wf25 implementer and reviewer, deviation 5, 2026-12-01); filed by the orchestrator.

## Goal

A TypeScript or JavaScript source file carrying the `@ts-nocheck` pragma is not type-checked, even under `strict` and `checkJs`, so its declarations carry no type guarantee. Today nothing in `packages/front/src` looks at it (only `@ts-ignore`/`@ts-expect-error` are scanned, as trust assumptions in `trust.ts`), so such a file extracts like a checked one. That breaks ADR-EL-006's premise that every extracted declaration comes from a type-valid program. After this task, a project source file under `@ts-nocheck` is refused with a registered TSL code that names the file, and none of its declarations is extracted.

## Instructions

1. Detect the pragma the way the checker does: read TypeScript's own parse of it (`SourceFile.checkJsDirective`, `enabled: false`), not a text scan, so placement and comment forms match what TypeScript skips. Declaration files (`.d.ts`) and files outside the project's sources are out of scope.
2. Choose the refusal level and justify it in the handoff: project-level next to TSL-E007 (T-P6-04's `javaScriptCheckErrors` in `project.ts`) or per module. Register the code in `spec/components/008-tsl-diagnostics.md`, add the rule to `spec/subset/002-supported-subset-v1.md` (TYPE-IN group), and add a CCR line to `spec/README.md`'s Change History cell (append-only).
3. Tests in `packages/front/test/ts-nocheck.test.ts`: a `.ts` and a `.js` (`checkJs: true`) file under `// @ts-nocheck`, with a type error the checker would otherwise report, are refused with the code and file; the same file with `// @ts-check` or no pragma behaves as today; a `@ts-nocheck` that TypeScript ignores (not in the leading comments) is not refused.
4. Census: the generality corpus should not change (`node scripts/tsl-census.mjs --corpus generality --check` exits 0). If it does change, add `.reports/tsl/census/generality/**` to `touches` (§8 R1) and explain it.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/ts-nocheck.test.ts` green
- [x] `npx vitest run packages/front` green
- [x] `node scripts/tsl-census.mjs --corpus generality --check` exits 0
- [x] implementer mutations: removing the check, or inverting `enabled`, fails a test
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- `@ts-ignore`/`@ts-expect-error` (already trust assumptions).
- `allowJs` without `checkJs` (TSL-E007, T-P6-04).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P6-04's review, deviation 5 (the reviewer confirmed it is real and applies to TypeScript files too).

### 2026-12-02T13:58Z · wf36-impl-T-P6-37 · in-progress → review
- Did: `packages/front/src/project.ts` refuses a project source under `@ts-nocheck` with the new loader code `TSL-E008` (`noCheckPragma`, `noCheckErrors`), one diagnostic per such file in program order, located at the pragma comment (span of the comment, file relative to the root), naming the file; ordered after the configuration refusals (E005, E002, E007) and before the checker's E001s. `TSL-E008` registered in `diagnostics.ts` (`CODES`) and `spec/components/008-tsl-diagnostics.md` (row + loader paragraph, rev 1.63); rule TYPE-IN-6 in `spec/subset/002-supported-subset-v1.md` (rev 1.6); CCR-EL-279 prepended to `spec/README.md` (rev 1.279) and cited in both docs' Change History. 51 tests in `packages/front/test/ts-nocheck.test.ts`.
- Refusal level (Instruction 2): **project-level, beside TSL-E007**. Justification: every project error already refuses the whole extraction (`assertTypeValid`/`extractTypeValid`), as a single E001 anywhere does; a per-module refusal would let other modules extract while importing types from a file the checker never checked (the importer's own check reads the unchecked file's declared types as if they were valid), which is the hazard ADR-EL-006 closes. Located at the file's pragma, not the tsconfig, so the user sees which file.
- **Deviation (Instruction 1, keeps the Goal):** the TypeScript 7 API (`typescript@7.0.2`, `typescript/unstable/ast`) does not expose the parser's `SourceFile.checkJsDirective` (the `SourceFile` interface in `dist/ast/ast.d.ts` and the binary AST encoder carry no pragma field; `grep -rn checkJsDirective` over the package finds nothing). So the pragma is read as the parser reads it, with TypeScript's own scanner: `getLeadingCommentRanges(text, 0)` (re-exported from `typescript/unstable/ast/scanner` by the adapter `tsapi.ts`, beside `skipTrivia`; it steps over a shebang) and TypeScript's single-line pragma pattern `^///?\s*@([^\s:]+)` (its `extractPragmas`), case-insensitive name, last `ts-check`/`ts-nocheck` wins. To make "the way the checker does" checkable rather than assumed, the test file carries an **agreement table** (20 placements × .ts/.js = 40 cases): each variant has a type error, and the test asserts that the checker reports it (E001) exactly when the loader does not refuse the file (E008). Covered: `//`, `//@`, `///`, upper case, `: reason`, trailing words, tab, indented, after a line comment and blank line, after a block comment, after a shebang, after a BOM, check→nocheck and nocheck→check (last wins), block comment, JSDoc comment, `@ts-nocheckx`, `// see @ts-nocheck`, after the first statement, no pragma. A future TypeScript that changes its reading fails this table.
- Scope amendment (§6.3): added `packages/front/src/tsapi.ts` to `touches` (one-word re-export: only the adapter may name the `typescript` package, check-front-hygiene). No claimed/in-progress/review task touches it (checked by grep over both roots). `packages/front/test/fixtures/ts-nocheck/**` stays unused: the tests build temporary projects (as `project.test.ts` does), so no fixture and no `fixtures/README.md` provenance row.
- Acceptance:
  - `npx vitest run packages/front/test/ts-nocheck.test.ts` → exit 0, 51 passed
  - `npx vitest run packages/front` → exit 0, 115 files, 7539 passed (579 s, load ~48)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (census unchanged; no generality library carries `@ts-nocheck` in a project source)
  - implementer mutations (each → killing test):
    - M1 drop `...uncheckedSources` (remove the check) → "refuses a .ts/.js file under // @ts-nocheck…", the type-valid-door tests, the placement table (32 failures)
    - M2 invert `enabled` (`name !== "ts-check"`) → "a .ts/.js file under // @ts-check, or with no pragma, behaves as before", "admits a well-typed file under // @ts-check…", the refusal tests
    - M4 drop `.toLowerCase()` → "// @TS-NOCHECK (case)" (.ts, .js)
    - M5 first pragma wins instead of last → "@ts-check then @ts-nocheck", "@ts-nocheck then @ts-check" (.ts, .js)
    - M6 drop the `.d.ts` skip → "a declaration file under @ts-nocheck is out of scope"
    - M7 unanchored pattern `/@([^\s:]+)/` → "not the first word of the comment" (.ts, .js)
    - M8 scan every `//` comment of the text instead of the leading ones → "after the first statement" (.ts, .js)
    - M9 ignore `ts-check` as a directive → "@ts-nocheck then @ts-check (the last wins)" (.ts, .js)
    - M10 drop the outside-root guard → "a file outside the repository root under @ts-nocheck is TSL-E005's, not TSL-E008's"
    - M11 put E008 after the checker's E001s → "reports TSL-E008 after the configuration refusals and before the checker's errors"
    - M3 (drop the `SingleLineCommentTrivia` kind test) survived: equivalent on every input (a block comment's text starts with `/*`, which the `^//` pattern never matches), so the test was **removed** from the code instead of kept as dead code; the code comment says why.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b): no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `schema.ts` or `vitest.config.*` change)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings: stale tracker on the branch by design; V9 overlap with T-P6-21 on `spec/components/008-tsl-diagnostics.md`, an append-only code table, §8); spec: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (275 registered, 275 cited); `node spec/scripts/check-subset-rules.mjs` → exit 0; `npx vitest run packages/translate/test/elaboration-depth-spec.test.ts packages/front/test/diagnostics.test.ts` (readers of the touched spec docs) → 6 passed.
- Pre-review gate (one module at a time, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): `71-census-freshness` → passed; `72-tsir-goldens` → passed; `73-assumptions` → passed; `88-census-generality-fresh` → passed. No corpus or fixture file carries `@ts-nocheck` (grep over `fixtures`, `packages/*/test/fixtures`), so no golden or census output changes; translator/Lean steps (74–76) have no changed input.
- `git diff --stat main...HEAD`: 8 files, all inside `touches` (with the tsapi.ts amendment); no tracker edit on the branch.
- New spawning test files: none (the test reaches no child-process API; `withProject` is reached through relative imports of `src/`, like `project.test.ts`).
- Open: none. On a rebase conflict with T-P6-21 in the 008 Change History or code table, keep both entries (append-only, §8).

