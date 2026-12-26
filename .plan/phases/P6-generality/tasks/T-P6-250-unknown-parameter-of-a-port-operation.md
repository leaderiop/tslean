---
id: T-P6-250
title: "A port with an operation that takes an `unknown` refuses every function that requires the port (TSL-E101)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-240, T-P6-218, T-P6-254, T-P13-03]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/registry/effect.ts"
  - "packages/translate/src/effect.ts"
  - "packages/front/test/port-operation-unknown.test.ts"
  - "packages/front/test/mutation-registry.test.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/fixtures/port-operation-unknown/**"
  - "packages/translate/test/port-operation-unknown.test.ts"
  - "packages/translate/test/fixtures/port-operation-unknown/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/qadi.json"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-250 — an `unknown` parameter of a port operation

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-impl-T-P6-240, from its probes. Loud: a refusal.

## Goal
A port whose operation takes an `unknown` is a port like any other, and a value passed at that parameter lands in the carrier of `unknown`.

## Why
```ts
interface Open { readonly open: (x: unknown) => Effect.Effect<string>; readonly n: (x: number) => Effect.Effect<string> }
export const OpenTag = Context.Service<Open>("t/Open")
export function readOnly(n: number): Effect.Effect<string, never, Open> { return Effect.gen(function* () { const p = yield* OpenTag; return yield* p.n(n) }) }
```
`readOnly` is refused TSL-E101 although it never calls `open`, and so is every function whose requirement names the port. A parameter `f: (x: unknown) => string` of an ordinary function is admitted, and so is a record of the program with such a field. An operation that logs or stores takes an `unknown` often.

## Read first
- `packages/front/src/adapters/effect.ts`: `servicesRecord`, where the port becomes a field of the services record
- `packages/front/src/types/naming.ts`: the TSL-E101 of a field that holds an `unknown`, and which declarations it spares
- `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240), the site the argument lands at

## Instructions
1. Red first: a call of another operation of the port, `p.open(n)` for a number, `p.open(x)` for an `unknown`, an operation that answers with an `unknown`, a data field declared `unknown`.
2. Find the rule that refuses the services record and say why it holds for a generic instance and not for a port. If a front file outside `touches` owns it, amend (PROTOCOL §6 step 3).
3. An omitted `x?: unknown` is refused by `effect.ts#absentArgument`: its absent value is the carrier's `undefined`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/port-operation-unknown.test.ts packages/translate/test/port-operation-unknown.test.ts` → exit 0, red before the fix, with rows that run the computation in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An alias of an Effect type (T-P6-237).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T07:45Z · wf185-impl-T-P6-250 · note (todo, not claimed)
- Not claimed after five hours of waiting (the short-wait rule of the wave asks for two). `depends_on` gains the tasks that hold files of the draft: T-P6-218 (`unknown-uses.ts`, the qadi census) and T-P6-254 (`translate/src/effect.ts`). `touches` lists the files of the draft.
- **The rule that refuses is not in the type mapper.** The services record maps, with the operation's parameter at the carrier. The pass over the uses of `unknown` values (`lower/unknown-uses.ts`) refuses: the type of every Effect that requires the port reaches an `unknown`, a library type was no passthrough shape, no Effect row was a call that passes one through, and a `yield*` operand was refused. `adapters/effect.ts` and `naming.ts` do not change.
- The draft: `/home/yopu/.local/state/tslean-drafts/T-P6-250/` (`draft.patch` on the commit in `base.txt`; `spec250.py <CCR> <worktree>`, run after the rebase; `mut250.py`, run from the worktree).
- What it does:
  - A registry entry says that a call moves its operands (`unknownOperands: "moved"`) and what the type arguments of a type are to its value (`typeArguments`: `"run"` for an `Effect`, `"held"` for a `Result` and an `Option`). The pass reads it from the registry and names no library, so the closed list of seams of BEH-EL-025 stays as it is.
  - A module constant that is a computation or a function over `unknown` is admitted (`unknown-holders.ts#storesUnknown`): it was refused for the same reason.
  - An omitted argument at `x?: unknown` is the carrier's `undefined` (`translate/src/effect.ts#absentArgument`, one line).
- Checked on the draft, not on a claimed branch:
  - On the branch of T-P6-218 at 04cf19b0d: 21 test files, 500 passed, the two of this task included (Node and Lean agree on the 32 functions of the fixture and the function a constant holds); `tsc -p packages/tsconfig.json` clean.
  - On af8113fb4, before the rebases: the two test files are red without the source change (9 of 9); 31 mutants, 30 killed. The survivor drops `storesUnknown(lowered.type, …)` in `module.ts`, a check that main has and no row was found for. Goldens, corpus text, loop examples and generality census unchanged.
- Left for the claim: regenerate the qadi census (`node --experimental-strip-types scripts/tsl-census.mjs`: on af8113fb4 four declarations moved from `TSL-E101` to the cause behind it, none was gained or lost), run `spec250.py`, run `mutation-expr-s*` and the cheap gates, and run the mutants again.
- Limits: an instance of a generic interface at `unknown` (a port `Repo<unknown>`) is T-P6-278, filed. A port with an operation over `ReadonlySet<unknown>` stays refused, as such a set is everywhere: its members are told apart by identity, which the carrier does not hold.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.
