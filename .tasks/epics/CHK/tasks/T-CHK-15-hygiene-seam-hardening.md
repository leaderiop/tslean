---
id: T-CHK-15
title: "Harden the hygiene seam: close the planted-case gaps (non-src test seam, look-alike adapter file, optional brand) and the pre-existing evasions (dynamic imports, any-views, withApi raw checker, computed seam access, module augmentation); the self-test reads the script's real rule list"
phase: CHK
lane: front
status: done
owner: impl-chk15
claimed_at: 2026-10-10T23:21:33Z
size: M
priority: normal
depends_on: [T-CHK-07, T-CHK-12, T-CHK-13, T-CHK-14, T-FLOW-08, T-CHK-16]
human_gate: null
touches:
  - "scripts/check-front-hygiene.mjs"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "packages/front/test/project.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.13]
fulfils: []
relates: [T-CHK-07, T-CHK-13, T-CHK-14, T-FLOW-13, T-FLOW-11]
---

# T-CHK-15 — Harden the hygiene seam

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-07 review (merged `7c48cac1`), `[claude-filer18]`. T-CHK-07 made the seam a compile-time fact and proved each rule with a planted case. The reviewer found three test gaps (mutations of the gate that survive) and a set of evasions that pre-date T-CHK-07 and are not caught by any rule. Nothing here is a defect in a shipped translation: it is the gate being weaker than its header claims. This task closes the complete list; none of it is deferred.

> **Ordering (V8, read from the touches of every open task).** `tsapi.ts`: T-CHK-14 (explicit edge). `project.ts`: T-CHK-12 (explicit edge). `lower-panic.test.ts` and the panic fixtures are not touched here, so T-CHK-13 is an edge only because it may add `certain` wraps in `tsapi.ts` (read its touches at claim; drop the edge only if the plan commit that does so says why). `T-FLOW-08` (claimed, in review) lists `adapters/effect.ts`, `lower/*` which this task does not edit but whose new code the widened rules scan: it is an edge so the rules are validated against the final `lowerOpaqueCall` code. `scripts/check-front-hygiene.mjs` and `front-hygiene.test.ts` are listed by no other open task. `spec/process/definitions-of-done.md` is NOT edited (see Decision), which avoids an ordering against T-BLT-09, T-CLAIM-05, T-PIPE-07 and T-TRK-09.

## Goal
The hygiene gate and its self-test have no known surviving mutation and no known evasion.
1. **Gap (a), test-seam scope.** The `test-seam` rule is restricted to `/src/` paths of any package, a mutation that survives because no planted case lies outside a `src/` directory. Add planted cases for a production file of a package that has no `src/` segment in the path (a `packages/<p>/scripts/`, `packages/<p>/bin/` or `packages/<p>/lib/` file) and prove the rule fires on every non-test path under `packages/**`.
2. **Gap (b), adapter exemption.** The adapter exemption was widened to `startsWith("packages/front/src/tsapi")`. A look-alike `packages/front/src/tsapi2.ts` (and `tsapi-extra.ts`, `tsapiHelper.ts`) must NOT be exempt. Fix the exemption to the exact file `tsapi.ts` and the directory `tsapi/` and add a planted `tsapi2.ts` case per rule family.
3. **Gap (c), optional brand.** `SymbolRef` declared as an optional brand survives: the TypeScript weak-type check still rejects planted assignments, and only the `rg` acceptance catches it textually. Add a planted case that distinguishes a closed brand from an optional one (a typecheck case: assigning `{}` / a `Symbol`-shaped object to `SymbolRef`, `TypeRef` and `SignatureRef` must fail to compile; the same case with the brand made optional must compile, proving the case can tell them apart), and a hygiene rule or `tsapi.test.ts` type-level assertion (`expectTypeOf`/`@ts-expect-error`) that the three brands have a required, unique brand key.
4. **Evasions that pre-date T-CHK-07 (each gets a rule extension and a planted case):**
   - `import("typescript/unstable/sync").Checker`, `typeof import("typescript")` and a dynamic `import("typescript")`: `ts-import` requires `from`. Widen `ts-import` to any `typescript` specifier (and `typescript/…`) in `from`, `import(`, `require(`, `import x = require(`, `typeof import(` and `export … from`.
   - `(ref as any).flags` and `as unknown as Record<…>` reads: `api-view` needs a `{` literal after `as unknown as`. Ban `as any` / `as unknown as` views of adapter refs and of API objects (any `as any` access of a member in the native-member list, and `as unknown as Record<string, …>`/`Readonly<Record…>`/`{ [k: string]: … }` index-signature views) in `packages/front/src/**` outside the adapter.
   - The exported `withApi` path to a raw checker: `project["checker"]`, a renamed destructure `const { checker: c } = project`, `(project as any).checker`. Either `withApi`/`LoadedProject` stop exposing a raw checker to non-adapter modules (preferred: the raw checker is reachable only inside `tsapi.ts`, `project.ts` hands out the adapter), or the `checker` rule is widened to bracket access and destructure renames. State which in the handoff; both forms get planted cases.
   - Computed access of a test seam: `t["probe" + "NativeReads"]`, `t[\`probeNativeReads\`]`, `Reflect.get(t, "probeNativeReads")`. Ban any computed member access whose key is not a string literal on the objects that carry a seam, or make the seam non-enumerable/unreachable except through a named test-only export that the `test-seam` rule can see.
   - Module augmentation: `declare module "../tsapi.ts" { export type Checker = … }` re-exports a raw type; ban `declare module` / `declare global` blocks naming `tsapi` or `typescript` in `packages/front/src/**` outside the adapter.
