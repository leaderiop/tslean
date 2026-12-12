// T-P0-74: what stays refused next to the template literal mapping.

/** Two template literal members: both would be `str`, so a string would belong to two members (TSL-E103). */
export const either = (k: `a:${string}` | `b:${string}`): string => k

/** A template literal beside a string literal (TSL-E103). */
export const orNone = (k: `a:${string}` | "none"): string => k

/** A string-mapped type stays TSL-E110. */
export const shout = (s: Uppercase<string>): string => s
