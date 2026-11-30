import { z } from 'zod';
import { PRIORITIES, ROLES } from './constants.js';

const id = z.string().uuid();
const nullableTrimmed = z
  .string()
  .trim()
  .max(20_000)
  .nullable()
  .optional();

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Нужен корректный email').max(254),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(128),
  name: z.string().trim().min(2, 'Имя — минимум 2 символа').max(80),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(128),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Название проекта обязательно').max(120),
});

export const updateProjectSchema = createProjectSchema.partial();

export const inviteSchema = z.object({
  role: z.enum(['editor']).default('editor'),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(10),
});

export const createBoardSchema = z.object({
  projectId: id,
  name: z.string().trim().min(1).max(120),
});

export const updateBoardSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export const createColumnSchema = z.object({
  boardId: id,
  name: z.string().trim().min(1, 'Название колонки обязательно').max(80),
});

export const updateColumnSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const reorderColumnsSchema = z.object({
  ids: z.array(id).min(1),
});

export const createTaskSchema = z.object({
  columnId: id,
  title: z.string().trim().min(1, 'Название задачи обязательно').max(240),
  description: nullableTrimmed,
  priority: z.enum(PRIORITIES).default('medium'),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  assigneeId: id.nullable().optional(),
  watcherIds: z.array(id).max(20).optional(),
});

export const updateTaskSchema = z.object({
  columnId: id.optional(),
  order: z.number().int().min(0).optional(),
  title: z.string().trim().min(1).max(240).optional(),
  description: nullableTrimmed,
  priority: z.enum(PRIORITIES).optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  assigneeId: id.nullable().optional(),
  watcherIds: z.array(id).max(20).optional(),
});

export const commentSchema = z.object({
  text: z.string().trim().min(1, 'Комментарий не может быть пустым').max(5000),
});

export const checklistCreateSchema = z.object({
  text: z.string().trim().min(1).max(240),
});

export const checklistUpdateSchema = z.object({
  text: z.string().trim().min(1).max(240).optional(),
  done: z.boolean().optional(),
});

export const attachmentParamsSchema = z.object({
  taskId: id,
});

export const eventsQuerySchema = z.object({
  projectId: id,
  token: z.string().min(10).optional(),
});

export const roleSchema = z.enum(ROLES);

export const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'editor', 'viewer']),
});

export const removeMemberSchema = z.object({
  userId: id,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CommentInput = z.infer<typeof commentSchema>;
