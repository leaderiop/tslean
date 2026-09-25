/**
 * §93 pilot (CCR-EL-083) — real qadi's OWN `roleNames` (`Role.ts`), copied
 * byte-faithful (its own doc comment included, unedited) rather than
 * curated, same convention as CCR-EL-082's `iterative-json-depth-guard.ts`:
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
 * `Permission` below is a NOT-byte-faithful, minimal same-shape stand-in
 * for the real cross-module `Permission` (`Permission.ts`) — `roleNames`
 * itself never reads `Role.permissions` at all, but `Role`'s own
 * declaration (copied byte-faithful) still needs SOME same-module type
 * there for the generated Lean to reference. `flattenPermissions` (the
 * sibling that DOES read `permissions`, via a for-of fan-out into a
 * CROSS-MODULE `permissionKey` call) needs a genuinely different, harder
 * capability and is NOT included here — see `iterativeRoleSetWalk`'s own
 * doc comment.
 */
export interface Permission<
  TResource extends string = string,
  TAction extends string = string,
> {
  readonly resource: TResource;
  readonly action: TAction;
}

export interface Role<TName extends string = string> {
  readonly name: TName;
  readonly permissions: ReadonlyArray<Permission>;
  readonly inherits: ReadonlyArray<Role>;
}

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
