import type { TheoremBoundary } from "./claims.ts"
import type { AssumptionKind } from "./theorem-words.ts"

/** The one table of the assumptions that a report can hold (EL-COMP-013 §4, T-P6-311). The report reads from it to whom an entry belongs, its check
 * refuses an id that no family has, and `assumption-texts.test.ts` has a program for each family that makes the text of its entry false. */
export interface AssumptionFamily {
  readonly name: string
  readonly kinds: readonly AssumptionKind[]
  /** The ids; the group `decl` is the declaration that the id names. */
  readonly id: RegExp
  /** Every module that it is about carries it, and it is located nowhere. */
  readonly isModuleWide?: true
  /** The one entry that the program has for all entries with these ids (T-P6-574). */
  readonly entry?: string
  /** What the screen says of an entry, where the words of its kind are about another family (`ASSUMPTION_WORDS`, T-P6-716). */
  readonly words?: string
  /** Why no program of a user makes the text false. */
  readonly noProgram?: string
}

/** The assumptions that spec 007 §10 numbers, in the words of the screen: each says another thing, so the words of their kind would hide it (T-P6-848). */
const REALMS = [
  [1, "nothing, native code included, has changed the built-in objects or a value of the program"],
  [2, "no object is a `Proxy`"],
  [3, "no getter and no `valueOf` runs code when data is read"],
  [4, "nothing else changes shared data while an `await` waits"],
  [5, "the stack never gets full"],
  [6, "the fields of an object are plain data of its own"],
  [7, "a `Date`, a `Map`, a `Set` or an `Effect` of a caller is an ordinary one, without a class or members of its own"],
  [8, "the time zone of the host does not change during the run"],
  [9, "no text, list, map, set or `bigint` grows past the greatest size of the engine"],
  [10, "the program runs in Node, not in a browser"],
] as const
/** The entry of the program on what a write changes whose target the source does not show. */
export const UNSHOWN_ID = "a:realm.1.unshown"
/** The one entry on the types that declaration files state (T-P6-554, EL-COMP-007 §9). */
export const DECLARED_TYPES_ID = "a:declared-types.1"
/** On the copies of `effect` that the rows rely on (T-P6-804). */
export const INSTALLED_EFFECT_ID = "a:installed-effect.1"
/** What a program that runs code which nobody read is assumed not to do, of its module state and of everything (T-P6-521, EL-COMP-005 §2.1). */
const UNREAD_ID = "a:unread-code"
export const UNREAD_DEBUGGER_ID = `${UNREAD_ID}.debugger`

/** The build of a proof library runs its code (EL-COMP-013 §3). */
export const PROOF_BUILD_ID = "b:proof-library-build"
/** The entry that gives the reason of each boundary of a theorem. A boundary without a line does not type-check, and neither does an entry of the
 * kind `model-boundary` whose id is not here. */
export const BOUNDARY_ENTRIES = {
  "model-fault": "b:model-fault",
  /** The same reason: it stands only beside `model-fault`. */
  "stop-unseen": "b:model-fault",
  "not-compared": "b:not-compared",
  /** The fidelity of the function says it. */
  "fidelity-refuted": null,
} as const satisfies Readonly<Record<TheoremBoundary, `b:${string}` | null>>
export type LimitId = NonNullable<(typeof BOUNDARY_ENTRIES)[TheoremBoundary]> | typeof PROOF_BUILD_ID
export const LIMIT_IDS: readonly LimitId[] = [...new Set<LimitId>([...Object.values(BOUNDARY_ENTRIES).filter((id) => id !== null), PROOF_BUILD_ID])]

/** What an entry at one place says and the one of the module does not. */
const LOCATED: Readonly<Partial<Record<number, string>>> = {
  5: "a `catch`, or a `finally` that always leaves, never sees the error of a full stack",
  6: "an object is an ordinary one, and its fields are plain data of its own",
}

