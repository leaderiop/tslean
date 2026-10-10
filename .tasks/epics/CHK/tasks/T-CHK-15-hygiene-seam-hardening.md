---
id: T-CHK-15
title: "Harden the hygiene seam: close the planted-case gaps (non-src test seam, look-alike adapter file, optional brand) and the pre-existing evasions (dynamic imports, any-views, withApi raw checker, computed seam access, module augmentation); the self-test reads the script's real rule list"
phase: CHK
lane: front
status: in-progress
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
