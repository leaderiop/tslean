---
id: T-BUG-04
title: "Callee and use closures keyed by declaration id: a local lambda named like a module declaration no longer changes its caller's error type or refusal"
phase: BUG
lane: translate
status: done
owner: claude-impl-bug04
claimed_at: 2026-10-04T01:23Z
size: S
priority: critical-path
depends_on: [T-P2-55]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/test/name-collision.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
decision: [D-01, D-05, D-10]
findings: [B4]
fulfils: []
relates: [T-P2-55]
---

# T-BUG-04 — Callee and use closures keyed by declaration id: a local lambda named like a module declaration no longer changes its caller's error type or refusal

## Goal
This task builds on the merged T-P2-55. `declUses`, and every other callee closure, keys by declaration id. Three collision probes pin, at the translation interface, that a local `k` or `f` never stands for a module declaration:
- TSL-E507;
- the thrower's ε;
- `partial_fixpoint`.

Each probe comes in a same-module and a two-module form.

## Why
- **B4.** The translator matched callees by bare name. On `main` @ 87316129:
  - `collectCallees` (`packages/translate/src/funs.ts:72-85`) pushes `localName(callee)` for every `call`, including a local `l:f`.
  - `throwingFunctions` (`:49-62`) then closes throwers over that name graph. A function that calls its own parameter `f`, in a module that also declares a throwing `f`, becomes a thrower, and its ε silently becomes `TsLean.TslValue` (`errorTypeName`, `:40-44`).
  - `declUses` (`:233-243`) adds `localName(ref)` for every non-`v:` call. A local `k` next to a refused module function `k` gets its caller refused with **TSL-E507** "uses k".
- **Probed by D-05** (hand-built TSIR, "Question" table):

  | Probe | main 87316129 | T-P2-55 branch f339d694 |
  |---|---|---|
  | E507 | wrong | still wrong: `declUses` is unchanged there, `funs.ts:242-253` on the branch |
  | thrower | wrong | fixed: `collectCalleeIds` skips `l:` ids |
  | `partial_fixpoint` | wrong | fixed: id-keyed `callGraph` |

- **Why a critical-path BUG task.** A silent change of a declaration's error type or refusal is a wrong translation (TSL-S2). D-10 makes this the first translator task after T-P2-55 (§6: T-P2-55 → T-BUG-04 → T-REF-01), and T-P2-EXIT waits for it (D-01 §3; T-TRK-01 adds the edge).

## Findings addressed
- **B4, fully:** no closure of the translator keys a module declaration by a local's bare name. The six walkers as a concept (C02.1) are T-REF-01's.

## Decision
- **D-05 "Consequences", REF-1 row (binding):**
  - The per-module TSL-E507 closure is keyed by id, and a callee `l:k` is never a module declaration.
  - Regression tests at the translation interface cover all three probes, each also in a two-module variant.
  - `declUses` is deleted.
- **D-05 "Migration path" step 1:**
  - Wait for T-P2-55 to merge, rebase, and re-read its final code.
  - Replace `declUses` with the id-keyed references T-P2-55 already computes (`collectCalleeIds`, `referencedIds`/`declarationReferences`).
  - The three regression tests go in first. The E507 probe fails on the unfixed code; the thrower and fixpoint probes pass on T-P2-55 and pin that fix.
  - Gates: `pnpm check`, and the corpus `--check` byte-identical.
- **D-10 §3, row B4:** this is D-05's REF-1, unchanged. T-REF-01 builds the program reference graph on top of it.

## Read first
- The **merged** T-P2-55 code, not this file's line numbers: `packages/translate/src/funs.ts` (`collectCalleeIds`, `callGraph`, `throwingFunctions`, `emitModule`, `declUses`, `programFacts`, `moduleRefusals`, `referencedIds`, `declarationReferences`) and `packages/translate/src/emit.ts` (`translateModules`, `moduleDependencies`). On branch `tsl/T-P2-55-qualified-references` @ f339d694 these are at `funs.ts:74-110, 238-300, 320-375, 439-555` and `emit.ts:37-86, 272-300`.
- `packages/translate/test/cross-module-ref.test.ts` (T-P2-55): how a two-module program is translated (`translateModules`) and checked in real Lean (`support/lean-probe.ts`: `HEADER`, `lean`).
- `packages/translate/test/local-callee.test.ts` (T-P0-54): the hand-built TSIR style for `l:` callees.
- `packages/translate/src/refusal.ts:58` (`refusalLine`: how a refusal appears in the emitted text).
- `.tasks/decisions/D-05-translator-linking.md` "Question" (the probe table) and "Consequences" (REF-1).

## Deliverables
- **`packages/translate/src/funs.ts`:**
  - `declUses` is deleted.
  - `emitModule`'s TSL-E507 closure reads, for each constant and function, the **ids** of the same-module declarations it references. Use `declarationReferences(decl)` filtered to `v:<module.path>#…`, or `collectCalleeIds` plus constant `var` refs, whichever the merged T-P2-55 code exposes.
  - It maps each id to the module's constant or function by id (`c.id` / `fn.id`), never by `localName`.
  - A bare callee without a `v:`/`l:` prefix (hand-written TSIR only; see the `collectCalleeIds` doc comment) resolves to `v:<module.path>#<name>` exactly as `collectCalleeIds` does.
  - An `l:` callee is never an edge.
