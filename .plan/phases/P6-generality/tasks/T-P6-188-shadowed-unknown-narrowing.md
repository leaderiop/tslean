---
id: T-P6-188
title: "An `unknown` parameter that shadows another local and is narrowed by a `match` is emitted under a name Lean does not parse (`x#2_kind_N`)"
phase: P6
lane: translate
status: in-progress
owner: wf165-impl-T-P6-188
claimed_at: 2026-12-25T06:01Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/shadowed-unknown-narrowing.test.ts"
  - "packages/translate/test/fixtures/shadowed-unknown-narrowing/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-188 — a narrowed `unknown` parameter that shadows another local

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-rev-T-P6-173`, who met it in a probe of T-P6-173. It does not come from that task.

## Goal
The function below elaborates.

## Why
It is extracted and emitted, and the real compiler rejects the text (`unexpected token '#'; expected '=>'`). Loud, never a wrong value:

```ts
export function shadowed(x: unknown): string[] { return Array.isArray(x) ? x.map((x) => (typeof x === "string" ? x : "?")) : [] }
```

The inner `x` is the local `x#2`, written `«x#2»` where it is bound and read. The payload of its `match` is named from the raw name and is not escaped:

```lean
pure (match «x#2» with | .str x#2_kind_6 => (x#2_kind_6) | _ => (TsLean.JsString.ofUtf16 "?"))
```

With the inner parameter named `y` it elaborates.

## Read first
- `withMatched` in `packages/translate/src/unknown-match.ts` (``ctx.names.fresh(`${ctx.lean.local(guard.id)}_kind`)``), and how `packages/translate/src/lean-names.ts` escapes a local
- The other fresh names built from a local's name (`${name}_kind` in `packages/translate/src/expr.ts`): check each with a shadowed local, and add the file to `touches` if one is affected

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/shadowed-unknown-narrowing.test.ts` → exit 0, against the real Lean compiler: a shadowed `unknown` parameter narrowed to each kind that has a payload gives Node's values, in a `?:` and in an `if`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new code are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The spelling of a shadowed local itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
