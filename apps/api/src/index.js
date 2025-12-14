import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import multer from 'multer';
import { fileURLToPath } from 'node:url';

import { JsonStore } from './store/jsonStore.js';
import { createSession, deleteSession } from './auth/sessions.js';
import { requireAuth } from './middleware/requireAuth.js';

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return cb(null, true);
      return cb(new Error('CORS_NOT_ALLOWED'));
    },
    credentials: true
  })
);

const store = new JsonStore({
  filePath: new URL('./data/db.json', import.meta.url)
});

const uploadsDir = new URL('../uploads/', import.meta.url);
await fs.mkdir(uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, fileURLToPath(uploadsDir));
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '');
      cb(null, `${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

function normalizeJoinCodePart(value) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 16);
}

function createJoinCode({ name, section }) {
  const left = normalizeJoinCodePart(name);
  const right = section ? normalizeJoinCodePart(section) : '';
  const base = [left, right].filter(Boolean).join('-');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${base}-${rand}`;
}

function createNotification({ userId, type, title, body, payload }) {
  return {
    id: `n_${crypto.randomUUID()}`,
    userId,
    type,
    title,
    body,
    payload: payload ?? {},
    createdAt: new Date().toISOString(),
    readAt: null
  };
}

const notificationStreams = new Map();

