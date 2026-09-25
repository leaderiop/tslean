/**
 * §93 pilot (CCR-EL-083, extended CCR-EL-084, CCR-EL-085) — real qadi's OWN
 * `roleNames`/`flattenPermissions`/`flattenAll` (`Role.ts`), copied byte-
 * faithful (their own doc comments included, unedited) rather than curated,
 * same convention as CCR-EL-082's `iterative-json-depth-guard.ts`:
 * SUB-R-198's whole point is that this EXACT iterative-stack-plus-identity-
 * Set idiom now extracts directly, where `role-permissions.ts` (CCR-EL-055)
 * needed a hand-written recursive reformulation instead. See
 * `iterativeRoleSetWalk`'s own doc comment (`src/extract.ts`) for how: a
 * narrow structural recognizer matches this idiom exactly and resynthesizes
 * it as that SAME already-proven recursive form (`self.inherits.map(rec)
 * .flat()`, `detectListRecursion`'s own established emission template) —
 * PROVABLY sound because the `seen` Set only ever guards against redundant
 * work, never changes the RESULT (a `Set`, so revisiting an already-
 * counted node via a second path contributes nothing new) — never a new
 * `while`/mutable-stack capability, which stays unbuilt.
 *
 * `flattenPermissions` (CCR-EL-084) is the FOR-OF/cross-module-call
 * sibling: `current.permissions`'s own for-of fan-out calls `permissionKey`
 * (imported from `./permission-support.ts`, byte-faithful to real qadi's
 * `Permission.ts`, mirroring real `Role.ts`'s own cross-module import) per
 * element. `permissionKey`'s call NEVER appears in the generated Lean —
 * INLINED at the call site instead (this per-fixture, single-module dialect
 * has nowhere else to put a cross-module function) — see
 * `permissionKeyInlineOf`'s own doc comment for the exact, narrow shape
 * verified before inlining (never assumed from the imported name alone).
 *
 * `flattenAll` (CCR-EL-085) is a genuinely DIFFERENT shape from either
 * above: a PLAIN nested for-of over an ORDINARY array parameter (`roles`),
 * no `while`, no explicit stack, no `seen` Set at all — folding each
 * element through `flattenPermissions`'s OWN result, a SAME-MODULE function
 * this dialect has already extracted by the time `flattenAll` is reached
 * (source order). See `plainForOfSetFold`'s own doc comment for the exact
 * shape verified (structurally, against `flattenPermissions`'s own already-
 * extracted signature — never assumed from the call site's identifier
 * alone) before resynthesizing to `new Set(roles.map((r) =>
 * flattenPermissions(r)).flat())` — no separate recursive helper or
 * termination proof needed, since folding a finite array through another
 * function's own result is total by construction.
 *
 * `Permission` below is declared LOCALLY (not imported from
 * `./permission-support.ts`, unlike real qadi's own `Role.ts`) — a real,
 * separate, PRE-EXISTING gap this round's own investigation surfaced but
 * does not fix: this dialect has no mechanism yet to emit a CROSS-MODULE
 * INTERFACE's own structure into the importing module's generated Lean
 * (only cross-module CONSTS/TYPE-ALIASES/FUNCTIONS, per CCR-EL-080/084) —
 * real `Role.ts`'s own generated Lean would reference an undefined
 * `Permission` for exactly this reason, invisible to the census (which
 * never compiles Lean) the same way CCR-EL-074's `Trace`/`Allow`/`Deny`
 * latent gap was. Left for a following round; not something THIS round's
 * own target capability (plain array-fold resynthesis) needs solved.
 */
import { permissionKey, type PermissionKey } from "./permission-support.ts"

export interface Permission {
  readonly resource: string;
  readonly action: string;
}

export interface Role<TName extends string = string> {
  readonly name: TName;
  readonly permissions: ReadonlyArray<Permission>;
  readonly inherits: ReadonlyArray<Role>;
}

/**
 * All permission keys granted by a role, including inherited ones.
 *
 * Depth-first with a visited set, so a diamond (two parents sharing a
 * grandparent) is walked once rather than exponentially.
 *
 * **The visited set is keyed on identity, not on `name`.** Two distinct `Role`
 * objects that happen to share a `name` are not the same role — a by-value
 * graph has no registry forbidding it, unlike the name-indexed catalogues
 * {@link resolveRoleGraph} resolves. Keying on `name` treated the second one as
 * already visited and silently dropped its permissions from the result; keying
 * on the object itself still collapses a true diamond (the same reference
 * reached by two paths) while visiting two same-named-but-distinct roles
 * separately, as their differing permissions require.
 *
 * **Iterative, with an explicit stack.** The result is a `Set`, so the order
 * roles are visited in is not observable — only which ones are, which the
 * identity-keyed `seen` set still governs exactly as a recursive walk would.
 * A direct recursion here overflows the native call stack on a long
 * inheritance chain; an explicit array does not, since it lives on the heap
 * rather than growing a call frame per level. (Ticket 86.)
 */
export const flattenPermissions = (self: Role): ReadonlySet<PermissionKey> => {
  const keys = new Set<PermissionKey>();
  const seen = new Set<Role>();
  const stack: Array<Role> = [self];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const p of current.permissions) keys.add(permissionKey(p));
    for (const parent of current.inherits) stack.push(parent);
  }

  return keys;
};

/** All permission keys granted by any of the given roles. */
export const flattenAll = (roles: ReadonlyArray<Role>): ReadonlySet<PermissionKey> => {
  const keys = new Set<PermissionKey>();
  for (const r of roles) for (const k of flattenPermissions(r)) keys.add(k);
  return keys;
};

/**
 * The transitive set of role names a role stands for, including its own.
 *
 * Walked with an identity-keyed visited set, like {@link flattenPermissions} —
 * two distinct `Role` objects sharing a `name` are still two roles to walk, so
 * a role reachable only through the second one is not skipped just because its
 * name was already added to the result.
 *
 * Iterative for the same reason as {@link flattenPermissions}: the result is a
 * `Set`, so traversal order is not observable and an explicit stack can pop in
 * whatever order it likes, but a direct recursion would still overflow the
 * native call stack on a very deep chain. (Ticket 86.)
 */
export const roleNames = (self: Role): ReadonlySet<string> => {
  const names = new Set<string>();
  const seen = new Set<Role>();
  const stack: Array<Role> = [self];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    names.add(current.name);
    for (const parent of current.inherits) stack.push(parent);
  }

  return names;
};
