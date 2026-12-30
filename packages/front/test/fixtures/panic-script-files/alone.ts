/** T-P6-687: a file without import and export. Each name and each member that the program reads is asked about, and all are harmless. */
const own = { n: 1 }
const held = { own }
function pick(): number {
  return own.n + held.own.n
}
