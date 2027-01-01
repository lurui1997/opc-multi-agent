import type { Grade } from "./types.ts";

export function yuan(cents: number): string {
  if (!Number.isFinite(cents)) return "—";
  const abs = Math.round(Math.abs(cents));
  const neg = cents < 0 && abs !== 0;
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  const withComma = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}¥${withComma}.${frac}`;
}

export function pct(spent: number, budget: number): number {
  if (!Number.isFinite(spent) || !Number.isFinite(budget) || budget <= 0) return 0;
  return Math.round((spent / budget) * 100);
}

export function gradeOf(confidence: number): Grade {
  if (confidence >= 80) return "act";
  if (confidence >= 60) return "confirm";
  return "escalate";
}

export function dayKey(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "已保存";
  return `${key.slice(0, 3)}····${key.slice(-2)}`;
}