function sendSse(res, { event, data }) {
  if (event) res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data ?? {})}\n\n`);
}

function broadcastNotificationUpdate(userId, reason) {
  const streams = notificationStreams.get(userId);
  if (!streams || streams.size === 0) return;
  for (const res of streams) {
    try {
      sendSse(res, { event: 'notifications_updated', data: { reason, at: Date.now() } });
    } catch {
      // ignore
    }
  }
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/users', async (req, res) => {
  const db = await store.read();
  res.json({ users: db.users.map(({ id, role, name, email }) => ({ id, role, name, email })) });
});

app.get('/api/notifications', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const notifications = (db.notifications ?? [])
    .filter((n) => n.userId === user.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  res.json({ notifications, unreadCount });
});

app.get('/api/notifications/stream', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  const userId = user.id;
  const set = notificationStreams.get(userId) ?? new Set();
  set.add(res);
  notificationStreams.set(userId, set);

  sendSse(res, { event: 'connected', data: { ok: true } });

  const keepAlive = setInterval(() => {
    try {
      sendSse(res, { event: 'ping', data: { at: Date.now() } });
    } catch {
      // ignore
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    const current = notificationStreams.get(userId);
    if (current) {
      current.delete(res);
      if (current.size === 0) notificationStreams.delete(userId);
    }
  });
});

app.post('/api/notifications/:notificationId/read', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const notification = (db.notifications ?? []).find((n) => n.id === req.params.notificationId);
  if (!notification) return res.status(404).json({ error: 'NOTIFICATION_NOT_FOUND' });
  if (notification.userId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });

  const now = new Date().toISOString();
  await store.update((next) => {
    next.notifications ??= [];
    const idx = next.notifications.findIndex((n) => n.id === req.params.notificationId);
    if (idx >= 0) next.notifications[idx] = { ...next.notifications[idx], readAt: now };
    return next;
  });

  res.json({ ok: true });
  broadcastNotificationUpdate(user.id, 'read');
});

app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const now = new Date().toISOString();
  await store.update((next) => {
    next.notifications ??= [];
    next.notifications = next.notifications.map((n) => {
      if (n.userId !== user.id) return n;
      if (n.readAt) return n;
      return { ...n, readAt: now };
    });
    return next;
  });

  res.json({ ok: true });
  broadcastNotificationUpdate(user.id, 'read_all');
});

app.post('/api/auth/login', async (req, res) => {
  const body = z
    .object({
      email: z.string().email()
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.email.toLowerCase() === body.email.toLowerCase());

  if (!user) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
  }

  const sid = createSession(user.id);
  res.cookie('sid', sid, {
    httpOnly: true,
    path: '/',
    sameSite: 'lax'
  });

  res.json({ user: { id: user.id, role: user.role, name: user.name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => {
  const sid = req.cookies?.sid;
  if (sid) deleteSession(sid);
  res.clearCookie('sid', {
    httpOnly: true,
    path: '/',
    sameSite: 'lax'
  });
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  res.json({ user: { id: user.id, role: user.role, name: user.name, email: user.email } });
});

app.get('/api/classes', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  if (user.role === 'teacher') {
    const classes = db.classes.filter((c) => c.teacherId === user.id);
    
    // Add last activity timestamp for each class
    const classesWithActivity = classes.map(c => {
      // Get all activities for this class
      const classActivities = db.activities.filter(a => a.classId === c.id);
      const submissions = db.submissions.filter(s => 
        classActivities.some(a => a.id === s.activityId)
      );
      const grades = db.grades.filter(g => 
        submissions.some(s => s.id === g.submissionId)
      );
      
      // Find the most recent activity timestamp
      const timestamps = [
        ...classActivities.map(a => new Date(a.publishedAt || a.createdAt || '1970-01-01')),
        ...submissions.map(s => new Date(s.submittedAt || s.createdAt || '1970-01-01')),
        ...grades.map(g => new Date(g.returnedAt || g.createdAt || '1970-01-01')),
        new Date(c.createdAt || '1970-01-01')
      ];
      
      const lastActivity = new Date(Math.max(...timestamps));
      
      return {
        ...c,
        lastActivity: lastActivity.toISOString()
      };
    });
    
    // Sort by last activity (most recent first)
    classesWithActivity.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
    
    return res.json({ classes: classesWithActivity });
  }

  const enrolledClassIds = db.enrollments
    .filter((e) => e.studentId === user.id && e.status === 'active')
    .map((e) => e.classId);

  const classes = db.classes.filter((c) => enrolledClassIds.includes(c.id));
  res.json({ classes });
});

app.post('/api/classes', requireAuth, async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(1),
      section: z.string().trim().optional().default('')
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'teacher') return res.status(403).json({ error: 'FORBIDDEN' });

  let joinCode = createJoinCode({ name: body.name, section: body.section });
  for (let i = 0; i < 5 && db.classes.some((c) => c.joinCode === joinCode); i++) {
    joinCode = createJoinCode({ name: body.name, section: body.section });
  }

  const created = {
    id: `c_${crypto.randomUUID()}`,
    name: body.name,
    section: body.section,
    teacherId: user.id,
    joinCode,
    createdAt: new Date().toISOString()
  };

  await store.update((next) => {
    next.classes.push(created);
    return next;
  });

  res.status(201).json({ class: created });
});

app.post('/api/classes/join', requireAuth, async (req, res) => {
  const body = z
    .object({
      joinCode: z.string().trim().min(1)
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'student') return res.status(403).json({ error: 'FORBIDDEN' });

  const joinCodeUpper = body.joinCode.toUpperCase();
  const klass = db.classes.find((c) => String(c.joinCode ?? '').toUpperCase() === joinCodeUpper);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  const existing = db.enrollments.find(
    (e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active'
  );

  if (!existing) {
    const enrollment = {
      id: `e_${crypto.randomUUID()}`,
      classId: klass.id,
      studentId: user.id,
      status: 'active'
    };

    await store.update((next) => {
      next.enrollments.push(enrollment);
      return next;
    });

    return res.status(201).json({ class: klass, enrollment });
  }

  res.json({ class: klass, enrollment: existing });
});

app.post('/api/classes/:classId/activities', requireAuth, async (req, res) => {
  const body = z
    .object({
      title: z.string().trim().min(1),
      description: z.string().trim().optional().default(''),
      maxPoints: z.number().int().positive().max(1000).default(10),
      dueAt: z.string().datetime().nullable().optional().default(null),
      published: z.boolean().optional().default(true)
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'teacher') return res.status(403).json({ error: 'FORBIDDEN' });

  const klass = db.classes.find((c) => c.id === req.params.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });
  if (klass.teacherId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });

  const created = {
    id: `a_${crypto.randomUUID()}`,
    classId: klass.id,
    type: 'assignment',
    title: body.title,
    description: body.description,
    dueAt: body.dueAt,
    maxPoints: body.maxPoints,
    publishedAt: body.published ? new Date().toISOString() : null,
    archivedAt: null,
    attachments: []
  };

  await store.update((next) => {
    next.activities.push(created);
    if (body.published) {
      next.notifications ??= [];
      const studentIds = (db.enrollments ?? [])
        .filter((e) => e.classId === klass.id && e.status === 'active')
        .map((e) => e.studentId);
      for (const studentId of studentIds) {
        next.notifications.push(
          createNotification({
            userId: studentId,
            type: 'activity_published',
            title: 'New activity',
            body: `${klass.name}: ${created.title}`,
            payload: { classId: klass.id, activityId: created.id }
          })
        );
      }
    }
    return next;
  });

  if (body.published) {
    const studentIds = (db.enrollments ?? [])
      .filter((e) => e.classId === klass.id && e.status === 'active')
      .map((e) => e.studentId);
    for (const studentId of studentIds) {
      broadcastNotificationUpdate(studentId, 'activity_published');
    }
  }

  res.status(201).json({ activity: created });
});

app.post(
  '/api/activities/:activityId/attachments',
  requireAuth,
  upload.single('file'),
  async (req, res) => {
    const db = await store.read();
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    if (user.role !== 'teacher') return res.status(403).json({ error: 'FORBIDDEN' });

    const activity = db.activities.find((a) => a.id === req.params.activityId);
    if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

    const klass = db.classes.find((c) => c.id === activity.classId);
    if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });
    if (klass.teacherId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });

    if (!req.file) return res.status(400).json({ error: 'NO_FILE' });

    const attachment = {
      id: `f_${crypto.randomUUID()}`,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: new Date().toISOString()
    };

    await store.update((next) => {
      const activityIndex = next.activities.findIndex((a) => a.id === activity.id);
      if (activityIndex >= 0) {
        next.activities[activityIndex].attachments ??= [];
        next.activities[activityIndex].attachments.push(attachment);
      }
      return next;
    });

    res.status(201).json({ attachment });
  }
);

app.get('/api/activities/:activityId/attachments/:attachmentId', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const activity = db.activities.find((a) => a.id === req.params.activityId);
  if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

  const klass = db.classes.find((c) => c.id === activity.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  const isTeacher = user.role === 'teacher' && klass.teacherId === user.id;
  const isEnrolled = user.role === 'student' && 
    db.enrollments.some((e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active');
  
  if (!isTeacher && !isEnrolled) return res.status(403).json({ error: 'FORBIDDEN' });

  const attachment = (activity.attachments ?? []).find((a) => a.id === req.params.attachmentId);
  if (!attachment) return res.status(404).json({ error: 'ATTACHMENT_NOT_FOUND' });

  const filePath = path.join(fileURLToPath(uploadsDir), attachment.storedName);
  
  // For images, serve inline to display in browser instead of downloading
  if (attachment.mimeType.startsWith('image/')) {
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${attachment.originalName}"`);
    res.sendFile(filePath);
  } else {
    res.download(filePath, attachment.originalName);
  }
});

