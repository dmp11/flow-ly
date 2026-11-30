/** Дизайн-токены из брендбука Flowly изд. 3.0. */
export const COLORS = {
  bone: '#F4F1E7',
  ink: '#101319',
  flow: '#FF5A2E',
  pine: '#155349',
  backlog: '#9AA0AB',
  queue: '#3D7BFF',
  work: '#FFB224',
  review: '#9A6BFF',
  done: '#2EB872',
  block: '#FF4D57',
} as const;

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export const ROLES = ['admin', 'editor', 'viewer'] as const;

export const PRIORITY_LABELS: Record<(typeof PRIORITIES)[number], string> = {
  low: 'низкий',
  medium: 'средний',
  high: 'высокий',
};

/** Статусная палитра: цвет живёт в точке, теге и левом бордере — не в длинном тексте. */
export const COLUMN_STATUSES = [
  { match: ['бэклог', 'backlog'], color: COLORS.backlog },
  { match: ['очередь', 'queue', 'todo'], color: COLORS.queue },
  { match: ['в работе', 'work', 'in progress'], color: COLORS.work },
  { match: ['ревью', 'review'], color: COLORS.review },
  { match: ['готово', 'done'], color: COLORS.done },
  { match: ['блок', 'blocked'], color: COLORS.block },
] as const;

export function statusColor(columnName: string): string {
  const name = columnName.trim().toLowerCase();
  const found = COLUMN_STATUSES.find((status) =>
    status.match.some((token) => name.includes(token)),
  );
  return found?.color ?? COLORS.backlog;
}

export const EVENT_TYPES = [
  'task.created',
  'task.updated',
  'task.moved',
  'task.deleted',
  'comment.added',
  'column.updated',
  'notification.created',
] as const;

export const MICROCOPY = {
  success: 'Готово. Карточка на месте — поток продолжается.',
  empty: 'Здесь пока тихо. Перетащите первую карточку — и начнётся поток.',
  error: 'Связь прервалась. Данные в безопасности — попробуем снова через минуту?',
  saved: 'Сохранили. Ничего лишнего.',
  deleted: 'Карточка убрана с доски.',
  invited: 'Ссылка готова. Отправьте её участнику — и он войдёт как редактор.',
  noTasks: 'Задач пока нет. Добавьте первую — доска ожила.',
  noNotifications: 'Пока ничего не случилось. Так и должно быть.',
} as const;

/** Движение: 120 мс отклик, 240 мс перелёт, 480 мс появление. Linear не используется. */
export const MOTION = {
  fast: 120,
  standard: 240,
  spring: 480,
  standardEase: 'cubic-bezier(.2,.8,.2,1)',
  springEase: 'cubic-bezier(.34,1.56,.64,1)',
} as const;
