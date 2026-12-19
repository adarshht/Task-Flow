import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { Button, ErrorBanner, PageLoader, Select } from '../components/ui';
import { KanbanColumn } from '../components/kanban/KanbanColumn';
import { KanbanCardContent } from '../components/kanban/KanbanCard';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailModal } from '../components/tasks/TaskDetailModal';
import { useToast } from '../context/ToastContext';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';

const COLUMNS = [
  { id: 'To Do', label: 'To Do', badge: 'neutral' },
  { id: 'In Progress', label: 'In Progress', badge: 'info' },
  { id: 'In Review', label: 'In Review', badge: 'purple' },
  { id: 'Completed', label: 'Completed', badge: 'success' },
];

export function KanbanPage() {
  const { toast } = useToast();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [projectFilter, setProjectFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const [activeDragTask, setActiveDragTask] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState('To Do');
  const [editingTask, setEditingTask] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await taskService.list({
        project_id: projectFilter,
        priority: priorityFilter,
        sort_by: 'created_at',
        sort_order: 'desc',
      });
      setTasks(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load Kanban tasks.');
    } finally {
      setLoading(false);
    }
  }, [projectFilter, priorityFilter]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    Promise.all([
      projectService.list(),
      taskService.listUsers(),
      taskService.listCategories(),
    ])
      .then(([projList, userList, catList]) => {
        setProjects(projList);
        setUsers(userList);
        setCategories(catList);
      })
      .catch(() => {});
  }, []);

  const tasksByColumn = useMemo(() => {
    const grouped = {
      'To Do': [],
      'In Progress': [],
      'In Review': [],
      Completed: [],
    };
    tasks.forEach((task) => {
      if (grouped[task.status]) {
        grouped[task.status].push(task);
      } else {
        grouped['To Do'].push(task);
      }
    });
    return grouped;
  }, [tasks]);

  const handleDragStart = (event) => {
    const draggedTask = event.active?.data?.current?.task;
    if (draggedTask) {
      setActiveDragTask(draggedTask);
    }
  };

  const handleDragEnd = async (event) => {
    setActiveDragTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = active.data?.current?.task;
    if (!draggedTask) return;

    let targetStatus = null;
    if (over.data?.current?.type === 'column') {
      targetStatus = over.data.current.status;
    } else if (over.data?.current?.type === 'task') {
      targetStatus = over.data.current.task.status;
    }

    if (!targetStatus || targetStatus === draggedTask.status) {
      return;
    }

    const previousTasks = tasks;
    // Optimistically move card immediately
    setTasks((prev) =>
      prev.map((t) => (t.id === draggedTask.id ? { ...t, status: targetStatus } : t))
    );

    try {
      const updated = await taskService.updateStatus(draggedTask.id, targetStatus);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      toast.success('Task moved', `"${draggedTask.title}" → ${targetStatus}`);
    } catch (err) {
      setTasks(previousTasks);
      toast.error(
        'Move rejected',
        err.response?.data?.detail || 'Could not update task status.'
      );
    }
  };

  const handleSaveTask = async (payload) => {
    if (editingTask) {
      await taskService.update(editingTask.id, payload);
      toast.success('Task updated', 'Changes saved.');
    } else {
      await taskService.create(payload);
      toast.success('Task created', 'Added to Kanban board.');
    }
    setEditingTask(null);
    await loadBoard();
  };

  const handleStatusChangeFromModal = async (taskId, newStatus) => {
    await taskService.updateStatus(taskId, newStatus);
    toast.success('Status updated', `Moved task to "${newStatus}".`);
    await loadBoard();
  };

  const handleDeleteTask = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    await taskService.remove(task.id);
    if (detailTaskId === task.id) setDetailTaskId(null);
    toast.success('Task deleted', `"${task.title}" removed.`);
    await loadBoard();
  };

  const openAddWithStatus = (statusLabel) => {
    setEditingTask(null);
    setDefaultStatus(statusLabel);
    setIsFormOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Kanban Board"
        description="Drag and drop task cards across columns to update workflow status in PostgreSQL."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-44">
              <Select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="ALL">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-36">
              <Select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="ALL">All Priorities</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </Select>
            </div>
            <Button variant="primary" onClick={() => openAddWithStatus('To Do')}>
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          </div>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadBoard} />
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading Kanban board..." />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                id={col.id}
                label={col.label}
                badgeVariant={col.badge}
                tasks={tasksByColumn[col.id] || []}
                onAddTask={openAddWithStatus}
                onOpenDetail={(taskId) => setDetailTaskId(taskId)}
              />
            ))}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <KanbanCardContent task={activeDragTask} isOverlay />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <TaskFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleSaveTask}
        initialTask={editingTask}
        users={users}
        categories={categories}
        projects={projects}
        defaultProjectId={projectFilter !== 'ALL' ? projectFilter : ''}
        defaultStatus={defaultStatus}
      />

      <TaskDetailModal
        taskId={detailTaskId}
        isOpen={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onStatusChange={handleStatusChangeFromModal}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setIsFormOpen(true);
        }}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}
