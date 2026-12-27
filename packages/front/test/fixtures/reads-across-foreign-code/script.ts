// A file with no import and no export: every script of the project sees its names.
const inScript: { v: number } = { v: 0 }
function readScript(): number { return inScript.v }
