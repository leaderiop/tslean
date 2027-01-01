import { Worker } from "node:worker_threads"
/** spec 005:553: a worker whose file is one of the project; it has modules of its own */
export function start(): Worker { return new Worker(new URL("./state.js", import.meta.url)) }
