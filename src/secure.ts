// Web-only stand-in for Galaxy Gridiron's ai/secure.ts. Outer Picks stores ONE thing here: the derived leaderboard
// collection names ('lb_family'), never the password. Same storage the GG iPhone web app uses (localStorage).
const ok = () => typeof window !== 'undefined' && !!window.localStorage;
const k = (n: string) => 'ggsec_' + n; // same key GG's web build uses
export async function getSecret(n: string): Promise<string | null> { try { return ok() ? window.localStorage.getItem(k(n)) : null; } catch { return null; } }
export async function setSecret(n: string, v: string) { try { if (ok()) window.localStorage.setItem(k(n), v); } catch {} }
export async function delSecret(n: string) { try { if (ok()) window.localStorage.removeItem(k(n)); } catch {} }
