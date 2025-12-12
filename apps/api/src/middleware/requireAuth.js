import { getSession } from '../auth/sessions.js';

export function requireAuth(req, res, next) {
  const sid = req.cookies?.sid;
  const session = getSession(sid);

  if (!session) {
    return res.status(401).json({ error: 'UNAUTHENTICATED' });
  }

  req.userId = session.userId;
  next();
}
