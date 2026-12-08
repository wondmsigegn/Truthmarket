// tm-manualpay
/** Manual payment mode: the buyer pays by bank / Telebirr transfer, and an administrator confirms after seeing the money. Set PAYMENT_MODE=manual on Render. */
export const manualPayOn = (): boolean => process.env.PAYMENT_MODE === 'manual';
/** Where to send the money. Lives only in the Render settings (MANUAL_PAY_INSTRUCTIONS; write \n for a new line), never in the code. */
export const manualInstructions = (): string => (process.env.MANUAL_PAY_INSTRUCTIONS ?? '').replace(/\\n/g, '\n').slice(0, 800);
/** A transaction number typed by a person: no spaces, upper case, so the same number cannot be used twice by changing the spelling. */
export const normalizeRef = (s: string): string => s.toUpperCase().replace(/\s+/g, '').slice(0, 60);
