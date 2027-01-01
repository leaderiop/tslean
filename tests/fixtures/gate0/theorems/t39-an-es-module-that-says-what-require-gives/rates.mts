/** Node gives `require` what an ES module exports under the name "module.exports", in place of its exports. */
export const rate = 2
const forRequire = { rate: 7 }
export { forRequire as "module.exports" }
