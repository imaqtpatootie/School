import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useState, useRef } from 'react';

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
  const [attachments, setAttachments] = useState([]);
  const fileInputRef = useRef(null);
  
  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const isImageFile = (filename) => {
    const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'];
    const extension = filename.split('.').pop().toLowerCase();
    return imageExtensions.includes(extension);
  };

  async function onCreateActivity(e) {
    e.preventDefault();
    setCreateError('');
    setIsCreating(true);
    try {
      // First create the activity
      const activity = await api.createActivity(classId, {
        title,
        description,
        maxPoints,
        dueAt: null,
        published: true
      });
      
      // If there are attachments, upload them
      if (attachments.length > 0) {
        for (const file of attachments) {
          await api.uploadActivityAttachment(activity.activity.id, file);
        }
      }
      
      // Reset form
      setTitle('');
      setDescription('');
      setMaxPoints(10);
      setAttachments([]);
      // Clear file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      
      // Refresh activities list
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
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Attachments (optional)
                </label>
                <input
                  type="file"
                  multiple
                  ref={fileInputRef}
                  className="rounded-lg border border-slate-300 bg-white p-2 w-full"
                  onChange={(e) => {
                    const files = Array.from(e.target.files);
                    setAttachments(files);
                  }}
                />
                {attachments.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {attachments.map((file, index) => (
                      <div key={index} className="flex items-center justify-between text-sm text-slate-600 bg-slate-50 p-2 rounded">
                        <span>{file.name}</span>
                        <button
                          type="button"
                          onClick={() => removeAttachment(index)}
                          className="text-red-600 hover:text-red-800"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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
              
              {a.attachments && a.attachments.length > 0 && (
                <div className="mt-2">
                  <div className="text-xs font-medium text-slate-700 mb-1">Attachments:</div>
                  {(() => {
                    const attachments = a.attachments;
                    const imageAttachments = attachments.filter(attachment => isImageFile(attachment.originalName));
                    const otherAttachments = attachments.filter(attachment => !isImageFile(attachment.originalName));
                    
                    return (
                      <>
                        {imageAttachments.length > 0 && (
                          <div className="mb-3">
                            <div className="text-xs font-medium text-slate-600 mb-2">
                              Images ({imageAttachments.length})
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                              {imageAttachments.map((attachment) => (
                                <div key={attachment.id} className="border border-slate-200 rounded-lg p-2">
                                  <img
                                    src={api.activityAttachmentDownloadUrl(a.id, attachment.id)}
                                    alt={attachment.originalName}
                                    className="w-full h-32 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity"
                                    onClick={() => window.open(api.activityAttachmentDownloadUrl(a.id, attachment.id), '_blank')}
                                  />
                                  <div className="mt-1">
                                    <span className="text-xs text-slate-600 truncate block" title={attachment.originalName}>
                                      {attachment.originalName}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {otherAttachments.length > 0 && (
                          <div className="space-y-1">
                            {otherAttachments.map((attachment) => (
                              <a
                                key={attachment.id}
                                href={api.activityAttachmentDownloadUrl(a.id, attachment.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 text-xs text-blue-600 hover:text-blue-800"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                                </svg>
                                {attachment.originalName}
                              </a>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
              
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
