import type { LibraryModelEntry } from "./index.ts"

/** Effect adapter registry area (ADR-EL-016, EL-COMP-011 §4/§10; T-P5-02).
 *
 * Every entry is keyed on declaration origin plus export name (§1). `gen` owns
 * a generator block (T-P0-09); the other rows are lowered by the adapter
 * (`src/adapters/effect.ts`) into the TSIR encoding of EL-COMP-011 §10, never
 * into a facade `libCall` of `es.ts`'s contract nor an opaque external. The
 * arity is the DATA-FIRST arity: the adapter admits no other call shape
 * (data-last forms refuse with TSL-E401). The type entries name the `lib`
 * types the adapter's type mapping produces; `lib:ts/never#type` is the
 * uninhabited TypeScript `never` in an Effect channel (`Empty` in Lean, `Unit`
 * in the requirement position). The two `Context#Service` entries are the
 * adapter's port forms: the tag evaluated as an effect (a port read) and the
 * application of one of the port's operations. */
const row = (name: string, arity: number): LibraryModelEntry => ({
  id: `pkg:effect/Effect#${name}`,
  kind: "fn",
  arity,
  status: "adapter",
})

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  {
    id: "pkg:effect/Effect#gen",
    kind: "fn",
    arity: 1,
    status: "block-owner",
  },
  row("succeed", 1),
  row("fail", 1),
  row("sync", 1),
  row("map", 2),
  row("flatMap", 2),
  row("catchTag", 3),
  row("catch", 2),
  row("result", 1),
  row("option", 1),
  row("all", 1),
  { id: "pkg:effect/Context#Service", kind: "fn", arity: 1, status: "adapter" },
  { id: "pkg:effect/Context#Service.op", kind: "method", arity: 1, status: "adapter" },
  { id: "pkg:effect/Effect#Effect", kind: "type", arity: 3, status: "adapter" },
  { id: "pkg:effect/Result#Result", kind: "type", arity: 2, status: "adapter" },
  { id: "pkg:effect/Option#Option", kind: "type", arity: 1, status: "adapter" },
  { id: "pkg:effect/Layer#Layer", kind: "type", arity: 0, status: "adapter" },
  { id: "lib:ts/never#type", kind: "type", arity: 0, status: "adapter" },
]
