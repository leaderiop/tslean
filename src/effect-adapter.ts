/**
 * Effect API recognition layer (DP-M02, artifact-01 R6 mitigation) — the
 * SINGLE source of Effect-name truth for the extractor. No other module may
 * hardcode "Effect.*" names; DoD 10 enforces the isolation.
 *
 * Version gate (pin policy): an adapter is scoped by Effect MAJOR version.
 * Minor/patch drift is tolerated — recognition is by qualified name shape.
 * A major bump needs a new adapter entry plus its corpus re-verification —
 * a controlled change (matrix: spec/components/001-effect-adapter-matrix.md).
 */
import fs from "node:fs"

export interface EffectAdapter {
  readonly id: string
  readonly effectMajor: number
  /** Qualified names the extractor recognizes for this Effect major. */
  readonly api: {
    /** Generator entry (immediate-yield gen bodies). */
    readonly gen: string
    /** The typed-effect type reference (1 arg: value; 2 args: value + error). */
    readonly effectType: string
    /** The typed failure constructor, recognized in `return yield*` position. */
    readonly fail: string
    /** The tag constructor — an svc-0 port declaration (CCR-EL-043).
     * Effect 4 names it `Context.Service` (function-style key or two-stage class). */
    readonly genericTag: string
    /** A concrete-implementation Layer constructor (CCR-EL-087) — binds a
     * literal value to a registered tag. Never itself verified (svc-0's
     * Ports structure is abstract/uninterpreted, so no proof this dialect
     * emits can depend on any ONE concrete instantiation of it); recognized
     * only to know when a top-level declaration is pure DI wiring, the same
     * role `Schema.*`-only wiring already plays. */
    readonly layerSucceed: string
  }
}

const ADAPTERS: readonly EffectAdapter[] = [
  {
    id: "effect-4",
    effectMajor: 4,
    api: {
      gen: "Effect.gen",
      effectType: "Effect.Effect",
      fail: "Effect.fail",
      genericTag: "Context.Service",
      layerSucceed: "Layer.succeed",
    },
  },
]

/** The installed `effect` package version (fixtures resolve it from the repo root). */
export function installedEffectVersion(): string {
  return JSON.parse(fs.readFileSync("node_modules/effect/package.json", "utf8")).version as string
}

/** The adapter governing the installed Effect major — E050 if none. */
export function adapterFor(version: string): EffectAdapter {
  const major = Number(version.split(".")[0])
  const adapter = ADAPTERS.find((a) => a.effectMajor === major)
  if (adapter === undefined) {
    throw new Error(
      `E050: effect version ${version} is outside the recognized adapters (${ADAPTERS.map((a) => a.id).join(", ")}) — add an adapter entry to src/effect-adapter.ts and its matrix row first (DP-M02)`,
    )
  }
  return adapter
}
