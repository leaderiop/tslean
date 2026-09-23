import { Effect } from "effect"

export interface Box { readonly label: string; readonly size: number }

export const classify = (size: number): string => {
  if (size <= 0) {
    return "empty"
  } else if (size < 10) {
    const kind = "small"
    return kind
  } else {
    return "large"
  }
}
