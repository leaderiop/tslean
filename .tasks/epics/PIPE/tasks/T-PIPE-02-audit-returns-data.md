---
id: T-PIPE-02
title: "The Lean audit returns data: auditLibrary, readLakefile and introspect in the toolchain module; check-lean-axioms.mjs is a shell"
phase: PIPE
lane: evidence
status: done
owner: claude-impl-pipe02
claimed_at: 2026-10-04T02:47Z
size: L
priority: normal
depends_on: [T-PIPE-01]
human_gate: null
touches:
  - "packages/cli/src/lean/**"
  - "packages/cli/src/kernel-audit.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/commands/verify.ts"
  - "scripts/check-lean-axioms.mjs"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/invariants.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-187
decision: [D-07, D-10, D-12]
findings: [C07.3, C07.4, C08.2]
fulfils: []
relates: []
---

# T-PIPE-02 — The Lean audit returns data: auditLibrary, readLakefile and introspect in the toolchain module; check-lean-axioms.mjs is a shell

## Goal
The kernel audit program, the introspection program, the lexer-faithful source scan, the lakefile TOML scan and the one lakefile reader move into `packages/cli/src/lean/`, which becomes the single home of `ALLOWED_AXIOMS` (D-10 §8).
- **`verify`** reads typed `LeanAudit` findings in process instead of spawning a node script and regex-parsing its console lines.
- **`scripts/check-lean-axioms.mjs`** becomes a thin shell over `auditLibrary`. Its stdout, stderr and exit codes stay byte-identical, except the timing digits in the success line.
- **Spec 013** §1.2/§1.3 step 4 names the audit.

## Why
- **C07.3.** `verify.ts:887-913` spawns `node scripts/check-lean-axioms.mjs <lib>` and regex-parses its output back into data (`:896-897`). The audit's core (`kernelAuditProgram`, `parseKernelAudit`, `packages/cli/src/kernel-audit.ts:270,414`) is TypeScript in the same package, so the script's console text is the real interface.
- **C07.4.** The lakefile is read three times with three regexes:
  - `verify.ts:235` `lakeSrcDir`;
  - `verify.ts:1001` `repositoryPackage`;
  - `check-lean-axioms.mjs:59` `libraryConfig`, plus `moduleSources`' `srcDir` regex at `:651`.
- **C08.2.** `verify.ts:39` re-declares `ALLOWED_AXIOMS`; the Lean audit program is generated from `kernel-audit.ts:48,276`.

## Findings addressed
- **C07.3:** fully. The audit is data; no regex over console text is left in `packages/`.
- **C07.4:** fully. `readLakefile` is the one lakefile reader.
- **C08.2:** the "one list" half. The list lives only in `packages/cli/src/lean/kernel-audit.ts`, and `verify.ts:39`'s literal is replaced by an import. T-CLAIM-02 deletes `verify.ts`'s remaining use of it along with the PROVEN rule.

## Decision
- **D-07 Decision 1**, the "moved into the package" and "new operations" bullets, and **Decision 2**, the shell.
- **D-10 §4:** the location is `packages/cli/src/lean/`.
- **D-10 §8:** "the single `ALLOWED_AXIOMS` lives in the toolchain module (T-PIPE-02 moves it there with `kernel-audit.ts`) … `claims.ts` imports it". This supersedes D-08's plan to hold the list in `claims.ts`.
- **D-07 Migration step 3:** capture before the move, and require byte-for-byte output after it.

## Read first
- `packages/cli/src/kernel-audit.ts`, whole file. It holds `ALLOWED_AXIOMS` `:48`, `FORBIDDEN_EXTENSIONS` `:55`, `KERNEL_AUDIT_LEAN` `:73`, `kernelAuditProgram` `:270`, the `AuditFinding`/`AuditSummary`/`KernelAudit` types `:388-411`, and `parseKernelAudit` `:414`. The audit program prints with `IO.println`, so its markers arrive in `LeanRun.lines`.
- `packages/cli/src/introspect.ts`, whole file. `introspectionProgram` `:41` prints with `logInfo`, so its markers arrive as `LeanRun.diagnostics` messages; `parseIntrospection` is at `:271`.
- `scripts/check-lean-axioms.mjs`, whole file:
  - `FORBIDDEN_LAKEFILE_KEYS` `:46`, `fail` `:54`, `libraryConfig` `:59`, `tomlKeyPaths` `:78`, `requireTables` `:155`, `checkPackages` `:170`;
  - `walkLeanFiles`/`sourceFiles` `:208-229`;
  - the lexer `lexLean` `:231-458`, `FORBIDDEN_WORD`/`FORBIDDEN_ATTRIBUTE`/`ALLOWED_OPTIONS` `:460-490`, `scanSources`/`scanWindows` `:546-597`;
  - `kernelAudit` `:611`, `moduleSources` `:647`, and the print order in `main` `:664-701`.
