export const TERM_KEYS = [
  "work_tasks",
  "days_and_hours",
  "monthly_pay",
  "pay_date",
  "weekly_off",
  "paid_leave",
  "extra_work_rule",
  "notice_period",
  "other_terms",
] as const;

export type TermKey = (typeof TERM_KEYS)[number];

/** Terms the gap-finder always checks, even if the AI does not flag them. */
export const MANDATORY_TERMS: readonly TermKey[] = [
  "weekly_off",
  "paid_leave",
  "pay_date",
  "notice_period",
  "extra_work_rule",
  "days_and_hours",
];

export const TERM_ICONS: Record<TermKey, string> = {
  work_tasks: "🧹",
  days_and_hours: "⏰",
  monthly_pay: "₹",
  pay_date: "📅",
  weekly_off: "🛌",
  paid_leave: "🌴",
  extra_work_rule: "👥",
  notice_period: "🔔",
  other_terms: "➕",
};

/** Short English descriptions used in AI prompts. */
export const TERM_MEANINGS: Record<TermKey, string> = {
  work_tasks: "what work will be done (cooking, cleaning, washing, childcare, etc.)",
  days_and_hours: "which days and what time / how many hours",
  monthly_pay: "how much pay (usually per month)",
  pay_date: "by which date the pay is given",
  weekly_off: "the weekly day off",
  paid_leave: "holidays / leave days in a year or at festivals, and whether pay is cut",
  extra_work_rule: "what happens when guests come or there is extra work, and any extra pay",
  notice_period: "how many days before either person must tell the other if they want to end the job",
  other_terms: "anything else both agreed (food, tea, advance, travel money, bonus, etc.)",
};

export const isTermKey = (x: unknown): x is TermKey => typeof x === "string" && (TERM_KEYS as readonly string[]).includes(x);
