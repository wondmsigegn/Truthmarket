'use strict';
/** Test double for bcryptjs (not installed in the build sandbox). Deterministic, NOT secure: tests only. */
const hash = (p) => 'h:' + p;
module.exports = {
  hash: async (p) => hash(p),
  hashSync: (p) => hash(p),
  compare: async (p, h) => hash(p) === h,
  compareSync: (p, h) => hash(p) === h,
};
