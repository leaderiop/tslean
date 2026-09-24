/**
 * §93 pilot — INV-PILOT-003, the third real-qadi invariant (CCR-EL-048
 * follow-through, SUB-R-131 + SUB-R-132 consumer): qadi's `HistoryOptions.
 * scope` doc says "Defaults to \"Resource\"" — a caller who supplies an
 * explicit scope must see that exact scope recorded, never silently
 * overridden by the default; a caller who omits it must see exactly
 * "Resource", never something else. Getting either direction wrong is the
 * same class of defect INV-PILOT-002 guards for `fields`: a silent
 * information-scope change, not a cosmetic one.
 *
 * This fixture is byte-faithful to real qadi's `hasActed`/`hasNotActed`
 * shape: `HistoryOptions extends FieldOptions` (SUB-R-131), `options?:
 * HistoryOptions`, `options?.scope ?? "Resource"` (SUB-R-132) composed with
 * the same `fieldsKey` trailing-spread idiom INV-PILOT-002 already covers.
 */
export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

export interface HistoryOptions extends FieldOptions {
  readonly scope?: "Resource" | "Any"
}

export interface HistoryPolicy {
  readonly _tag: string
  readonly event: string
  readonly scope: string
  readonly fields: ReadonlyArray<string> | undefined
}

const fieldsKey = (fields: ReadonlyArray<string> | undefined): FieldOptions =>
  fields === undefined ? {} : { fields }

export const hasActed = (event: string, options: HistoryOptions | undefined): HistoryPolicy => ({
  _tag: "HasActed",
  event,
  scope: options?.scope ?? "Resource",
  ...fieldsKey(options?.fields),
})
