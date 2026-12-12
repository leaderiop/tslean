// T-P0-74: template literal types map to `string` (the model's `str`) at every position.

/** qadi's `Permission.ts` idiom: a generic alias whose holes are both `string` by default. */
export type PermissionKey<TResource extends string = string, TAction extends string = string> = `${TResource}:${TAction}`

export interface Permission {
  readonly resource: string
  readonly action: string
}

/** A result position. */
export const keyOf = (p: Permission): PermissionKey => `${p.resource}:${p.action}`

/** A parameter position, a non-`string` hole, and a literal prefix. */
export type SpanKey = `qadi.${string}`
export type Numbered = `id-${number}`
export const spanLength = (k: SpanKey): number => k.length
export const numberedLabel = (n: Numbered): string => n

/** A record field, a set element, a map key, an option and an array element. */
export interface Grant {
  readonly permission: PermissionKey
  readonly grantedBy: string
}
export const grantKey = (g: Grant): string => g.permission
export const keys = (ps: ReadonlyArray<Permission>): ReadonlySet<PermissionKey> => new Set(ps.map(keyOf))
export const countByKey = (m: ReadonlyMap<PermissionKey, number>, k: PermissionKey): number => m.get(k) ?? 0
export const firstKey = (ks: ReadonlyArray<SpanKey>): SpanKey | undefined => ks[0]

/** Equality against a string literal and string methods keep their string meaning. */
export const isAdminKey = (k: PermissionKey): boolean => k === "admin:all"

/** A union of a template literal with a non-string kind: a `typeof` union whose string member is `str`. */
export const widthOf = (w: `${number}px` | number): number => (typeof w === "number" ? w : w.length)
