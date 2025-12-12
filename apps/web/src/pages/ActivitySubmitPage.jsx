import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { api } from '../api/client.js';

export default function ActivitySubmitPage() {
  const { classId, activityId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const me = useQuery({ queryKey: ['me'], queryFn: api.me });

  const activities = useQuery({
    queryKey: ['activities', classId],
    queryFn: () => api.listActivities(classId),
    enabled: !!classId
  });

  const activity = (activities.data?.activities ?? []).find((a) => a.id === activityId);

  const mySubs = useQuery({
    queryKey: ['mySubmissions', classId],
    queryFn: () => api.mySubmissionsForClass(classId),
    enabled: !!classId && me.data?.user?.role === 'student'
  });

  const mySubmission = useMemo(() => {
    return (mySubs.data?.submissions ?? []).find((s) => s.activityId === activityId) ?? null;
  }, [mySubs.data, activityId]);

  const [bodyText, setBodyText] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (mySubmission && typeof mySubmission.bodyText === 'string') {
      setBodyText(mySubmission.bodyText);
    }
  }, [mySubmission]);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');

    if (me.data?.user?.role !== 'student') {
      setError('Only students can submit.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.submitActivity(activityId, { bodyText });
      await qc.invalidateQueries({ queryKey: ['mySubmissions', classId] });
      await qc.invalidateQueries({ queryKey: ['activities', classId] });
      navigate(`/classes/${classId}`);
    } catch (err) {
      setError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    if (me.data?.user?.role !== 'student') {
      setError('Only students can upload.');
      return;
    }

    setIsUploading(true);
    try {
      await api.uploadSubmissionAttachment(activityId, file);
      await qc.invalidateQueries({ queryKey: ['mySubmissions', classId] });
    } catch (err) {
      setError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4">
          <Link to={`/classes/${classId}`} className="text-sm font-medium text-slate-700 hover:text-slate-900">
            Back
          </Link>
          <div className="mt-2 text-2xl font-semibold">Submit</div>
          <div className="text-sm text-slate-600">{activity?.title ?? 'Activity'}</div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        {activities.isLoading && <div className="text-sm">Loading...</div>}
        {activities.isError && <div className="text-sm text-red-600">{String(activities.error?.message)}</div>}

        {!activities.isLoading && !activities.isError && !activity && (
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="font-semibold">Activity not found</div>
            <div className="text-sm text-slate-600 mt-1">It may have been removed or you may not have access.</div>
          </div>
        )}

        {activity && (
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            {me.data?.user?.role === 'student' && mySubmission?.grade && (
              <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-sm font-semibold">Grade</div>
                <div className="text-sm text-slate-700 mt-1">
                  Score: {mySubmission.grade.score}/{activity.maxPoints}
                </div>
                <div className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">
                  Feedback: {mySubmission.grade.feedback || '(none)'}
                </div>
              </div>
            )}
            <div className="font-semibold">Your response</div>
            <form className="mt-3 grid grid-cols-1 gap-3" onSubmit={onSubmit}>
              <textarea
                className="rounded-lg border border-slate-300 bg-white p-2 min-h-40"
                placeholder="Type your answer here..."
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
              />
              <button
                className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium hover:bg-slate-800 disabled:opacity-50"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Submitting...' : 'Submit'}
              </button>
            </form>

            <div className="mt-6">
              <div className="font-semibold">Attachments</div>
              <div className="mt-2 flex items-center gap-3">
                <input type="file" onChange={onUpload} disabled={isUploading} />
                <div className="text-xs text-slate-500">Max 10MB</div>
              </div>
              {isUploading && <div className="mt-2 text-sm">Uploading...</div>}

              <div className="mt-3 grid grid-cols-1 gap-2">
                {(mySubmission?.attachments ?? []).map((a) => (
                  <a
                    key={a.id}
                    className="text-sm text-slate-700 hover:text-slate-900 underline"
                    href={api.attachmentDownloadUrl(mySubmission.id, a.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {a.originalName}
                  </a>
                ))}
                {(mySubmission?.attachments ?? []).length === 0 && (
                  <div className="text-sm text-slate-600">No attachments yet.</div>
                )}
              </div>
            </div>

            {error && <div className="mt-2 text-sm text-red-600">{error}</div>}
            <div className="mt-2 text-xs text-slate-500">Text-only submissions for MVP.</div>
          </div>
        )}
      </main>
    </div>
  );
}
