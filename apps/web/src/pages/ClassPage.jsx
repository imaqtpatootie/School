import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useState } from 'react';

import { api } from '../api/client.js';

export default function ClassPage() {
  const { classId } = useParams();
  const qc = useQueryClient();

  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  const classes = useQuery({ queryKey: ['classes'], queryFn: api.listClasses });
  const klass = (classes.data?.classes ?? []).find((c) => c.id === classId);

  const activities = useQuery({
    queryKey: ['activities', classId],
    queryFn: () => api.listActivities(classId),
    enabled: !!classId
  });

  const mySubs = useQuery({
    queryKey: ['mySubmissions', classId],
    queryFn: () => api.mySubmissionsForClass(classId),
    enabled: !!classId && me.data?.user?.role === 'student'
  });

  const mySubsByActivityId = new Map(
    (mySubs.data?.submissions ?? []).map((s) => [s.activityId, s])
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [maxPoints, setMaxPoints] = useState(10);
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  async function onCreateActivity(e) {
    e.preventDefault();
    setCreateError('');
    setIsCreating(true);
    try {
      await api.createActivity(classId, {
        title,
        description,
        maxPoints,
        dueAt: null,
        published: true
      });
      setTitle('');
      setDescription('');
      setMaxPoints(10);
      await qc.invalidateQueries({ queryKey: ['activities', classId] });
    } catch (err) {
      setCreateError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4">
          <Link to="/" className="text-sm font-medium text-slate-700 hover:text-slate-900">
            Back
          </Link>
          <div className="mt-2 text-2xl font-semibold">{klass?.name ?? 'Class'}</div>
          <div className="text-sm text-slate-600">Class ID: {classId}</div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        <h2 className="text-xl font-semibold">Activities</h2>

        {me.data?.user?.role === 'teacher' && (
          <div className="mt-4 rounded-xl bg-white border border-slate-200 p-4">
            <div className="font-semibold">New activity</div>
            <form className="mt-3 grid grid-cols-1 gap-3" onSubmit={onCreateActivity}>
              <input
                className="rounded-lg border border-slate-300 bg-white p-2"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                className="rounded-lg border border-slate-300 bg-white p-2 min-h-24"
                placeholder="Description (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="flex flex-col md:flex-row gap-3">
                <input
                  className="rounded-lg border border-slate-300 bg-white p-2 md:w-48"
                  type="number"
                  min={1}
                  max={1000}
                  value={maxPoints}
                  onChange={(e) => setMaxPoints(Number(e.target.value))}
                />
                <button
                  className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium hover:bg-slate-800 disabled:opacity-50"
                  type="submit"
                  disabled={!title.trim() || isCreating}
                >
                  {isCreating ? 'Creating...' : 'Create activity'}
                </button>
              </div>
            </form>
            {createError && <div className="mt-2 text-sm text-red-600">{createError}</div>}
          </div>
        )}

        {activities.isLoading && <div className="mt-3 text-sm">Loading...</div>}
        {activities.isError && <div className="mt-3 text-sm text-red-600">{String(activities.error?.message)}</div>}

        <div className="mt-4 grid grid-cols-1 gap-3">
          {(activities.data?.activities ?? []).map((a) => (
            <div key={a.id} className="rounded-xl bg-white border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="font-semibold">{a.title}</div>
                <div className="flex items-center gap-3">
                  {me.data?.user?.role === 'teacher' && (
                    <Link
                      to={`/classes/${classId}/activities/${a.id}/submissions`}
                      className="text-sm font-medium text-slate-700 hover:text-slate-900"
                    >
                      Submissions
                    </Link>
                  )}
                  {me.data?.user?.role === 'student' && (
                    <Link
                      to={`/classes/${classId}/activities/${a.id}/submit`}
                      className="text-sm font-medium text-slate-700 hover:text-slate-900"
                    >
                      Submit
                    </Link>
                  )}
                </div>
              </div>
              <div className="text-sm text-slate-600 mt-1">{a.description}</div>
              <div className="text-xs text-slate-500 mt-2">Max points: {a.maxPoints}</div>

              {me.data?.user?.role === 'student' && (
                <div className="mt-2 text-xs text-slate-600">
                  {(() => {
                    const s = mySubsByActivityId.get(a.id);
                    if (!s) return 'Status: Not submitted';
                    if (s.grade) return `Status: Graded (${s.grade.score}/${a.maxPoints})`; 
                    return 'Status: Submitted';
                  })()}
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
