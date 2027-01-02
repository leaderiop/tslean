import type { ProcessTime } from "../../packages/drt/src/given-time.ts"

/** See command-watch.mjs. */
export declare function watchOf(limits: { readonly processorMs: number; readonly stillMs: number }, begin: number): (now: number, time: ProcessTime | null) => string | null
