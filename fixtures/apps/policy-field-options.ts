/**
 * §93 pilot — INV-PILOT-002, the second real-qadi invariant (CCR-EL-048
 * follow-through, SUB-R-127 + SUB-R-129 consumer): qadi's Policy.ts
 * documents `FieldOptions.fields` as "Restricts the fields visible when
 * this policy allows. Omitted means all." — dropping or corrupting that
 * restriction on the way through a policy combinator is an
 * information-disclosure defect, not a cosmetic one.
 *
 * This fixture is now byte-faithful to real qadi's `hasRole` signature,
 * including the optional-RECEIVER form (`options?: FieldOptions`, i.e.
 * `options?.fields` where `options` is itself `Option<FieldOptions>`) —
 * SUB-R-129 lowers that to `Option.bind`, flattening the two Option layers
 * `?.` also flattens at the TS level, verified through the real Lean
 * compiler, not just extraction.
 */
export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

/** A minimal projection of real qadi's `Policy` union onto `HasRole`'s own
 * shape — real qadi's role field is `RoleName` (`Brand.nominal<RoleName>()`
 * applied to `role`), which is the identity at runtime (Brand is a
 * compile-time-only marker), so comparing against a plain `string` here is
 * faithful. */
export interface RolePolicy {
  readonly _tag: string
  readonly role: string
  readonly fields: ReadonlyArray<string> | undefined
}

const fieldsKey = (fields: ReadonlyArray<string> | undefined): FieldOptions =>
  fields === undefined ? {} : { fields }

export const hasRole = (role: string, options: FieldOptions | undefined): RolePolicy => ({
  _tag: "HasRole",
  role,
  ...fieldsKey(options?.fields),
})
