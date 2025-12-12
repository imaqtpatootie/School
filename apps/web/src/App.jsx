import { Navigate, Route, Routes } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api } from './api/client.js';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ClassPage from './pages/ClassPage.jsx';
import ActivitySubmitPage from './pages/ActivitySubmitPage.jsx';
import ActivitySubmissionsPage from './pages/ActivitySubmissionsPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

function Protected({ children }) {
  const qc = useQueryClient();
  const { isLoading, isError, data } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    retry: false
  });

  useEffect(() => {
    if (isError || !data?.user) return;

    const es = new EventSource('/api/notifications/stream');
    const onUpdate = () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
    };

    es.addEventListener('notifications_updated', onUpdate);

    return () => {
      es.removeEventListener('notifications_updated', onUpdate);
      es.close();
    };
  }, [qc, isError, data?.user?.id]);

  if (isLoading) return <div className="p-6">Loading...</div>;
  if (isError || !data?.user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <Protected>
            <DashboardPage />
          </Protected>
        }
      />
      <Route
        path="/classes/:classId"
        element={
          <Protected>
            <ClassPage />
          </Protected>
        }
      />
      <Route
        path="/classes/:classId/activities/:activityId/submit"
        element={
          <Protected>
            <ActivitySubmitPage />
          </Protected>
        }
      />
      <Route
        path="/classes/:classId/activities/:activityId/submissions"
        element={
          <Protected>
            <ActivitySubmissionsPage />
          </Protected>
        }
      />
      <Route
        path="/notifications"
        element={
          <Protected>
            <NotificationsPage />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
