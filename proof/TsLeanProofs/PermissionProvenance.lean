import TsLean
import TsLeanCorpus.Apps.PermissionProvenance

/-!
# PermissionProvenance — proof port (T-P2-11m): nothing extracted to prove

`fixtures/golden/tsir/manifest.json` (`refused`) holds, for
`apps/permission-provenance.ts`:

| Declaration | Code | Blocked by |
| --- | --- | --- |
| `v:…#visit` | `TSL-E303` (`seen.some((r) => r === role)` compares two `Role` objects by reference, R-Identity) | T-P0-32 (`needs-human`, gate H-11) |
| `v:…#permissionProvenance` | `TSL-E217` (depends on the refused `visit`) | T-P0-32 |

The emitted declarations are the four types only (`Record_Permission`,
`Record_Role` — a nominal recursive structure —, `Record_PermissionGrant`,
`Record_WalkState`), so no generated function exists to state a theorem over.
All 14 legacy theorems of `proof/Proof/PermissionProvenance.lean`
(`visit_leaf_smoke`, `visit_own_permission_smoke`, `visit_seen_guard`,
`role_beq_false_of_name_ne`, `role_beq_refl_grandparent`, `hgp1`, `hpa`, `hgp2`,
`hpb`, `permission_provenance_absorbs_shared_diamond`, `role_beq_refl_leaf`,
`hleaf1`, `hleaf2`, `permission_provenance_dedups_repeated_parent`) are about
`visit` / `permissionProvenance` or the legacy structural `roleEq`, and stay
BLOCKED: not faked, not hand-derived, and NOT re-stated over a structural
comparison, because the refusal is exactly that JavaScript compares references
and a structural `BEq` would prove a different program (R-Identity; option B of
gate H-11 would state the assumption in every theorem).  See
`.plan/reports/P2-proof-port/T-P2-11m.md` and follow-up T-P2-27, which ports
them once the owner resolves H-11 (option A or B).  The import keeps this file
building against the emitted module.
-/
