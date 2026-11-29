---
id: T-OUT-09
title: "receiver-mutation.ts names a local through idName (the numbered-local message defect), and the T-OUT exit greps cover .indexOf(\":\") parses"
phase: OUT
lane: front
status: in-progress
owner: wf3-impl-T-OUT-09
claimed_at: 2026-11-29T14:47:09Z
size: S
priority: normal
depends_on: [T-OUT-05, T-BLT-08, T-BLT-11, T-BLT-29, T-SRC-04, T-PIPE-07, T-CHK-23, T-CHK-16, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/value-sources.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C05.3]
fulfils: []
relates: [T-OUT-05, T-NAME-01, T-P0-58, T-P0-47]
---

# T-OUT-09 — receiver-mutation.ts names a local through idName

> **Filed 2026-10-05 under PROTOCOL §6.5**, from the T-OUT-05 implementer's report. T-OUT-05 was told not to edit `receiver-mutation.ts` (it would join the ordering chain of T-BLT-08, T-BLT-11 and T-SRC-04, which all touch it), so its hand parse was left standing. T-OUT-05 is claimed and is not amended: this task depends on it.

## Goal
`packages/front/src/lower/receiver-mutation.ts` reads the printed name of a variable through `idName` from `@ts-lean/tsir`, so a numbered local (`l:x#2`, T-P0-58 §5.1) is reported as `the local \`x\``, not `the local \`2\``. After this task no file of `packages/front/src` or `packages/smt/src` hand-parses a TSIR id with `.indexOf(":")` or `.replace(/^.*#/`, and the OUT exit greps say so.

