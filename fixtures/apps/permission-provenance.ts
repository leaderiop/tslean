/**
 * §93 pilot (CCR-EL-089) — a curated recursive reformulation of real qadi's
 * OWN `permissionProvenance` (`Role.ts`), the last-but-one open member of
 * the while-loop/mutable-state subsystem this pilot has been closing since
 * CCR-EL-082 (see `roleNames`/`flattenPermissions`/`flattenAll`,
 * `iterative-role-names.ts`, CCR-EL-083..085, and `simplify`,
 * `simplify-policy.ts`, CCR-EL-088, for the rest of that history).
 *
 * Real qadi's `permissionProvenance` differs from its Set-returning
 * siblings (`flattenPermissions`/`roleNames`) in the one way that matters:
 * its identity-keyed `seen: Set<Role>` guard is OBSERVABLE — a role's
 * `PermissionGrant`s are recorded the FIRST time it's reached, via
 * whichever inheritance path got there first (`Role.ts`'s own doc comment:
 * "the visited set is keyed on identity, not on name... two distinct Role
 * objects that happen to share a name are not the same role"). Dropping
 * the guard entirely (the trick CCR-EL-083/084/085 used) would
 * double-report a genuinely shared diamond subtree — a realistic shape,
 * not a contrived edge case, so it isn't sound here.
 *
 * This reformulation threads `seen` as a plain, PURELY FUNCTIONAL
 * accumulator (a `ReadonlyArray<Role>`) rather than a closure-mutated
 * `Set`, and — since T-P0-32 (gate H-11, option A, decided by the owner
 * 2026-09-30) — keys the guard on the role's NAME:
 * `seen.some((r) => r.name === role.name)`. Until T-P0-32 it compared
 * references (`r === role`, qadi's own `seen.has(role)`), which the new
 * pipeline refuses (TSL-E303, R-Identity, spec 007 §5): a functional model
 * has no reference identity to compare. THIS IS A DEVIATION FROM QADI, and
 * a behavioral one: the fixture now treats two DISTINCT `Role` objects
 * sharing a name as the same role, so the second one's grants are dropped
 * (qadi's own `flattenPermissions` doc comment names exactly that as the
 * bug its identity key fixed, for by-value graphs built with `role()`).
 * The two agree on every graph in which a name determines the role object:
 * in particular on every graph `resolveRoleGraph` produces, which fails
 * with `DuplicateRoleDefinition` on a repeated name and memoizes one
 * object per name (`resolved`). Provenance row: `fixtures/README.md`;
 * Node witness of the divergence:
 * `packages/translate/test/permission-provenance.test.ts`.
 * The "path so far" (real qadi's own local `PathLink` — a singly-linked
 * list, built purely to avoid O(n²) array-copying inside the loop) is
 * threaded here as a plain `ReadonlyArray<string>` instead: a real
 * performance regression against the original (O(n²) instead of O(n) over
 * a path of depth n), but not a real BEHAVIORAL difference — `PathLink`
 * was never observable, only its flattened `toPath()` result was, and this
 * reformulation computes that same flattened result directly. This also
 * sidesteps a real, separate extraction gap real qadi's own version would
 * hit (a `PathLink` interface declared LOCALLY inside the function body —
 * this dialect's interface registration only runs at module top level).
 *
 * `role.inherits.reduce((state, parent) => { const child = visit(parent,
 * state.seen, here); return {...} }, init)` is SUB-R-206's own target
 * idiom (`foldAttach`) — new to this round: a SEQUENTIAL accumulator fold
 * over a self-recursive INTERFACE's own list-typed field (visit parent 1
 * completely, INCLUDING its own sub-recursion, before visiting parent 2
 * with parent 1's updated `seen`/`grants`), genuinely different from
 * CCR-EL-088's `mapAttach` (each child processed INDEPENDENTLY, merged
 * after the fact) — this fold's real "point" (dedup ordering, first-path-
 * wins) is exactly what an independent per-child map cannot express.
 *
 * Historical (legacy pipeline, CCR-EL-089, SUB-R-207): the reference
 * comparison `seen.some((r) => r === role)` was lowered to a hand-written
 * structural `roleEq` (Lean derives no `BEq` for a structure recursive
 * through `List`). The name comparison needs neither: both pipelines emit a
 * string comparison of the `name` fields.
 */
// `Permission`/`Role` declared LOCALLY rather than imported from
// `./permission-support.ts` — mirrors `iterative-role-names.ts`'s own
// choice (CCR-EL-084's own doc comment): this dialect has no mechanism yet
// to emit a CROSS-MODULE INTERFACE's own structure into the importing
// module's generated Lean, only cross-module consts/type-aliases/
// functions. `permissionKey`'s own formula (`` `${resource}:${action}` ``,
// `Permission.ts`) is inlined DIRECTLY here rather than imported and
// called — real qadi's own cross-module `permissionKey` CALL only ever
// gets inlined by this dialect inside one narrow, unrelated recognizer
// (`permissionKeyInlineOf`, gated to `iterative-role-names.ts`'s own
// while-loop-stack-walk idiom); a general `.map()` call site like this
// one is a genuinely separate, pre-existing gap (calling ANY cross-module
// function from ordinary code emits an undefined reference in the
// generated Lean) this round doesn't need and isn't scoped to close.
export interface Permission {
  readonly resource: string;
  readonly action: string;
}

export interface Role {
  readonly name: string;
  readonly permissions: ReadonlyArray<Permission>;
  readonly inherits: ReadonlyArray<Role>;
}

export interface PermissionGrant {
  readonly permission: string;
  readonly grantedBy: string;
  readonly path: ReadonlyArray<string>;
}

interface WalkState {
  readonly seen: ReadonlyArray<Role>;
  readonly grants: ReadonlyArray<PermissionGrant>;
}

const visit = (role: Role, seen: ReadonlyArray<Role>, path: ReadonlyArray<string>): WalkState => {
  if (seen.some((r) => r.name === role.name)) {
    return { seen: seen, grants: [] }
  }
  const here: ReadonlyArray<string> = [...path, role.name]
  const seen1: ReadonlyArray<Role> = [...seen, role]
  const ownGrants: ReadonlyArray<PermissionGrant> = role.permissions.map((p) => ({
    permission: `${p.resource}:${p.action}`,
    grantedBy: role.name,
    path: here,
  }))
  return role.inherits.reduce((state: WalkState, parent: Role): WalkState => {
    const child = visit(parent, state.seen, here)
    return { seen: child.seen, grants: [...state.grants, ...child.grants] }
  }, { seen: seen1, grants: ownGrants })
}

export const permissionProvenance = (self: Role): ReadonlyArray<PermissionGrant> =>
  visit(self, [], []).grants
