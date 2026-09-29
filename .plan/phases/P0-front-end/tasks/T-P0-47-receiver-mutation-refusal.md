---
id: T-P0-47
title: "Receiver-mutating calls (`groups.set(k, v)`, `out.push(x)`, `xs.sort()`, `Object.assign(t, …)`) on a local or parameter silently vanish from the emitted Lean: refuse them at lowering (TSL-E313)"
phase: P0
lane: front
status: done
owner: omp-front-mut
claimed_at: 2026-09-29T00:00:00Z
size: M
priority: critical-path
depends_on: [T-P0-38, T-P0-39]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/mutating-members.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/mutating-members.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-48-interior-assignment-loud-emission.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-49-share-mutating-member-table.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-10-external-and-callback-mutation.md"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/receiver-mutation/**"
  - "packages/front/test/corpus-accounting.test.ts"
  - "fixtures/golden/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".plan/reports/P0-front-end/T-P0-47.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-151
---

# T-P0-47 — Receiver-mutation is never silently dropped

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-38, T-P0-39 · **Origin:** T-P2-11k / T-P2-11m proof ports (`groupByHead` returns only `JsMap.empty`)

## Goal

`fixtures/apps/group-by-head.ts#groupByHead` (and its copy in `field-path-project.ts`) mutates a local builder through `Map#set` / `Array#push`. The lowering emits an `extCall` whose result is bound to `_`, the builder is an immutable `let`, so the Lean function can only return the empty map while TypeScript returns the grouped map: a silently wrong extraction that builds. The ownership passes are not wired into extraction, so nothing refused it. Until receiver mutation is threaded as a backward function (T-P3-05/T-P3-08), the lowering must refuse every declaration that mutates a receiver the value semantics cannot carry.

## Deliverables

- one shared, ECMA-262-verified table of receiver-mutating members (arrays, Map, Set, Weak*, typed arrays, DataView, Date, RegExp `lastIndex`, iterators, `Object`/`Reflect`/`Atomics` statics) with an accounting test against the TypeScript lib declarations;
- a lowering-time check on the total walker (`tsir-walk.ts`): a mutating call whose mutated operand (receiver, or first argument of a static) is not a provably fresh temporary refuses the enclosing declaration with the new code `TSL-E313` (registered via CCR-EL-151);
- failing-first probes, a corpus-accounting assertion, regenerated goldens/corpus, and a census in the report;
- follow-ups filed for what is found and not fixed.

## Acceptance criteria

- [x] every mutating member x receiver kind probe passes; the groupByHead fixture is refused with `TSL-E313`
- [x] corpus accounting: no extracted function contains an unmodelled receiver-mutating call on a non-fresh operand
- [x] generators `--check` twice; 47/47 `lake build TsLeanCorpus.Apps.<M>`; `lake build TsLeanCorpus TsLeanProofs`; `check-lean-axioms` x3; `pnpm check`; `pnpm tsc -p packages/tsconfig.json`

## Out of scope

- Modelling the mutation (backward functions): T-P3-05 / T-P3-08.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T18:50Z · omp-front-mut · claimed → review
- Did: `TSL-E313` refusal at lowering (`packages/front/src/lower/receiver-mutation.ts`, table `packages/front/src/mutating-members.ts` checked against the TS lib by `mutating-members.test.ts`); wired into `lowerFunctionLikeBound` and module constants. Two declarations change status: `group-by-head#groupByHead`, `field-path-project#groupByHead` (extracted -> refused TSL-E313). Test-only opt-out `keepReceiverMutation` so the unwired ownership passes keep their tests on real IR (pinned: no production source sets it).
- Acceptance: `pnpm vitest run packages/front/test/receiver-mutation.test.ts packages/front/test/mutating-members.test.ts` -> 32 passed (8 fail on the old wiring); generators `--check` x2 byte-identical; 47/47 `lake build TsLeanCorpus.Apps.<M>`; `lake build TsLeanCorpus TsLeanProofs` ok; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs clean; `pnpm tsc -p packages/tsconfig.json` exit 0; `pnpm check` exit 0 (second run; the first stopped at the front-hygiene corpus-name gate, fixed by rewording); spec checks + `check-plan` ok.
- Evidence: .plan/reports/P0-front-end/T-P0-47.md
- Open: follow-ups T-P2-31, T-P0-48, T-P0-49, T-P3-10. Unmerged branches k (T-P2-23) and m (T-P2-28 proof) reference removed externals: they must be redone.

