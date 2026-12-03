export const PROJECT_COLORS = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444',
  '#F97316', '#D97706', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#64748B', '#E879F9',
] as const;

export const PROJECT_ICONS = [
  'folder', 'rocket', 'code-slash', 'heart',
  'star', 'briefcase', 'school', 'fitness',
  'home', 'planet', 'leaf', 'musical-notes',
  'camera', 'car', 'build', 'cube',
  'diamond', 'flash', 'flag', 'gift',
] as const;

export type ProjectIconName = (typeof PROJECT_ICONS)[number];

export const TAG_COLORS = [
  '#6366F1', '#8B5CF6', '#EC4899', '#F97316',
  '#22C55E', '#14B8A6', '#3B82F6', '#EF4444',
] as const;

export const EVENT_COLORS = [
  '#8B5CF6', '#6366F1', '#3B82F6', '#14B8A6',
  '#22C55E', '#F97316', '#EC4899', '#EF4444',
] as const;
