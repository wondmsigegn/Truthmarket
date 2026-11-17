/** Shared password rules for sign up, password change and password reset. */
export const COMMON_PASSWORDS = new Set(['password1', 'password123', '12345678', '123456789', 'qwerty123', 'abc12345', 'iloveyou1', 'welcome123', 'admin12345', 'changeme12345', 'ethiopia123', 'addis12345']);

/** Returns a message when the password is not acceptable, otherwise null. */
export function passwordProblem(pw: string, email: string): string | null {
  if (pw.length < 8 || pw.length > 128) return 'Password must be 8 to 128 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password needs a letter and a number';
  if (COMMON_PASSWORDS.has(pw.toLowerCase())) return 'That password is too common. Choose a less guessable one';
  const name = email.split('@')[0]?.toLowerCase();
  if (pw.toLowerCase() === email.toLowerCase() || (name && pw.toLowerCase().includes(name))) return 'Your password must not contain your email name';
  return null;
}
