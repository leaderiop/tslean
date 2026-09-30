// Type surface of scripts/drt-mutation.mjs for workspace typecheck imports
// (the harness itself is plain ESM JavaScript run by Node; T-P4-07).

export interface TranslatorMutant {
  readonly id: string
  readonly kind: "translator"
  readonly op: string
  readonly file: string
  readonly line: number
  readonly module: string
  readonly decl: string
  readonly original: string
  readonly mutated: string
  readonly needsMutantModule?: boolean
}

export interface ModelMutant {
  readonly id: string
  readonly kind: "model"
  readonly op: string
  readonly bug: string
  readonly target: string
  readonly edits: readonly { readonly file: string; readonly hits: number; readonly text: string }[]
  readonly needsMutantModule: true
}

export interface CorpusFile {
  readonly file: string
  readonly text: string
}

/** The scratch-only Lean module holding the model mutants' buggy definitions. */
export const MUTANT_LEAN: string
/** The model mutants: the TsLean definition redirected and its buggy copy. */
export const MODEL_MUTANTS: readonly { readonly op: string; readonly target: string; readonly replacement: string; readonly bug: string }[]
/** Mutant id → the argument that no input distinguishes it. */
export const EQUIVALENT: Readonly<Record<string, string>>
/** Every translator mutation site of one generated corpus file. */
export function enumerateFile(text: string, file: string): TranslatorMutant[]
/** One model mutant per library definition, redirecting every corpus reference. */
export function enumerateModel(files: readonly CorpusFile[]): ModelMutant[]
/** file → the TypeScript modules whose declarations can reach it. */
export function reachers(files: readonly CorpusFile[]): (file: string) => string[]
