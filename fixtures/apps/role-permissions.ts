/**
 * Role permission-flattening corpus (INV-QD tranche, CCR-EL-055): qadi's
 * Role.ts `flattenPermissions`/`roleNames` in corpus form — the unbounded-
 * fan-out sibling of CCR-EL-041's fixed-arity recursion. Real qadi's
 * `inherits: ReadonlyArray<Role>` lets a role have any number of parents
 * (not a fixed left/right), walked with an explicit `Set`+stack for
 * identity-based diamond dedup; this corpus drops the dedup (real qadi's
 * result is a `Set` precisely because duplicate keys from a diamond are
 * harmless, not because their absence is required) and uses plain
 * recursion instead of an explicit stack, so the differential compares by
 * SET membership, not list identity.
 */
export interface RNode {
  readonly name: string
  readonly perms: ReadonlyArray<string>
  readonly inherits: ReadonlyArray<RNode>
}

export const flattenPermissions = (self: RNode): ReadonlyArray<string> => {
  const inherited = self.inherits.map((r) => flattenPermissions(r)).flat()
  return [...self.perms, ...inherited]
}

export const roleNames = (self: RNode): ReadonlyArray<string> => {
  const fromParents = self.inherits.map((r) => roleNames(r)).flat()
  return [...fromParents, self.name]
}
