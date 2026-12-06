/**
 * Normalises an email address for comparison.
 * @param email raw user input
 */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class UserService {
  private users = new Map<string, { email: string; active: boolean }>();

  register(email: string): { email: string; active: boolean } {
    const key = normaliseEmail(email);
    if (this.users.has(key)) throw new Error("already registered");
    const user = { email: key, active: true };
    this.users.set(key, user);
    return user;
  }

  isActive(email: string): boolean {
    return this.users.get(normaliseEmail(email))?.active == true;
  }
}
