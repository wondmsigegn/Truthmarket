/** Returns a problem description when a secret looks guessable, otherwise null. Used for JWT_SECRET in production. */
export function weakSecretProblem(secret: string): string | null {
  if (secret.length < 32) return 'shorter than 32 characters';
  if (new Set(secret).size < 10) return 'too few different characters (looks repeated or patterned)';
  if (/change.?me|secret|password|example|placeholder|your[-_ ]?(key|secret)|test|default|12345|qwerty/i.test(secret)) return 'looks like a placeholder or common word';
  return null;
}
