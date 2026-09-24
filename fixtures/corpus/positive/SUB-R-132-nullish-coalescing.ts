import { Effect } from "effect"

export interface HistoryOptions {
  readonly scope?: "Resource" | "Any"
}

// `options?.scope ?? "Resource"` — qadi's own hasActed/hasNotActed idiom.
export const scopeOf = (options: HistoryOptions | undefined): string =>
  options?.scope ?? "Resource"
