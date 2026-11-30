import type { PRIORITIES, ROLES, EVENT_TYPES } from './constants.js';

export type Role = (typeof ROLES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type EventType = (typeof EVENT_TYPES)[number];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface MemberDTO {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

export interface ProjectDTO {
  id: string;
  name: string;
  ownerId: string;
  role: Role;
  memberCount: number;
  createdAt: string;
  boards: Array<{ id: string; name: string }>;
}

export interface ChecklistItemDTO {
  id: string;
  text: string;
  done: boolean;
  order: number;
}

export interface CommentDTO {
  id: string;
  text: string;
  author: { id: string; name: string };
  createdAt: string;
}

export interface AttachmentDTO {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedBy: { id: string; name: string };
  createdAt: string;
  url: string;
}

export interface TaskDTO {
  id: string;
  title: string;
  description: string | null;
  priority: Priority;
  deadline: string | null;
  order: number;
  columnId: string;
  assignee: { id: string; name: string } | null;
  watchers: Array<{ id: string; name: string }>;
  commentsCount: number;
  attachmentsCount: number;
  checklist: { done: number; total: number; items: ChecklistItemDTO[] };
  createdAt: string;
  updatedAt: string;
}

export interface ColumnDTO {
  id: string;
  name: string;
  order: number;
  boardId: string;
  tasks: TaskDTO[];
}

export interface BoardDTO {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  role: Role;
  members: Array<{ id: string; name: string; email: string; role: Role }>;
  columns: ColumnDTO[];
}

export interface HistoryDTO {
  id: string;
  action: 'created' | 'updated' | 'moved' | 'commented';
  changes: Record<string, { from: unknown; to: unknown }> | null;
  user: { id: string; name: string };
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  type: 'mention' | 'assignment' | 'deadline';
  taskId: string | null;
  taskTitle: string | null;
  projectId: string | null;
  projectName: string | null;
  text: string;
  readAt: string | null;
  createdAt: string;
}

export interface SSEEvent<T = unknown> {
  type: EventType;
  projectId: string;
  actorId: string | null;
  at: string;
  payload: T;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
