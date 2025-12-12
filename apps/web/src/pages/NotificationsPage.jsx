import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';

import { api } from '../api/client.js';

function formatRelativeTime(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return String(iso ?? '');

  const diffMs = Date.now() - t;
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;

  return new Date(t).toLocaleString();
}

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: api.listNotifications });

  async function markRead(id) {
    await api.markNotificationRead(id);
    await qc.invalidateQueries({ queryKey: ['notifications'] });
  }

  async function markAllRead() {
    await api.markAllNotificationsRead();
    await qc.invalidateQueries({ queryKey: ['notifications'] });
  }

  function getHref(n) {
    const classId = n?.payload?.classId;
    const activityId = n?.payload?.activityId;

    if (n?.type === 'activity_published' && classId) return `/classes/${classId}`;
    if (n?.type === 'submission_received' && classId && activityId)
      return `/classes/${classId}/activities/${activityId}/submissions`;
    if (n?.type === 'grade_returned' && classId && activityId)
      return `/classes/${classId}/activities/${activityId}/submit`;

    return null;
  }

  async function openNotification(n) {
    const href = getHref(n);
    if (!href) return;
    if (!n.readAt) {
      await api.markNotificationRead(n.id);
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    }
    navigate(href);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4">
          <Link to="/" className="text-sm font-medium text-slate-700 hover:text-slate-900">
            Back
          </Link>
          <div className="mt-2 text-2xl font-semibold">Notifications</div>
          <div className="text-sm text-slate-600">Signed in as {me.data?.user?.name}</div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        <div className="flex items-center justify-end">
          <button
            className="text-sm font-medium text-slate-700 hover:text-slate-900 disabled:opacity-50"
            type="button"
            onClick={markAllRead}
            disabled={notifications.isLoading || (notifications.data?.unreadCount ?? 0) === 0}
          >
            Mark all read
          </button>
        </div>

        {notifications.isLoading && <div className="text-sm">Loading...</div>}
        {notifications.isError && (
          <div className="text-sm text-red-600">{String(notifications.error?.message ?? 'Error')}</div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3">
          {(notifications.data?.notifications ?? []).map((n) => (
            <div key={n.id} className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    {n.title}
                    {!n.readAt && <span className="ml-2 text-xs text-slate-500">(unread)</span>}
                  </div>
                  <div className="text-sm text-slate-700 mt-1">{n.body}</div>
                  <div className="text-xs text-slate-500 mt-2">{formatRelativeTime(n.createdAt)}</div>
                </div>
                <div className="flex items-center gap-3">
                  {getHref(n) && (
                    <button
                      className="text-sm font-medium text-slate-700 hover:text-slate-900"
                      type="button"
                      onClick={() => openNotification(n)}
                    >
                      Open
                    </button>
                  )}
                  {!n.readAt ? (
                    <button
                      className="text-sm font-medium text-slate-700 hover:text-slate-900"
                      type="button"
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </button>
                  ) : (
                    <div className="text-xs text-slate-500">Read</div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {!notifications.isLoading && (notifications.data?.notifications ?? []).length === 0 && (
            <div className="rounded-xl bg-white border border-slate-200 p-4 text-sm text-slate-600">No notifications.</div>
          )}
        </div>
      </main>
    </div>
  );
}
