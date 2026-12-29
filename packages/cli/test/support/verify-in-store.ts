import { runVerify } from "../../src/commands/verify.ts"

/** `ts-lean verify` in a process of its own, with a folder of the test as the store of builds: the command itself takes no other place
 * than that of the user, since code of others could then choose it. Arguments: the folder, then those of `verify`. */
const [store, ...argv] = process.argv.slice(2)
if (store === undefined) throw new Error("the folder of the store is missing")
const code = await runVerify(argv, { store })
// As `main.ts` does: what is written to a pipe is not lost.
await Promise.all([process.stdout, process.stderr].map((stream) => new Promise<void>((done) => stream.write("", () => done()))))
process.exit(code)
