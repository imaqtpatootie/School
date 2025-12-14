async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(options.headers ?? {})
    },
    ...options
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error ?? 'REQUEST_FAILED';
    throw new Error(msg);
  }

  return data;
}

async function uploadFile(path, file) {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    body: form
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error ?? 'REQUEST_FAILED';
    throw new Error(msg);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  listUsers: () => request('/api/users'),
  login: (email) => request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/me'),
  listNotifications: () => request('/api/notifications'),
  markNotificationRead: (notificationId) =>
    request(`/api/notifications/${notificationId}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'POST' }),
  listClasses: () => request('/api/classes'),
  createClass: ({ name, section }) =>
    request('/api/classes', {
      method: 'POST',
      body: JSON.stringify({ name, section })
    }),
  joinClass: (joinCode) =>
    request('/api/classes/join', {
      method: 'POST',
      body: JSON.stringify({ joinCode })
    }),
  createActivity: (classId, { title, description, maxPoints, dueAt, published }) =>
    request(`/api/classes/${classId}/activities`, {
      method: 'POST',
      body: JSON.stringify({ title, description, maxPoints, dueAt, published })
    }),
  submitActivity: (activityId, { bodyText }) =>
    request(`/api/activities/${activityId}/submissions`, {
      method: 'POST',
      body: JSON.stringify({ bodyText })
    }),
  uploadSubmissionAttachment: (activityId, file) =>
    uploadFile(`/api/activities/${activityId}/submissions/attachment`, file),
  uploadActivityAttachment: (activityId, file) =>
    uploadFile(`/api/activities/${activityId}/attachments`, file),
  activityAttachmentDownloadUrl: (activityId, attachmentId) =>
    `/api/activities/${activityId}/attachments/${attachmentId}`,
  attachmentDownloadUrl: (submissionId, attachmentId) =>
    `/api/submissions/${submissionId}/attachments/${attachmentId}`,
  mySubmissionsForClass: (classId) => request(`/api/classes/${classId}/my-submissions`),
  listSubmissions: (activityId) => request(`/api/activities/${activityId}/submissions`),
  gradeSubmission: (submissionId, { score, feedback }) =>
    request(`/api/submissions/${submissionId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ score, feedback })
    }),
  listActivities: (classId) => request(`/api/classes/${classId}/activities`)
};
