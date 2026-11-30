import { useCallback, useEffect, useRef, useState } from 'react';
import type { AttachmentDTO, ChecklistItemDTO, CommentDTO, HistoryDTO, TaskDTO } from '@flowly/shared';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { apiBlob, apiRequest } from '../lib/api.ts';
import { formatDate, isOverdue } from '../lib/dates.ts';

interface TaskModalProps {
  taskId: string;
  members: Array<{ id: string; name: string }>;
  canEdit: boolean;
  canAdmin: boolean;
  onClose: () => void;
  onChanged: (task: TaskDTO) => void;
  onDeleted: (taskId: string) => void;
}

type Tab = 'comments' | 'attachments' | 'history';

export function TaskModal({
  taskId,
  members,
  canEdit,
  canAdmin,
  onClose,
  onChanged,
  onDeleted,
}: TaskModalProps) {
  const [task, setTask] = useState<TaskDTO | null>(null);
  const [tab, setTab] = useState<Tab>('comments');
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [history, setHistory] = useState<HistoryDTO[]>([]);
  const [attachments, setAttachments] = useState<AttachmentDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [newItemText, setNewItemText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadTask = useCallback(async () => {
    try {
      const result = await apiRequest<TaskDTO>(`/api/tasks/${taskId}`);
      setTask(result);
      onChanged(result);
    } catch (fetchError) {
      const message = fetchError instanceof Error ? fetchError.message : 'Не получилось загрузить задачу';
      setError(message);
    }
  }, [taskId, onChanged]);

  const loadComments = useCallback(async () => {
    const result = await apiRequest<CommentDTO[]>(`/api/tasks/${taskId}/comments`);
    setComments(result);
  }, [taskId]);

  const loadHistory = useCallback(async () => {
    const result = await apiRequest<HistoryDTO[]>(`/api/tasks/${taskId}/history`);
    setHistory(result);
  }, [taskId]);

  const loadAttachments = useCallback(async () => {
    const result = await apiRequest<AttachmentDTO[]>(`/api/attachments/task/${taskId}`);
    setAttachments(result);
  }, [taskId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const [taskResult] = await Promise.all([
          apiRequest<TaskDTO>(`/api/tasks/${taskId}`),
          loadComments(),
        ]);
        if (!active) return;
        setTask(taskResult);
        onChanged(taskResult);
        await loadAttachments();
      } catch (fetchError) {
        if (!active) return;
        const message = fetchError instanceof Error ? fetchError.message : 'Не получилось загрузить задачу';
        setError(message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [taskId, loadComments, loadAttachments, onChanged]);

  useEffect(() => {
    if (tab === 'history' && history.length === 0) void loadHistory();
    if (tab === 'attachments') void loadAttachments();
  }, [tab, history.length, loadHistory, loadAttachments]);

  async function saveTask(partial: Record<string, unknown>) {
    if (!canEdit) return;
    setError(null);
    try {
      const result = await apiRequest<{ task: TaskDTO }>(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: partial,
      });
      setTask(result.task);
      onChanged(result.task);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Не получилось сохранить';
      setError(message);
    }
  }

  async function addComment() {
    const text = commentText.trim();
    if (!text) return;
    try {
      const result = await apiRequest<{ comment: CommentDTO; task: TaskDTO }>(`/api/tasks/${taskId}/comments`, {
        method: 'POST',
        body: { text },
      });
      setComments((prev) => [...prev, result.comment]);
      setTask(result.task);
      onChanged(result.task);
      setCommentText('');
    } catch (commentError) {
      const message = commentError instanceof Error ? commentError.message : 'Не получилось отправить';
      setError(message);
    }
  }

  async function addChecklistItem() {
    const text = newItemText.trim();
    if (!text) return;
    try {
      const result = await apiRequest<TaskDTO>(`/api/tasks/${taskId}/checklist`, {
        method: 'POST',
        body: { text },
      });
      setTask(result);
      onChanged(result);
      setNewItemText('');
    } catch (checklistError) {
      const message = checklistError instanceof Error ? checklistError.message : 'Не получилось добавить';
      setError(message);
    }
  }

  async function toggleChecklist(item: ChecklistItemDTO) {
    if (!canEdit) return;
    try {
      const result = await apiRequest<TaskDTO>(`/api/tasks/${taskId}/checklist/${item.id}`, {
        method: 'PATCH',
        body: { done: !item.done },
      });
      setTask(result);
      onChanged(result);
    } catch (checklistError) {
      const message = checklistError instanceof Error ? checklistError.message : 'Не получилось обновить';
      setError(message);
    }
  }

  async function deleteTask() {
    if (!canAdmin) return;
    const confirmed = window.confirm('Удалить задачу навсегда?');
    if (!confirmed) return;
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE' });
      onDeleted(taskId);
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : 'Не получилось удалить';
      setError(message);
    }
  }

  async function uploadFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setError(null);
    try {
      const formData = new FormData();
      for (const file of files) formData.append('files', file);
      await apiRequest(`/api/attachments/task/${taskId}`, { method: 'POST', body: formData });
      await loadAttachments();
      const refreshedTask = await apiRequest<TaskDTO>(`/api/tasks/${taskId}`);
      setTask(refreshedTask);
      onChanged(refreshedTask);
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Не получилось загрузить файлы';
      setError(message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function downloadAttachment(id: string, filename: string) {
    try {
      const blob = await apiBlob(`/api/attachments/${id}/download`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      const message = downloadError instanceof Error ? downloadError.message : 'Не получилось скачать файл';
      setError(message);
    }
  }

  if (loading || !task) {
    return (
      <div className="modal" role="dialog" aria-label="Задача">
        <div className="modal__panel">
          <p className="muted">Загружаем карточку…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="modal" role="dialog" aria-labelledby="task-title" aria-modal="true">
      <div className="modal__panel card">
        <div className="modal__head">
          <div className="modal__head-left">
            <span className={`chip chip--priority-${task.priority}`}>
              {task.priority === 'high' ? 'высокий' : task.priority === 'low' ? 'низкий' : 'средний'}
            </span>
            <span className={`mono modal__deadline${isOverdue(task.deadline) ? ' is-overdue' : ''}`}>
              {isOverdue(task.deadline) ? 'просрочено · ' : 'дедлайн · '}
              {formatDate(task.deadline)}
            </span>
          </div>
          <div className="modal__head-actions">
            {canAdmin ? (
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => void deleteTask()}>
                Удалить
              </button>
            ) : null}
            <button className="btn btn--ghost btn--sm" type="button" onClick={onClose} aria-label="Закрыть">
              Закрыть
            </button>
          </div>
        </div>
        <input
          id="task-title"
          className="modal__title-input"
          type="text"
          value={task.title}
          disabled={!canEdit}
          onChange={(event) => setTask((prev) => (prev ? { ...prev, title: event.target.value } : prev))}
          onBlur={(event) => void saveTask({ title: event.target.value.trim() || 'Без названия' })}
        />
        <div className="modal__meta-row">
          <div className="field">
            <label className="label" htmlFor="task-assignee">Исполнитель</label>
            <select
              id="task-assignee"
              className="input"
              disabled={!canEdit}
              value={task.assignee?.id ?? ''}
              onChange={(event) => void saveTask({ assigneeId: event.target.value || null })}
            >
              <option value="">Не назначен</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{member.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="task-priority">Приоритет</label>
            <select
              id="task-priority"
              className="input"
              disabled={!canEdit}
              value={task.priority}
              onChange={(event) => void saveTask({ priority: event.target.value })}
            >
              <option value="low">низкий</option>
              <option value="medium">средний</option>
              <option value="high">высокий</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="task-deadline">Дедлайн</label>
            <input
              id="task-deadline"
              className="input"
              type="date"
              disabled={!canEdit}
              value={task.deadline ? task.deadline.slice(0, 10) : ''}
              onChange={(event) =>
                void saveTask({
                  deadline: event.target.value ? new Date(`${event.target.value}T12:00:00`).toISOString() : null,
                })
              }
            />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="task-description">Описание (Markdown)</label>
          <textarea
            id="task-description"
            className="input modal__textarea"
            rows={4}
            disabled={!canEdit}
            value={task.description ?? ''}
            onChange={(event) => setTask((prev) => (prev ? { ...prev, description: event.target.value } : prev))}
            onBlur={(event) => void saveTask({ description: event.target.value.trim() || null })}
            placeholder="Что нужно сделать и почему"
          />
          {task.description ? (
            <div className="modal__md">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{task.description}</ReactMarkdown>
            </div>
          ) : null}
        </div>
        <div className="modal__checklist">
          <span className="label">Чек-лист</span>
          <ul className="modal__checklist-list">
            {task.checklist.items.map((item) => (
              <li key={item.id} className="modal__checklist-item">
                <label>
                  <input
                    type="checkbox"
                    checked={item.done}
                    disabled={!canEdit}
                    onChange={() => void toggleChecklist(item)}
                  />
                  <span className={item.done ? 'is-done' : ''}>{item.text}</span>
                </label>
              </li>
            ))}
          </ul>
          {canEdit ? (
            <div className="modal__checklist-add">
              <input
                className="input"
                type="text"
                value={newItemText}
                onChange={(event) => setNewItemText(event.target.value)}
                placeholder="Добавить пункт"
                onKeyDown={(event) => event.key === 'Enter' && void addChecklistItem()}
              />
              <button className="btn btn--sm" type="button" onClick={() => void addChecklistItem()}>
                Добавить
              </button>
            </div>
          ) : null}
        </div>
        <div className="modal__tabs">
          <button className={`modal__tab${tab === 'comments' ? ' is-active' : ''}`} type="button" onClick={() => setTab('comments')}>
            Комментарии
          </button>
          <button className={`modal__tab${tab === 'attachments' ? ' is-active' : ''}`} type="button" onClick={() => setTab('attachments')}>
            Вложения
          </button>
          <button className={`modal__tab${tab === 'history' ? ' is-active' : ''}`} type="button" onClick={() => setTab('history')}>
            История
          </button>
        </div>
        <div className="modal__tabpanel">
          {error ? <p className="field__error">{error}</p> : null}
          {tab === 'comments' ? (
            <>
              <ul className="modal__list">
                {comments.map((comment) => (
                  <li key={comment.id} className="modal__list-item">
                    <div className="modal__list-head">
                      <strong>{comment.author.name}</strong>
                      <span className="mono muted">{new Date(comment.createdAt).toLocaleString('ru-RU')}</span>
                    </div>
                    <p>{comment.text}</p>
                  </li>
                ))}
              </ul>
              {canEdit ? (
                <div className="modal__comment-form">
                  <textarea
                    className="input"
                    rows={3}
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    placeholder="Комментарий. Упоминания: @имя (см. брендбук — без подсветки в MVP)."
                  />
                  <button className="btn btn--primary btn--sm" type="button" onClick={() => void addComment()}>
                    Отправить
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
          {tab === 'attachments' ? (
            <>
              <ul className="modal__list">
                {attachments.map((attachment) => (
                  <li key={attachment.id} className="modal__list-item modal__attachment">
                    <div>
                      <strong>{attachment.filename}</strong>
                      <p className="mono muted">{(attachment.size / 1024).toFixed(1)} КБ · {attachment.uploadedBy.name}</p>
                    </div>
                    <button className="btn btn--sm" type="button" onClick={() => void downloadAttachment(attachment.id, attachment.filename)}>
                      Скачать
                    </button>
                  </li>
                ))}
              </ul>
              {canEdit ? (
                <div className="modal__upload">
                  <input ref={fileInputRef} type="file" multiple onChange={(event) => void uploadFiles(event)} aria-label="Загрузить файлы" />
                </div>
              ) : null}
            </>
          ) : null}
          {tab === 'history' ? (
            <ul className="modal__list">
              {history.map((item) => (
                <li key={item.id} className="modal__list-item">
                  <div className="modal__list-head">
                    <strong>{item.user.name}</strong>
                    <span className="mono muted">{new Date(item.createdAt).toLocaleString('ru-RU')}</span>
                  </div>
                  <p className="mono">{item.action}</p>
                  {item.changes ? (
                    <pre className="modal__json">{JSON.stringify(item.changes, null, 2)}</pre>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
