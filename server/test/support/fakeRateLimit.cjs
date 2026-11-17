'use strict';
const pass = () => (_req, _res, next) => next();
// Callable (default import) and also exposes the named export; harmless empty module for dotenv/config.
module.exports = Object.assign(pass, { rateLimit: pass, default: pass });
