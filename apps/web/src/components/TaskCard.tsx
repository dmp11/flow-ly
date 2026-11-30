import { useEffect, useRef } from 'react';
import { CSS } from '@dnd-kit/utilities';
import { useSortable } from '@dnd-kit/sortable';
import type { TaskDTO } from '@flowly/shared';
import { formatDate, isOverdue } from '../lib/dates.ts';

interface TaskCardProps {
  task: TaskDTO;
  onOpen: (taskId: string) => void;
  disabled?: boolean;
}

export function TaskCard({ task, onOpen, disabled }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled,
  });
  const draggedRef = useRef(false);
  const listenersPointerDown = listeners?.onPointerDown;

  // Клик после перетаскивания не должен открывать карточку
  useEffect(() => {
    if (isDragging) draggedRef.current = true;
  }, [isDragging]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overdue = isOverdue(task.deadline);
  const progressPct = task.checklist.total > 0 ? Math.round((task.checklist.done / task.checklist.total) * 100) : 0;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`taskcard${isDragging ? ' taskcard--dragging' : ''}`}
      data-id={task.id}
      {...attributes}
      {...listeners}
      onPointerDown={(event) => {
        draggedRef.current = false;
        listenersPointerDown?.(event);
      }}
      onClick={() => {
        if (draggedRef.current) {
          draggedRef.current = false;
          return;
        }
        onOpen(task.id);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(task.id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Открыть задачу ${task.title}`}
    >
      <div className="taskcard__tags">
        <span className={`chip chip--priority-${task.priority}`}>
          {task.priority === 'high' ? 'высокий' : task.priority === 'low' ? 'низкий' : 'средний'}
        </span>
      </div>
      <h4 className="taskcard__title">{task.title}</h4>
      <div className="taskcard__meta">
        {task.assignee ? (
          <span className="taskcard__avatar" title={task.assignee.name} aria-hidden="true">
            {task.assignee.name.slice(0, 2).toUpperCase()}
          </span>
        ) : (
          <span className="taskcard__avatar taskcard__avatar--empty" aria-hidden="true">—</span>
        )}
        {task.watchers.length > 0 ? (
          <span className="taskcard__watchers mono">+{task.watchers.length}</span>
        ) : null}
        <span className={`taskcard__deadline mono${overdue ? ' is-overdue' : ''}`}>
          {overdue ? `просрочено · ${formatDate(task.deadline)}` : formatDate(task.deadline)}
        </span>
      </div>
      {task.checklist.total > 0 ? (
        <div className="taskcard__progress">
          <div className="taskcard__progressbar" style={{ width: `${progressPct}%` }} aria-hidden="true" />
        </div>
      ) : null}
      <div className="taskcard__footer mono">
        <span>{task.commentsCount} комм.</span>
        <span>{task.attachmentsCount} файлов</span>
        {task.checklist.total > 0 ? <span>{task.checklist.done}/{task.checklist.total}</span> : null}
      </div>
    </div>
  );
}
