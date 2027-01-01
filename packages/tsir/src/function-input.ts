/* What an entry `a:function-input` of the register assumes of a function whose body the program does not show (T-P6-91, T-P6-716). The front
 * end writes the entries with these words, and the printed report and the comparison with Node find by them what an entry states. */

/** What such an entry can assume: `answers`, equal answers to equal calls, and nothing told apart that the model holds as one; `writes`, that the
 * function writes nothing it is handed and keeps none of it; `reads`, that it reads no argument past those its type shows; `ends`, how a computation ends that
 * the program does not build (T-P6-804). */
export type FunctionInputDuty = "answers" | "writes" | "reads" | "ends"

/** The words of each in an entry. */
export const FUNCTION_INPUT_CLAUSES: Readonly<Record<FunctionInputDuty, string>> = {
  answers: "that tells apart values the model holds as one",
  writes: "to write nothing it is handed here and to keep none of it",
  reads: "to read none of the arguments past them",
  ends: "ends with exactly one of these: a value, one typed failure, or one defect; never with a failure and a defect in one cause, an interruption or an empty cause",
}

/** What the text of an entry states: each of them alone, or several. */
export const functionInputDuties = (note: string): readonly FunctionInputDuty[] =>
  (Object.keys(FUNCTION_INPUT_CLAUSES) as FunctionInputDuty[]).filter((duty) => note.includes(FUNCTION_INPUT_CLAUSES[duty]))
