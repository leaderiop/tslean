import TsLean
import TsLeanCorpus.Apps.RecordUnknownWidening

/-!
# RecordUnknownWidening — refused by the `unknown` model (T-P2-25)

T-P2-25 decided the model of an open record over `unknown`: a `Readonly<Record<string, unknown>>` "open bag" is the TSIR
`map` from `string` to the one `unknown` carrier `TsLean.Unknown` (H-14; the `TslValue` option is withdrawn, `TslValue`
is the DRT wire view), the same `map` the alias declaration `type R = Record<string, V>` maps to from syntax, with NO
type-based fact about its values. A checker-typed `Record<string, V>` (a field, a parameter) maps to it too; it was the
unresolved-mapped-type refusal TSL-E106.

The module then meets the `unknown` model of T-P0-45, which admits only an INSPECTED `unknown` value
(`fixtures/golden/tsir/manifest.json`):

| Declaration | Outcome | Why |
| --- | --- | --- |
| `t:…#Resource` (`Readonly<Record<string, unknown>>`) | type-only, maps (`map str unknown`) | an alias emits no Lean declaration of its own |
| `t:…#Stamped` (`attributes: Readonly<Record<string, unknown>>`) | `TSL-E101` | a record field that stores an `unknown` value passes it through |
| `v:…#stamp` | `TSL-E101` | builds `Stamped`: stores the bag in the field `attributes` |
| `v:…#resourceIdentity` | `TSL-E101` | "the parameter `self` holds an `unknown` value inside a map type": returned as it is |

Passthrough of an `unknown` value is T-P0-46's slice of the construct. **T-P0-46 admits it (2026-12-15):** `Stamped`
maps (its `attributes` field the map of the carrier), and `stamp` and `resourceIdentity` are extracted and emitted
(`TsLeanCorpus.Apps.RecordUnknownWidening.{stamp, resourceIdentity}`, over `TsLean.JsMap TsLean.Unknown`); the table
above is the state before it. The four legacy theorems of `proof/Proof/RecordUnknownWidening.lean`
(`resourceIdentity_id`, `stamp_id`, `stamp_attributes`, `stamp_concrete_id`) are T-P2-142's to port over the emitted
definitions, not faked and not hand-derived here: see `.plan/reports/P2-proof-port/T-P2-25.md`. The import keeps this
file building against the emitted module, so a change of its emission is noticed here.
-/
