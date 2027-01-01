import { TEXT_PIECE, TEXT_WHOLE } from "../print.ts"

/** What Lean's kernel spends on a run, and the most the translator leaves to it. */

/* A constant is held to two measures, and neither is the clock: a slow or a loaded machine accepts what a fast one does.
 *
 * WORK. What a user waits for. The kernel keeps what it evaluates, so time and memory follow its steps by about the same measure whatever the form: a
 * thousand steps are 0.05 to 0.2 thousand million instructions, which is at most 0.06 s of processor, and 10 MB (Lean 4.34.0, T-P6-227, T-P6-236).
 * Lean has a limit of its own, 200000 thousand heartbeats (`maxHeartbeats`), which count allocations: a step is at most 0.26 thousand of them, so
 * {@link WORK_BUDGET} comes long before. Each cost below is an upper bound of what the form takes, measured over DISTINCT elements: the kernel evaluates
 * equal terms once, so a list with a period hides its cost.
 *
 * DEPTH. The kernel evaluates a value when something needs it, and only as far as that takes. It nests for each element of a list that
 * a callback builds (`map`: 4000 elements pass, 4500 are `(kernel) deep recursion detected`), and for each operation put off on a value
 * (`t = t.trim()` in a loop: 440 pass, 460 fail). It does not nest along a `for…of`, a `reduce`, a search or a chain of statements:
 * 16000 elements pass. A text is the exception: its units are first put into code points, from the last to the first. Nor does it nest
 * along a length: 250000 pass.
 *
 * An operation is PUT OFF on its operands unless it has to know them whole to answer ({@link SETTLED}): that it is monadic says nothing.
 * `t + 1` checks that `t`, `1` and their sum are safe integers, so the sum it answers is a number the kernel has. `Math.max(t, 1)`,
 * `Math.abs(t)`, `-t`, `t % 7` and `t < 1` look at the kind of number `t` is and answer a term that holds it. So each operation and each
 * form says how deep it nests on what it is given; none is settled but by the check in its definition. The depths are measured, each
 * in a loop that does the operation alone (`t = op(t)`) and in one that does it on another one put off (Lean 4.34.0, T-P6-227): the
 * number of iterations the kernel reaches, against the elements of a `map`.
 *
 * A module constant is a name, not its value: the kernel evaluates it where something needs it, so its own run nests at the bottom of
 * what its reader has put off on it, and the two depths add up ({@link Held.unread}), also through a constant that reads another. An
 * operation that LOOKS at the constant to go on (the kind of a number: `Math.abs(C)`, `C % 7`, `C < x`; a list it goes through: a
 * `for…of`, `C.map(f)`) has it evaluated there, and only what is put off on its value stays; `-C` does not look. Measured over
 * constants with a deep run read by each such form and by the others, and over chains of three constants (Lean 4.34.0, T-P6-227). */

/** The most steps one run may take, whatever takes them. Lean would accept six times as many, but a user waits for them in each build: the dearest form, a
 * search in a text, takes 0.21 thousand million instructions for a thousand steps, so a constant at the budget takes 18 with the start of Lean. That is about
 * 5 s of processor in Lean itself, and up to 4 s more in the system for its memory on a loaded machine (Lean 4.34.0, one constant alone in its file, T-P6-236). The dearest constant of the real programs (`fixtures/generality`, qadi, the corpus) takes 2964 steps. */
export const WORK_BUDGET = 80_000
/** One expression, statement, call or iteration of a loop. */
export const NODE_COST = 2
/** One monadic operation: a `JsNum` operation with its checks, a call, a library form. */
export const BIND_COST = 10
/** One element gone through: a length, an index, a copy of a list. */
export const ELEMENT_COST = 2
/** Two keys compared, beside the units they share ({@link KEY_COST}): two numbers (`JsKey.sameValueZeroM`), two texts or booleans. */
export const NUMBER_KEY_COST = 9
export const TEXT_KEY_COST = 7
/** Two texts compared in the sort of a table of keys (`TsLean.DistinctKeys`), and a unit they share. */
export const SORTED_KEY_COST = 7
export const SORTED_UNIT_COST = 2
/** Two whole numbers compared there. */
export const SORTED_NUMBER_COST = 4
/** An entry of a plain object: its key told from an array index. */
export const ENTRY_COST = 20
/** A digit of a number that is written as a text, and one of a text that is read as a number, beside the text itself ({@link unfolding}). */
export const DIGIT_COST = 5
export const PARSE_COST = 10
/** An argument of `Math.max` or `Math.min`. */
export const ARGUMENT_COST = 14
/** One comparison of a `sort()`: of two numbers, beside their digits, which are written each time; of two texts, and for each unit
 * they share. */
