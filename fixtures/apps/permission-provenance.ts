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
 * This reformulation resolves that by threading `seen` as a plain,
 * PURELY FUNCTIONAL accumulator (a `ReadonlyArray<Role>`) rather than a
 * closure-mutated `Set`, but keeps the SAME comparison operator real qadi's
 * own `seen.has(role)` uses: `seen.some((r) => r === role)`. AS
 * TYPESCRIPT/JAVASCRIPT, this `===` is reference equality, byte-identical
 * to real qadi's own `Set<Role>` — this reformulation is a change in DATA-
 * FLOW STYLE only (no closure, no mutation), not in comparison semantics,
 * so at the JS level it is unconditionally faithful to real qadi on every
 * input (confirmed by the differential test's own adversarial case,
 * `tests/differential/permission-provenance.differential.test.ts`, which
 * constructs two independently-built, structurally-identical-but-distinct
 * `Role` objects and shows both implementations agree).
 *
 * The divergence risk is real, but it lives one level further down, ONLY
 * in the LEAN EXTRACTION: Lean's inductive values have no reference
 * identity at all — `seen.some((r) => r === role)` necessarily lowers to
 * STRUCTURAL equality there (`roleEq`, SUB-R-207 below), since that is the
 * only equality Lean can express over an algebraic value. That
 * substitution is faithful — not merely convenient — for the ENTIRE
 * domain that matters: `resolveRoleGraph` (`Role.ts`'s own name-indexed
 * graph resolver, the only sanctioned constructor of a CONNECTED `Role`
 * graph in the real app) rejects a `DuplicateRoleDefinition` — two roles
 * sharing a `name` can never coexist in a graph it produces. Since
 * `Role.name` is part of the value's own structure, structural `Role`
 * equality therefore provably COINCIDES with JS reference identity for
 * any graph `resolveRoleGraph` actually produces: the one case where they
 * could diverge (two structurally-identical-but-distinct `Role` objects)
 * requires two roles with the same name, which `resolveRoleGraph` already
 * forbids. This is a DOMAIN argument about the LEAN MODEL specifically,
 * not something a JS-level differential test can check empirically (Lean
 * cannot even construct the "two distinct-but-equal" input JS reference
 * identity would distinguish) — `proof/Proof/PermissionProvenance.lean`'s
 * `visit_seen_guard` theorem is the Lean-side half of this argument; see
 * the differential test's own closing note for the full reasoning on why
 * no third test bridges this specific gap.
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
 * `seen.some((r) => r === role)` is SUB-R-207: recognized
 * (via `someAsSetHas`, `src/extract.ts`) as structurally IDENTICAL to
 * `.has()`'s own shape, reusing `setHas`'s existing `List.contains`
 * emission — which in turn needs `Role`'s own `BEq` instance. `deriving
 * DecidableEq`/`BEq` FAILS for a structure self-referential through `List`
 * (confirmed by hand against the real compiler — even the minimal
 * `structure Foo where xs : List Foo deriving DecidableEq` repro fails the
 * same way, Lean 4.34.0, no mathlib), so SUB-R-207 generates a
 * hand-written, well-founded-recursive `roleEq` function instead, with its
 * own termination proof (the SAME `.zip.attach`-membership-proof recipe as
 * `foldAttach`'s own, generalized to a pairwise list comparison via
 * `List.of_mem_zip`) — spiked and verified by hand before either template
 * was written into the emitter.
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
  if (seen.some((r) => r === role)) {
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