export const ASSUMPTION_FAMILIES: readonly AssumptionFamily[] = [
  ...REALMS.map(([n, words]): AssumptionFamily => ({ name: `realm.${n}`, kinds: ["realm"], id: new RegExp(`^a:realm\\.${n}$`), isModuleWide: true, words })),
  { name: "a write whose target is not shown", kinds: ["realm"], id: /^a:realm\.1\.(?:(?<decl>.+)\.)?unshown$/, entry: UNSHOWN_ID, words: "a write whose target the source does not show changes no built-in object" },
  { name: "a built-in handed to a package", kinds: ["realm"], id: /^a:realm\.1\.(?!unshown$).+\.(?!unshown$)[^.]+$/, words: "a package changes no built-in object that it is handed" },
  { name: "await", kinds: ["realm"], id: /^a:realm\.4\.(?<decl>.+)$/, words: REALMS[3][1] },
  ...([5, 6, 7, 8] as const).map(
    (n): AssumptionFamily => ({ name: `realm.${n}, located`, kinds: ["realm-reliance"], id: new RegExp(`^a:realm\\.${n}\\..+\\.\\d+$`), words: LOCATED[n] ?? REALMS[n - 1]![1] }),
  ),
  { name: "sequential", kinds: ["realm"], id: /^a:effect\.sequential\.(?<decl>.+)$/, words: "an effect runs to its end, and no other fiber runs beside it" },
  { name: "files", kinds: ["external"], id: /^a:files\.1$/, isModuleWide: true },
  { name: "script-files", kinds: ["external"], id: /^a:script-files\.1$/, isModuleWide: true },
  { name: "declared-types", kinds: ["external"], id: /^a:declared-types\.1$/, isModuleWide: true },
  { name: "installed-effect", kinds: ["external"], id: /^a:installed-effect\.1$/, isModuleWide: true },
  { name: "code that nobody read", kinds: ["external"], id: /^a:unread-code(?:\.(?<decl>.+)\.1)?$/, entry: UNREAD_ID },
  { name: "the debugger of the host", kinds: ["external"], id: /^a:unread-code\.debugger$/, isModuleWide: true },
  ...["function-input", "unwritten", "held-early", "prototype", "own-keys", "keyed-reads", "then"].map((name): AssumptionFamily => ({ name, kinds: ["external"], id: new RegExp(`^a:${name}\\.(?<decl>.+)\\.\\d+$`) })),
  { name: "port", kinds: ["external"], id: /^a:external\.\d+$/ },
  { name: "cast", kinds: ["cast"], id: /^a:cast\.\d+$/ },
  { name: "nonNull", kinds: ["nonNull"], id: /^a:nonNull\.\d+$/ },
  { name: "predicate", kinds: ["cast"], id: /^a:predicate\.\d+$/, words: "a function with a type predicate (`x is T`) tells the truth about its value" },
  { name: "in a specification", kinds: ["cast", "nonNull"], id: /^a:spec\..+\.(?:requires|ensures)\d+\.(?:cast|nonNull)\.\d+$/ },
  { name: "any", kinds: ["any"], id: /^a:trust-\d+$/, noProgram: "the type is taken as `unknown`, and what would need more of it is refused" },
  { name: "@ts-ignore", kinds: ["tsIgnore"], id: /^a:trust-\d+$/, noProgram: "an error after which a value may have another type refuses what rests on it, and the others change no value" },
  { name: "numbers", kinds: ["numberInput"], id: /^a:trust-\d+$/, noProgram: "the model has a value of its own for each number that a caller can give" },
  { name: "exact", kinds: ["exact-boundary"], id: /^a:exact\.(?<decl>[^.]+)\..+$/ },
  { name: "callers", kinds: ["caller-input"], id: /^c:callers$/ },
  { name: "schema", kinds: ["input-domain"], id: /^s:.+$/ },
  { name: "fixture", kinds: ["fixture-deviation"], id: /^d:fixture\..+$/, noProgram: "it says that a file of this repository differs from its origin, and is a fact about the two files" },
  { name: "hypothesis", kinds: ["external-hypothesis"], id: /^h:[^]+$/, noProgram: "its text is the hypothesis that the author of the theorem wrote" },
  { name: "proof-build", kinds: ["proof-build"], id: /^a:proof-build$/, noProgram: "it is about the build of the proofs, not about the program" },
  { name: "limits of the tool", kinds: ["model-boundary"], id: new RegExp(`^(?:${LIMIT_IDS.join("|")})$`), noProgram: "it says what a claim does not cover, and assumes nothing of the program" },
]

/** An id that several modules have ends with the module that each entry is of. */
export const withoutModule = (id: string): string => (id.startsWith("a:") ? id.replace(/@.*$/, "") : id)

/** The family of an entry of the report; `undefined`: the table does not know it. */
export function familyOf(id: string, kind: string): AssumptionFamily | undefined {
  return ASSUMPTION_FAMILIES.find((family) => (family.kinds as readonly string[]).includes(kind) && family.id.test(withoutModule(id)))
}

export const isModuleWide = (id: string): boolean => ASSUMPTION_FAMILIES.some((family) => family.isModuleWide === true && family.id.test(id))

/** The declaration that the id of an assumption names, and the entry of the program that it belongs to where there is one. The name decides before the
 * span does: the instances of one generic share their span, and so do the assumptions located in it (T-P6-91). */
export function namedBy(id: string): { readonly family: string; readonly decl: string; readonly entry?: string } | undefined {
  for (const { name, id: own, entry } of ASSUMPTION_FAMILIES) {
    const decl = own.exec(id)?.groups?.["decl"]
    if (decl !== undefined) return { family: name, decl, ...(entry === undefined ? {} : { entry }) }
  }
  return undefined
}

/** Whether `id` is an entry that a program has once for all its declarations. */
export const isOfTheProgram = (id: string): boolean => ASSUMPTION_FAMILIES.some(({ entry }) => entry === id)
