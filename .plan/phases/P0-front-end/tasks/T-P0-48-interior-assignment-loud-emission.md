---
id: T-P0-48
title: "Re-admit the unaliased interior assignment (`o.f = v`, `xs[i] = v` on a `let` local nobody else holds) as a rebinding; TSL-E314 refuses every interior assignment until then"
phase: P0
lane: front
status: in-progress
owner: wf12-impl-T-P0-48
claimed_at: 2026-11-30T06:40:44Z
size: S
priority: normal
depends_on: [T-P0-47]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/fixtures/receiver-mutation/**"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "fixtures/golden/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-48 — Re-admit the unaliased interior assignment

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-47 · **Related:** T-P0-36 (whole-parameter assignment), T-P3-05 (backward functions), T-P2-31 (local builders)

## Why

Review of T-P0-47 (omp-reviewer, 2026-09-29) probed interior assignment and found it was NOT loud for a `let` local, contrary to the implementer's note. The emission is a rebinding of the root name (`o := { o with n := 2 }`); a `const` or parameter root is rejected by Lean ("Variable `o` cannot be mutated", loud), but a `let` root builds and the update reaches only that name:

```ts
export const aliasInterior = (): number => { let o = { n: 1 }; const p = o; o.n = 2; return p.n }            // JS 2, emitted Lean 1
export const aliasInteriorArr = (): number => { let a = [1, 2]; const b = a; a[0] = 9; return b[0] ?? 0 }   // JS 9, Lean 1
export const aliasParamLet = (q: { n: number }): number => { let o = q; o.n = 2; return q.n }               // JS 2, Lean q.n unchanged
export const aliasInLambda = (): number => { let o = { n: 1 }; const f = () => o.n; o.n = 5; return f() }   // JS 5, Lean 1
export const nested = (): number => { let o = { a: { n: 1 } }; const e = o.a; o.a.n = 7; return e.n }       // JS 7, Lean 1
```

Same class as the receiver mutation TSL-E313 refuses. The reviewer added the sound minimum to the T-P0-47 branch: **TSL-E314 refuses every interior assignment** (any root, any depth, compound forms), fixtures `interior*` in `packages/front/test/fixtures/receiver-mutation/input.ts`. Corpus census: 0 changes (`fixtures/apps` has none).

## Deliverables (optional narrowing; the soundness fix is already in)

- re-admit a depth-1 interior assignment on a `let` local that is initialised by a fresh temporary (`isFreshTemporary`), is never captured by a lambda, and whose every other occurrence is the base of a field/index read, the receiver of a read-only built-in, or the operand of `return` (no alias, no element view, no closure) — emitted as the `let mut` rebinding it already is, with Node-derived `#guard`s; every other shape stays TSL-E314;
- or, if T-P3-02's escape facts are wired first, use them instead of the syntactic rule.

## Acceptance criteria

- [ ] each of the five probes above stays refused (TSL-E314), and the re-admitted shape `let o = { n: 0 }; o.n += 1; return o` evaluates to the ECMAScript value in Lean (`#guard`)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
