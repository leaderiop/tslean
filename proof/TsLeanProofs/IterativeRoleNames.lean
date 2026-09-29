import TsLean
import TsLeanCorpus.Apps.IterativeRoleNames

/-!
# IterativeRoleNames — proof port (T-P2-11k): nothing extracted to prove

`fixtures/golden/tsir/manifest.json` (`refused`) holds, for
`apps/iterative-role-names.ts`:

| Declaration | Code | Blocked by |
| --- | --- | --- |
| `t:…#Role` (generic recursive interface `Role<TName>`) | `TSL-E122` | T-P0-31 |
| `v:…#flattenPermissions` | `TSL-E118` | T-P0-31 |
| `v:…#flattenAll` | `TSL-E118` | T-P0-31 |
| `v:…#roleNames` | `TSL-E118` | T-P0-31 |

The only emitted declaration is the non-generic `Permission` record
(`Record_Permission`, the shared shape of two `JsString` fields), so
there is no generated function to state a theorem over.  Every legacy theorem
of `proof/Proof/IterativeRoleNames.lean` is about `flattenPermissions`,
`flattenAll` or `roleNames` (or the legacy re-synthesis `roleNamesRec` /
`flattenPermissionsRec`), except `mem_dedupStrings`, which is about the legacy
copy of the `[...new Set(xs)]` dedup and is already proved over the emitted
dedup in `TsLeanProofs.SecurityLabel.mem_dedupStrings` (T-P2-21).  The other 15 stay BLOCKED, not faked and not hand-derived: see
`.plan/reports/P2-proof-port/T-P2-11k.md` for the theorem-by-theorem table and
the follow-up task.  The import below keeps this file building against the
emitted module, so a change of its emission is noticed here.
-/
