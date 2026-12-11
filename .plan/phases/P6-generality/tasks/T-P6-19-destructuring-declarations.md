---
id: T-P6-19
title: "Destructuring `const`/`let` declarations (`const [a, b] = e`, `const { x, y } = o`, holes and nesting) lower to one binding per name through a single evaluation of the initializer"
phase: P6
lane: front
status: in-progress
owner: wf43-impl-T-P6-19
claimed_at: 2026-12-11T00:24:40Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/fixtures/destructuring-declarations/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/destructuring-declarations.test.ts"
  - "packages/translate/test/fixtures/destructuring-declarations/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-287
---

# T-P6-19 — Destructuring `const`/`let` declarations lower to one binding per name through a single evaluation of the initializer

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E230` *destructuring declarations bind several names* (census rank 44: 1 declaration, compare-versions 1; the census counts a declaration's first refusal only, so later destructurings are masked).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A local `const`/`let` declaration whose name is an array or object binding pattern lowers to a fresh temporary holding the initializer (evaluated once) followed by one binding per name, read by index (array pattern, holes skipped) or by property (object pattern), recursively for nested patterns, with the same refusals the equivalent hand-written reads would get.

## Why

`packages/front/src/lower/stmt.ts` refuses every non-identifier declaration name (`TSL-E230` "destructuring declarations bind several names — declare each binding separately"). Destructuring a pair or a split result is ordinary TypeScript.

Evidence (`ts-lean extract --project … --json`; probes in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/utils.ts#compareStrings` (L35): `const [ap, bp] = forceType(tryParse(a), tryParse(b));` → `TSL-E230`. `compareStrings` is the element comparison of `compareSegments`, which `compareVersions` calls.
- `compare-versions@497a7e0` `v:src/satisfies.ts#satisfies` has `const [a, b] = range.split(' - ', 2)` and `const [v1, v2, v3, , vp] = validateAndParse(version)` (a hole), masked today by `TSL-E208`.
- Probe: `const [ap, bp] = forceS(a, b)` with `forceS: (a: string, b: string) => string[]` → `TSL-E230`; the same body with `const t = forceS(a, b); const ap = t[0]; const bp = t[1]` gets past the declaration (and stops at the next construct, `TSL-E212`, T-P6-20).

## Read first

- `packages/front/src/lower/stmt.ts` (the variable-declaration lowering and the `TSL-E230` site)
- `packages/front/src/lower/expr.ts` (element and property reads: what `t[0]` on an array, a tuple and a string lowers to, and its option type under `noUncheckedIndexedAccess`-free typing)
- spec 008 row `TSL-E230`
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer

## Deliverables

- the lowering of array and object binding patterns in local declarations (including holes, nesting, and a `let` pattern)
- tests, including a Node agreement test, and the narrowed `TSL-E230` row
- the regenerated census

## Instructions

1. Lower `const <pattern> = e` to `const $t = e` (a synthesized, collision-free name, see T-P2-51) and, for each name in source order, `const name = <read of $t>`; an array pattern element reads `$t[i]` by its position (holes advance the index), an object pattern element reads `$t.key` (a renamed `key: name` too).
2. The type of each binding is the checker's type at the binding name; the read must lower exactly as the hand-written read would (a tuple member, an array element whose type the checker gives as `T` although JavaScript may yield `undefined` past the end: keep the existing rule for `xs[i]` and say in the handoff which it is).
3. Keep refused, located, with a registered detail: a default value in a pattern (`[a = 1]`), a rest element (`[a, ...rest]`, `{ a, ...rest }`: R-Exact for objects), a computed key, and destructuring of an iterable that is not an array or tuple (it runs the iterator protocol).
4. Parameters with a binding pattern (`function f([a, b])`, luxon's "parameter of <name> has no simple name") stay out of scope unless the same lowering covers them at no extra cost; say so in the handoff.

## Acceptance criteria

- [ ] array, object, nested and holed patterns extract and agree with Node; the refused forms stay refused with their detail — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] `v:src/utils.ts#compareStrings` (compare-versions) no longer carries `TSL-E230` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t19` (codes listed in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The initializer is evaluated once: never re-lower `e` per name (a call with a side effect or a throw would run twice).
- An array pattern on a `string` reads code units by index, not code points (ADR-EL-009), and destructuring a string uses its iterator (code points): refuse a string initializer rather than get it wrong.
- The synthesized temporary must not collide with a source name (T-P2-51).

## Out of scope

- Destructuring assignment (`[a, b] = [b, a]`) and `for (const [k, v] of …)` heads unless they reuse this lowering for free
- Parameter defaults (`TSL-E230` *parameter `<name>` has a default value*, luxon)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/destructuring-declarations.test.ts`, `packages/front/test/fixtures/destructuring-declarations/**`, `packages/front/test/lower-stmt.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/destructuring-declarations.test.ts`, `packages/translate/test/fixtures/destructuring-declarations/**`
