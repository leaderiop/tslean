// expect-reject: E045
import { Effect } from "effect"

export interface Box { readonly v: number | undefined }

export const unwrapOr = (b: Box, fallback: number): number => {
  if (!(b.v === undefined)) {
    return fallback
  }
  return b.v ?? fallback
}
