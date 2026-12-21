export type ActivityRule = {
  roleId: string;
  metric: 'daily' | 'peak' | 'top';
  threshold: number;
};

export const MAX_ACTIVITY_RULES = 20;

export function activityRules(raw: unknown): ActivityRule[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_ACTIVITY_RULES) return;
  const roles = new Set<string>();
  const rules: ActivityRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return;
    const { roleId, metric, threshold } = item;
    if (typeof roleId !== 'string' || !/^\d{1,20}$/.test(roleId) || roles.has(roleId)) return;
    if (metric !== 'daily' && metric !== 'peak' && metric !== 'top') return;
    if (!Number.isSafeInteger(threshold) || threshold < 1 || threshold > (metric === 'top' ? 100 : 10000)) return;
    roles.add(roleId);
    rules.push({ roleId, metric, threshold });
  }
  return rules;
}
