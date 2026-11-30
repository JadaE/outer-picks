// Test-only stand-in for Galaxy Gridiron's app/src/api.ts settings store (the phone's AsyncStorage), in memory.
const m = new Map<string, string>();
export async function saveSetting(k: string, v: string) { m.set(k, v); }
export async function loadSetting(k: string) { return m.has(k) ? m.get(k)! : null; }