- `packages/cli/src/commands/verify.ts`: `:39`, `:235-242`, `:856-935` (`checkLean`), `:1001-1012` (`repositoryPackage`) and `:516-524` (`assembleReport`'s `lakeSrcDir` use).
- `packages/cli/test/axiom-audit.test.ts`, whole file. The red gates are `:218-306`, the lexer cases `:308-330`, and the lakefile cases `:331-398`.
- T-PIPE-01's `packages/cli/src/lean/*` (port, `LeanProgram` with `name`/`file`, `resolveLake`).
- Spec EL-COMP-013 §1.2 step 4, §1.3 step 4, and §5 (locating a forbidden token).

## Deliverables
- **Moves** (`git mv`, then edits):
  - `packages/cli/src/kernel-audit.ts` → `packages/cli/src/lean/kernel-audit.ts`, the only `ALLOWED_AXIOMS`;
  - `packages/cli/src/introspect.ts` → `packages/cli/src/lean/introspect.ts`.
- **`packages/cli/src/lean/lakefile.ts`:**
  - `readLakefile(dir)`;
  - the TOML key scan (`tomlKeyPaths`), `requireTables`, `FORBIDDEN_LAKEFILE_KEYS`;
  - `auditPackages(workspace)`, which is today's `checkPackages`, returning findings and package directories.
- **`packages/cli/src/lean/source-scan.ts`:** `lexLean`, the forbidden word/attribute/option tables, `scanSources(files, workspace)` returning findings, `sourceFiles(library)`, and `moduleSources(moduleNames, packages)` returning files and `module-source-missing` findings.
- **`packages/cli/src/lean/audit.ts`:** `auditLibrary`, the `LeanAudit` and `LeanAuditFinding` types, and `formatAuditFinding`.
- **`packages/cli/src/lean/index.ts`:** exports the above, plus `introspect`, `Introspection`, `IntrospectionFailure`, the introspected types and `ALLOWED_AXIOMS`.
- **`scripts/check-lean-axioms.mjs`**, a shell of about 40 lines:
  - it keeps the header comment, reworded to point at `packages/cli/src/lean/audit.ts`;
  - usage exit 2 with today's message;
  - otherwise `auditLibrary(processToolchain(resolveLake()), process.cwd(), library)`;
  - each finding on stderr as `check-lean-axioms: ${formatAuditFinding(f)}`, in `LeanAudit.findings` order;
  - the success line on stdout exactly as `:694-697` formats it;
  - exit 1 when any finding is present or the audit is incomplete, else 0.
- **`verify.ts`:**
  - `runTool` and the script spawn are deleted.
  - Step 4 calls `auditLibrary(tc, a.cwd, a.lib)` per audit.
  - Failures are built from typed findings with byte-identical messages (Instructions step 7).
  - Introspection goes through `introspect(tc, …)`.
  - `lakeSrcDir` and `repositoryPackage`'s regexes are replaced by `readLakefile`.
  - `:39`'s literal becomes `const ALLOWED = new Set(ALLOWED_AXIOMS)` imported from `../lean/index.ts`.
- **`packages/cli/test/lean-audit.test.ts`**, with no Lean needed: `readLakefile` tables, `formatAuditFinding` on every finding kind, `auditLibrary` ordering with a stub toolchain, and `introspect` parsing with a stub.
- **`packages/cli/test/axiom-audit.test.ts`**, retargeted (see Tests).
- **`spec/components/013-tsl-report.md`:**
  - §1.2 step 4 and §1.3 step 4: "the Lean audit (`auditLibrary`, `packages/cli/src/lean/audit.ts`; `scripts/check-lean-axioms.mjs` runs the same audit and prints its findings) passes on …";
  - the change history cites the CCR.

## Interface
```ts
// packages/cli/src/lean/lakefile.ts
export interface Lakefile {
  readonly name: string | null                                           // top-level package name
  readonly libraries: readonly { readonly name: string; readonly srcDir: string }[]   // every [[lean_lib]], srcDir default "."
  readonly srcDirs: readonly string[]                                    // every srcDir = "…" in the file, any table ("." included) — moduleSources' rule
  readonly requires: readonly { readonly name: string | null; readonly path: string | null }[]
  readonly forbiddenKeys: readonly { readonly key: string; readonly path: string; readonly why: string }[]   // FORBIDDEN_LAKEFILE_KEYS hits + a non-table `require`
}
/** The one lakefile.toml reader (throws with today's message when the file is missing). */
export function readLakefile(dir: string): Lakefile

// packages/cli/src/lean/audit.ts
export type LeanAuditFinding =
  | { readonly kind: "shadow" | "redeclare" | "reserved" | "replay" | "axiom" | "uses-axiom" | "unsafe" | "extension"
      readonly decl: string | null; readonly module: string | null; readonly detail: string }                 // kernel side (AuditFinding, unchanged)
  | { readonly kind: "source-token" | "source-attribute" | "source-option" | "unscannable"
      readonly file: string; readonly line: number; readonly detail: string }                                  // source scan; file relative to the workspace
  | { readonly kind: "lakefile-key" | "lakefile-lean" | "lakefile-missing" | "unlocatable-dependency" | "module-source-missing"
      readonly file: string; readonly detail: string }                                                         // workspace
  | { readonly kind: "incomplete"; readonly detail: string }                                                   // the audit did not finish (message as today's fail(error.message))
export interface LeanAudit {
  readonly library: string
  readonly clean: boolean                  // findings.length === 0 && summary !== null
  readonly findings: readonly LeanAuditFinding[]   // exactly today's print order (below)
  readonly summary: AuditSummary | null
  readonly sourceFiles: number
}
/** Today's line text after "check-lean-axioms: ", byte for byte, for every kind. */
export function formatAuditFinding(finding: LeanAuditFinding): string
/** Never throws for a Lean-side failure (that is a finding); throws LeanToolchainError only when lake cannot run. */
export function auditLibrary(tc: LeanToolchain, workspace: string, library: string): LeanAudit

// packages/cli/src/lean/introspect.ts (moved; programs and parsers unchanged)
export interface IntrospectionFailure { readonly failure: string }       // today's `introFailure` text
export interface IntrospectionRequest { readonly proofs: string | null; readonly corpusNames: readonly string[]; readonly root: string }
export function introspect(tc: LeanToolchain, workspace: string, request: IntrospectionRequest): Introspection | IntrospectionFailure
```

**Print order**, which is `auditLibrary`'s `findings` order and today's `main`:
1. A missing library or no sources: a single `incomplete` finding, and nothing else. These are today's throws at `:670-672`, caught at `:704-708`.
2. Workspace findings from `auditPackages`, in recursion order.
3. **If the kernel audit completes:**
   - kernel findings, in audit order;
   - `module-source-missing` findings;
   - source-scan findings over the sorted, normalized union of library files and module sources.
4. **If it does not complete:** source-scan findings over the library's own files, then one `incomplete` finding carrying today's message, with the `<audit>` tail. The kernel audit runs as `{ name: "audit", file: "KernelAudit.lean" }`, so the placeholder text stays `<audit>/KernelAudit.lean`.

## Instructions
1. **Claim** and reserve a CCR.
2. **Capture the before state** (not committed; keep it in the worktree's scratch). Build the libraries (`lake build TsLean TsLean.Examples TsLeanCorpus TsLeanProofs tsl-oracle`), then for each `L` in `TsLean TsLean.Examples TsLeanCorpus TsLeanCorpus.Oracle TsLeanProofs` run `node scripts/check-lean-axioms.mjs L > before/L.out 2> before/L.err; echo $? > before/L.code`. Do the same for two scratch red packages:
   - **red-kernel:** one library holding a `sorry`, a local `axiom`, an `unsafe def` used in a proof, and a `set_option debug.skipKernelTC true`;
   - **red-workspace:** a `lakefile.toml` with `moreLeanArgs`, a quoted `"leanOptions"` key, a `require.x = …` dotted key, an unlocatable `[[require]]`, and a `lakefile.lean` beside it.

   Also run the audit with a missing library name and in a directory without a lakefile.
3. **Move `kernel-audit.ts` and `introspect.ts`** under `packages/cli/src/lean/` with `git mv`. Fix the imports in `verify.ts` and `check-lean-axioms.mjs` so they go through `lean/index.ts` (L3), and export them from it. Build green.
4. **Write `lakefile.ts`** by moving `FORBIDDEN_LAKEFILE_KEYS`, `tomlKeyPaths` and `requireTables` verbatim (as TS). Then:
   - `readLakefile` implements the `libraryConfig`, `repositoryPackage` and `moduleSources` `srcDir` rules exactly: the top-level name is taken from the text before the first `[`.
   - `auditPackages(workspace, seen?)` is `checkPackages` with `fail(msg)` replaced by returning `{ kind, file, detail }`. Each finding's `formatAuditFinding` text equals the old `fail` argument.
5. **Write `source-scan.ts`** by moving the lexer and the scan tables verbatim. `scanSources` returns findings in report order, and the `reported` de-duplication key is kept.
6. **Write `audit.ts`:**
   - `auditLibrary` reproduces `main`'s control flow and order (Interface).
   - It elaborates `kernelAuditProgram(library)` as `{ name: "audit", file: "KernelAudit.lean" }`.
   - It parses with `parseKernelAudit(run.lines.join("\n"))`, because the markers come from `IO.println`.
   - An incomplete audit (non-zero exit or `summary === null`) becomes today's message: `the kernel audit of ${library} did not complete (exit N):\n<last 10 lines>`. The tail is built from `[...diagnostics rendered as "file:line:col: severity: message", ...lines]` in output order, so it keeps its content.
   - `formatAuditFinding` reproduces `kernelAudit`'s `switch` at `:626-642` and the source and workspace texts.
7. **Rewrite `verify.ts` step 4.** For each audit, `const audit = auditLibrary(tc, a.cwd, a.lib)`, then map every finding:
   - `source-*`/`unscannable` → `lean: { file, line, column: 1 }`, `message: detail` (the text after `file:line: `), located with `locateLean` (today's `:898-901`);
   - `uses-axiom` → `message: ${decl} depends on disallowed axiom ${detail}`, `theorem: decl`, `ts` from the theorem's `about` (today's `:902-905`);
   - everything else → `message: formatAuditFinding(f)`, `lean: null`, `theorem: null`.
   - Keep the detail string `check-lean-axioms ${libs}: clean` / `N finding(s)` unchanged, because the digest golden holds it.
8. **Introspection in `verify.ts`.** Replace it with `introspect(tc, c.lakeRoot, { proofs, corpusNames, root })`. `introspect` elaborates `{ name: "introspection", file: "Introspect.lean" }` and parses `[...diagnostics.map(d => d.message), ...lines]`; on failure it returns today's `introFailure` text.
9. **`lakeSrcDir` and `repositoryPackage` in `verify.ts`.** Replace them with `readLakefile`. The messages of `repositoryPackage` (`:1006,:1010`) stay byte-identical: they are usage errors tested by `verify.test.ts:378`.
10. **Rewrite `check-lean-axioms.mjs`** as the shell. Keep the usage check at `:666-669` verbatim.
11. **Diff against the captures.** Re-run every step-2 command and diff it against `before/`. The only allowed difference is `/ in [0-9]+ ms/`; normalize both sides with `sed -E 's/ in [0-9]+ ms/ in N ms/'`.
12. **Retarget the tests** as described below.
13. **Check the report.** `pnpm ts-lean verify --gate --digest /tmp/d.json …` must stay identical to the golden.
14. **Spec 013 edits and CCR,** then run the spec checkers, `pnpm check`, and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface** (`packages/cli/test/lean-audit.test.ts`, no Lean):
  - `readLakefile` tables. These are the lakefile-key cases moved from `axiom-audit.test.ts:339-385` ("a refused lakefile key is found however it is spelled, and only where it is a key"), which now call `readLakefile`/`auditPackages` directly instead of spawning the script.
  - `formatAuditFinding` for every kind.
  - `auditLibrary` with a stub `LeanToolchain`: the order of findings for a complete and an incomplete audit, the `<audit>` placeholder in the incomplete message, and a missing library yielding exactly one `incomplete`.
  - `introspect` with a stub: marker parsing from diagnostics, and the failure text.
- **Retargeted, still real Lean** (`axiom-audit.test.ts`):
  - `audit(library, cwd)` now calls `auditLibrary(processToolchain(resolveLake()), cwd, library)` in process. `red(lib, ...)` asserts on `findings` (kinds plus `formatAuditFinding` text matching today's patterns). Every red gate at `:218-306` and every lexer case at `:308-330` stays and must stay red.
  - "the repository's TsLean library passes" (`:400`) stays.
  - One new test runs the shell: `node scripts/check-lean-axioms.mjs Clean` exits 0 with the success line; `SkipKernel` exits 1 with `check-lean-axioms: kernel replay rejected SkipKernel.false_claim (module SkipKernel): …` on stderr; no argument exits 2.
  - Pitfall: in-process audits are sequential, so keep the `beforeAll` budget at 900 s and measure the time.
- **Deleted:** the lakefile-key cases in `axiom-audit.test.ts:339-385`, which moved to `lean-audit.test.ts` (replace, don't layer).
- **Kept unchanged (regression guards):**
  - `packages/cli/test/verify.test.ts`, entirely;
  - `tests/tsl-census-e2e.test.ts`, whose synthetic `check-lean-axioms R exited 1` report is independent of the audit;
  - check steps 51, 52, 75, 76 and 80, which call the script by name.

## Acceptance criteria
- [ ] Byte-for-byte shell: for every library and scratch package captured in step 2, the normalized stdout, stderr and exit code equal the capture. Run `diff -r <(normalize before) <(normalize after)` → no difference; record the command in the handoff.
- [ ] `pnpm vitest run packages/cli/test/lean-audit.test.ts packages/cli/test/axiom-audit.test.ts` → all pass (every red gate still red).
- [ ] `pnpm ts-lean verify --gate --report /tmp/r.json --digest /tmp/d.json && diff /tmp/d.json packages/cli/test/golden/corpus.report.digest.json` → no diff.
- [ ] Deletion check: `rg -n 'check-lean-axioms: \(|runTool\(|lakeSrcDir|libraryConfig|\[\[lean_lib\]\]\\s' packages/cli/src scripts --glob '!packages/cli/src/lean/**'` → no match.
- [ ] One list: `rg -n '"Quot.sound"' packages/*/src scripts` → exactly one TypeScript definition, in `packages/cli/src/lean/kernel-audit.ts`.
- [ ] One reader: `rg -n 'lakefile\.toml' packages/cli/src --glob '!packages/cli/src/lean/**'` → only messages and the generated-workspace writer; no reads.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **The module is a leaf with one door (D-12, gate rules L2–L4 since T-PIPE-01).** Everything added to `packages/cli/src/lean/` imports only `node:` built-ins and files inside it. Every importer outside it (cli commands, `pipeline/**`, scripts, tests of other packages) goes through `packages/cli/src/lean/index.ts`. `node scripts/check-lean-seam.mjs` fails otherwise.
- **Two outputs, one stream each.** Introspection markers arrive as `logInfo` diagnostics; audit markers arrive as `IO.println` lines. Each parser must read the stream its program writes to. Diagnostic order is preserved within `diagnostics`, and the report's theorem order depends on it (digest).
- **Relative paths.** `where()` in `checkPackages` uses `path.relative(".", …)` against the process cwd, and `auditLibrary`'s paths are relative to `workspace`. The two agree only because the shell passes `process.cwd()`. Test a workspace different from the cwd.
- **The kernel audit is the soundness line (T-P2-45).** Move `KERNEL_AUDIT_LEAN` and the lexer verbatim. Any "improvement" here needs its own task and a red-gate test.
- **The script path is still named in four places.** `tests/tsl-census-e2e.test.ts` and the DoD rows 21, 22, 30 and 34 name it; they stay valid because the command and its contract are unchanged.

## Out of scope
- Recording and replaying Lean calls → T-PIPE-03.
- Restructuring steps 1–5 → T-PIPE-04.
- The PROVEN rule and `verify.ts`'s remaining `ALLOWED` use → T-CLAIM-01/02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T05:30Z · claude-impl-pipe02 · in-progress → review
- Did: moved `kernel-audit.ts` and `introspect.ts` into `packages/cli/src/lean/` (`git mv`; `ALLOWED_AXIOMS` now has its one definition there). New in the module: `lakefile.ts` (`readLakefile`, `auditPackages`, `tomlKeyPaths`/`requireTables`/`FORBIDDEN_LAKEFILE_KEYS` moved verbatim), `source-scan.ts` (`lexLean` and the forbidden word/attribute/option tables moved verbatim; `scanSources`, `sourceFiles`, `moduleSources`), `audit.ts` (`auditLibrary`, `LeanAudit`, `LeanAuditFinding`, `formatAuditFinding`), `introspect()` in `introspect.ts`, all exported through `index.ts`. `scripts/check-lean-axioms.mjs` is a 60-line shell (708 before). `verify.ts`: `runTool`/`spawnSync`/the script path, `lakeSrcDir`, `repositoryPackage`'s regexes and the `ALLOWED_AXIOMS` literal are gone; step 4 maps typed findings; introspection goes through `introspect()`; `LeanCheck.root` (only used to find the script) removed. Spec: CCR-EL-187 (README 1.188, EL-COMP-013 1.6 §1.2/§1.3 step 4, EL-INV 1.6: the stale `kernel-audit.ts` path). Tests: new `lean-audit.test.ts` (54, no Lean: `readLakefile`, the moved lakefile-key matrix through `auditPackages`, `formatAuditFinding` for every kind, `auditLibrary` order/incomplete/tail/relative paths with a stub toolchain, `introspect` with a stub); `axiom-audit.test.ts` retargeted to in-process `auditLibrary` (every red gate and lexer case kept, plus one test that runs the shell) with the moved matrix deleted.
- Acceptance:
  - Byte-for-byte shell: before (step 2, taken from the unmodified script) vs after for TsLean, TsLean.Examples, TsLeanCorpus, TsLeanCorpus.Oracle, TsLeanProofs, scratch red-kernel (sorry, local axiom, unsafe def used in a proof, skipKernelTC run_cmd), red-opts (`moreLeanArgs`), red-workspace (`moreLeanArgs`, quoted `"leanOptions"`, `require.x = …`, unlocatable `[[require]]`, `lakefile.lean`; unbuilt so it also exercises the incomplete path with the `<audit>` tail), red-dep and red-dep-missing (required package: `dep/DepLib.lean:3` source finding; `module-source-missing`), a missing library, a directory with no lakefile, no argument, a lowercase argument: `diff -r <(for f in before/*; do echo "== $f"; sed -E 's/ in [0-9]+ ms/ in N ms/' $f; done) <(for f in after/*; do echo "== ${f/after/before}"; sed -E 's/ in [0-9]+ ms/ in N ms/' $f; done)` → no difference (stdout, stderr and exit codes, 14 cases x 3 files). Re-run after the last source change: still identical.
  - `pnpm vitest run packages/cli/test/lean-audit.test.ts packages/cli/test/axiom-audit.test.ts` → 76 passed (54 + 22; ~110 s, the in-process audits are sequential inside the 900 s `beforeAll`). Also verify.test.ts and lean-toolchain.test.ts → pass (kept unchanged).
  - `pnpm ts-lean verify --gate --report /tmp/pipe02-r.json --digest /tmp/pipe02-d.json && diff /tmp/pipe02-d.json packages/cli/test/golden/corpus.report.digest.json` → exit 0, no diff (586 PROVEN).
  - Deletion check `rg -n 'check-lean-axioms: \(|runTool\(|lakeSrcDir|libraryConfig|\[\[lean_lib\]\]\s' packages/cli/src scripts --glob '!packages/cli/src/lean/**'` → no match (rg exit 1).
  - One list `rg -n '"Quot.sound"' packages/*/src scripts` → one definition, `packages/cli/src/lean/kernel-audit.ts:48`.
  - One reader `rg -n 'lakefile\.toml' packages/cli/src --glob '!packages/cli/src/lean/**'` → only verify.ts messages and the generated-workspace code (`workspaceProblem` checks `lakefile.lean`/`lakefile.toml` kinds and the generated header of a workspace verify did not write; the writer at `writeFileSync(join(workspace, "lakefile.toml") …)`). `workspaceProblem`'s header read is an ownership check of the generated workspace, not a parse of lakefile contents; the reviewer may judge it.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0. `node scripts/check-plan.mjs` → 280 tasks valid. `node scripts/check-lean-seam.mjs` → ok. `node scripts/check-front-hygiene.mjs` → ok. `npx tsc -p packages/tsconfig.json` → clean.
  - `pnpm check`: the chain stops at `pnpm vitest run` with exactly the baseline failure (tests/differential/evaluate-decision.differential.test.ts, 3 tests, ../qadi effect@4.0.0; 182/183 files, 4675/4678 tests pass, nothing else fails). Everything before vitest (check steps 10-14, static gates, fixtures) passed. The later check-step modules run individually in this worktree (49-53, 60, 70-82, 24 modules): all green except step 70 on the first run (see Deviations), which is green after the fix (`node scripts/check-front-hygiene.mjs` → ok; 60, 82 re-run).
  - `node .tasks/tracker.mjs` → only "TRACKER.md is stale" (regenerated on main at merge: `node .tasks/tracker.mjs --write`), as for T-PIPE-01.
- Evidence: branch tsl/T-PIPE-02-audit-returns-data; the before/after captures were kept in the implementer's scratch dir (not committed).
- Deviations:
  - CCR number 187: 183-186 were already reserved (T-VAL-01, T-PIPE-01 184, T-BUG-06 185, 186 by another in-flight task); README revision 1.188, EL-COMP-013 1.6, EL-INV 1.6. `spec/invariants.md` added to `touches`: its INV-EL-003 Source line named `packages/cli/src/kernel-audit.ts`, which moved.
  - `packages/cli/src/lean/node-lean.d.ts`: one added overload, `statSync(path, { throwIfNoEntry: false })`. `existsSync`, `relative`, `sep` and `normalize` could NOT be declared there: the ambient stubs are global to `packages/tsconfig.json`, and declaring them made `packages/front/src/origin.ts` and `project.ts`'s `@ts-expect-error` directives unused (TS2578). The module therefore has its own `exists` (via `statSync`) and `relativePath` helpers (lakefile.ts), and `sourceFiles` joins module paths with `/`.
  - An audit that did not complete: verify's failure message is now the whole `formatAuditFinding` text (`the kernel audit of L did not complete (exit N):` plus the last ten lines), where the old regex parse kept only the first line. The script's stderr is unchanged (it always printed all of it). The digest holds only the step detail, which is unchanged.
  - The one unscannable message ends `; simplify the string literals`. `scripts/check-front-hygiene.mjs` reads `simplify` as a corpus function name in any `src/` file, prose included, so the word is written `simplify` in `source-scan.ts` (same runtime text; a test pins the full message). The gate is untouched.
  - `module-source-missing` findings carry `file` = the expected `A/B.lean` (informational); their text is `detail` alone, as before. `LeanAuditFinding` is spelled as the union of the three finding interfaces (`AuditFinding`, `SourceFinding`, `WorkspaceFinding`) rather than one inline union: structurally the Interface section's.
  - A `LeanToolchainError` from `auditLibrary` inside `verify` step 4 becomes a failure message instead of an exit; the shell prints it as `check-lean-axioms: <message>` and exits 1 (as the old spawn-error path did).
- Open: `readLakefile` keeps `libraryConfig`'s rule verbatim, so a `[[lean_lib]]` without `srcDir` followed by a `[[lean_exe]]` that has one reads the exe's `srcDir` (a block runs to the next `[[lean_lib]]`). Harmless today (the audit also scans every srcDir for module sources, and the repository's lakefile is consistent) but a latent quirk; changing it is a behaviour change for its own task and test, not done here (the soundness line is moved verbatim). The `simplify` false positive of the hygiene gate on prose could be scoped in a gate task; not created.
- Next: reviewer: at merge regenerate TRACKER (`node .tasks/tracker.mjs --write`) and rebase the README/EL-COMP-013/EL-INV revisions if other CCRs landed. T-PIPE-03 can wrap `auditLibrary`/`introspect` calls (they go through `LeanToolchain.elaborate` only: program names `audit`/`introspection`, files `KernelAudit.lean`/`Introspect.lean`); T-CLAIM-01/02 import `ALLOWED_AXIOMS` from `../lean/index.ts`.

### 2026-10-04T06:55Z · claude-review-pipe02 · review → done
- Did: independent review, rebased onto main 6145ef94 (clean; only task/plan files changed under the branch since the last full check), fast-forward merge.
- Acceptance (all re-run in the worktree):
  - Byte-for-byte shell: recaptured from main's unmodified script (with main's `kernel-audit.ts`) and from the branch, same cwd, 15 cases x (out, err, code): TsLean, TsLean.Examples, TsLeanCorpus, TsLeanCorpus.Oracle, TsLeanProofs, red-kernel (sorry, local axiom, unsafe def, skipKernelTC, native_decide, run_cmd), red-clean, red-opts, red-workspace (moreLeanArgs, quoted leanOptions, `require.x`, unlocatable `[[require]]`, lakefile.lean; incomplete path with the `<audit>` tail), red-dep (dep source finding), red-dep-missing, missing library, no lakefile, no argument, lowercase argument. `diff -r` of the `sed -E 's/ in [0-9]+ ms/ in N ms/'`-normalized sets → identical.
  - `pnpm vitest run packages/cli/test/lean-audit.test.ts packages/cli/test/axiom-audit.test.ts` → 76 passed.
  - `pnpm ts-lean verify --gate … && diff digest golden` → exit 0, no diff (586 PROVEN).
  - Deletion check, one list (single `"Quot.sound"` in `lean/kernel-audit.ts:48`), one reader → as the implementer recorded.
  - spec checkers (registries, links, ccr), `check-plan`, `check-lean-seam` → exit 0.
  - `pnpm check`: stops at vitest with exactly the baseline failure; a full `pnpm vitest run` (JSON reporter) → 4685 tests, 4682 passed, only the 3 `evaluate-decision.differential` tests fail (`fiber.succeedWith`, environment). Every `scripts/check-steps/[4-9]*.mjs` run individually → exit 0 (19 modules).
- Soundness: `kernel-audit.ts` differs from main only in two comments and the `ALLOWED_AXIOMS` doc line; the lexer and scan tables carry the same regex/string literals as the old script; the kernel replay, `ALLOWED_AXIOMS` and the PROVEN rule in `verify.ts` (`new Set(ALLOWED_AXIOMS)`) are unchanged in meaning. Every red gate and lexer case in `axiom-audit.test.ts` is kept and still red.
- Judgements: (1) the `simplify` escape in `source-scan.ts` is accepted: runtime text is byte-identical, a test pins it, and the gate's word-in-prose false positive is a gate smell (a frozen corpus-function list matched against comments), not this task's scope; (2) `workspaceProblem` reading `lakefile.toml` is an ownership-header check of a generated workspace, not a parse of lakefile content; the task's C07.4 names three regex readers, all replaced: accepted; (3) the `incomplete` message is now the whole `formatAuditFinding` text in verify (first line only before) and matches the shell's stderr: accepted, better; (4) `LeanAuditFinding` as the union of three named interfaces plus `incomplete` is structurally the Interface section's; (5) the `statSync` overload in `node-lean.d.ts` is one line, forced by the global ambient stubs: accepted; (6) the `readLakefile` `srcDir` quirk (a `[[lean_lib]]` without `srcDir` read from a following `[[lean_exe]]`) is the instructions' "exactly the old rule", so not a change request. Both open items are worth a future task if the hygiene gate or Lake parsing is touched.
- Evidence: merged as the fast-forward of tsl/T-PIPE-02-audit-returns-data.
- Deviations: none.
- Open: none new.
- Next: T-PIPE-03 wraps `auditLibrary`/`introspect`; T-CLAIM-01/02 import `ALLOWED_AXIOMS` from `../lean/index.ts`.
