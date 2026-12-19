import { CATEGORIES, CONDITIONS } from "../schema";

/** Input validation shared by mutations. Never trust client input. */

export function cleanText(value: string, field: string, max: number): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${field} is required`);
  if (trimmed.length > max) {
    throw new Error(`${field} must be at most ${max} characters`);
  }
  return trimmed;
}

export function cleanCategory(value: string): string {
  const category = value.trim().toLowerCase();
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    throw new Error(`Category must be one of: ${CATEGORIES.join(", ")}`);
  }
  return category;
}

export function cleanCondition(value: string): string {
  const condition = value.trim().toLowerCase();
  if (!(CONDITIONS as readonly string[]).includes(condition)) {
    throw new Error(`Condition must be one of: ${CONDITIONS.join(", ")}`);
  }
  return condition;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function cleanDateRange(startDate: string, endDate: string) {
  for (const [field, value] of [
    ["startDate", startDate],
    ["endDate", endDate],
  ] as const) {
    if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) {
      throw new Error(`${field} must be a valid YYYY-MM-DD date`);
    }
  }
  if (endDate < startDate) throw new Error("endDate must be on or after startDate");
  const days =
    (Date.parse(endDate) - Date.parse(startDate)) / (24 * 60 * 60 * 1000);
  if (days > 60) throw new Error("Loans are limited to 60 days");
  return { startDate, endDate };
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
