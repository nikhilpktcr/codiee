/** The number in international form, or null when it is not one. firestore.rules checks the same form. */
export function normalizePhone(typed: string): string | null {
  const number = typed.replace(/[\s().-]/g, '')
  return /^\+[1-9][0-9]{6,14}$/.test(number) ? number : null
}
