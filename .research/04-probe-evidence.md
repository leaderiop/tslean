# 04: Probe evidence

The probes ran from the session scratchpad. Nothing was added to the repo: the scripts were copied into `.scratch/` only for module resolution, and deleted right after.

## Probe 1: checker on a real fixture

- tsconfig (temporary): `strict`, `module/moduleResolution: nodenext`, `noEmit`, `files: [fixtures/apps/payment-service.ts]`
- API: `new API({ cwd })` → `updateSnapshot({ openProjects: [tsconfig] })` → `getProjects()[0]` → `program.getSourceFile` / `checker.*`

Output:

```text
startup+program ms 69 stmts 10
call state.payments.find | sym: find          | type: PaymentRecord | undefined
call Effect.gen          | sym: gen           | type: Effect<{ _tag: "Stored"; state: PaymentState; receipt: string; chargesIssued: number; } | …
call findReceipt         | sym: findReceipt   | type: string | undefined
call makeReceipt         | sym: makeReceipt   | type: string
diags 0 total ms 86
```

What this shows:

- The native `tsgo` spawns and builds the program in **69 ms**, including resolving `effect@4.0.0-rc.117` from `node_modules`. That's cheaper than or comparable to today's per-file `execFileSync` + JSON dump.
- `Effect.gen` resolves to a real symbol, and its call type is the fully inferred `Effect<A, E, R>` with a structured success type. Today `extract.ts` has to reconstruct that from annotations by hand.
- Semantic diagnostics are available, which is what the proposed pre-extraction gate needs.

## Probe 2: offsets with non-ASCII text

Source:

```ts
// em—dash → arrow ✓ 😀
import { Effect } from "effect"
export const prog = Effect.gen(function* () { return 1 })
```

Result: `sf.text.slice(callee.pos, callee.end)` gave `" Effect.gen"`. That's the correct span in **UTF-16** (JS string) units, even with a 4-byte emoji and 3-byte characters before it. `pos` includes leading trivia, the same as classic TS, so it needs a skip-trivia helper. The byte→char remapping in `src/parseTree.ts` becomes unnecessary.

Symbol objects expose `name`, `flags`, `declarations` (as handles), and so on. The next step, a declaration-origin check to confirm `gen` comes from `effect`, would go through `getAliasedSymbol` plus the declaration's source file. I didn't finish exploring that in this probe, so treat it as the first thing to confirm in the spike.

## Environment

- `typescript` 7.0.2 (`node_modules/typescript/package.json` → exports `./unstable/sync`, `./unstable/async`, `./unstable/ast`, `./unstable/ast/is`, `./unstable/ast/factory`, `./unstable/ast/visitor`, …)
- `effect` 4.0.0-rc.117, `@effect/tsgo` 0.45.0 (supports TS `7.0.2`)
- Node ≥ 22.12, macOS (Darwin 25.6)
