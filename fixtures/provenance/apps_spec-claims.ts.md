# `apps/spec-claims.ts`

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/spec-claims.ts` | app | TSL-S8, C08.13 (D-08; not a qadi port) | claim-level exhibit: `grantWhenAllowed` (true ensures, BOUNDED(N)) and `grantIgnoringRevocation` (deliberately false ensures, REFUTED by the replay-confirmed `{allowed: true, revoked: true}`, TS and Lean agree); booleans only | delivered (T-CLAIM-10) |
