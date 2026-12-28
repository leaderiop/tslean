/**
 * The functions that start a program: those of Node, and the ones of the tests' own helper, which has a limit for each command. The checks that
 * look for a started program in the text of a file share this list, so that a file does not leave their sight when it uses another
 * function (T-P6-508). `tests/blocking-calls-guard.test.ts` compares it with what the two modules really have.
 */

/** Of `node:child_process`: they block the process that calls them, and have no limit of their own. */
export const BLOCKING = Object.freeze(["spawnSync", "execFileSync", "execSync"])

/** Of `node:child_process`, all of them. */
export const NODE_STARTERS = Object.freeze([...BLOCKING, "spawn", "execFile", "exec", "fork"])

/** Of `tests/support/run-command.mjs`. */
export const TEST_STARTERS = Object.freeze(["runCommand", "outputOf"])

export const STARTERS = Object.freeze([...NODE_STARTERS, ...TEST_STARTERS])

/** The modules that have them, as a file names them where it loads one, whatever name it gives the function. */
const MODULE = /["'](?:node:)?child_process["']|\/run-command\.mjs["']/

/** Does this text load a function that starts a program? */
export const loadsStarter = (text) => MODULE.test(text)