5. **Self-test completeness.** "Every rule has a planted case" is a hardcoded list in `front-hygiene.test.ts` and will not notice a newly added rule. The script exports its real rule lists (FRONT_RULES, CHECKER_RULES, TEST_SEAM_RULES, the evasion rules and any added rule) and the test iterates the exported lists, failing with the rule name when a rule has no planted case (the planted cases are keyed by rule name).

## Why
- **C09.13.** A gate whose planted-case set omits an input class lets a regression of the gate itself merge green (surviving mutation), and a gate whose patterns need a particular syntax (`from`, a `{` literal) is bypassed by the equivalent syntax. D-09 enforcement (ii) is only as strong as the rules; the compile-time half (i) only covers handle members, not these paths.
- **Why now, not at CHK-EXIT.** T-CHK-EXIT's deletion check (`rg -ln 'from "typescript' packages/front/src`) is itself a `from` pattern and carries the same blind spot; this task makes the gate and the exit check agree.

## Findings addressed
- **C09.13:** closed (new finding, registered in `FINDINGS.md` and the CHK README by the filing commit).

## Decision
- **D-09 (enforcement ii):** the hygiene rules stay the one textual gate, widened; nothing moves out of `tsapi.ts`.
- **spec/process/definitions-of-done.md row 24 is not edited (decided at filing).** Row 24 says "Front hygiene: …" and points at the script, whose header is the rule list. Naming the adapter and test-seam rules in the row would be a gloss, not a change to what the gate requires, and the row is edited by four other open tasks. `ccr: null`. If the implementer finds the row now states something false, the amendment needs a CCR (one counter, PROTOCOL §6) and a V8 edge to the four tasks.

## Read first
- `scripts/check-front-hygiene.mjs` (rule lists, the exemption, `TEST_DIRECTORY`), `scripts/check-steps/70-front-hygiene.mjs` (the step that runs it).
- `packages/front/test/front-hygiene.test.ts` (the planted cases and the hardcoded rule list).
- `packages/front/src/tsapi.ts` (the brands, `withApi`, `probeNativeReads`) and `packages/front/src/project.ts` (`withProject`, what it hands out).
- The T-CHK-07 handoff and reviewer entry (the mutation runs that found the three gaps).

## Deliverables
1. `scripts/check-front-hygiene.mjs`: exact adapter exemption; `test-seam` over every non-test path under `packages/**`; widened `ts-import`; `as any`/index-signature view rule; `declare module` rule; computed-seam-access rule; export of the rule lists; header documents each rule.
2. `packages/front/src/tsapi.ts` / `project.ts`: no raw checker reachable by property, bracket or destructure outside the adapter; brands verified closed.
3. `packages/front/test/front-hygiene.test.ts`: one planted case per new rule and per gap, keyed by rule name; the rule-coverage test reads the script's exported lists; a case that the planted `tsapi2.ts` is flagged; a non-`src/` seam case; the brand typecheck pair (closed fails, optional compiles).
4. `packages/front/test/tsapi.test.ts`: type-level assertions that the three brands are closed (required unique key).