app.post('/api/activities/:activityId/submissions', requireAuth, async (req, res) => {
  const body = z
    .object({
      bodyText: z.string().trim().max(20000).optional().default('')
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'student') return res.status(403).json({ error: 'FORBIDDEN' });

  const activity = db.activities.find((a) => a.id === req.params.activityId && !a.archivedAt);
  if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

  const klass = db.classes.find((c) => c.id === activity.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  const isEnrolled = db.enrollments.some(
    (e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active'
  );
  if (!isEnrolled) return res.status(403).json({ error: 'FORBIDDEN' });

  const now = new Date().toISOString();
  const existing = db.submissions.find((s) => s.activityId === activity.id && s.studentId === user.id);

  if (!existing) {
    const created = {
      id: `s_${crypto.randomUUID()}`,
      activityId: activity.id,
      studentId: user.id,
      status: 'submitted',
      bodyText: body.bodyText,
      submittedAt: now,
      updatedAt: now
    };

    await store.update((next) => {
      next.submissions.push(created);
      next.notifications ??= [];
      next.notifications.push(
        createNotification({
          userId: klass.teacherId,
          type: 'submission_received',
          title: 'Submission received',
          body: `${activity.title} submitted`,
          payload: { classId: klass.id, activityId: activity.id, submissionId: created.id, studentId: user.id }
        })
      );
      return next;
    });

    broadcastNotificationUpdate(klass.teacherId, 'submission_received');

    return res.status(201).json({ submission: created });
  }

  const updated = {
    ...existing,
    status: 'submitted',
    bodyText: body.bodyText,
    updatedAt: now,
    submittedAt: existing.submittedAt ?? now
  };

  await store.update((next) => {
    const idx = next.submissions.findIndex((s) => s.id === existing.id);
    if (idx >= 0) next.submissions[idx] = updated;
    return next;
  });

  // Only send notification if this submission doesn't already have content
  // (no text and no attachments) - this handles the case where student submits
  // text first, then files, or files first, then text
  if (!existing.bodyText && (!existing.attachments || existing.attachments.length === 0)) {
    await store.update((next) => {
      next.notifications ??= [];
      next.notifications.push(
        createNotification({
          userId: klass.teacherId,
          type: 'submission_received',
          title: 'Submission received',
          body: `${activity.title} submitted`,
          payload: { classId: klass.id, activityId: activity.id, submissionId: updated.id, studentId: user.id }
        })
      );
      return next;
    });
    broadcastNotificationUpdate(klass.teacherId, 'submission_received');
  }

  res.json({ submission: updated });
});

app.post(
  '/api/activities/:activityId/submissions/attachment',
  requireAuth,
  upload.single('file'),
  async (req, res) => {
    const db = await store.read();
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    if (user.role !== 'student') return res.status(403).json({ error: 'FORBIDDEN' });

    const activity = db.activities.find((a) => a.id === req.params.activityId && !a.archivedAt);
    if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

    const klass = db.classes.find((c) => c.id === activity.classId);
    if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

    const isEnrolled = db.enrollments.some(
      (e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active'
    );
    if (!isEnrolled) return res.status(403).json({ error: 'FORBIDDEN' });

    if (!req.file) return res.status(400).json({ error: 'NO_FILE' });

    const now = new Date().toISOString();
    const attachment = {
      id: `f_${crypto.randomUUID()}`,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: now
    };

    const existing = db.submissions.find((s) => s.activityId === activity.id && s.studentId === user.id);

    if (!existing) {
      const created = {
        id: `s_${crypto.randomUUID()}`,
        activityId: activity.id,
        studentId: user.id,
        status: 'submitted',
        bodyText: '',
        attachments: [attachment],
        submittedAt: now,
        updatedAt: now
      };

      await store.update((next) => {
        next.submissions.push(created);
        next.notifications ??= [];
        next.notifications.push(
          createNotification({
            userId: klass.teacherId,
            type: 'submission_received',
            title: 'Submission received',
            body: `${activity.title} submitted (file)`,
            payload: { classId: klass.id, activityId: activity.id, submissionId: created.id, studentId: user.id }
          })
        );
        return next;
      });

      broadcastNotificationUpdate(klass.teacherId, 'submission_received');

      return res.status(201).json({ submission: created, attachment });
    }

    const updated = {
      ...existing,
      status: 'submitted',
      attachments: [...(existing.attachments ?? []), attachment],
      updatedAt: now,
      submittedAt: existing.submittedAt ?? now
    };

    await store.update((next) => {
      const idx = next.submissions.findIndex((s) => s.id === existing.id);
      if (idx >= 0) next.submissions[idx] = updated;
      return next;
    });

    // Only send notification if this is the first attachment being added to a submission
    // that doesn't already have content (text or other attachments)
    if (!existing.bodyText && (!existing.attachments || existing.attachments.length === 0)) {
      await store.update((next) => {
        next.notifications ??= [];
        next.notifications.push(
          createNotification({
            userId: klass.teacherId,
            type: 'submission_received',
            title: 'Submission received',
            body: `${activity.title} submitted (file)`,
            payload: { classId: klass.id, activityId: activity.id, submissionId: updated.id, studentId: user.id }
          })
        );
        return next;
      });
      broadcastNotificationUpdate(klass.teacherId, 'submission_received');
    }

    res.json({ submission: updated, attachment });
  }
);

app.get('/api/submissions/:submissionId/attachments/:attachmentId', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const submission = db.submissions.find((s) => s.id === req.params.submissionId);
  if (!submission) return res.status(404).json({ error: 'SUBMISSION_NOT_FOUND' });

  const activity = db.activities.find((a) => a.id === submission.activityId && !a.archivedAt);
  if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

  const klass = db.classes.find((c) => c.id === activity.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  const isTeacherOwner = user.role === 'teacher' && klass.teacherId === user.id;
  const isStudentOwner = user.role === 'student' && submission.studentId === user.id;
  if (!isTeacherOwner && !isStudentOwner) return res.status(403).json({ error: 'FORBIDDEN' });

  const attachment = (submission.attachments ?? []).find((a) => a.id === req.params.attachmentId);
  if (!attachment) return res.status(404).json({ error: 'ATTACHMENT_NOT_FOUND' });

  const filePath = path.join(fileURLToPath(uploadsDir), attachment.storedName);
  
  // For images, serve inline to display in browser instead of downloading
  if (attachment.mimeType.startsWith('image/')) {
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${attachment.originalName}"`);
    res.sendFile(filePath);
  } else {
    res.download(filePath, attachment.originalName);
  }
});

app.get('/api/classes/:classId/my-submissions', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'student') return res.status(403).json({ error: 'FORBIDDEN' });

  const klass = db.classes.find((c) => c.id === req.params.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  const isEnrolled = db.enrollments.some(
    (e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active'
  );
  if (!isEnrolled) return res.status(403).json({ error: 'FORBIDDEN' });

  const activityIds = db.activities.filter((a) => a.classId === klass.id && !a.archivedAt).map((a) => a.id);
  const submissions = db.submissions
    .filter((s) => s.studentId === user.id && activityIds.includes(s.activityId))
    .map((s) => {
      const grade = db.grades.find((g) => g.submissionId === s.id) ?? null;
      return { ...s, grade };
    });

  res.json({ submissions });
});

app.get('/api/activities/:activityId/submissions', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'teacher') return res.status(403).json({ error: 'FORBIDDEN' });

  const activity = db.activities.find((a) => a.id === req.params.activityId && !a.archivedAt);
  if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

  const klass = db.classes.find((c) => c.id === activity.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });
  if (klass.teacherId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });

  const submissions = db.submissions
    .filter((s) => s.activityId === activity.id)
    .map((s) => {
      const student = db.users.find((u) => u.id === s.studentId);
      const grade = db.grades.find((g) => g.submissionId === s.id) ?? null;
      return {
        ...s,
        student: student ? { id: student.id, name: student.name, email: student.email } : null,
        grade
      };
    });

  res.json({ submissions });
});

