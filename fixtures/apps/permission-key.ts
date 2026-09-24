/**
 * §93 production-pilot golden (CCR-EL-048) — the extraction-ready projection
 * of qadi's REAL Permission.ts runtime key boundary
 * (../qadi/packages/core/src/Permission.ts, `permissionKey`).
 *
 * The census (effect-lean extract on the real file, --census) accounts for
 * the full production module: 14 declarations, 1 extracts unaided (the
 * Permission record itself), 13 refuse on generics, type-level machinery,
 * regex, Schema (E012/E020/E043/E044). This fixture carries the runtime
 * boundary with CONCRETE types so the invariant — the module's own
 * documented reason to exist — is provable:
 *
 *   the lookup key is INJECTIVE on valid (colon-free) segments. Two distinct
 *   valid permissions can never collide on the same subject-grant key; the
 *   predecessor shipped exactly this collision ("{a:b, c} and {a, b:c}").
 */
export interface Permission {
  resource: string
  action: string
}

export const permissionKey = (p: Permission): string => `${p.resource}:${p.action}`

/** Wire shape for the pilot differential: a grant decision for one key. */
export interface Grant {
  key: string
  allowed: boolean
}

export const grantOf = (p: Permission, allowed: boolean): Grant => ({
  key: permissionKey(p),
  allowed: allowed,
})
