// a load inside a text that is run as code: spec 005:600 says that it is not seen
export const go = () => (0, eval)('import("' + new URL("./state.js", import.meta.url).href + '").then((m) => { m.L.push(3); m.O.n = 2 })')