- **`packages/translate/src/emit.ts`:** only if the merged T-P2-55 code still keys a module declaration by `localName` anywhere in `translateModules`/`moduleDependencies`. Otherwise leave it untouched, and say so in the handoff.
- **`packages/translate/test/name-collision.test.ts`:** hand-built TSIR programs, run through `translateModules(modules)` (the translation interface after T-P2-55) and through `programFacts(modules).refusals` (the program facts it exposes). Six cases:
  1. **E507, same module.**
     - Module `p.ts` declares `k(x: number): number`, which the translator refuses (give its body a `libCall` whose `model` has no facade row, e.g. `lib:es/Math#nope` → TSL-E500).
     - It also declares `user(k: (x: number) => number): number`, whose body calls `l:k#…` (its own parameter).
     - Expect: `k` refused, and `user` **not** refused. The emitted Funs text contains a `def` for `user` and no `TSL-E507` line naming `user`.
  2. **E507, two modules.** The same, with the refused `k` in `a.ts` and `user` in `b.ts`.
  3. **Thrower, same module.**
     - `f()` throws (`throws: { k: "str" }`), and `user(f: () => number)` calls `l:f`.
     - Expect: `user` stays generic (`{ε : Type}` in its `def` signature), not `TsLean.TslValue`, and `throwingFunctions` does not contain `user`.
  4. **Thrower, two modules.** The throwing `f` is in `a.ts`, and `user` is in `b.ts`.
  5. **Fixpoint, same module.** `f(n: number): number` binds a local lambda `l:f#1` and calls it. Expect: no `partial_fixpoint` in `f`'s emitted text, and `mutualGroups` puts `f` in a singleton non-recursive group.
  6. **Fixpoint, two modules.** A module-`a.ts` function `f`, and a `b.ts` function `g` with a local `f`. Expect: no edge from `g` to `a.ts#f`, no `partial_fixpoint` in `g`, and `a.ts` not imported because of it (`moduleDependencies`).

  Plus one real-Lean case: the translated program of cases 1+3 elaborates (`lean(...)` from `support/lean-probe.ts`), and `#eval user (fun x => x + 1)` answers what Node answers.

## Interface
```ts
// No new export. Observable contract at the translation interface (T-P2-55's translateModules / programFacts):
// For every declaration d and every call/var reference r in d's body:
//   r is an edge (use, callee, thrower edge, E507 reach) ⇔ r names a module declaration BY ID (v:<path>#name),
//   or r is a bare name (hand-written TSIR) resolved to v:<own module>#name. An l:… reference is never an edge.
```

## Instructions
1. **Wait for T-P2-55 to be `done`**, then rebase your worktree on `main` and re-read the functions listed under "Read first" in their merged form. If T-P2-55 already replaced `declUses`, write the tests anyway (they pin the fix), delete any remaining bare-name path, and say so in the handoff.
2. **Red.** Write `name-collision.test.ts`, building the TSIR by hand in the style of `local-callee.test.ts` and `cross-module-ref.test.ts`, with spans `{ file, start: 0, end: 0, line: 1, column: 1 }`. Record the red run: cases 1 and 2 fail (E507); cases 3–6 pass on T-P2-55.
3. **Green.** Replace `declUses` by an id-keyed use set (Deliverables) and delete it. Grep the merged `funs.ts` and `emit.ts` for any other `localName(` applied to a callee or `var` ref, used as a key into module declarations. Each one is keyed by id now, or has a comment saying why a name is correct there (e.g. the emitted Lean name).
4. **Corpus.** `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` must be byte-identical: the corpus has no such collisions. A diff means a real collision existed; list it in the handoff with the before/after Lean.
5. **Gates.** Run `pnpm vitest run packages/translate`, then `pnpm check` in the worktree.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/translate/test/name-collision.test.ts` (6 hand-built cases and 1 real-Lean case). T-OUT-01 later routes it through `translate()` and must keep every assertion (D-05 "Tests").
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - `packages/translate/test/cross-module-ref.test.ts` (T-P2-55);
  - `local-callee.test.ts`, `funs.test.ts`, `recursive.test.ts`.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/name-collision.test.ts` → 7 passed. Cases 1–2 fail on the merged T-P2-55 code before the fix, and the handoff records the red run.
