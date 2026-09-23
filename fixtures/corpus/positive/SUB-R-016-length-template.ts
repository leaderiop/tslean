import { Effect } from "effect"

export const describe = (xs: ReadonlyArray<string>, n: number): string =>
  `count=${n} first=${xs.length}`
