import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { api } from '../api/client.js';

const isImageFile = (filename) => {
  const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'];
  const extension = filename.split('.').pop().toLowerCase();
  return imageExtensions.includes(extension);
};

export default function ActivitySubmissionsPage() {
  const { classId, activityId } = useParams();
  const qc = useQueryClient();

  const me = useQuery({ queryKey: ['me'], queryFn: api.me });

  const activities = useQuery({
    queryKey: ['activities', classId],
    queryFn: () => api.listActivities(classId),
    enabled: !!classId
  });

  const activity = useMemo(
    () => (activities.data?.activities ?? []).find((a) => a.id === activityId) ?? null,
    [activities.data, activityId]
  );

  const submissions = useQuery({
    queryKey: ['submissions', activityId],
    queryFn: () => api.listSubmissions(activityId),
    enabled: !!activityId && me.data?.user?.role === 'teacher'
  });

  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');

  async function onSaveGrade(submissionId, score, feedback) {
    setError('');
    setSavingId(submissionId);
    try {
      await api.gradeSubmission(submissionId, { score, feedback });
      await qc.invalidateQueries({ queryKey: ['submissions', activityId] });
    } catch (err) {
      setError(String(err?.message ?? 'REQUEST_FAILED'));
    } finally {
      setSavingId('');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto p-4">
          <Link to={`/classes/${classId}`} className="text-sm font-medium text-slate-700 hover:text-slate-900">
            Back
          </Link>
          <div className="mt-2 text-2xl font-semibold">Submissions</div>
          <div className="text-sm text-slate-600">{activity?.title ?? 'Activity'}</div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        {me.data?.user?.role !== 'teacher' && (
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <div className="font-semibold">Teachers only</div>
            <div className="text-sm text-slate-600 mt-1">You don’t have permission to view submissions.</div>
          </div>
        )}

        {me.data?.user?.role === 'teacher' && (
          <>
            {submissions.isLoading && <div className="text-sm">Loading submissions...</div>}
            {submissions.isError && (
              <div className="text-sm text-red-600">{String(submissions.error?.message ?? 'Error')}</div>
            )}
            {error && <div className="mt-2 text-sm text-red-600">{error}</div>}

            <div className="mt-4 grid grid-cols-1 gap-3">
              {(submissions.data?.submissions ?? []).map((s) => (
                <SubmissionCard
                  key={s.id}
                  submission={s}
                  maxPoints={activity?.maxPoints ?? 10}
                  isSaving={savingId === s.id}
                  onSave={onSaveGrade}
                />
              ))}

              {!submissions.isLoading && (submissions.data?.submissions ?? []).length === 0 && (
                <div className="rounded-xl bg-white border border-slate-200 p-4 text-sm text-slate-600">
                  No submissions yet.
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function SubmissionCard({ submission, maxPoints, isSaving, onSave }) {
  const [score, setScore] = useState(submission.grade?.score ?? 0);
  const [feedback, setFeedback] = useState(submission.grade?.feedback ?? '');

  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-semibold">{submission.student?.name ?? submission.studentId}</div>
          <div className="text-xs text-slate-500">Submitted: {submission.submittedAt ?? '-'}</div>
        </div>
        <div className="text-xs text-slate-500">Status: {submission.status}</div>
      </div>

      <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
        <div className="text-xs font-medium text-slate-600">Response</div>
        <div className="text-sm text-slate-800 whitespace-pre-wrap mt-1">{submission.bodyText || '(empty)'}</div>
      </div>

      <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
        <div className="text-xs font-medium text-slate-600">Attachments</div>
        <div className="mt-2">
          {(() => {
            const attachments = submission.attachments ?? [];
            const imageAttachments = attachments.filter(a => isImageFile(a.originalName));
            const otherAttachments = attachments.filter(a => !isImageFile(a.originalName));
            
            return (
              <>
                {imageAttachments.length > 0 && (
                  <div className="mb-3">
                    <div className="text-xs font-medium text-slate-600 mb-2">
                      Images ({imageAttachments.length})
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {imageAttachments.map((a) => (
                        <div key={a.id} className="border border-slate-200 rounded-lg p-2">
                          <img
                            src={api.attachmentDownloadUrl(submission.id, a.id)}
                            alt={a.originalName}
                            className="w-full h-32 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => window.open(api.attachmentDownloadUrl(submission.id, a.id), '_blank')}
                          />
                          <div className="mt-1">
                            <span className="text-xs text-slate-600 truncate block" title={a.originalName}>
                              {a.originalName}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {otherAttachments.length > 0 && (
                  <div className="grid grid-cols-1 gap-1">
                    {otherAttachments.map((a) => (
                      <a
                        key={a.id}
                        className="text-sm text-slate-700 hover:text-slate-900 underline"
                        href={api.attachmentDownloadUrl(submission.id, a.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {a.originalName}
                      </a>
                    ))}
                  </div>
                )}
                
                {attachments.length === 0 && (
                  <div className="text-sm text-slate-600">No attachments.</div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
        <label className="block">
          <div className="text-sm font-medium">Score</div>
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
            type="number"
            min={0}
            max={maxPoints}
            value={score}
            onChange={(e) => setScore(Number(e.target.value))}
          />
          <div className="text-xs text-slate-500 mt-1">Out of {maxPoints}</div>
        </label>

        <label className="block md:col-span-2">
          <div className="text-sm font-medium">Feedback</div>
          <textarea
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 min-h-20"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </label>

        <div className="md:col-span-3 flex justify-end">
          <button
            className="rounded-lg bg-slate-900 text-white px-4 py-2 font-medium hover:bg-slate-800 disabled:opacity-50"
            onClick={() => onSave(submission.id, score, feedback)}
            disabled={isSaving}
            type="button"
          >
            {isSaving ? 'Saving...' : 'Save grade'}
          </button>
        </div>
      </div>
    </div>
  );
}