## Instructions
1. Write the planted cases first and show each failing against T-CHK-07's gate (record: the evasion set passes the gate today, the gap mutations survive).
2. Widen the rules; fix the exemption; add the brand assertions; make the self-test read the exported lists.
3. Run `node scripts/check-front-hygiene.mjs` over the real tree: `front hygiene: ok` with no new false positive (a legitimate `declare module` or `as unknown as` outside the adapter, if any, is fixed, not exempted).
4. Add a throwaway rule in a scratch copy of the script with no planted case: the rule-coverage test fails naming it (recorded, not committed).
5. Mutation proof, each restored: (a) restrict `test-seam` back to `/src/` -> the non-`src/` case fails; (b) restore `startsWith("packages/front/src/tsapi")` -> the `tsapi2.ts` case fails; (c) make `SymbolRef`'s brand optional -> the brand typecheck pair / `tsapi.test.ts` assertion fails; (d) revert `ts-import` to require `from` -> the dynamic-import, `typeof import` and `require(` cases fail; (e) revert the view rule -> the `as any` and `Record` cases fail; (f) restore the exported raw checker path -> the `project["checker"]` and renamed-destructure cases fail; (g) drop the computed-access rule -> the `"probe"+"NativeReads"` case fails; (h) drop the augmentation rule -> the `declare module "../tsapi.ts"` case fails; (i) hardcode the coverage list again -> the new-rule probe of Instruction 4 passes silently, proving the reverted state is the bug.

## Tests replaced (deleted / moved)
- **New at the interface:** the planted cases and brand assertions above.
- **Deleted (waste):** the hardcoded rule-name list in `front-hygiene.test.ts` (replaced by the exported lists).
- **Kept unchanged (regression guards):** T-CHK-07's planted cases, the `test-seam` case for `lower-panic.test.ts`, `tsapi.test.ts`'s adapter cases, the panic sweep.

