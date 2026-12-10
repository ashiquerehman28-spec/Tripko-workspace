// Password rules and a generator for starting passwords. Works in the browser
// and on the server.
export const PASSWORD_MIN = 8;

export function passwordProblem(p: string): string | null {
  if (p.length < PASSWORD_MIN) return `Password: at least ${PASSWORD_MIN} characters.`;
  if (p.length > 72) return "Password: at most 72 characters.";
  if (!/[a-z]/i.test(p) || !/\d/.test(p)) return "Password: use letters and numbers.";
  return null;
}

// Easy to read out on the phone: no 0/O, 1/l/I. e.g. "kite-4827-mavu"
export function generatePassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz", digits = "23456789";
  const pick = (set: string, n: number) => {
    const r = new Uint32Array(n);
    globalThis.crypto.getRandomValues(r);
    return Array.from(r, (x) => set[x % set.length]).join("");
  };
  return `${pick(letters, 4)}-${pick(digits, 4)}-${pick(letters, 4)}`;
}
