import TsLean
import TsLeanCorpus.Apps.RecordUnknownWidening

/-!
# RecordUnknownWidening — proof port (T-P2-11l): nothing extracted to prove

`fixtures/golden/tsir/manifest.json` (`refused`) holds every declaration of
`apps/record-unknown-widening.ts`, all TSL-E106 (a `Readonly<Record<string,
unknown>>` "open bag": an index signature over `unknown`, which the v0 mapper
does not model, T-P1-17 finding C1):

| Declaration | Code | Blocked by |
| --- | --- | --- |
| `t:…#Resource` (`Readonly<Record<string, unknown>>`) | `TSL-E106` | no task yet (T-P2-25 decides the model) |
| `t:…#Stamped` (interface with a `Record<string, unknown>` field) | `TSL-E106` | T-P2-25 |
| `v:…#stamp` | `TSL-E106` | T-P2-25 |
| `v:…#resourceIdentity` | `TSL-E106` | T-P2-25 |

The generated module is empty (its namespaces contain no declaration), so
there is no generated definition to state a theorem over.  All four legacy
theorems of `proof/Proof/RecordUnknownWidening.lean` (`resourceIdentity_id`,
`stamp_id`, `stamp_attributes`, `stamp_concrete_id`) are about `stamp` /
`resourceIdentity` and stay BLOCKED, not faked and not hand-derived: see
`.plan/reports/P2-proof-port/T-P2-11l.md`.  The import keeps this file building
against the emitted module, so a change of its emission is noticed here.
-/
