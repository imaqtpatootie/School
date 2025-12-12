import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { api } from '../api/client.js';

export default function LoginPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['users'],
    queryFn: api.listUsers
  });

  const users = data?.users ?? [];
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (!email && users.length > 0) {
      setEmail(users[0].email);
    }
  }, [email, users]);

  async function onLogin(e) {
    e.preventDefault();
    await api.login(email);
    await qc.invalidateQueries({ queryKey: ['me'] });
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl bg-white shadow p-6">
        <h1 className="text-2xl font-semibold">Login (Prototype)</h1>
        <p className="text-sm text-slate-600 mt-1">Select a demo user stored in JSON.</p>

        {isLoading && <div className="mt-4 text-sm">Loading users...</div>}
        {isError && <div className="mt-4 text-sm text-red-600">{String(error?.message ?? 'Error')}</div>}

        {!isLoading && !isError && (
          <form className="mt-6 space-y-4" onSubmit={onLogin}>
            <label className="block">
              <div className="text-sm font-medium">User</div>
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              >
                {users.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </label>

            <button
              className="w-full rounded-lg bg-slate-900 text-white py-2 font-medium hover:bg-slate-800"
              type="submit"
              disabled={!email}
            >
              Continue
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
