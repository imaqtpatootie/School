import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';

import { api } from '../api/client.js';
import { DashboardSkeleton } from '../components/Skeleton';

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

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [isJoining, setIsJoining] = useState(false);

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

  // Show skeleton loader while loading
  if (me.isLoading || classes.isLoading || notifications.isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 p-4">
        <DashboardSkeleton />
      </div>
    );
  }

  // Handle errors
  if (me.isError) {
    return (
      <div className="min-h-screen bg-slate-50 p-4">
        <div className="max-w-4xl mx-auto">
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg">
            <h3 className="font-medium">Error loading dashboard</h3>
            <p className="text-sm mt-1">{me.error?.message || 'Failed to load user data'}</p>
            <button 
              onClick={() => me.refetch()}
              className="mt-2 px-3 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded text-sm"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4 flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">School Activity System</div>
            <div className="text-sm text-slate-600">
              {me.isLoading ? (
                <div className="h-4 w-48 bg-slate-200 rounded animate-pulse"></div>
              ) : (
                `Signed in as ${me.data?.user?.name || 'User'}`
              )}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/notifications" className="text-sm font-medium text-slate-700 hover:text-slate-900 flex items-center">
              Notifications
              {notifications.isLoading ? (
                <span className="ml-2 h-5 w-5 bg-slate-200 rounded-full animate-pulse"></span>
              ) : (notifications.data?.unreadCount ?? 0) > 0 ? (
                <span className="ml-2 inline-flex items-center rounded-full bg-slate-900 text-white text-xs px-2 py-0.5">
                  {notifications.data.unreadCount}
                </span>
              ) : null}
            </Link>
            <button 
              className="text-sm font-medium text-slate-700 hover:text-slate-900" 
              onClick={onLogout}
              disabled={me.isLoading}
            >
              {me.isLoading ? 'Loading...' : 'Logout'}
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
        {classes.isError ? (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <h3 className="font-medium text-red-800">Error loading classes</h3>
            <p className="text-sm text-red-700 mt-1">{classes.error?.message || 'Failed to load classes'}</p>
            <button 
              onClick={() => classes.refetch()}
              className="mt-2 px-3 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded text-sm"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3">
            {classes.data?.classes?.length > 0 ? (
              classes.data.classes.map((c) => (
                <Link
                  key={c.id}
                  to={`/classes/${c.id}`}
                  className="block rounded-xl bg-white border border-slate-200 p-4 hover:border-slate-300 transition-colors duration-200"
                >
                  <div className="font-semibold text-slate-900">{c.name}</div>
                  <div className="text-sm text-slate-600 mt-1">Section: {c.section}</div>
                  {me.data?.user?.role === 'teacher' && (
                    <div className="mt-2">
                      <span className="inline-block bg-slate-100 text-slate-700 text-xs px-2 py-1 rounded">
                        Join code: {c.joinCode}
                      </span>
                    </div>
                  )}
                </Link>
              ))
            ) : (
              <div className="text-center py-8 bg-white rounded-xl border border-slate-200">
                <p className="text-slate-500">No classes found</p>
                {me.data?.user?.role === 'teacher' && (
                  <p className="text-sm text-slate-400 mt-1">Create your first class to get started</p>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
