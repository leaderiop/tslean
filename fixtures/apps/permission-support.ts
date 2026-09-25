/**
 * §93 pilot (CCR-EL-084) — a SUPPORTING module, not checked on its own:
 * qadi's own `Permission.ts` idiom (`Permission`/`PermissionKey`/
 * `permissionKey`), copied byte-faithful — imported by name into
 * `iterative-role-names.ts`, mirroring real qadi's own `Role.ts` importing
 * from `Permission.ts`. See `permissionKeyInlineOf`'s own doc comment
 * (`src/extract.ts`) for why `permissionKey`'s CALL never appears in the
 * generated Lean at all (INLINED at every call site instead).
 */
export type PermissionKey<
  TResource extends string = string,
  TAction extends string = string,
> = `${TResource}:${TAction}`;

export interface Permission<
  TResource extends string = string,
  TAction extends string = string,
> {
  readonly resource: TResource;
  readonly action: TAction;
}

/** Formats a permission as its runtime lookup key. */
export const permissionKey = <TResource extends string, TAction extends string>(
  self: Permission<TResource, TAction>,
): PermissionKey<TResource, TAction> => `${self.resource}:${self.action}`;