### 2026-09-29T19:05Z · omp-reviewer · review → done
- Decision: approved with reviewer amendments, merged ff-only onto main (rebased over 25 main commits, no conflicts; spec README 1.153 and CCR-EL-151 unique, no renumbering needed).
- Escape probes (about 130 shapes through `extractProgram`, scratch fixtures, not committed): every mutating member class x operand kind, alias `p.call`, `.bind`, `.apply`, optional call, computed member (E213), destructured method (E230), spread args (E214), `Array.prototype.push.call`, `Reflect.*`, `Object.*` statics, typed arrays (E104), generics/monomorphized instances, class members, generators (E238), async, lambdas, closures, module constants, try/finally, `??`/`&&`/`?:` positions: none extracts silently. Fresh-temporary exemption: `xs.slice().sort()`, `[...xs].sort()`, `Array.from(set).reverse()`, `Object.assign({...a}, b)`, `new Map(m).set(..)` extract (correct); `const t = xs.slice(); t.sort()`, `Object.assign(a, b)`, `xs.slice()[0].push`, `Object.assign({}, a).items.push`, `({...a}).items.push`, `[a][0].push` are refused; mutation inside a lambda on a captured local is refused by E313 (and by E302 for scalar captures).
- ESCAPE FOUND (silent wrong meaning, fixed here): interior assignment on a `let` local. The implementer recorded interior assignment as loud (T-P0-48). It is loud only for `const`/parameter roots (Lean: "Variable `o` cannot be mutated", reproduced). A `let` root emits `let mut o …; o := { o with n := 2 }` and builds, updating only that name: `let o = {n:1}; const p = o; o.n = 2; return p.n` (JS 2, Lean 1); `const b = a; a[0] = 9; b[0]`; a closure reading `o` before `o.n = 5`; `let o = q; o.n = 2; q.n`; nested `o.a.n = 7` under `const e = o.a`. Fixed with TSL-E314 (every assignment to a non-local place refused, spec 007 §4a R-InteriorAssignment, spec 008 row, same CCR-EL-151), fixtures `interior*`, two existing tests adjusted (`block-lambda.test.ts` own-local write now refused E314; `ownership-params.test.ts` extracts with the test-only `keepReceiverMutation`). Corpus census unchanged by E314 (no `fixtures/apps` interior assignment). T-P0-48 rescoped to re-admitting the provably unaliased shape.
- Failing-first: reverting `lower/module.ts` to main fails 11 tests of the two files (8 claimed). Member table vs lib: a fake `frobnicate` added to a scratch copy of `lib.es5.d.ts` `interface Array` fails "classifies EVERY member" (`Array#frobnicate`). Census: only `groupByHead` x2 change status (90 functions + 6 constants extracted, 98 front refusals); `External.lean` loses exactly `Array#push`, `Map#get`, `Map#set`, `ReadonlyArray#slice_fe09fd66`. `keepReceiverMutation` pin test passes (set only in extract.ts, context.ts, module.ts plumbing; tests only in ownership-local/params and the receiver-mutation test).
- Renumbering: the follow-up id T-P2-30 collided with main's `T-P2-30-array-index-callbacks-slice-interpreted`; this branch's follow-up is now T-P2-31 (file renamed, id, touches, report and handoff references fixed).
- Acceptance: `pnpm vitest run packages/front/test/receiver-mutation.test.ts packages/front/test/mutating-members.test.ts` 32 passed before amendment; `pnpm check` attempt 1 failed at check-plan (duplicate T-P2-30, fixed), attempt 2 failed two tests (block-lambda, ownership-params, exposed by E314, fixed), attempt 3 exit 0 (3m22s, load 11); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0 (113 jobs); `check-lean-axioms` TsLean 1095 / TsLeanCorpus 1772 / TsLeanProofs 811 declarations clean; generators `--check` x2 byte-identical (48 goldens, 97 corpus files); per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; check-registries, check-links, check-ccr, check-dod-table, check-plan (207), `pnpm tsc -p packages/tsconfig.json` exit 0.
- Open: T-P2-31 (local builders, gates T-P2-EXIT), T-P0-48, T-P0-49, T-P3-10.
