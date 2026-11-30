export function formatDate(value: string | null): string {
  if (!value) return 'без дедлайна';
  const date = new Date(value);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(date);
}

export function isOverdue(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return date.getTime() < now.getTime() && date.toDateString() !== now.toDateString();
}

export function isDueSoon(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return date.getTime() >= now.getTime() && date.getTime() <= in24h.getTime();
}
