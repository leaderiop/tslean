/**
 * Imported by the scripts that run our packages and are started by hand (T-P6-706): the script gets a scope with a limit on its memory, unless it is in one. A test
 * that takes a function from such a script changes nothing.
 */
import path from "node:path"
import { isMainThread } from "node:worker_threads"
import { limitHere } from "./memory-scope.mjs"

const started = process.argv[1] === undefined ? null : path.resolve(process.argv[1])
if (isMainThread && process.env.GITHUB_ACTIONS === undefined && started !== null && path.dirname(started) === path.dirname(import.meta.dirname)) await limitHere()
