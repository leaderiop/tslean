---
id: T-P2-56
title: "A module-level statement that is not a declaration (`W.A = 5`, `Object.defineProperty(G, …)`) is refused on its own while the constants it changes and every reader stay extracted, and a `declare const k = \"q\"` is extracted as a program constant (SILENT: Lean reads the initial / ambient value, Node the changed one or throws)"
phase: P2
lane: front
status: done
owner: claude-impl-p256
claimed_at: 2026-09-30T12:00:00Z
size: M
priority: critical-path
depends_on: [T-P2-50]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/module-statements/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-S1, TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-176
---

# T-P2-56 — Module-level statements and ambient constants

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path (silent wrong meaning)
> **Found by:** the T-P2-50 review (claude-reviewer-p250, 2026-09-30), reviewer probes (extract → emit → real Lean vs fresh Node) on the T-P2-50 branch. Pre-existing, independent of property keys.

## Goal

No extracted declaration reads a module value that a statement the pipeline does not model can change, and no extracted declaration reads a value the program does not define. A module whose top level runs code the pipeline does not model is refused as a whole (or every declaration that can observe that code is), located; an ambient declaration is never a program constant.

## Why (measured, real pipeline)

1. **Module-level statements.** `lowerModuleStatement` (`packages/front/src/lower/module.ts`) turns every statement that is not an import, export, type, class, function or variable statement into an outcome `v:<file>#unknown-<kind>` `refused` TSL-E230, with no diagnostic pushed (unlocated), and lowers the rest of the module as if the statement did not run:

   ```ts
   const M: { readonly A: number } = { A: 1 }
   const W: { A: number } = M
   W.A = 5
   export const aliasTopVal = (n: number): number => M.A + n
   ```

   `M`, `W`, `aliasTopVal` are `extracted`; Lean `aliasTopVal 0` is `1`, Node `5` (3/3 rows disagree, the module elaborates). Same with `Object.defineProperty(G, "A", { get: () => "p" })` over `const G = { A: "q" as const }`: every reader of `G.A` reads `"q"` in Lean and `"p"` in Node. Any call at the top level (`init()`, `registry.set(…)`) can do the same through a function.

2. **Ambient constants.** `declare const kdi = "q"` (an ambient declaration with a literal initializer, legal TypeScript) is lowered by `lowerModuleConst` as the program constant `"q"`; `export const ambientVal = (n) => (kdi === "q" ? n : -1)` is `extracted` and Lean returns `n`, while Node throws `ReferenceError: kdi is not defined` (nothing defines it at run time). `declare const kd: "q"` (no initializer) is refused TSL-E230, correctly, and its readers E217.

## Instructions

1. A module-level statement the lowering does not model is a located refusal (push the diagnostic at the statement), and it refuses every declaration of its module that can observe its effects — simplest sound rule: every value declaration of the module and, through TSL-E217, their users (or the module as a whole). An expression statement with no effect a declaration can observe may be admitted only if the rule is stated and tested.
2. A variable statement, function, enum or class under a `declare` modifier (or inside `declare namespace`/`declare module`/`declare global`) is ambient: never a program constant; its readers are refused (TSL-E217 or a registered ambient code), located.
3. Rows against Node in real Lean (the two probes above, a top-level call mutating through a function, `Object.defineProperty`), each refused or agreeing; red on main. The corpus stays byte-identical unless a corpus module has such a statement (then regenerate with the generators and the verify digest, and explain).

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-p250 · created
- Probes (reviewer scratchpad fixture, T-P2-50 branch after the review fixes): `aliasTopVal` (3/3 wrong, elaborates), `definedGetter` (3/3 wrong), `ambientVal` (Lean returns, Node throws). A computed key reading such a constant is refused since the T-P2-50 review (keys follow `const` initializers and refuse ambient ones), but a plain value read is not. Added to T-P2-EXIT's depends_on (a silent divergence class, TSL-S2).

