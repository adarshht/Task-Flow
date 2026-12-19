import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  Folder,
  History,
  MessageSquare,
  Send,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { Avatar, Badge, Button, Modal, PageLoader, Select, Textarea } from '../ui';
import { commentService } from '../../services/commentService';
import { taskService } from '../../services/taskService';
import { useToast } from '../../context/ToastContext';
import { formatDate, PRIORITY_BADGE_MAP, STATUS_BADGE_MAP } from '../../utils/formatters';

export function TaskDetailModal({
  taskId,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const { toast } = useToast();
  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !taskId) return;
    let active = true;
    setLoading(true);
    setError('');
    setCommentText('');

    Promise.all([taskService.getById(taskId), commentService.list(taskId)])
      .then(([taskData, commentList]) => {
        if (active) {
          setTask(taskData);
          setComments(commentList);
        }
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Failed to load task details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, taskId]);

  const handleStatusSelect = async (e) => {
    const newStatus = e.target.value;
    if (!task) return;
    await onStatusChange(task.id, newStatus);
    const refreshed = await taskService.getById(task.id);
    setTask(refreshed);
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !task) return;
    setPostingComment(true);
    try {
      const created = await commentService.create(task.id, commentText.trim());
      setComments((prev) => [...prev, created]);
      setCommentText('');
      const refreshedTask = await taskService.getById(task.id);
      setTask(refreshedTask);
      toast.success('Comment added', 'Your comment has been posted.');
    } catch (err) {
      toast.error('Comment failed', err.response?.data?.detail || 'Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={task ? task.title : 'Task Details'}
      description={task?.project?.name ? `Project: ${task.project.name}` : undefined}
      maxWidth="max-w-2xl"
    >
      {loading && <PageLoader label="Loading task details..." />}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {!loading && !error && task && (
        <div className="max-h-[75vh] space-y-6 overflow-y-auto pr-1">
          {/* Status & Priority Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATUS_BADGE_MAP[task.status] || 'neutral'}>{task.status}</Badge>
              <Badge variant={PRIORITY_BADGE_MAP[task.priority] || 'neutral'}>
                {task.priority} Priority
              </Badge>
              {task.category && <Badge variant="brand">{task.category.name}</Badge>}
            </div>

            <div className="flex items-center gap-2">
              <Select
                value={task.status}
                onChange={handleStatusSelect}
                className="py-1.5 text-xs"
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
              </Select>
              {onEdit && (
                <Button variant="outline" size="sm" onClick={() => onEdit(task)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
              {onDelete && (
                <Button variant="danger" size="sm" onClick={() => onDelete(task)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Description
            </h4>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {task.description || 'No description provided.'}
            </p>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-2.5 text-sm">
              <User className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">Assignee:</span>
              {task.assignee ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <Avatar name={task.assignee.full_name} size="xs" />
                  {task.assignee.full_name}
                </span>
              ) : (
                <span className="text-slate-400">Unassigned</span>
              )}
            </div>

            <div className="flex items-center gap-2.5 text-sm">
              <Folder className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">Project:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {task.project?.name || '—'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-sm">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">Start:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {formatDate(task.start_date)}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-sm">
              <Clock className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">Due:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {formatDate(task.due_date)}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-sm sm:col-span-2">
              <Tag className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">Labels:</span>
              <div className="flex flex-wrap gap-1.5">
                {task.labels ? (
                  task.labels.split(',').map((lbl) => (
                    <Badge key={lbl.trim()} variant="neutral">
                      {lbl.trim()}
                    </Badge>
                  ))
                ) : (
                  <span className="text-slate-400">None</span>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-500 sm:col-span-2 dark:text-slate-400">
              Created by <span className="font-medium">{task.creator?.full_name || 'Unknown'}</span>{' '}
              on {formatDate(task.created_at)}
              {task.updater && (
                <>
                  {' '}
                  • Last updated by <span className="font-medium">{task.updater.full_name}</span>
                </>
              )}
            </div>
          </div>

          {/* Comments Discussion */}
          <div>
            <div className="mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-400" />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Discussion ({comments.length})
              </h4>
            </div>

            <div className="mb-3 max-h-48 space-y-2.5 overflow-y-auto pr-1">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No comments yet. Start the discussion below.
                </p>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={comment.author?.full_name} size="xs" />
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {comment.author?.full_name}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDate(comment.created_at)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {comment.content}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="space-y-2">
              <Textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or update for your team..."
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={postingComment}
                  disabled={!commentText.trim()}
                >
                  <Send className="h-3.5 w-3.5" />
                  Post Comment
                </Button>
              </div>
            </form>
          </div>

          {/* Activity History */}
          <div>
            <div className="mb-2.5 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Activity History
              </h4>
            </div>
            {task.activity_logs && task.activity_logs.length > 0 ? (
              <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                {task.activity_logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {log.user?.full_name || 'System'}
                      </span>{' '}
                      <span className="text-slate-600 dark:text-slate-400">{log.details}</span>
                    </div>
                    <span className="shrink-0 text-slate-400">{formatDate(log.created_at)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No activity recorded yet.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
