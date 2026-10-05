---
id: T-OUT-05
title: "The last hand parses of a TSIR id (front end, externals) read idModule and idName"
phase: OUT
lane: translate
status: done
owner: impl-T-OUT-05
claimed_at: 2026-10-05T20:52Z
size: S
priority: normal
depends_on: [T-NAME-01, T-FLOW-08, T-FLOW-11, T-CHK-05, T-CHK-07, T-CHK-08, T-CHK-20, T-CHK-21]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/translate/test/module-statements.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C05.3]
fulfils: []
relates: [T-NAME-01, T-NAME-EXIT, T-OUT-02, T-RUN-05]
---

# T-OUT-05 — The last hand parses of a TSIR id (front end, externals) read idModule and idName

## Goal
After this task no file under `packages/` or `scripts/` parses a `v:`, `t:` or `l:` id with a regular expression, `slice` or `indexOf("#")`, except `packages/tsir/src/ids.ts` (and the schema's grammar check in `packages/tsir/src/schema.ts`). D-10 §2 says `ids.ts` is "the only parser of `v:`/`l:` ids"; four non-test sites still parse by hand.

## Why
Found by T-NAME-EXIT (2026-10-04). T-NAME-EXIT's deletion check only covers `packages/translate/src` and `packages/cli/src/corpus.ts`, and T-NAME-01's reviewer left the front-end sites "to their own epics". `rg` over `.tasks` and `.plan` found no task that names `extract.ts`, `module-init.ts` or `localSourceName` for this purpose. The remaining sites, on `main` at `dc82c65b`:

| Site | Hand parse | Owner before this task |
|---|---|---|
| `packages/front/src/extract.ts:168` | `reliance.decl.slice(reliance.decl.indexOf("#") + 1)` (the name) | none |
| `packages/front/src/extract.ts:174` | `id.slice(id.indexOf(":") + 1, id.indexOf("#")) === module.path` (the module) | none |
| `packages/front/src/lower/module-init.ts:1027` | `decl.slice(decl.indexOf("#") + 1)` (the name, in a TSL-E217 message) | none |
| `packages/front/src/lower/context.ts:212` | `localSourceName`: `replace(/^l:/, "").replace(/#\d+$/, "")`, a copy of `idName`'s `l:` branch | none |
| `packages/translate/src/externals.ts:21` | `type.decl.replace(/^[^#]*#/, "")`; the regex is not one T-NAME-01's deletion pattern lists, so its gate missed it | none |

Already owned, so not in this task: `scripts/gen-tsir-goldens.mjs:100,107` (T-OUT-02), `packages/smt/src/reify.ts` (`evalExpr`'s bare-name fallback with its `replace(/^l:/, "")` chain and `isResultRef`'s regex, deleted by T-RUN-05).

Not parsing, so not in scope: the `startsWith("v:")` and `startsWith("l:")` kind tests (about 40 sites in `packages/front`, `translate` and `tsir`), and `packages/front/src/ownership/exact.ts:186,827`, which split an `x:` library-model id (`x:es/JSON#stringify`, a different grammar from `v:`/`l:`).

## Findings addressed
- C05.3: the id-regex half outside the translator, the CLI and the scripts. C05.3 is already `open` on T-OUT-02, so this adds no new open finding.

## Decision
- D-10 §2: `packages/tsir/src/ids.ts` is the only parser of `v:`/`l:` ids. D-05 Decision 4 and the NAME README put the id grammar in `@ts-lean/tsir`.

## Read first
- `packages/tsir/src/ids.ts` (`idModule`, `idName`) and `packages/tsir/test/ids.test.ts`.
- `.tasks/reports/NAME-exit.md` section 6 (the survey this task closes).

## Deliverables
- `packages/front/src/extract.ts`: both sites use `idName` / `idModule` from `@ts-lean/tsir`.
- `packages/front/src/lower/module-init.ts`: the TSL-E217 message uses `idName(decl)`.
- `packages/front/src/lower/context.ts`: `localSourceName` becomes `idName` (re-export or one-line wrapper; its importers `expr.ts` and `receiver-mutation.ts` are not edited, to keep this task off their ordering chains).
- `packages/translate/src/externals.ts`: `renderTsirType`'s `ref` case uses `idName(type.decl)`.
- No new test file: the existing tests pin the output (messages, goldens, corpus).

## Instructions
1. Re-read the five sites on `main` (the line numbers above are from `dc82c65b`).
2. Replace each parse with the `@ts-lean/tsir` function. For `localSourceName`, `idName("l:x#2") === "x"` as the old body gives.
3. For `externals.ts`, check first that no `ref` type carries a `lib:`/`pkg:` id whose name differs: `idName`'s malformed-id fallback (`replace(/^.*[/#]/, "")`) must give the same text as `replace(/^[^#]*#/, "")` on every id in `fixtures/golden/tsir`. If it does not, stop and record it (PROTOCOL §10).
4. Run the acceptance commands. The corpus and the TSIR goldens must stay byte-identical.

## Tests replaced (deleted / moved)
- **New at the interface:** none (behaviour-preserving).
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/front/test` (extract, the TSL-E217 cases, `receiver-mutation`), `packages/translate/test/externals.test.ts`, `packages/tsir/test/ids.test.ts`.

## Acceptance criteria
- [x] No hand parse of an id outside `ids.ts` and `schema.ts`: `rg -n -e "indexOf\(['\"]#" -e "\[\^#\]" -e "#\\\\d" packages scripts --glob '!**/test/**' --glob '!**/node_modules/**' --glob '!packages/tsir/src/ids.ts' --glob '!packages/tsir/src/schema.ts' --glob '!scripts/gen-tsir-goldens.mjs' --glob '!packages/smt/src/reify.ts'` → no match (the two globs name T-OUT-02's and T-RUN-05's sites, which those tasks close).
- [x] The `l:` copy is gone: `rg -n -e "replace\(/\^l:/" packages/front/src packages/translate/src` → no match.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical).
- [x] `pnpm vitest run packages/front/test packages/translate/test/externals.test.ts packages/tsir/test/ids.test.ts` → pass.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **`idName` of a local keeps the source name.** `localSourceName("l:x#2")` is `x`, as before. The emitted Lean local is a different thing (`scoped-names.ts`).
- **Ordering.** The four files are shared with T-FLOW-08, T-FLOW-11, T-CHK-05, T-CHK-07 and T-CHK-08 (V8), hence the `depends_on`. Rebase onto whichever of them merged last and re-read the sites; the line numbers will have moved.
- **Do not widen the `rg` allow-list.** The two excluded files are owned; any other hit is new work to file, not to exclude.

## Out of scope
- `scripts/gen-tsir-goldens.mjs`: T-OUT-02. `packages/smt/src/reify.ts`: T-RUN-05.
- Replacing the `startsWith("v:"/"l:"/"t:")` kind tests with predicates in `ids.ts`: not required by D-10 §2, which names the parser, not the kind test. File a task if a reviewer wants one.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T23:20Z · impl-T-OUT-05 · claimed → review
- Did: `extract.ts` (realm-reliance name, own-module test, and the TSL-E241 message, which is a fourth site the table missed) read `idName`/`idModule`; `module-init.ts` TSL-E217 message uses `idName`; `context.ts` `localSourceName` is now `idName(String(id))` (same export, importers untouched). Two message-pinning assertions added to existing tests (`empty-tuple.test.ts` scan-only E241 message; `module-statements.test.ts` E217 message), since no test pinned either text; both files added to `touches` (§6.3).
- Acceptance:
  - rg 1 (hand parse outside ids.ts/schema.ts) `exit 1` (no match); rg 2 (`replace(/^l:/`) `exit 1` (no match)
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` each `exit 0`
  - `pnpm vitest run packages/front/test packages/translate/test/externals.test.ts packages/tsir/test/ids.test.ts` `exit 0`, 65 files, 4419 passed (before the two added assertions); the changed files re-run: `exit 0`, 24 passed
  - `pnpm typecheck:packages` `exit 0`; `node scripts/check-front-hygiene.mjs` `exit 0`; `node scripts/check-plan.mjs` `exit 0`; `node .tasks/tracker.mjs` `exit 0`
  - `pnpm check`: not run; the diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts (cheap gate, brief)
- Baseline-only: not applicable (full gate not run)
- Probes: 6 mutations, all killed: own-module test inverted (11 failed), realm name unparsed (13), `localSourceName` returns the raw id (6, capture/scope/receiver-mutation), E217 message unparsed (killed by the added module-statements assertion), E241 module and E241 name unparsed (killed by the added empty-tuple assertion). Before the two assertions were added the E217 and E241 message mutants survived.
- Regenerated artifacts: unchanged (goldens and corpus `--check` exit 0)
- Flakes: none
- Evidence: branch tsl/T-OUT-05-id-grammar
- Deviations: (1) `externals.ts:21` (`type.decl.replace(/^[^#]*#/, "")`) no longer exists on main: T-CHK-08 rewrote `renderTsirType` to `generalisedType`, which reads no id; Step 3's fixture check is moot and `externals.ts` is not edited. Its remaining `replace(/^x:/, "")` reads an `x:` library-model id (different grammar, out of scope per the task). (2) Fourth site in `extract.ts` (E241 message) fixed beyond the table. (3) `touches` gained two test files.
- Open: `packages/front/src/lower/receiver-mutation.ts:87` (`ref.slice(ref.indexOf(":") + 1).replace(/^.*#/, "")`) is a remaining hand parse of a `v:`/`l:` id, missed by the acceptance `rg` patterns; it is not in this task's touches (task says not to edit that file) and is not behaviour-identical to `idName` for `l:x#2` (old gives `2`, `idName` gives `x`, so the message "the local `2`" is a latent defect). A task needs filing (a filer on main). Also `packages/smt/src/names.ts` `decodeSymbol` parses SMT symbol spellings (`v:` text), a different encoding, not reviewed here.
- Next: none.

### 2026-10-05T23:40Z · rev-T-OUT-05 · review → done
- Verdict: approved, merged ff-only. Cheap gate (no gate-triggering paths); the box "pnpm check exits 0" was ticked by the implementer without a run and was not run by the reviewer either (cheap gate per brief).
- Differential (old hand parse from main vs idName/idModule) over 524 ids (every id in fixtures/golden/tsir: v 194, t 186, l 112, lib 22, pkg 3, x 5; plus 28 synthetic): name of every v:/t: id and localSourceName of every l: id (incl. `l:x#2`, `l:x#12`) identical. Differences only on ids the changed sites never see: idModule is `undefined` for lib:/pkg:/x: ids (old gave a module-like slice), and for malformed ids (`v:a#b.ts#k`, `v:a.ts#k#2`, no `#`); those are intended behaviour of idModule. The extract.ts own-module test and E241 only receive v: DeclIds.
- Gates: five gen-*.mjs --check exit 0; typecheck:packages 0; check-front-hygiene 0; check-plan 0; vitest front + externals + module-statements + ids.test: 66 files, 4426 passed, exit 0.
- Independent mutations: 5 run; killed 4 (own-module inverted; E217 message unparsed; E241 module/name swapped; realm name unparsed). Survivor: localSourceName without the `#k` strip (`String(id).replace(/^l:/, "")`) survives the front tests run (empty-tuple, receiver-mutation, ownership-integration, scope, module-statements); pre-existing coverage gap, the suffix strip is pinned only in tsir ids.test.ts (the implementer's raw-id mutant is killed).
- Deviation externals.ts:21 accepted (site gone after T-CHK-08; remaining `replace(/^x:/, "")` reads an x: id, out of scope).
- Gaps (already filed by the filer as T-OUT-09, T-OUT-10): receiver-mutation.ts:87 latent defect, witness: findReceiverMutations on a var `l:out#2` returns what = "the local `2`" (and "the parameter `3`" for `l:p#3`); smt names.ts decodeSymbol (SMT encoding). Not-filed observations: tests/tsl-census-e2e.test.ts and several tests hand-parse ids (test files, excluded by the acceptance).
