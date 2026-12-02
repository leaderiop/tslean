---
id: T-P6-37
title: "A source file under `@ts-nocheck` is never verified: refuse it"
phase: P6
lane: front
status: done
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

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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


### 2026-12-02T14:09Z · wf36-rev-T-P6-37 · review → in-progress (changes requested)
- Reviewed the diff at 6b4b067c (base 6b271747) against Goal, Instructions, Out of scope and §7. The tracker diff is empty, and every file in the diff is inside `touches`, counting the tsapi.ts amendment, which I accept. Deviation 1 is confirmed: `grep -rln checkJsDirective` over `typescript@7.0.2` finds nothing, and `dist/ast/scanner.d.ts:89` exports `getLeadingCommentRanges`. The refusal level, project-level beside TSL-E007, is well justified. The finding below shows, though, that the pattern taken from TS 5's `extractPragmas` is **not** what the TypeScript 7 (Go) checker does.
- Re-run:
  - `npx vitest run packages/front/test/ts-nocheck.test.ts` → exit 0, 51 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `npx vitest run packages/front` not re-run: the review bounces, so the next review runs it
- Cheap gates (all exit 0):
  - `pnpm typecheck:packages`
  - `node scripts/check-front-hygiene.mjs` (ok)
  - `node scripts/check-plan.mjs` (2 warnings)
  - `check-registries`, `check-links`, `check-ccr` (275/275), `check-subset-rules`
- Reviewer mutations of `project.ts` (each → result):
  - pattern without the optional third `/` → killed (triple slash ×2)
  - `\s*` → ` ?` → killed (tab ×2)
  - `[^\s:]+` → `[^\s]+` → killed (": reason" ×2, program order)
  - column without `+1` → killed (3)
  - span end `+1` → killed (3)
  - only the first leading comment read → killed (9)
  - message names the absolute path → killed (2)
  - drop `...uncheckedSources` → killed (32)
  - **survived:** E008 moved before `...outsideError` (first in the list)
  - **survived:** E008 moved before `...javaScriptErrors`
