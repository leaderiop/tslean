import type { LeanLibrary, LeanToolchain } from "./adapter.ts"
import { JUDGE_BUILT } from "./judge-built.ts"
import { INSPECT_LEAN, JUDGE_MODULE } from "./inspect.ts"
import { INTROSPECT_LEAN } from "./introspect.ts"
import { sha256 } from "./judge-build.ts"
import { AUDIT_LEAN, KERNEL_AUDIT_LEAN } from "./kernel-audit.ts"
import { NEVER_LEAN } from "./never.ts"
import { pinnedToolchain } from "./version.ts"

/** The part of our programs that is the same in every run (T-P6-614). `lean/TsLeanJudge.lean` is this text, written by
 * `scripts/gen-judge.mjs` with the hash of what Lean makes of it, so that the repository builds it as it builds TsLean: to read the text
 * takes Lean about eight seconds. */
export const JUDGE: LeanLibrary = {
  module: JUDGE_MODULE,
  built: JUDGE_BUILT,
  // `introspect.ts` imports this file.
  get text() {
    return `import Lean\n${INSPECT_LEAN}\n${KERNEL_AUDIT_LEAN}\n${AUDIT_LEAN}\n${INTROSPECT_LEAN}\n${NEVER_LEAN}`
  },
}

/** {@link JUDGE} as `repository` has it compiled, or `null` where that is not known to be of its text. */
export const compiledJudge = async (tc: LeanToolchain, repository: string, options: { readonly signal?: AbortSignal } = {}): Promise<Uint8Array | null> =>
  await tc.compiled?.(repository, JUDGE, options) ?? null

/** `tc`, whose programs load `compiled`; with `null` they are read as text. */
export const withJudge = (tc: LeanToolchain, compiled: Uint8Array | null): LeanToolchain =>
  compiled === null ? tc : { ...tc, inspect: (workspace, program, options) => tc.inspect(workspace, program, { ...options, compiled }) }

export const withCompiledJudge = async (tc: LeanToolchain, repository: string): Promise<LeanToolchain> => withJudge(tc, await compiledJudge(tc, repository))

/** What `judge-built.ts` says when `olean` is what `repository` made of the text. */
export const judgeBuilt = (repository: string, olean: Uint8Array): LeanLibrary["built"] => ({ lean: pinnedToolchain(repository), text: sha256(JUDGE.text), olean: sha256(olean) })