## Why
`receiver-mutation.ts:87` (`describe`, case `var`): `const name = ref.slice(ref.indexOf(":") + 1).replace(/^.*#/, "")`. It is not behaviour-identical to `idName`: for `l:x#2` it yields `2` (everything up to the last `#` is dropped, and a numbered local's `#2` is a suffix, not a module separator), where `idName` (`packages/tsir/src/ids.ts:29`, `l:` branch: strip `l:` and a trailing `#<digits>`) yields `x`. So the TSL-E5xx receiver-mutation diagnostic names the wrong variable ("the local `2`") whenever the mutated local was issued a numbered id by a shadowing bare block or a sibling reuse (T-P0-58). The message is diagnostic text only (no verdict changes), hence `normal`, but it is a latent defect found only by reading. `localSourceName` in `lower/context.ts` (imported by the test file) is the same `l:` rule, and T-OUT-05 turns it into `idName`.

Other `.indexOf(":")` parses on main at filing time: `packages/front/src/extract.ts:180` (T-OUT-05 owns it) and `:232` (the TSL-E241 message: `decl.slice(decl.indexOf(":") + 1, decl.indexOf("#"))` and `decl.slice(decl.indexOf("#") + 1)`; if T-OUT-05 leaves it, this task fixes it with `idModule`/`idName`). `packages/smt/src/names.ts:129` (`decodeSymbol`) parses an SMT symbol, a different encoding: it is verified by T-OUT-10, not rewritten here.

## Findings addressed
- C05.3: the last hand parse of a TSIR id in the front end outside T-OUT-05's list. (C05.3 stays open until T-OUT-02, T-OUT-05 and this task are done.)

## Decision
- D-10 §2: `packages/tsir/src/ids.ts` is the only parser of `v:`/`l:` ids. D-05 Decision 4.

## Read first
- `packages/front/src/lower/receiver-mutation.ts` (`describe`, ~:84-103) and `packages/front/test/receiver-mutation.test.ts` (:205-220, the `describe` table with `varOf("l:out")`).
- `packages/tsir/src/ids.ts` (`idName`, `idModule`) and `packages/tsir/test/ids.test.ts`.
- `.plan/phases/P0-front-end/tasks/T-P0-58-bare-block-scope.md` (the numbered-local id spelling).
- The handoffs of T-OUT-05, T-BLT-08, T-BLT-11 and T-SRC-04 (they edit the same files first).

## Deliverables
- `packages/front/src/lower/receiver-mutation.ts`: `describe`'s `var` case computes `name` with `idName(ref)` (import from `@ts-lean/tsir`; drop the `localSourceName` import if it becomes unused). The `v:` / parameter / local wording and every other message stay byte-identical.
- `packages/front/src/extract.ts`: any `indexOf(":")`/`indexOf("#")` id parse still present after T-OUT-05 (expected: the TSL-E241 message at ~:232) reads `idModule`/`idName`. Message text unchanged.
- `packages/front/test/receiver-mutation.test.ts`: new cases pinning the message TEXT (not `toContain` of a fragment) for
  1. a numbered local: `describe` of `varOf("l:x#2")` is `the local \`x\``, and of `varOf("l:x#0")` and a multi-digit `l:out#12` likewise (never `` `2` ``/`` `0` ``/`` `12` ``);
  2. a mutation through the whole path: `refuseReceiverMutation` on a call `Array#push` (and `Map#set`) whose receiver is `l:x#2` yields a diagnostic whose full `message` equals the single-id message with `x` (`` `Array#push` mutates its receiver, the local `x` ``, copied from the existing un-numbered expectation), and a source fixture (or hand-built TSIR if a source fixture cannot yield a numbered id in this front end) in which a shadowed bare-block local is mutated reports `the local \`x\`` too;
  3. a module constant `v:m#c` and a parameter keep their current wording (`the module constant \`c\``, `the parameter \`p\``), and an element/field/cast of a numbered local composes (`an element of the local \`x\``).
- `packages/front/test/receiver-mutation.test.ts` (same file, added 2026-10-05 `[claude-filer22]`): a direct front-end test of `localSourceName` (`packages/front/src/lower/context.ts:207`, already imported by this test file) over numbered ids: `localSourceName("l:x#2")` is `x`, `l:x#0` is `x`, `l:out#12` is `out`, an un-numbered `l:x` is `x`. Today only `packages/tsir/test/ids.test.ts` pins the `#k` strip; the front tests do not, so the mutation `String(id).replace(/^l:/, "")` survives in the front suite. Add this mutation to Instructions step 4: it must be killed by the new case.
- No other file changes; no golden, corpus or digest moves (the message is a diagnostic string; confirm with the generators' `--check`).

## Interface
```ts
// receiver-mutation.ts: no signature change. describe(expr, params) renders a `var` through idName(ref).
```

## Instructions
1. On the merged tree (after T-OUT-05, T-BLT-08, T-BLT-11, T-SRC-04), write the new tests first and show the numbered-local ones red on the old line.
2. Replace the hand parse with `idName`; re-run: the old tests pass untouched.
3. `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` and classify every remaining hit in the handoff: none may parse a TSIR id; `packages/smt/src/names.ts` `decodeSymbol` is an SMT symbol (T-OUT-10).
4. Mutation-test: change `localSourceName` to `String(id).replace(/^l:/, "")` (kills the new `localSourceName` case), restore the old line (kills the `l:x#2` test), make `idName` skip the `#\d+` strip (kills it), swap the `v:`/param branches (kills test 3).

## Tests replaced (deleted / moved)
- **New at the interface:** the cases above in `receiver-mutation.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing `receiver-mutation.test.ts` expectation (messages for un-numbered ids are byte-identical), the TSIR goldens, the corpus and the digest.

## Acceptance criteria
- [ ] Numbered local named by its source name — `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → pass, with the three new cases red before the change.
- [ ] No hand parse of a TSIR id in the front end or SMT encoder — `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` → only `packages/smt/src/names.ts` (`decodeSymbol`, SMT symbol text, verified by T-OUT-10); every other hit is justified in the handoff.
- [ ] `localSourceName` pins the `#k` strip in the front suite — `pnpm vitest run packages/front/test/receiver-mutation.test.ts` → pass; with `localSourceName` returning `String(id).replace(/^l:/, "")` the new case fails.
- [ ] `rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src` → no match.
- [ ] Goldens unchanged — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0.
- [ ] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- `idName` treats a trailing `#<digits>` of an `l:` id as the numbering, not a name: a source local literally named `x#2` cannot exist (`#` is not an identifier character), so the strip is lossless. Do not "fix" `idName`.
- This task must come after T-BLT-08, T-BLT-11 and T-SRC-04 (V8: the same file and test file). If one of them already replaced the line, only the tests remain.
- `extract.ts` is also T-OUT-05's, T-PIPE-07's and T-CHK-23's file; this task starts only after they are merged (V8), and its `extract.ts` edit is confined to the leftover id parse (the TSL-E241 message).

## Out of scope
- `decodeSymbol` and the SMT symbol encoding: T-OUT-10.
- The `startsWith("v:")`/`("l:")` kind tests (not parses).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