export const SORT_NUMBER_COST = 36
export const SORT_TEXT_COST = 16
export const SORT_UNIT_COST = 4
/** One pair of a `sort(compare)`, beside its call: the comparator is called on every ordered pair and the signs are checked to be an
 * order. An element of the list more makes each pair one step longer. */
export const SORT_PAIR_COST = 45
/** The elaboration of the term: one node of the initialiser, and, for its `n` monadic operations, each of which Lean elaborates
 * inside those before it, the square of `n`. By the processor time, as the budget: lists of 800 to 3000 numbers or texts and of up to 500 records take 14 to
 * 23 steps a node, and 40 to 190 operations in one term 0.2 to 0.75 of their square (T-P6-236). */
export const TERM_COST = 24
export const TERM_BIND_COST = 1
/** The deepest a run may nest, in half elements of a `map`: 0.7 of the 8000 the kernel reaches. */
export const DEPTH_BUDGET = 5600
/** A call: Lean nests less, and the evaluation in this module is recursive as well. */
export const FRAME_DEPTH = 10
/** A nested block, or the branch of a short-circuit form. */
export const BLOCK_DEPTH = 5
/** An element of a list that is built behind the elements after it: `map`, `filter`, `sort()`, `JSON.stringify`; a unit of a
 * text that a `for…of` goes through (4000 pass, 4300 do not, T-P6-230). */
export const BUILD_DEPTH = 2
/** The depth of an operation that has to know its operands whole to answer, and answers a value the kernel has: nothing is put off on it. */
export const SETTLED = null
export type Nesting = number | typeof SETTLED
/** An operation that answers the very value it is given, whole: `Math.floor(t)`, `String(s)`, a copy. */
export const KEEP_DEPTH = 1
/** The field of a record. */
export const FIELD_DEPTH = 2
/** An operation put off that joins, picks or passes on what it is given, unless a constant below says otherwise. */
export const DEFER_DEPTH = 5
/** A choice between two values, put off. */
export const BRANCH_DEPTH = 5
/** A test put off that goes through no text: for a nil, of two booleans, of the kind of a value. */
export const TEST_DEPTH = 4
/** An operation put off that goes through a text to answer: its length, its truth, a unit of it, its comparison with another, what
 * is cut from it, its JSON; or that compares the elements of a list, `sort()`. */
export const READ_DEPTH = 18
/** The size of a list, a map or a set; an element at an index, and the entries of an object
 * put in the order of its keys. */
export const LENGTH_DEPTH = 10
export const INDEX_DEPTH = 14
/** `slice`: the length of the list, its two bounds, and the elements between. */
export const SLICE_DEPTH = 30
/** An argument of `Math.max` or `Math.min` past the first. */
export const ARGUMENT_DEPTH = 8
/** An element of the list a `Map`, a `Set` or a plain object is built from, when its keys are texts or booleans: each is put after those
 * before it, a key that is there already included. A number key is compared by the call itself. */
export const SEED_DEPTH = 12
/** `Math.abs`, `Math.sign`, `Number.isInteger` and the other tests of the kind of a number. */
export const KIND_DEPTH = 7
/** What the kernel takes to read a text of `bytes` bytes in UTF-8 that the program writes: to compute its literals, each in the square of its
 * length, in the pieces that a text is printed in when a run reads it (`model-run.ts#literalTerm`), and to go through its units. A copy of a unit, or its comparison in a search, is one step; a unit two keys
 * share is {@link KEY_COST}. Measured over texts of varied characters: the kernel evaluates equal terms once (T-P6-222, T-P6-236). */
export const unfolding = (bytes: number): number => (bytes <= TEXT_WHOLE ? literalCost(bytes) : Math.ceil((bytes * literalCost(TEXT_PIECE)) / TEXT_PIECE))
const literalCost = (bytes: number): number => (bytes * bytes) / 2 + 8 * bytes
export const KEY_COST = 2
/** Test-only: the control of `constant-initialiser-17.test.ts`. With `enabled` false {@link checkConstant} answers
 * `completes` for everything, which is the emission before T-OUT-17: the test elaborates it in real Lean to prove every
 * refusal of the run is a computation Lean does fail, and every emission one it completes. Never set outside tests. */
export const reference = { enabled: true, depthBudget: DEPTH_BUDGET, workBudget: WORK_BUDGET }
