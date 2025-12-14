import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';

import { api } from '../api/client.js';

// Utility function to format relative time
function formatRelativeTime(timestamp) {
  const now = new Date();
  const date = new Date(timestamp);
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  
  return date.toLocaleDateString();
}

// Copy to clipboard utility
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    // Fallback for older browsers
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    } catch (fallbackErr) {
      document.body.removeChild(textArea);
      return false;
    }
  }
}

export default function DashboardPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  const classes = useQuery({ queryKey: ['classes'], queryFn: api.listClasses });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: api.listNotifications });

  const [newClassName, setNewClassName] = useState('');
  const [newClassSection, setNewClassSection] = useState('');
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  const handleCopyJoinCode = async (joinCode) => {
    const success = await copyToClipboard(joinCode);
    if (success) {
      setCopiedCode(joinCode);
      setTimeout(() => setCopiedCode(''), 2000); // Clear after 2 seconds
    }
  };

  async function onLogout() {
    try {
      await api.logout();
    } finally {
      qc.setQueryData(['me'], null);
      qc.removeQueries({ queryKey: ['me'] });
      navigate('/login', { replace: true });
    }
  }

  async function onCreateClass(e) {
    e.preventDefault();
    setCreateError('');
    setIsCreating(true);
    try {
      await api.createClass({ name: newClassName, section: newClassSection });
      setNewClassName('');
      setNewClassSection('');
      await qc.invalidateQueries({ queryKey: ['classes'] });
    } catch (err) {
      setCreateError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setIsCreating(false);
    }
  }

  async function onJoinClass(e) {
    e.preventDefault();
    setJoinError('');
    setIsJoining(true);
    try {
      await api.joinClass(joinCode);
      setJoinCode('');
      await qc.invalidateQueries({ queryKey: ['classes'] });
    } catch (err) {
      setJoinError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setIsJoining(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4 flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">School Activity System</div>
            <div className="text-sm text-slate-600">Signed in as {me.data?.user?.name}</div>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/notifications" className="text-sm font-medium text-slate-700 hover:text-slate-900">
              Notifications
              {(notifications.data?.unreadCount ?? 0) > 0 && (
                <span className="ml-2 inline-flex items-center rounded-full bg-slate-900 text-white text-xs px-2 py-0.5">
                  {notifications.data.unreadCount}
                </span>
              )}
            </Link>
            <button className="text-sm font-medium text-slate-700 hover:text-slate-900" onClick={onLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        <h2 className="text-xl font-semibold">Classes</h2>
        {me.data?.user?.role === 'teacher' && (
          <div className="mt-4 rounded-xl bg-white border border-slate-200 p-4">
            <div className="font-semibold">Create class</div>
            <form className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3" onSubmit={onCreateClass}>
              <input
                className="rounded-lg border border-slate-300 bg-white p-2"
                placeholder="Class name"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
              />
              <input
                className="rounded-lg border border-slate-300 bg-white p-2"
                placeholder="Section (optional)"
                value={newClassSection}
                onChange={(e) => setNewClassSection(e.target.value)}
              />
              <button
                className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium hover:bg-slate-800 disabled:opacity-50"
                type="submit"
                disabled={!newClassName.trim() || isCreating}
              >
                {isCreating ? 'Creating...' : 'Create'}
              </button>
            </form>
            {createError && <div className="mt-2 text-sm text-red-600">{createError}</div>}
            <div className="mt-2 text-xs text-slate-500">Join code is auto-generated.</div>
          </div>
        )}

        {me.data?.user?.role === 'student' && (
          <div className="mt-4 rounded-xl bg-white border border-slate-200 p-4">
            <div className="font-semibold">Join class</div>
            <form className="mt-3 flex flex-col md:flex-row gap-3" onSubmit={onJoinClass}>
              <input
                className="flex-1 rounded-lg border border-slate-300 bg-white p-2"
                placeholder="Enter join code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
              />
              <button
                className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium hover:bg-slate-800 disabled:opacity-50"
                type="submit"
                disabled={!joinCode.trim() || isJoining}
              >
                {isJoining ? 'Joining...' : 'Join'}
              </button>
            </form>
            {joinError && <div className="mt-2 text-sm text-red-600">{joinError}</div>}
            <div className="mt-2 text-xs text-slate-500">Ask your teacher for the join code.</div>
          </div>
        )}
        {classes.isLoading && <div className="mt-3 text-sm">Loading...</div>}
        {classes.isError && <div className="mt-3 text-sm text-red-600">{String(classes.error?.message)}</div>}

        <div className="mt-4 grid grid-cols-1 gap-3">
          {(classes.data?.classes ?? []).map((c) => (
            <Link
              key={c.id}
              to={`/classes/${c.id}`}
              className="rounded-xl bg-white border border-slate-200 p-4 hover:border-slate-300"
            >
              <div className="font-semibold">{c.name}</div>
              <div className="text-sm text-slate-600">Section: {c.section}</div>
              {me.data?.user?.role === 'teacher' && (
                <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                  <span>Join code: {c.joinCode}</span>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCopyJoinCode(c.joinCode);
                    }}
                    className="text-slate-400 hover:text-slate-600 transition-colors"
                    title="Copy join code"
                  >
                    {copiedCode === c.joinCode ? (
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    )}
                  </button>
                </div>
              )}
              {c.lastActivity && (
                <div className="text-xs text-slate-500 mt-1">
                  Last activity: {formatRelativeTime(c.lastActivity)}
                </div>
              )}
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