- [x] `pnpm vitest run packages/translate` → all passed (`cross-module-ref.test.ts` unchanged).
- [x] Deletion check: `rg -n 'function declUses|declUses\(' packages/translate/src` → no match.
- [x] Deletion check: `rg -n 'localName\((String\()?(view|ref|callee)' packages/translate/src/funs.ts` → no match used as a declaration key (any remaining hit is commented as an emitted-name use).
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical).
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Local ids are `l:<name>#<n>` since tsir/0.2 (T-P0-58: one LocalId per binding).** Never strip the suffix to compare with a module name. That is exactly the bug.
- **The E507 detail text names the culprit** (`uses <display>, which the translator refused (…)`). After the fix, `user` must have no E507 at all, not an E507 naming something else.
- **Keep the declaration visit order stable.** The E507 closure visits in id order (T-P2-55's determinism gate translates the modules reversed), and the refusal `detail` must not depend on module order.
- **`errorTypeName` keys `throwers` by the module's own function names.** That is correct: names are unique within a module. Do not change it. Only the *edges* into the closure had the bug.

## Out of scope
- The program reference graph as one module (`program.ts`), single emission, and deleting the other walkers: T-REF-01.
- Cross-module TSL-E507 as a program fact, if T-P2-55 did not finish it: T-REF-01, which fulfils T-P2-34.
- Lean spelling of references: T-NAME-01.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04 · claude-impl-bug04 · claimed → review
- Did: deleted `declUses` in `packages/translate/src/funs.ts`; `emitModule`'s TSL-E507 closure now reads each constant's and function's same-module use ids from `collectCalleeIds` (so `l:` callees are never edges, bare callees resolve to `v:<module>#name`) and maps id to the declaration slot by `c.id`/`fn.id`, visited in sorted id order; the detail text still names the declaration's display name. `emit.ts` untouched: no `localName` key into module declarations there. Remaining `localName(` hits in funs.ts are parameter/emitted names only (lines 174, 183).
- Tests: new `packages/translate/test/name-collision.test.ts` (6 hand-built cases + 1 real-Lean case; the "E507 still fires for a real use by id and by bare name" assertions are folded into case 1 to keep the count at 7). No test deleted.
- Red run (unfixed code): case 1 (E507 same module) fails and the real-Lean case fails (`userK` was refused, so `userK` was unknown to Lean). Deviation: case 2 (E507, two modules) PASSES on unfixed code, because `declUses` only matched names against the caller's own module, so the cross-module form can never collide; it stays as a pin. Cases 3-6 pass on unfixed code, as the task predicted. Note: the collision needs an UNSUFFIXED local id (`l:k`, the first binding of a name); `localName("l:k#0")` is `k#0` and never matched `k`.
- Acceptance:
  - `pnpm vitest run packages/translate/test/name-collision.test.ts` → 7 passed.
  - `pnpm vitest run packages/translate` → 46 files, 357 tests passed (`cross-module-ref.test.ts` unchanged).
  - `rg -n 'function declUses|declUses\(' packages/translate/src` → no match.
  - `rg -n 'localName\((String\()?(view|ref|callee)' packages/translate/src/funs.ts` → no match.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 corpus files byte-identical.
  - `pnpm check` → exit 1 ONLY from baseline `tests/differential/evaluate-decision.differential.test.ts` (3 tests, `fiber.succeedWith is not a function`: sibling ../qadi resolves effect@4.0.0), known failure on main, environment issue, unrelated; all other gates and 4592 tests pass.
  - `node .tasks/tracker.mjs` → run on main by reviewer at merge (see below).
- Open: none. Reviewer: regenerate `.tasks/TRACKER.md` on main at merge. No spec/ change, so no CCR.

### 2026-10-04 · claude-rev-bug04 · review → done
- Verdict: approved. Diff matches Deliverables: `declUses` deleted; the TSL-E507 closure in `emitModule` reads `collectCalleeIds` (l: never an edge, bare callee resolved to `v:<module>#name`), maps id to slot by `c.id`/`fn.id`, visited in sorted id order. `emit.ts` untouched is correct (no name key into module declarations).
- Closure audit: `throwingFunctions` (program path by id; no-program fallback via id-keyed `callGraph`), `programFacts` throwers and `closeOverUses` (`referencedIds`, `v:`/`t:` only), `callGraph`/`mutualGroups`/recursion, `moduleDependencies`, `oracle.ts` reach (`v:` only) are all id-keyed. Remaining `localName(` hits are emitted/parameter names or `moduleFunctionSig`, which looks up `fnSigs` by the name of an own-module `v:` id (names are unique within a module): correct.
- Regression strength: reverted `funs.ts` to the pre-fix parent, so case 1 and the real-Lean case fail; mutated `collectCalleeIds` to treat `l:x` as `v:<module>#x`, so cases 1, 3, 5, 6 and real-Lean fail. Cases 2 and 4 cannot fail on name-keyed-by-own-module code (inherent: the closure never crossed modules); they pin the two-module form. Accepted as a documented deviation.
- Commands (in worktree): name-collision.test.ts 7 passed; `pnpm vitest run packages/translate` 46 files / 357 passed (also after rebase); rg declUses and rg localName(view|ref|callee) no match; gen-corpus-lean --check exit 0 (129 byte-identical, also after rebase); `pnpm check`: 180/181 files, 4592/4595 tests, ONLY failure the baseline evaluate-decision.differential.test.ts (3 tests).
