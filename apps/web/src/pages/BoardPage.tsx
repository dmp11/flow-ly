import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { BoardDTO, ColumnDTO, Role, TaskDTO } from '@flowly/shared';
import { MICROCOPY } from '@flowly/shared';
import { apiRequest } from '../lib/api.ts';
import { subscribeToProject } from '../lib/sse.ts';
import { useAuth } from '../store/auth.tsx';
import { TaskCard } from '../components/TaskCard.tsx';
import { TaskModal } from '../components/TaskModal.tsx';

type FilterState = {
  assigneeId: string;
  priority: string;
  overdueOnly: boolean;
  query: string;
};

function canMutate(role: Role): boolean {
  return role === 'admin' || role === 'editor';
}

function ColumnList({ columnId, children }: { columnId: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId });
  return (
    <div ref={setNodeRef} className={`column__list${isOver ? ' column__list--over' : ''}`}>
      {children}
    </div>
  );
}

export function BoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { projects, refreshProjects } = useAuth();
  const [boards, setBoards] = useState<Array<{ id: string; name: string }>>([]);
  const [currentBoardId, setCurrentBoardId] = useState<string>('');
  const [board, setBoard] = useState<BoardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingColumn, setCreatingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [filters, setFilters] = useState<FilterState>({ assigneeId: '', priority: '', overdueOnly: false, query: '' });
  const [activeTask, setActiveTask] = useState<TaskDTO | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const snapshotRef = useRef<Record<string, ColumnDTO>>({});
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const currentProject = useMemo(
    () => projects.find((project) => project.id === projectId),
    [projects, projectId],
  );

  const loadBoard = useCallback(async (boardId: string) => {
    try {
      const result = await apiRequest<BoardDTO>(`/api/boards/${boardId}`);
      setBoard(result);
      snapshotRef.current = Object.fromEntries(result.columns.map((column) => [column.id, column]));
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : MICROCOPY.error;
      setError(message);
    }
  }, []);

  useEffect(() => {
    if (!projectId) return;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const projectBoards = await apiRequest<Array<{ id: string; name: string; projectId: string }>>(
          `/api/projects/${projectId}/boards`,
        );
        setBoards(projectBoards);
        const initial = projectBoards[0]?.id ?? '';
        setCurrentBoardId(initial);
        if (initial) await loadBoard(initial);
      } catch (loadError) {
        const message = loadError instanceof Error ? loadError.message : MICROCOPY.error;
        setError(message);
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId, loadBoard]);

  useEffect(() => {
    if (!projectId) return;
    const source = subscribeToProject(projectId, () => {
      if (currentBoardId) void loadBoard(currentBoardId);
      void refreshProjects();
    });
    return () => source.close();
  }, [projectId, currentBoardId, loadBoard, refreshProjects]);

  const filteredColumns = useMemo(() => {
    if (!board) return [];
    return board.columns.map((column) => ({
      ...column,
      tasks: column.tasks.filter((task) => {
        if (filters.assigneeId && task.assignee?.id !== filters.assigneeId) return false;
        if (filters.priority && task.priority !== filters.priority) return false;
        if (filters.overdueOnly && !task.deadline) return false;
        if (filters.overdueOnly && task.deadline) {
          const overdue = new Date(task.deadline).getTime() < Date.now() && new Date(task.deadline).toDateString() !== new Date().toDateString();
          if (!overdue) return false;
        }
        if (filters.query.trim()) {
          const haystack = `${task.title} ${task.description ?? ''}`.toLowerCase();
          if (!haystack.includes(filters.query.trim().toLowerCase())) return false;
        }
        return true;
      }),
    }));
  }, [board, filters]);

  function taskLocation(taskId: string): { columnId: string; index: number } | null {
    if (!board) return null;
    for (const column of board.columns) {
      const index = column.tasks.findIndex((task) => task.id === taskId);
      if (index >= 0) return { columnId: column.id, index };
    }
    return null;
  }

  function handleDragStart(event: DragStartEvent) {
    const taskId = String(event.active.id);
    if (!board) return;
    for (const column of board.columns) {
      const found = column.tasks.find((task) => task.id === taskId);
      if (found) {
        setActiveTask(found);
        return;
      }
    }
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveTask(null);
    if (!board || !canMutate(board.role)) return;
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : '';
    if (!overId || activeId === overId) return;

    const from = taskLocation(activeId);
    if (!from) return;
    let toColumnId = overId;
    let toIndex = board.columns.find((column) => column.id === overId)?.tasks.length ?? 0;
    const overLocation = taskLocation(overId);
    if (overLocation) {
      toColumnId = overLocation.columnId;
      toIndex = overLocation.index;
    }
    const fromColumn = board.columns.find((column) => column.id === from.columnId);
    const movingTask = fromColumn?.tasks[from.index];
    if (!movingTask) return;

    const previous = board.columns.map((column) => ({ ...column, tasks: [...column.tasks] }));
    snapshotRef.current = Object.fromEntries(previous.map((column) => [column.id, column]));
    const next = previous.map((column) => ({ ...column, tasks: [...column.tasks] }));
    const sourceCol = next.find((column) => column.id === from.columnId);
    const targetCol = next.find((column) => column.id === toColumnId);
    if (!sourceCol || !targetCol) return;
    sourceCol.tasks.splice(from.index, 1);
    const insertAt = toColumnId === from.columnId ? Math.max(0, toIndex - (from.index < toIndex ? 1 : 0)) : toIndex;
    targetCol.tasks.splice(insertAt, 0, { ...movingTask, columnId: toColumnId });
    sourceCol.tasks.forEach((task, index) => (task.order = index));
    targetCol.tasks.forEach((task, index) => (task.order = index));
    setBoard((prev) => (prev ? { ...prev, columns: next } : prev));

    try {
      await apiRequest(`/api/tasks/${activeId}`, {
        method: 'PATCH',
        body: { columnId: toColumnId, order: insertAt },
      });
      await loadBoard(board.id);
    } catch (moveError) {
      setBoard((prev) => (prev ? { ...prev, columns: previous } : prev));
      const message = moveError instanceof Error ? moveError.message : MICROCOPY.error;
      setError(message);
    }
  }

  async function createTask(columnId: string) {
    if (!board || !canMutate(board.role)) return;
    const title = window.prompt('Название задачи');
    if (!title?.trim()) return;
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: { columnId, title: title.trim(), priority: 'medium' },
      });
      await loadBoard(board.id);
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : MICROCOPY.error;
      setError(message);
    }
  }

  async function createColumnSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!board || !newColumnName.trim()) return;
    try {
      await apiRequest('/api/columns', {
        method: 'POST',
        body: { boardId: board.id, name: newColumnName.trim() },
      });
      setNewColumnName('');
      setCreatingColumn(false);
      await loadBoard(board.id);
    } catch (columnError) {
      const message = columnError instanceof Error ? columnError.message : MICROCOPY.error;
      setError(message);
    }
  }
  
  const handleTaskChanged = useCallback((updated: TaskDTO) => {
    setBoard((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        columns: prev.columns.map((column) => ({
          ...column,
          tasks: column.tasks.some((task) => task.id === updated.id)
            ? column.tasks.map((task) => (task.id === updated.id ? updated : task))
            : column.tasks,
        })),
      };
    });
  }, []);

  const handleTaskDeleted = useCallback((deletedId: string) => {
    setSelectedTaskId(null);
    setBoard((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        columns: prev.columns.map((column) => ({
          ...column,
          tasks: column.tasks.filter((task) => task.id !== deletedId),
        })),
      };
    });
  }, []);

  if (loading) return <div className="page"><p className="muted">Загружаем доску…</p></div>;
  if (!projectId) return <div className="page"><p className="field__error">Проект не выбран</p></div>;
  if (error && !board) return <div className="page"><p className="field__error">{error}</p><button className="btn" onClick={() => navigate('/projects')}>К проектам</button></div>;
  if (!board) return <div className="page"><p className="muted">Доска не найдена</p></div>;

  return (
    <div className="page page--board">
      <header className="board-header">
        <div className="board-header__info">
          <p className="mono page__kicker">{currentProject?.name ?? 'Проект'}</p>
          <h1 className="page__title">{board.projectName}</h1>
          <div className="board-header__controls">
            <label className="mono" htmlFor="board-select">Доска</label>
            <select
              id="board-select"
              className="input board-header__select"
              value={currentBoardId}
              onChange={(event) => {
                const next = event.target.value;
                setCurrentBoardId(next);
                void loadBoard(next);
              }}
            >
              {boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
        </div>
        <div className="board-header__filters">
          <input className="input" type="search" placeholder="Поиск по названию и описанию" value={filters.query} onChange={(event) => setFilters((prev) => ({ ...prev, query: event.target.value }))} />
          <select className="input" value={filters.assigneeId} onChange={(event) => setFilters((prev) => ({ ...prev, assigneeId: event.target.value }))}>
            <option value="">Все исполнители</option>
            {board.members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
          <select className="input" value={filters.priority} onChange={(event) => setFilters((prev) => ({ ...prev, priority: event.target.value }))}>
            <option value="">Все приоритеты</option>
            <option value="high">высокий</option>
            <option value="medium">средний</option>
            <option value="low">низкий</option>
          </select>
          <label className="board-header__checkbox">
            <input type="checkbox" checked={filters.overdueOnly} onChange={(event) => setFilters((prev) => ({ ...prev, overdueOnly: event.target.checked }))} />
            <span>Только просроченные</span>
          </label>
        </div>
        <div className="board-header__actions">
          <span className="mono board-header__role">роль: {board.role === 'admin' ? 'администратор' : board.role === 'editor' ? 'редактор' : 'наблюдатель'}</span>
          {canMutate(board.role) ? (
            <button className="btn btn--primary btn--sm" type="button" onClick={() => setCreatingColumn((prev) => !prev)}>
              + колонка
            </button>
          ) : null}
          {board.role === 'admin' ? (
            <button
              className="btn btn--sm"
              type="button"
              onClick={() => {
                void apiRequest<{ url: string }>(`/api/projects/${projectId}/invite`, { method: 'POST', body: { expiresInDays: 7 } }).then((result) => {
                  setInviteUrl(result.url);
                  void navigator.clipboard?.writeText(result.url);
                });
              }}
            >
              Пригласить
            </button>
          ) : null}
        </div>
      </header>
      {inviteUrl ? <p className="board-header__invite mono">Ссылка скопирована: {inviteUrl}</p> : null}
      {creatingColumn ? (
        <form className="board-new-column" onSubmit={(event) => void createColumnSubmit(event)}>
          <input className="input" type="text" value={newColumnName} onChange={(event) => setNewColumnName(event.target.value)} placeholder="Название колонки" />
          <button className="btn btn--primary btn--sm" type="submit">Добавить</button>
        </form>
      ) : null}
      {error ? <p className="field__error">{error}</p> : null}
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={(event) => void handleDragEnd(event)}>
        <div className="board">
          {filteredColumns.map((column) => (
            <section key={column.id} className="column">
              <header className="column__head">
                <h2 className="column__title">{column.name}</h2>
                <span className="mono column__count">{column.tasks.length}</span>
              </header>
              <SortableContext items={column.tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
                <ColumnList columnId={column.id}>
                  {column.tasks.map((task) => (
                    <TaskCard key={task.id} task={task} onOpen={(taskId) => setSelectedTaskId(taskId)} disabled={!canMutate(board.role)} />
                  ))}
                  {column.tasks.length === 0 ? <p className="column__empty muted">{MICROCOPY.empty}</p> : null}
                </ColumnList>
              </SortableContext>
              {canMutate(board.role) ? (
                <button className="btn btn--ghost btn--sm column__add" type="button" onClick={() => void createTask(column.id)}>
                  + задача
                </button>
              ) : null}
            </section>
          ))}
        </div>
        <DragOverlay>{activeTask ? <TaskCard task={activeTask} onOpen={() => undefined} disabled /> : null}</DragOverlay>
      </DndContext>
      {selectedTaskId ? (
        <TaskModal
          taskId={selectedTaskId}
          members={board.members}
          canEdit={canMutate(board.role)}
          canAdmin={board.role === 'admin'}
          onClose={() => setSelectedTaskId(null)}
          onChanged={handleTaskChanged}
          onDeleted={handleTaskDeleted}
        />
      ) : null}
    </div>
  );
}
