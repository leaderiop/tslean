// The types of scripts/lib/drt-mutation-key.mjs, for the tests that import it. `tests/check-test-types.test.ts` holds the names equal.
import type { CorpusFile, Mutant, SyntheticProgram } from "../drt-mutation.mjs"

/** The files of one root: the text of a file (null: it is not there) and its hash. */
export interface Reader {
  readonly text: (file: string) => string | null
  readonly hash: (file: string) => string
}
/** The key of a mutant's result: the hash of each of its three sets of inputs. */
export interface MutantKey {
  readonly mutation: string
  readonly program: string
  readonly shared: string
}
/** Every set of inputs a key was made of, by its hash. */
export type InputSets = Readonly<Record<string, Readonly<Record<string, string>>>>

export function setHash(inputs: Readonly<Record<string, string>>): string
export const HARNESS_ENTRIES: readonly string[]
export const SYNTHETIC_ENTRY: string
export function codeClosure(read: Pick<Reader, "text"> & Partial<Reader>, entries: readonly string[]): { readonly files: string[]; readonly packages: (readonly [importer: string, name: string])[] }
export function leanClosure(read: Reader, modules: readonly string[]): string[]
export function mutantKeys(of: {
  readonly repo: string
  readonly root: string
  readonly corpus: readonly CorpusFile[]
  readonly scope: (mutant: Mutant) => { readonly modules: readonly string[]; readonly declarations: readonly string[] | null }
  readonly prog: SyntheticProgram
  readonly mutantLean: string
  readonly settings: { readonly profile: string; readonly seed: number | string; readonly cases: number | null }
}): {
  readonly keyOf: (mutant: Mutant, run: { readonly escalated: boolean; readonly node: string }) => MutantKey
  readonly inputs: { readonly program: InputSets; readonly shared: InputSets }
}
export function changedInputs(before?: Readonly<Record<string, string>>, after?: Readonly<Record<string, string>>): string[]