- Probes at the interface. I extended the agreement table in throwaway copies, which are deleted; each case has a type error, and I recorded checker-reports-E001 against loader-refuses-E008, .ts and .js alike:
  - These agree: CRLF, `/* a */ // @ts-nocheck` on one line, after a `/// <reference lib>` directive, after `"use strict"` (not a pragma), `// @Ts-NoCheck`, `// @@ts-nocheck`, `// @ts-nocheckx`, `// @ts-nocheck-foo`.
  - **These disagree** (checker skips the file, loader admits it): `// @ts-nocheck` followed directly by `=1`, `.`, `,`, `;`, `(x)`, `/x`, `1`, `_`, `$`, `@`, `#`, `'`, `!`, `é`, `*`, `+`, `&`, `?`, `<`, `>`, `` ` ``, `%`, `~`, `|`, `[`, `{`, `\`. In every case the TS 7 checker reports **no** E001 and the loader does **not** refuse.
  - **These disagree the other way** (loader refuses a file the checker checks): `// @ts-nocheck` then `// @ts-check1` or `// @ts-check.`
  - Read empirically, TS 7 ends the pragma name at the first character that is not an ASCII letter or `-`, and does not take `[^\s:]+` as TS 5 does. `ts-nocheckx` and `ts-nocheck-foo` are other names; `ts-nocheck1`, `ts-nocheck.` and `ts-nocheck=1` are `ts-nocheck`.
- Findings (fix all, then re-request review):
  - [ ] **F1 (soundness, blocks):** `SINGLE_LINE_PRAGMA` in `packages/front/src/project.ts` disagrees with the TypeScript 7 checker. Example: `// @ts-nocheck.\nexport const value: number = "x"\n` (and `// @ts-nocheck;`, `// @ts-nocheck(legacy)`, `// @ts-nocheck=1`, `// @ts-nocheck1`, `// @ts-nocheck_`, …). The checker skips the file and the loader does not refuse it, so an unchecked file extracts silently, which is the defect this task exists to close. Make the name end where TS 7 ends it: empirically `[A-Za-z-]+`, so `/^\/\/\/?\s*@([A-Za-z-]+)/`; derive or confirm the exact class against the checker. Update the code comment, which attributes the pattern to `extractPragmas`, the TS 5 regex, and update the TYPE-IN-6 / EL-COMP-008 wording if it states the name's extent.
  - [ ] **F2 (tests for F1):** add the disagreeing placements to the agreement table: `// @ts-nocheck` + `.`, `;`, `=1`, `(x)`, `1`, `_`, `é`; and `// @ts-nocheck\n// @ts-check1` (not skipped). Keep `ts-nocheckx` / `ts-nocheck-foo` (not skipped). This pins the boundary in both directions, so a pattern that is too wide or too narrow fails.
  - [ ] **F3 (ordering, survivors):** the test "reports TSL-E008 after the configuration refusals and before the checker's errors" checks only E001, so E008 moved before E005, E002 or E007 survives, while EL-COMP-008 and the CCR state the order. Pin it as project.test.ts:235 does for E007: for example, `allowJs` without `checkJs` plus a strict flag off plus a `@ts-nocheck` file → `["TSL-E002", "TSL-E007", "TSL-E008", …]`, and E005 before E008.
- Not run because of the bounce: §9 step 5 (rebase, pre-merge gate). Load at review: 42-46 (1-min).

### 2026-12-02T14:35Z · wf36-impl-T-P6-37 · in-progress → review (review findings fixed)
- [x] **F1:** `SINGLE_LINE_PRAGMA` in `packages/front/src/project.ts` is now `/^\/\/\/?[ \t]*@([A-Za-z-]+)/`, derived from probes of the TypeScript 7 checker (a throwaway script in my scratch dir; each case carried a type error, and I compared checker-reports-E001 with loader-refuses-E008). Results:
  - Every printable ASCII character after `// @ts-nocheck`: the checker checks the file after an ASCII letter or `-`, and skips it after any other character (digits, `_`, `:`, punctuation, `é`, NUL, NBSP). So the name is the run `[A-Za-z-]+`, and `ts-nocheck-` is another name.
  - Between `//` and `@` (a second finding, wider than the review's): the checker accepts only spaces and tabs. A vertical tab, form feed, NBSP, U+2003, U+3000, U+1680, U+0085 or BOM there makes it no pragma, while JS `\s` matched most of them. So `\s*` became `[ \t]*`. `////@ts-nocheck` is not a pragma and `/// @ts-nocheck` is, as before.
  - Already in agreement before and after the fix: the comment's own leading blanks (NBSP, VT, FF, U+2003, U+2028, U+0085, double BOM, CRLF), `;` before the comment (not leading), `/* a */ // @ts-nocheck`, a `/// <reference>` before the pragma, and `@ts-check-foo`/`@ts-checkx`/`@ts-checkA` (not `ts-check`).
  - The code comment now describes the TS 7 reading and says how it differs from TS 5's `extractPragmas`. The name's extent is now written into TYPE-IN-6 (`spec/subset/002-supported-subset-v1.md`), EL-COMP-008 (the loader paragraph and the 1.63 Change History entry) and the CCR-EL-279 line in `spec/README.md`. These are this branch's own entries, so revision numbers are unchanged.
- [x] **F2:** the agreement table gained 14 rows × .ts/.js = 28 cases:
  - skipped: `// @ts-nocheck` followed by `.`, `;`, `=1`, `(x)`, `1`, `_` or `é`
  - not skipped: `// @ts-nocheck-foo`, `// @ts-nocheck-` (trailing hyphen), `// @ts-nocheck\n// @ts-check1`, `//\v@ts-nocheck`, `// @ts-nocheck`, `////@ts-nocheck`
  - `// @ts-nocheckx` is kept (not skipped).
- [x] **F3:** two new ordering tests:
  - "reports TSL-E008 after TSL-E002 and TSL-E007, each on its own, and before the checker's errors": `noImplicitAny: false` plus `allowJs` without `checkJs` gives `[TSL-E002, TSL-E007, TSL-E008, TSL-E001 TS2322]`.
  - "reports TSL-E008 after TSL-E005": an outside file plus a `@ts-nocheck` file in the root gives `[TSL-E005 tsconfig.json, TSL-E008 src/input.ts]`.
- Implementer mutations for this round, each → killing test:
  - MF1a: back to the TS 5 pattern `\s*@([^\s:]+)` → 20 failures in the name-boundary rows
  - MF1b: `[ \t]*` → `\s*` → "blank before @: a vertical tab", "a no-break space" (.ts, .js)
  - MF1c: name `[A-Za-z0-9-]+` → "followed by a digit", "@ts-nocheck then @ts-check1" (.ts, .js)
  - MF1d: name `[A-Za-z_-]+` → "followed by _" (.ts, .js)
  - MF1e: name `[A-Za-z]+(?:-[A-Za-z]+)*` → "a trailing hyphen is part of the name" (.ts, .js)
  - MF3a: E008 before E005 → "reports TSL-E008 after TSL-E005"
  - MF3b: E008 before E007 → "reports TSL-E008 after TSL-E002 and TSL-E007…"
  - MF3c: E008 before E002 → same test
  - No survivors.
- Acceptance / pre-review gate:
  - `npx vitest run packages/front/test/ts-nocheck.test.ts` → exit 0, 79 passed (was 51)
  - `npx vitest run packages/front` → exit 0, 115 files, 7567 passed (598 s, load ~45)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → all steps passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → all steps passed
  - Steps 72/73 were not re-run: this round changes only the pragma pattern, and no fixture or corpus file carries `@ts-nocheck`. They passed in the first round.
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b))
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0. A first draft of the comment tripped the `checker.<member>` rule on the text "checker. A", and I reworded it.
  - `node scripts/check-plan.mjs` → exit 0
  - `check-registries && check-links && check-ccr` → exit 0 (275/275)
  - `check-subset-rules` → exit 0
  - `npx vitest run packages/translate/test/elaboration-depth-spec.test.ts packages/front/test/diagnostics.test.ts` → 6 passed
- Diff: inside `touches` (project.ts, ts-nocheck.test.ts, the three spec docs). No tracker edit. No new spawning test file.
- Open: none.

### 2026-12-02T16:35Z · wf36-rev-T-P6-37 · review (approved (train))
- Second review, of the fix round 6f1deb22 (now 5dc1074d after the rebase), against F1–F3 of the first review, Goal, Instructions, Out of scope and §7. All three findings are fixed. The tracker diff is empty. `git diff --stat main...HEAD` shows 8 files, all inside `touches` (with the tsapi.ts amendment). Not a solo exception: no §7 (a)/(b) path, `priority: normal`, not an exit task.
- Deviations:
  - The `\s*` → `[ \t]*` widening of F1 is accepted. I reproduced it independently: `//\v@ts-nocheck`, `// @ts-nocheck`, `//﻿@ts-nocheck`, `//​@ts-nocheck` and `//\0@ts-nocheck` are all checked by the TS 7 checker and admitted by the loader.
  - Steps 72/73 not re-run by the implementer: I re-ran them below.
  - Hygiene rewording: fine.
- Independent agreement probes. These were throwaway test files, now deleted. Each case carries a type error, and I compared checker-reports-E001 with loader-refuses-E008 for .ts and .js. **64/64 agree**:
  - mixed spaces and tabs before `@`, many spaces
  - `// @ts-check @ts-nocheck` (checked) and `// @ts-nocheck @ts-check` (skipped): first `@` of the comment
  - Kelvin sign `@ts-nochecK` (checked), `@ts-nocheckı` (skipped)
  - CR-only, CRLF, U+2028 after the name and before the comment, shebang with CRLF, a tab after the name
  - `@ts-check-` after nocheck (skipped), `@TS-CHECK` after nocheck (checked)
  - `/* x */ // @ts-nocheck`, a pragma between two block comments, after `/// <reference lib>`
  - `@-ts-nocheck`, `@@ts-nocheck`, `@ ts-nocheck`, `// /@ts-nocheck`
  - leading FF, leading NBSP, a BOM after a newline, `;` before the comment
  - `/** @ts-nocheck */`
  - NUL after the name, a 5000-character comment, after 300 line comments
  - Extensions .tsx/.mts/.cts/.jsx/.mjs/.cjs with `// @ts-nocheck`, `// @ts-nocheck.` and no pragma: 18/18 agree.
- Re-run on the rebased tree (base e5725e82):
  - `npx vitest run packages/front/test/ts-nocheck.test.ts` → exit 0, 79 passed
  - `npx vitest run packages/front` → exit 0, 115 files, 7567 passed (612 s, load ~45). This ran on the first rebase (base 38710884). Then `main` moved to e5725e82: T-P0-36 and T-P2-79 add `packages/front/test/loud-emission-failures.test.ts` and touch translate and `vitest.config.ts`. After re-rebasing, I re-ran `npx vitest run packages/front/test/loud-emission-failures.test.ts packages/front/test/ts-nocheck.test.ts tests/vitest-projects.test.ts` → 3 files, 88 passed. No new fixture carries `@ts-nocheck`.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one module at a time: `71-census-freshness` ok, `72-tsir-goldens` ok, `73-assumptions` ok, `88-census-generality-fresh` ok
  - `pnpm check` exits 0 → the merge train (§9.1), not run here
- Reviewer mutations of `project.ts`, independent of the implementer's list (each → result):
  - name class `[a-z-]+` → killed ("// @TS-NOCHECK (case)" ×2)
  - `\/\/\/?` → `\/\/+` → killed ("four slashes" ×2)
  - lazy name `[A-Za-z-]+?` → killed (refusal tests and the table)
  - `[ \t\v]*` → killed ("blank before @: a vertical tab" ×2)
  - `...uncheckedSources` moved before `...strictErrors` → killed ("reports TSL-E008 after TSL-E002 and TSL-E007…")
  - **survived:** `[ \t\f]*` (a form feed admitted before `@`). Not blocking: the loader would then over-refuse `//\f@ts-nocheck`, which the checker checks, and that is the safe direction. The vertical-tab and NBSP rows pin the class, but not a form feed specifically.
- Test mutation: the agreement assertion weakened to `refused` only, with the TS 5 pattern restored → 20 failures. The loader side is pinned on its own; the checker side remains the guard against a TypeScript upgrade.
- Cheap gates on the rebased tree (all exit 0):
  - `pnpm typecheck:packages`
  - `node scripts/check-front-hygiene.mjs` (ok)
  - `node scripts/check-plan.mjs` (warnings: stale tracker by design, V9 overlap with T-P6-21 on the append-only 008)
  - `check-registries && check-links && check-ccr` (275/275)
  - `check-subset-rules`
  - `npx vitest run packages/translate/test/elaboration-depth-spec.test.ts packages/front/test/diagnostics.test.ts` → 6 passed
- R4: no regenerated artifact in `touches`, so nothing to regenerate.
- Verdict: approved (train). Status stays review.
train: ready

### 2026-12-02T16:28Z · wf36-train-2 · review → done
- full gate: train wf36-train-2, pnpm check exit 0 on the stack top 813f831c (main e5725e82 + T-P6-37 + T-P6-21), run-check: all steps passed; vitest 3 failed | 13877 passed, the 3 failures being the baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only: yes); load 1-min 22 to 46 during the run
- Merged by the train in stack order (1 of 2), first on the stack (its branch already sat on main e5725e82; no rebase needed). R4 on the stack top: `gen-tsir-goldens` (51, no change), `gen-corpus-lean` (138, no change), `tsl-census --corpus generality` (no change); digest listed by neither task. Nothing regenerated.