app.post('/api/submissions/:submissionId/grade', requireAuth, async (req, res) => {
  const body = z
    .object({
      score: z.number().finite(),
      feedback: z.string().trim().max(20000).optional().default('')
    })
    .parse(req.body);

  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });
  if (user.role !== 'teacher') return res.status(403).json({ error: 'FORBIDDEN' });

  const submission = db.submissions.find((s) => s.id === req.params.submissionId);
  if (!submission) return res.status(404).json({ error: 'SUBMISSION_NOT_FOUND' });

  const activity = db.activities.find((a) => a.id === submission.activityId && !a.archivedAt);
  if (!activity) return res.status(404).json({ error: 'ACTIVITY_NOT_FOUND' });

  const klass = db.classes.find((c) => c.id === activity.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });
  if (klass.teacherId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });

  const maxPoints = Number(activity.maxPoints ?? 0);
  if (!Number.isFinite(body.score)) return res.status(400).json({ error: 'INVALID_SCORE' });
  if (body.score < 0 || body.score > maxPoints) return res.status(400).json({ error: 'INVALID_SCORE' });

  const now = new Date().toISOString();
  const existing = db.grades.find((g) => g.submissionId === submission.id) ?? null;

  if (!existing) {
    const created = {
      id: `g_${crypto.randomUUID()}`,
      submissionId: submission.id,
      score: body.score,
      feedback: body.feedback,
      gradedBy: user.id,
      returnedAt: now,
      updatedAt: now
    };

    await store.update((next) => {
      next.grades.push(created);
      next.notifications ??= [];
      next.notifications.push(
        createNotification({
          userId: submission.studentId,
          type: 'grade_returned',
          title: 'Grade returned',
          body: `${activity.title}: ${created.score}/${maxPoints}`,
          payload: { classId: klass.id, activityId: activity.id, submissionId: submission.id, gradeId: created.id }
        })
      );
      return next;
    });

    broadcastNotificationUpdate(submission.studentId, 'grade_returned');

    return res.status(201).json({ grade: created });
  }

  const updated = {
    ...existing,
    score: body.score,
    feedback: body.feedback,
    gradedBy: user.id,
    returnedAt: now,
    updatedAt: now
  };

  await store.update((next) => {
    const idx = next.grades.findIndex((g) => g.id === existing.id);
    if (idx >= 0) next.grades[idx] = updated;
    next.notifications ??= [];
    next.notifications.push(
      createNotification({
        userId: submission.studentId,
        type: 'grade_returned',
        title: 'Grade updated',
        body: `${activity.title}: ${updated.score}/${maxPoints}`,
        payload: { classId: klass.id, activityId: activity.id, submissionId: submission.id, gradeId: updated.id }
      })
    );
    return next;
  });

  broadcastNotificationUpdate(submission.studentId, 'grade_updated');

  res.json({ grade: updated });
});

app.get('/api/classes/:classId/activities', requireAuth, async (req, res) => {
  const db = await store.read();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'UNAUTHENTICATED' });

  const klass = db.classes.find((c) => c.id === req.params.classId);
  if (!klass) return res.status(404).json({ error: 'CLASS_NOT_FOUND' });

  if (user.role === 'teacher') {
    if (klass.teacherId !== user.id) return res.status(403).json({ error: 'FORBIDDEN' });
  } else {
    const isEnrolled = db.enrollments.some(
      (e) => e.classId === klass.id && e.studentId === user.id && e.status === 'active'
    );
    if (!isEnrolled) return res.status(403).json({ error: 'FORBIDDEN' });
  }

  const activities = db.activities.filter((a) => a.classId === klass.id && !a.archivedAt);
  res.json({ activities });
});

const port = 3001;
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
