/** The one list of the values that Node tells apart and the model holds as one (T-P6-694). Lean proves the two equal, so a function
 * that code outside the program hands in must not tell them apart: the assumption `a:function-input.<name>.<n>` says so in these
 * words. `packages/cli/test/merged-values.test.ts` runs each entry in Node and in Lean. */
export const MERGED_VALUES = {
  zeros: "0 and -0",
  keyOrder: "the order of the keys",
  undefinedKey: "a key that holds `undefined` and a missing one",
  furtherKey: "a key that the type does not name",
  definedAs: "how a key is defined",
  frozen: "the frozen state of an object",
  madeBy: "the class that made an object",
  objectIdentity: "the identity of an object",
  functionIdentity: "the identity of a function",
  functionText: "the text of a function",
  functionName: "the name of a function",
  functionLength: "the number of parameters of a function",
  functionCalls: "how often a function calls another one",
  functionReads: "how often and in which order a function reads what it is given",
  missingArgument: "an argument that is `undefined` and a missing one",
  hole: "a hole in a list and an `undefined`",
  unknownOther: "two values of one kind that the type `unknown` holds and the model does not look into, as two bigints",
} as const

export type MergedValue = keyof typeof MERGED_VALUES

/** The list in one sentence. */
export const mergedValuesInWords = (): string => Object.values(MERGED_VALUES).join(", ")
