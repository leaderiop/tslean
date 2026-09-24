import { Effect } from "effect"

export interface FieldOptions {
  readonly fields?: ReadonlyArray<string>
}

// `HistoryOptions` inherits `fields` from `FieldOptions` — the structure
// this lowers to must carry BOTH fields, not just `scope`.
export interface HistoryOptions extends FieldOptions {
  readonly scope?: "Resource" | "Any"
}

export const readScope = (options: HistoryOptions): string | undefined => options.scope

export const readFields = (options: HistoryOptions): ReadonlyArray<string> | undefined => options.fields
