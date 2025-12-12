import crypto from 'node:crypto';

const sessions = new Map();

export function createSession(userId) {
  const id = crypto.randomUUID();
  sessions.set(id, { userId, createdAt: Date.now() });
  return id;
}

export function getSession(sessionId) {
  if (!sessionId) return null;
  return sessions.get(sessionId) ?? null;
}

export function deleteSession(sessionId) {
  sessions.delete(sessionId);
}
