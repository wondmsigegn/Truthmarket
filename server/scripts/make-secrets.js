// Prints fresh secrets for the production environment. Run: node server/scripts/make-secrets.js
// Copy each line into Render's Environment tab, and keep a copy in a password manager. NEVER commit them.
const { randomBytes } = require('crypto');
console.log('JWT_SECRET=' + randomBytes(48).toString('hex'));
console.log('KYC_ENCRYPTION_KEY=' + randomBytes(32).toString('base64') + '   # never change or lose');
console.log('KYC_HASH_KEY=' + randomBytes(32).toString('hex'));
console.log('TWOFA_ENC_KEY=' + randomBytes(32).toString('hex') + '   # never change');
console.log('CHAPA_WEBHOOK_SECRET=' + randomBytes(24).toString('hex') + '   # same value in the Chapa dashboard');