### 2026-09-30 · claude-impl-p256 · claimed → review
- Did: the rule of EL-COMP-005 §2.1 (new). `lowerTopLevel` (`packages/front/src/lower/module.ts`) refuses every module-level statement that is not a declaration, a namespace with values, `export default <expr>` / `export =` (not a name), a top-level `using`/`await using` (`await using` carried the `Const` bit and lowered as a constant) and a decorated class (class, member or parameter decorator) with a located `TSL-E242`; an ambient value (`declare const/let/var/function`, with or without initializer) is refused `TSL-E243` (`lowerAmbient`), an ambient class/enum/namespace/`declare module`/`declare global` is types only (value reads stay `TSL-E213`); empty statements and directives are no longer refused outcomes. New `packages/front/src/lower/module-init.ts`: every unit of UNMODELLED code (those statements, every non-extracted initializer, the body of every non-extracted function or class — a client may call it) whose reach (declarations its source names, through named/namespace/re-exported/dynamic imports, closed over their code; `eval`/`new Function`/computed dynamic import reach everything) WRITES (non-local assignment/update/`delete`, a mutating built-in member by name, except one level into an object the code allocated — literal, `new`, built-in fresh container, element of a non-escaping local container holding only such objects — or `this` in a constructor) taints every state-holding declaration it reaches (non-primitive variable, class, non-const enum, namespace, default export): `TSL-E244` located, and every declaration whose SOURCE names a tainted one `TSL-E217` (catches computed keys read at compile time, which leave no IR reference). Runs in `extract.ts` after the thrown-type and ownership refusals (ownership re-run after), and in the internal `extractProgram` when no `annotate`. Census (`onlyModule`): other modules' top-level code is scanned, their functions taken as extracted, only modules whose imports reach the lowered one. Codes registered (EL-COMP-008 rev 1.23), EL-COMP-016 rev 1.3 module-level section, spec/README 1.174, CCR-EL-176.
- Red on main (real Lean vs fresh Node, scratch probe of the fixture on main's front end): 14 functions × 3 rows disagree — `aliasTopVal` Lean 1/Node 5, `initVal` 1/3, `loopVal` 1/4, `paramInitVal` 1/7, `staticBlockVal` 1/6, `defaultVal` 1/8, `nmVal` 1/3, `taVal` 1/4, `readV..readV4` 1/2,3,4,9, `readDV` 1/7, `constKeyVal` 0/1; `definedGetter` extracted (translator drops it); `ambientVal` extracted (Node throws). `module-statements.test.ts` fails 3 of 5 on main.
- Tests: `packages/translate/test/module-statements.test.ts` (5: 89 outcomes pinned, every E242/E243/E244/E217 located; Node shows each guarded divergence and the `reset` client call; survivors `cleanVal`/`readU`/`nsVal` agree with Node in real Lean, 9 `#guard` rows; census mode; `eval` universal vs primitive `LIMIT` kept). Updated: `literal-node-text.test.ts` (`kd` E230 → E243), `receiver-mutation.test.ts` (`shared` is written at load by `pushedLength = shared.push(5)`: now E244, its reader `sortedTable` E217 — a real wrong-meaning instance: Node `[1,2,3,5]`, model `[1,2,3]`).
- Corpus: `fixtures/apps` outcomes, diagnostics and TSIR/Lean byte-identical (gen-corpus-lean/gen-tsir-goldens --check), verify digest unchanged — no PROVEN change.
- Acceptance: `pnpm vitest run packages/translate/test/module-statements.test.ts …` → 96 passed; `pnpm check` → exit 0; `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` → 129 byte-identical; `gen-tsir-goldens --check` → 48 byte-identical; `pnpm ts-lean verify --gate --digest …` → pass, digest unchanged (589 PROVEN); check-registries/links/ccr → OK; `node scripts/check-plan.mjs` → valid (spec/README.md overlap warning with T-P2-30: append-only cell).
- Residuals (stated in §2.1, trusted as in extracted code): package functions neither write nor retain user values (EL-COMP-007 §9, `TSL-E309`, T-P3-10) — state flowing through a package-held registry is not tracked; built-ins unmodified (realm assumption 1); client code outside the program. The write analysis is conservative (over-refusal): any write in a reach taints all state in it. Module-load throws (TDZ, a throwing statement) are not treated as divergences (no call can observe them). Enum reads are inlined by some transformers (esbuild/swc) and not by tsc — readers of a written enum are refused either way.
- Noted, not changed: `lowerClass` returns only the failing method's outcome when a later method is refused, leaving earlier methods' functions in the module without outcomes (pre-existing).

### 2026-09-30 · claude-reviewer-p256 · review → done
- Rebased four times on main (3ffeb797 → 15bc5266 → cade7604 (T-P2-30) → 31104f4a (T-P4-05) → 87316129 (T-P3-15)): spec/README Change History renumbered 1.174 → 1.179, EL-COMP-008 1.23 → 1.24 (T-P3-15 took 1.23; append-only cells, every entry kept). The task filed as T-P0-67 in the review commits is T-P0-70 (T-P3-15 filed its own T-P0-67 first).
- Open issue resolved — extraction speed: NOT slower. In-process `extractProgram(fixtures/tsconfig.json)`, main vs branch interleaved, 6 runs each: medians 6268/2055 ms (load 66/54) and 2166/1995 ms (load 45/37); after the review fixes 4130/4302 ms at load ≈ 185. The pass itself (`refuseUnmodelledModuleState`, timed alone) median 57 ms (≈ 2.5 % of an extraction), 107 ms at load 190. CLI `extract` of the corpus, 7 alternating runs: medians main 10.66 s, branch 11.58 s (load 69–90, spread 5.9–17.7 s: noise). `packages/cli/test/extract.test.ts`, 3 alternating runs: main 4/9, 9/9, 9/9 passed (sums 41.2, 20.2, 18.5 s), branch 7/9, 9/9, 9/9 (33.7, 13.3, 14.1 s) — main times out the same way under the same load. No timeout raised. Evidence: reviewer scratchpad `time-*.txt`.
- Review findings (probes: real TS → extract → emitted Lean `#guard` vs fresh Node), fixed red→green on the branch (`module-statements.test.ts` +3 tests, fixtures `fresh.ts`, `dynkey.ts`, `resetter.ts`, `codegen/{reflect,global,ctor,dynkey}`):
  - [x] SILENT: the "fresh object" exemption trusted aliases of module state — `{ const arr = [F]; arr[0]!.A = 2 }`, `new Map([["k", F]])` + `get`, `concat([F])`, `find`, `slice`, `Array.from([F])`, `new Proxy(F, {})`, `new Object(F)`, a constructor that `return`s `F`, `this` of a derived constructor whose base returns `F`, `Reflect.set(o, k, v, F)` (writes the receiver): every reader extracted, Lean 1 vs Node 2…11. Now: a container's elements are fresh only if its initial elements are (a literal of fresh objects or an empty built-in collection); `new` allocates only for an ES built-in other than `Proxy`/`Object`/`Function` or a program class no constructor of whose chain returns a value; `this` is fresh only under an allocating base; `Reflect.set`'s receiver must be fresh too.
  - [x] SILENT: `XS[PUSH](4)` (`PUSH = "push" as const`) and `(YS as Record<string, F>)[KEY]!(4)` wrote unseen (xsVal Lean 1, Node 2). A computed key typed as mutating string literals writes; any other string key called writes; on a callable/`any`/`unknown` base it reaches everything.
  - [x] SILENT (by construction): code built at run time through routes other than calling the global `Function` — `Reflect.construct(Function, …)`, `globalThis.eval(…)`, `f.constructor("…")`, `(globalThis as …)[name](…)` — did not reach everything. Now `Function` anywhere but `instanceof`, members `eval`/`Function`/`constructor` (unless only `.name` is read or it is compared) and the global object used other than through a static member reach everything.
  - [x] Census (`onlyModule`): another module's function that writes the lowered module's state and that nothing calls was taken as modelled — `readV5` extracted in the census, refused in a full extraction. Now every unit of an unlowered module is scanned (a full extraction refuses every function whose code writes what the pass counts).
  - Confirmed handled elsewhere: an extracted function writing module `let`/object state is refused by the lowering (`TSL-E215`, `TSL-E231` for the `let`, `TSL-E313/E314`) and is then unmodelled code for this pass (p24/p25 probes); top-level `Reflect.set(M,…)`, `Object.assign(M,…)`, `delete`, `for (M.A of …)`, destructuring targets, tagged templates, `++`, static blocks, generators, `super` calls, `bind`, `Array.prototype.push.call` — all refused.
- Spec: EL-COMP-005 §2.1 wording updated to the narrowed freshness, code-building routes and census rule (its 1.11 Change History entry notes the review). `origin.ts` exports `isEsDeclaration` (added to `touches`).
- Filed: T-P0-70 (normal — `lowerClass` leaves earlier methods in the program with no outcome and the class type with none when a later method is refused, the refusal unlocated; confirmed, not silent: the function's body is correct and readers of the class are refused), T-P0-68 (normal — a function's expando property `f.v` read by extracted code: Lean does not elaborate; not silent today), T-P0-69 (normal — precision: qadi core 36 → 31 extracted, five read-only lookup tables tainted by refused Effect initializers; identical with and without the review fixes), T-PS-23 (normal — `specs-wiring.test.ts` SIGKILL test reads `owner.json` before it is written under load).
- Acceptance (reviewer, after the rebase on cade7604; re-run after the final rebase, see the merge commit): `pnpm vitest run packages/translate/test/module-statements.test.ts` → 7 passed (Lean `#guard` rows incl. `f10Val`); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean --check` → 129 byte-identical; `gen-tsir-goldens --check` → 48 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs → clean; `pnpm ts-lean verify --gate --digest packages/cli/test/golden/corpus.report.digest.json` → pass, digest unchanged (586 PROVEN, main's); check-registries/links/ccr/dod-table → OK; `node scripts/check-plan.mjs` → valid. `pnpm check`: run 1 (load 150–190) 8 × 5000 ms timeouts only (the four failing files then pass 32/32 alone); run 2 → exit 0 (4296/4296); run 3 after the second rebase (load 95–140) 1 failure, the T-PS-23 race in an untouched file (passes 3/3 alone); final run recorded in the merge commit.

### 2026-10-01T15:45Z · claude-impl-p256 · done (merge pass)
- This claim had both an implementation and a genuine second-reviewer sign-off (`claude-reviewer-p256`, above), but the branch was never merged to `main`, leaving `.plan/TRACKER.md` showing it `claimed` and blocking `front/src/lower/module.ts`'s shared-file order (T-BUG-06 → T-FLOW-01 → T-CHK-01 → T-BLT-03). Per the owner's direction, this and the other abandoned-but-finished `.plan` claims are picked up and merged after an independent re-verification, rather than left stuck.
- Rebased 57 commits onto current `main` (past T-SRC-01, T-BLT-01, T-PS-18/T-PS-22, T-PS-17, T-P4-07, T-P2-55 and the H-13 decision). One append-only `spec/README.md` conflict (slotted in as revision 1.184, above T-P2-55's 1.183) and one genuine revision collision in `spec/components/008-tsl-diagnostics.md`: this branch and T-P2-55 (already merged) each independently picked "1.24"/"1.25"-adjacent slots from an older base; `CCR-EL-176` itself needed no renumbering (reserved distinctly from every other CCR already on `main`), only the document revision became 1.26.
- Independent re-verification on the rebased tree: `pnpm typecheck:packages` → exit 0; `pnpm vitest run packages/front/test/` → 3319/3319; `pnpm vitest run packages/translate/test/module-statements.test.ts` → 7/7; `gen-corpus-lean --check` → 129 byte-identical; `gen-tsir-goldens --check` → 48 byte-identical; `pnpm check` → exit 0, no failures.
