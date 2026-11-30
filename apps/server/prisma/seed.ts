import bcrypt from 'bcryptjs';
import { prisma } from '../src/db.js';

const DEMO_EMAIL = 'demo@flowly.local';
const DEMO_PASSWORD = 'flowly2026';

async function main() {
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    create: { email: DEMO_EMAIL, password, name: 'Анна Морозова' },
    update: {},
  });

  const existing = await prisma.project.findFirst({
    where: { ownerId: user.id, name: 'Демо-спринт 14' },
  });
  if (existing) {
    console.log(`[flowly] seed уже применён: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    return;
  }

  const project = await prisma.project.create({
    data: {
      name: 'Демо-спринт 14',
      ownerId: user.id,
      members: { create: { userId: user.id, role: 'admin' } },
      boards: {
        create: {
          name: 'Спринт 14',
          columns: {
            create: [
              { name: 'Бэклог', order: 0 },
              { name: 'Очередь', order: 1 },
              { name: 'В работе', order: 2 },
              { name: 'Готово', order: 3 },
            ],
          },
        },
      },
    },
    include: { boards: { include: { columns: { orderBy: { order: 'asc' } } } } },
  });
  const board = project.boards[0]!;
  const backlog = board.columns[0]!;
  const queue = board.columns[1]!;
  const work = board.columns[2]!;
  const done = board.columns[3]!;

  await prisma.task.create({
    data: {
      title: 'Собрать лендинг к запуску 3.0',
      description: '**Цель:** показать новую доску и честный прогресс.\n\nСогласовать тексты с командой.',
      priority: 'medium',
      order: 0,
      columnId: queue.id,
      assigneeId: user.id,
      checklist: {
        create: [
          { text: 'Собрать структуру', done: true, order: 0 },
          { text: 'Согласовать тексты', done: false, order: 1 },
          { text: 'Проверить на мобильных', done: false, order: 2 },
        ],
      },
      history: { create: { userId: user.id, action: 'created' } },
    },
  });
  await prisma.task.create({
    data: {
      title: 'Починить счётчик «в работе»',
      description: 'Счётчик не обновлялся после архивации карточки.',
      priority: 'high',
      order: 0,
      columnId: work.id,
      assigneeId: user.id,
      deadline: new Date(Date.now() + 20 * 60 * 60 * 1000),
      checklist: {
        create: [
          { text: 'Найти причину', done: true, order: 0 },
          { text: 'Написать тест', done: true, order: 1 },
          { text: 'Закатить правку', done: false, order: 2 },
        ],
      },
      history: { create: { userId: user.id, action: 'created' } },
    },
  });
  await prisma.task.create({
    data: {
      title: 'Написать письма онбординга',
      priority: 'low',
      order: 0,
      columnId: backlog.id,
      history: { create: { userId: user.id, action: 'created' } },
    },
  });
  const finished = await prisma.task.create({
    data: {
      title: 'Провести демо для клиента',
      description: 'Демо прошло, замечания зафиксированы.',
      priority: 'medium',
      order: 0,
      columnId: done.id,
      assigneeId: user.id,
      history: { create: { userId: user.id, action: 'created' } },
    },
  });
  await prisma.comment.create({
    data: {
      text: 'Готово — позовите ревью.',
      authorId: user.id,
      taskId: finished.id,
    },
  });

  console.log(`[flowly] seed готов: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error('[flowly] seed не удался', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