## Acceptance criteria
- [ ] `node scripts/check-front-hygiene.mjs` -> `front hygiene: ok` on the final tree.
- [ ] `pnpm vitest run packages/front/test/front-hygiene.test.ts packages/front/test/tsapi.test.ts` passes; every rule (read from the script's exported lists) has a planted case; the scratch-rule probe of Instruction 4 fails the coverage test by name.
- [ ] Each surviving mutation (a), (b), (c) and each evasion (d)-(h) has a planted case that fails against the T-CHK-07 gate and passes against the new one; the mutation proof of Instruction 5 is recorded and every mutated line restored.
- [ ] `rg -n 'import\(\s*["'"'"']typescript|require\(\s*["'"'"']typescript|typeof import' packages/front/src` -> only `tsapi.ts` (and `tsapi/`).
- [ ] No raw checker is reachable outside `tsapi.ts`: `rg -n '\["checker"\]|checker:\s*[a-z]\w*\s*[,}]' packages/front/src` -> none outside the adapter.
- [ ] `pnpm typecheck:packages` exits 0; the closed-brand typecheck pair behaves as specified.
- [ ] `spec/process/definitions-of-done.md` is untouched (Decision); `node scripts/check-plan.mjs` exits 0.

### 2026-10-11T02:50Z · impl-chk15 · in-progress → review
- Did:
  1. `scripts/check-front-hygiene.mjs`: every rule table exported (`FRONT_RULES`, `CHECKER_RULES`, `ADAPTER_RULES`, `TEST_SEAM_RULES`, `CORPUS_RULES`, `RULE_TABLES`, `ruleNames()`). Widened: `ts-import` (`from`, `import(`, `typeof import(`, `require(`, `import x = require(`, bare `import`, `export … from`, triple-slash reference); new `dynamic-import` (a specifier assembled from a literal), `augmentation` (`declare module "…tsapi…|…typescript…"`, `declare global {`, `declare namespace ts`), `computed-seam` (key built by `+`/template/`join`, `Reflect.get`, descriptor readers; `packages/front/**`), `tsapi-namespace` (`* as`/`export *`/`import = require`/`import()` of the adapter: the seam carrier is unnameable, only named imports exist), `brand-closed` (adapter file only: the three refs stay `{ readonly [<own unique symbol>]: "<Name>" }`); `checker` gained bracket access and destructure (renamed, shorthand, parameter); `api-view` gained `as any`, `(<any>x)`, `as any as {native}`, `as unknown as Record<…>`/`Readonly<Record…>`/index-signature views. The corpus rule is a table entry too.
  2. Gaps (a) and (b): the T-CHK-07 script already had the exact-file exemption and the all-non-test-path `test-seam` scope (the review found them as untested mutations, not as live bugs); this task adds the planted cases that kill the mutants (non-`src/` paths, `testing/`, `tests/`, `test-support/`, `tsapi2.ts`, `tsapi-extra.ts`, `tsapiHelper.ts`, `tsapi.tsx`, `tsapi.d.ts`, `lower/tsapi.ts`, `Tsapi.ts`, for every adapter-rule family).
  3. Raw checker (evasion 3, "preferred" form): `tsapi.ts` `withApi(cwd, use)` now passes an `ApiSession` whose one method `openProject(tsconfig)` returns `{ program, adapter, rootFiles }`; `checkerAdapter` is private; `API` is no longer exported. `project.ts` never names a checker (it did: `const { program, checker } = project`). Both forms get planted cases (textual: bracket, renamed destructure, `(p as any).checker`; type level: `session.updateSnapshot`, `openProject(..)?.checker` do not compile; `import { API } from tsapi` does not compile).
  4. `front-hygiene.test.ts`: ~100 planted cases keyed by rule name; the coverage test reads the script's exported tables and fails by name for a rule with no case AND for a table expression no case of its rule matches; a scratch copy of the script with an extra rule is imported and the coverage check names it; look-alike, non-src, test-dir and legitimate-use (false-positive guard) tests; brand typecheck pair (`{}`/`object`/empty value against the real brands: errors; against optional twins: compiles; handle-shaped objects are rejected by the weak-type check even for optional brands, so they cannot tell them apart: stated in the test). `tsapi.test.ts`: type-level brand assertions (`@ts-expect-error`, `{} extends T`). The hardcoded rule-name list is deleted.
  5. Scope amendments (§6.3): `packages/front/src/lower/module.ts` (one `as unknown as Record<string, unknown>` of `project.options` replaced: `serializableOptions` takes `object`; the new `api-view` rule flagged it; no exemption), `packages/front/test/diagnostics.test.ts` and `project.test.ts` (import `API` from `typescript/unstable/sync` directly; tests are not in the adapter rules' scope). V8: T-OUT-16 (todo) also touches `module.ts`; plan commit `bafee6ae` adds T-CHK-15 to its `depends_on`. No CCR, `spec/` and `definitions-of-done.md` untouched.
- Control (Instruction 1): the 21-case evasion probe against the T-CHK-07 gate: 16 MISSED (dynamic import, `typeof import`, `await import`, `require`, `import = require`, `as any`, `as unknown as Record`, index-signature view, `["checker"]`, renamed destructure, computed concat, computed template, `Reflect.get`, `declare module`, `declare global`, namespace import); the 5 gap cases (non-src seam, `tsapi2`, `tsapi-extra`, `tsapiHelper`) were already caught, i.e. only unprotected by tests. The new test file against the old script (tables exported by a shim): 198 of 393 fail.
- Acceptance:
  - `node scripts/check-front-hygiene.mjs` -> `front hygiene: ok`
  - `pnpm vitest run packages/front/test/front-hygiene.test.ts packages/front/test/tsapi.test.ts packages/front/test/project.test.ts packages/front/test/diagnostics.test.ts packages/front/test/project-outside-root.test.ts` -> 5 files, 561 passed (after the final test edits: front-hygiene 507)
  - `rg -n 'import\(\s*["'"'"']typescript|require\(\s*["'"'"']typescript|typeof import' packages/front/src` -> only `tsapi.ts` (its header comment); `rg -n '\["checker"\]|checker:\s*[a-z]\w*\s*[,}]' packages/front/src` -> only the `tsapi.ts` header comment; `rg -n 'from "typescript' packages/front/src -l` -> `tsapi.ts` only
  - `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` 509 tasks valid (trackers advisory on a branch); five `scripts/gen-*.mjs --check` exit 0 (goldens 48, corpus 129 byte-identical, grids, tokens, loop examples). No D-11 artifact moved (nothing translated differently): no regeneration, digest untouched.
- Tree: `1c61f75a0bcaec53794c066ed47352305805ca92` (before this entry); base `4e27ae9ec126682e6de09f0a23f6f3b3ea447c34` (rebased).
- Baseline-only: yes for the full `pnpm check` after the two load-only timeouts below.
- Probes: no Node-vs-real-Lean probe (no translation semantics changed). Census: `scripts/tsl-census.mjs` run on this branch and on a clean `main` worktree (`4e27ae9ec126682e6de09f0a23f6f3b3ea447c34`) back to back: `cmp .reports/tsl/census/qadi.json` identical (the committed `qadi.json` is stale, T-TRK-29; not regenerated, restored after the run). Mutations (24 distinct, all killed, each restored with `git checkout --`; runner in the scratchpad): (a) `test-seam` restricted to `/src/` (42 tests fail); (b) `startsWith("packages/front/src/tsapi")` exemption (195); (c) `SymbolRef` brand optional (vitest 2 fail + `pnpm typecheck:packages` 2 errors), `TypeRef` brand `{}` (3 type errors), `brand-closed` regex accepting `?` (3), `ADAPTER_RULES` skipped (7); (d) `ts-import` back to `from` only (63); (e) `as any` rule dropped (18), Record/index rules dropped (36); (f) renamed `checker` destructure planted in `project.ts` (committed-tree test), bracket+destructure expressions dropped (36), `API` exported again (1), `withApi` handing out `API` (6); (g) `computed-seam` dropped (7); (h) `augmentation` dropped (5); (i) `ruleNames()` hardcoded (the scratch-rule probe fails, 2); also `tsapi-namespace` dropped (6), `dynamic-import` dropped (4), `TEST_DIRECTORY` loosened to `/test/` prefix so `testing/` is exempt (18), corpus rule dropped (1), adapter directory prefix without `/` (195), `FRONT_RULES` skipped outside the adapter (36). Survivors: none.
- Regenerated artifacts: unchanged.
- Flakes: one full `pnpm check` on the rebased tree (load 90-130): exit 1 with exactly the 3 KNOWN-FAILURE evaluate-decision lines PLUS two load-only timeouts in files this task does not touch, both pass alone (same load): `packages/cli/test/drt-gate.test.ts` "leakyExit (shared worker, 3 cases)" and `packages/front/test/scale-sweep.test.ts` "a 50,000-field object literal is extracted and walked" (202 s under load; T-CHK-16's test). 9859 tests, 5 failed = 3 known + these 2 (PROTOCOL §11.10).
- Evidence: branch `tsl/T-CHK-15-hygiene-seam-hardening`.
- Deviations: (1) the raw-checker evasion is closed in the "preferred" form (no raw checker outside `tsapi.ts`), so the `checker` rule's new expressions are a second line, not the only one. (2) The `computed-seam` rule is scoped to `packages/front/**` and to index accesses (a key built by `+`/template/`join`), because every other package builds strings in brackets and arrays; the carrier object is made unnameable by `tsapi-namespace` instead, which is global. (3) A specifier that is a bare variable (`import(url)`, the registry loader's own) cannot be read textually; `dynamic-import` covers the assembled-literal forms only. (4) `as any` is banned outright in `packages/front/src` outside the adapter (zero uses existed), wider than the filed "native member" form; prose "as any other …" is not matched.
- Open: none filed. Note for T-CHK-EXIT: its deletion check should use the `ts-import` rule (or this script), not `from "typescript`.
- Next: reviewer rebases if `main` moves (only plan files and this task's amended `touches` can conflict), re-runs the five gen checks (expected byte-identical) and one full check.

### 2026-10-11T03:10Z · rev-chk15 · review → done
- Verdict: approved after in-task fixes (commits 981eb364, and the follow-up on the dynamic-import allowance).
- Evasion list (about 85 spellings, scratch probe against the gate): the implementer's gate caught the syntax-level set; still passing and CLOSED in-task: a quoted package name anywhere (`createRequire(import.meta.url)("typescript")`, `require.resolve`, `import.meta.resolve`, `const n = "typescript"; import(n)`, `new Function("..import('typescript')")`, `"@typescript/native-preview"`) -> `ts-import` literal expression; `import(variable)`, `import(["type","script"].join(""))`, `import(a + b)`, `require(name)` -> `dynamic-import` now bans every non-literal specifier except exactly `import(pathToFileURL(<name>).href)` (the registry loader); `createRequire`, `module.createRequire`, `new Function`, `Function(`, `process.binding|mainModule|dlopen`, `require.resolve|main|cache`, `.constructor.constructor` -> new rule `dynamic-code`; a barrel or helper in ANOTHER package (or `packages/front/{lib,scripts,bin}`) naming the package -> `ts-import` moved to the new `PACKAGE_RULES` table applied to every non-test source under `packages/**` outside the adapter (no non-test source outside `tsapi.ts` names the package today). Planted cases added for each (keyed by rule); the allowance is pinned by two cases (`import(buildSpecifier(x))`, `import(pathToFileURL(f).href + s)`).
- Residual (honest, unfiled gaps judged not worth a task): (1) a specifier read from a file path chosen at run time (`import(pathToFileURL(file).href)` where `file` is node_modules/typescript) is unreadable textually; (2) a test file (`packages/*/test/**`) may import typescript by design; (3) enumeration of a seam-carrying object (`Object.entries(x)`, `for in`) needs a namespace import, blocked by `tsapi-namespace`, or the named seam export; (4) `.constructor.constructor("..")` through a non-literal route; (5) handle casts (`as Foo` then `.flags`) are TypeScript compile errors for the branded refs, so they need `as unknown as`, which `api-view` reads for native members.
- False positives: the gate over the whole repo is `front hygiene: ok`; the legitimate-use test (comments, strings, identifiers containing `checker`, `import(pathToFileURL(f).href)`, an ambient `declare module "node:fs"`) passes.
- Callers: only `project.ts` uses `withApi`/`openProject`; `pnpm typecheck:packages` exit 0; diagnostics/project tests import `API` from `typescript/unstable/sync`.
- T-CHK-EXIT: its deletion check named the `from "typescript` grep; amended by plan commit f9c7f47c to use the `ts-import` rule via `node scripts/check-front-hygiene.mjs`.
- Census: `scripts/tsl-census.mjs` on a clean `main` worktree and on this branch: `cmp` of `.reports/tsl/census/qadi.json` identical (committed `qadi.json` stale per T-TRK-29, restored, never regenerated). Five `scripts/gen-*.mjs --check` exit 0.
- Timeouts: `packages/cli/test/drt-gate.test.ts` 34 passed alone (33 s, load 49); `scale-sweep` 50,000-field literal: 18.6 s on this branch and 29.1 s on clean `main` at load 40-55 (budget 150 s); it failed once alone at load 104 (189 s). Load-only; the branch is not slower than `main`; no filing needed.
- Mutations (own, beyond the implementer's 24, each restored): 22 run; killed: PACKAGE table off (127 fail), PACKAGE table front-src-only (1), literal ts-import (29), variable `import(` (20), variable `require(` (11), `createRequire` (9), `import.meta.resolve` (9), adapter prefix exemption (251), `computed-seam` scope (15), `as any` (9), `TEST_DIRECTORY` loosened (18), checker destructure (29), `declare global` (9), `test-seam` definedIn lost (2), `export *` namespace (20), `export { API }` (1), `SymbolRef` optional (2 + 2 type errors). Survivors found and fixed: `pathToFileURL` allowance widened to any call (killed by the two new cases: 18); `new Function` alone is an equivalent mutant (the `Function\s*\(` alternative also matches the call form).
- Full `pnpm check` on the final rebased tree: see the merge line below.

