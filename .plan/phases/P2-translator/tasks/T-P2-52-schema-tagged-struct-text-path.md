---
id: T-P2-52
title: "The Schema initializer text path never reads a `Schema.TaggedStruct(\"Tag\", …)` tag (`schemaLiteralValue` expects `Literal(…)`): a `Schema.Union` of TaggedStruct members is refused TSL-E103 at its alias"
phase: P2
lane: front
status: in-progress
owner: wf19-impl-T-P2-52
claimed_at: 2026-12-01T05:01:05Z
size: S
priority: normal
depends_on: [T-P2-48]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/fixtures/schema-tagged-struct/**"
  - "vitest.config.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-52 — Schema.TaggedStruct members on the Schema text path

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-48 (claude-impl-48, noted in its handoff), confirmed by its review (claude-reviewer-48, 2026-09-30).

## Goal

A `Schema.Union([...])` whose members are `Schema.TaggedStruct("Tag", { … })` consts, referenced by identifier, maps from its declaration text like a union of `Schema.Struct({ _tag: Schema.Literal("Tag"), … })` members. The tag is cooked (`cookQuotedLiteral`). Anything outside the subset is refused with a located code.

## Why (measured, typescript@7.0.2, real pipeline)

```ts
import * as Schema from "effect/Schema"
const TA = Schema.TaggedStruct("\uD800", { n: Schema.Number })
const TB = Schema.TaggedStruct("B", { m: Schema.String })
const TU = Schema.Union([TA, TB])
export type TU = typeof TU.Type
```

`export type TU` is refused TSL-E103 "Schema.Union without literal _tag members" (located). Both TaggedStruct branches (`mapSchemaUnionMembers`'s identifier-member branch and `schemaMemberShape`) pass the first argument `"\uD800"` to `schemaLiteralValue`. That function reads the text between parentheses, so it only understands `Schema.Literal("…")` and returns `undefined` for a bare quoted literal. The identifier branch then rebuilds a `_tag` property as `JSON.stringify(tagValue)`, which has the same problem.

LOUD, never silent: functions that use such a union still extract through the checker path (the reviewer's probe: 75 Node-vs-Lean rows agree, with lone-surrogate tags recovered by T-P2-48). Only the alias declaration is refused. The branches are dead code, and a coverage gap for Effect-Schema-heavy code.

## Read first

- `packages/front/src/types.ts`: `mapSchemaUnionMembers`, `schemaMemberShape`, `schemaLiteralValue`, `cookQuotedLiteral` (`lower/literal-text.ts`).
- T-P1-15 / T-P1-17 (the text path), T-P2-48 (cooked Schema text).

## Deliverables

- `packages/front/src/types.ts`: a helper that reads a TaggedStruct's tag argument as one whole quoted literal (`cookQuotedLiteral`), used by both branches. The identifier branch keeps the cooked tag as a value rather than re-encoding it as text.
- Test: the probe above, plus a BOM tag and an escaped quote in the tag, extracted and compared with Node in real Lean (tag read, `===`, narrowing). The alias is no longer refused.

## Instructions

1. Add the helper and use it in both TaggedStruct branches.
2. Keep refusing (located) a non-literal tag argument, a computed or spread field object, and a member that is neither Struct nor TaggedStruct.
3. Tests as above. They must be red on main, and the corpus must stay byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code — `pnpm vitest run packages/translate/test/schema-tagged-struct.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Pitfalls

- The checker path already maps these unions under a synthesized name (`Union<tags>`). Once the alias maps by text, the uses must ref the alias's union (`namedUnionOf`), not a second same-shape inductive.

## Out of scope

- Synthesized-name collisions (T-P2-51); literal node texts and computed keys (T-P2-50).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-48 · created
- Probe: reviewer fixture (above) on the T-P2-48 branch: `t:…#TU` refused TSL-E103; `tuTag`/`tuEq`/`tuVal` extract via the checker path, and 75 rows agree with Node.
