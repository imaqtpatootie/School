# Teacher–Student Activity System

> **Note**: This is an active project. Check the [Completed](#completed) section for implemented features and [Future Enhancements](#future-enhancements) for upcoming work.

## 🎯 Completed

### Core Infrastructure
- [x] Project setup with Vite + React + Express
- [x] Authentication system (login/register)
- [x] Basic routing and protected routes
- [x] Testing infrastructure (Jest + React Testing Library)

### Features
- [x] User authentication (login/register/logout)
- [x] Class management (create, join, list)
- [x] Activity creation and management
- [x] File uploads for activities
- [x] Submissions with file attachments
- [x] Grading system
- [x] Real-time notifications (SSE)

### Testing
- [x] API test suite
- [x] Frontend component tests
- [x] Authentication flow tests
- [x] Real-time notification tests

## 📝 Project Overview

This system allows teachers to create and manage learning activities while enabling students to complete them, submit work, and receive feedback.

## 🛠️ Technology Stack

### Frontend
- [x] React 18 with Vite
- [x] Tailwind CSS for styling
- [x] React Router v6 for navigation
- [x] TanStack Query for data fetching and state management
- [x] React Testing Library for component testing

### Backend
- [x] Node.js with Express
- [x] Cookie-based session authentication
- [x] Request validation with Zod
- [x] File upload handling with Multer
- [x] Server-Sent Events (SSE) for real-time updates

### Development Tools
- [x] Jest for testing
- [x] Supertest for API testing
- [x] Cross-env for cross-platform compatibility
- [x] ESLint + Prettier for code quality

Later (when you’re ready): PostgreSQL + Prisma, and S3-compatible file storage.

## Getting Started (local)

### Prerequisites

- Node.js (recommended: 18+)
- npm

### Install

Run from the repository root:

- `npm install`

### Run (web + api)

Run from the repository root:

- `npm run dev`

This starts:

- **Web**: `http://localhost:5173`
- **API**: `http://localhost:3001`

### Demo accounts

The prototype login uses demo users from `apps/api/src/data/db.json`:

- Teacher: `teacher@example.com`
- Student: `student@example.com`

### Data persistence (JSON file-backed)

- Data is stored in `apps/api/src/data/db.json`
- Editing that file will change what you see in the UI after refresh
- Sessions are in-memory (server restart logs you out)

## Product goals

- **Teacher workflow**
  - Create activities (assignments, quizzes, discussions)
  - Attach resources (files/links)
  - Assign to class(es) with due dates and rules
  - Review submissions, grade, give feedback, return/allow resubmission

- **Student workflow**
  - View assigned activities
  - Submit work (files/text/links)
  - Track status (not started, in progress, submitted, returned)
  - View grades/feedback

- **System workflow**
  - Authentication + roles (teacher/student/admin)
  - Classes + enrollments
  - Notifications and audit trail

---

## Roadmap (phased milestones)

### Phase 0 — Requirements + project setup

- **Decide scope (MVP)**
  - Activities: Assignment only (text + attachments)
  - Submission: file upload + comment
  - Grading: score + feedback
- **Choose implementation details (for this repo)**
  - Frontend: React + Vite + Tailwind
  - Backend: Node.js API server (Express or Fastify)
  - Data: in-memory / JSON files (no DB)
  - File storage: local for dev
- **Non-functional requirements**
  - Access control by class membership
  - Basic rate limiting
  - Logging + error tracking

Deliverable: working skeleton app with auth and a “health check” endpoint/page.

### Reference architecture (recommended)

- **Repo layout (monorepo)**
  - `apps/web` (React + Tailwind)
  - `apps/api` (Node.js REST API)
  - `packages/shared` (shared types/validation schemas)
- **Prototype persistence (no DB)**
  - Keep dummy datasets in `apps/api/src/data/*.json`
  - Provide a simple repository layer (e.g. `UsersRepo`, `ClassesRepo`) that reads/writes JSON
  - Later, swap the repository implementation to Prisma without changing route handlers too much
- **Frontend responsibilities**
  - Routing + protected routes (teacher/student)
  - Calling API + caching (TanStack Query)
  - Forms (recommended: React Hook Form + Zod)
- **Backend responsibilities**
  - Auth + RBAC
  - Business rules (enrollment checks, due date rules)
  - File upload handling
  - Data access via a repository layer (in-memory/JSON now; Prisma later)

### Phase 1 — Core domain: Users, Classes, Enrollment (MVP foundation)

- **Roles & permissions**
  - Teacher: manage activities for their classes
  - Student: view/submit to activities in their enrolled classes
  - Admin (optional): manage users/classes
- **Class management**
  - Create class (teacher)
  - Join class (invite code) OR teacher enrolls students
- **Enrollment rules**
  - Students can only see class content if enrolled
  - Teachers can only manage classes they own/teach

Deliverable: teacher can create a class; student can join; both can see roster.

### Phase 2 — Activities (Assignments)

- **Teacher features**
  - Create/edit/archive activity
  - Publish/unpublish
  - Set due date, late policy (allow late? penalty?), max points
  - Attach resources
- **Student features**
  - List activities per class
  - Activity details page
  - Status tracking

Deliverable: students can view assigned activities with due dates and instructions.

### Phase 3 — Submissions

- **Submission types (start simple)**
  - Text response
  - File upload (single file first; later multi-file)
  - Link submission (optional)
- **Rules**
  - One active submission per student per activity (store history via versions)
  - Allow resubmission if teacher enables it
  - Late submission flagging

Deliverable: students submit; teacher sees submission list and timestamps.

### Phase 4 — Grading + feedback

- **Teacher grading workflow**
  - View submission detail
  - Score + rubric (optional later)
  - Feedback comments
  - Return submission (published grade)
- **Student view**
  - See grade + feedback after returned

Deliverable: end-to-end loop: assign → submit → grade → return.

### Phase 5 — Notifications + activity feed

- **Events to notify**
  - Activity published
  - Due date approaching (optional)
  - Submission received
  - Grade returned
- **Channels**
  - In-app notifications (MVP)
  - Email (later)

Deliverable: students get notified when new activities are published/graded.

### Phase 6 — Enhancements (post-MVP)

- **More activity types**
  - Quiz (MCQ/short answer)
  - Discussion
  - File-only tasks
- **Rubrics**
  - Criteria-based grading
- **Plagiarism checks** (optional)
- **Analytics**
  - Submission rates, class progress, at-risk students
- **Integrations**
  - Google Classroom import/export (optional)

---

## Suggested data model (high-level)

You can implement this in SQL or NoSQL; below assumes a relational DB.

- **users**
  - id, name, email, password_hash, role, created_at
- **classes**
  - id, name, section, teacher_id, join_code, created_at
- **enrollments**
  - id, class_id, student_id, status, created_at
- **activities**
  - id, class_id, type, title, description, due_at, max_points, published_at, archived_at
- **activity_attachments**
  - id, activity_id, url/path, filename, uploaded_at
- **submissions**
  - id, activity_id, student_id, status, submitted_at, updated_at
- **submission_versions** (optional but recommended)
  - id, submission_id, body_text, file_url/path, created_at
- **grades**
  - id, submission_id, score, feedback, graded_by, returned_at
- **notifications**
  - id, user_id, type, payload_json, read_at, created_at
- **audit_log** (optional)
  - id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at

---

## API/modules (suggested)

If you’re building a REST API, these are typical endpoints.

Recommended convention: prefix backend routes with `/api` (e.g. `/api/auth/login`).

- **Auth**
  - `POST /auth/register`
  - `POST /auth/login`
  - `POST /auth/logout`
- **Classes**
  - `POST /classes` (teacher)
  - `GET /classes` (my classes)
  - `POST /classes/{id}/join` (student)
  - `GET /classes/{id}`
- **Activities**
  - `POST /classes/{id}/activities` (teacher)
  - `GET /classes/{id}/activities`
  - `PATCH /activities/{id}`
  - `POST /activities/{id}/publish`
- **Submissions**
  - `POST /activities/{id}/submissions` (student)
  - `GET /activities/{id}/submissions` (teacher)
  - `GET /submissions/{id}`
- **Grading**
  - `POST /submissions/{id}/grade` (teacher)
- **Notifications**
  - `GET /notifications`
  - `POST /notifications/{id}/read`

---

## Security & permissions checklist

- **Access control**
  - Teacher can only access classes they teach
  - Student can only access classes they are enrolled in
  - Submission ownership enforced
- **File uploads**
  - Validate MIME types and size limits
  - Use randomized filenames
  - Prevent direct path traversal
- **Auditability**
  - Log grading changes and submission events

---

## Definition of Done (MVP)

- Teacher can:
  - Create a class
  - Create/publish an assignment
  - View submissions
  - Grade and return
- Student can:
  - Join a class
  - View assignments
  - Submit work
  - View grade/feedback

---

## Implementation choices to confirm

- **Backend framework**
  - Express (simpler ecosystem) OR Fastify (performance + schema-first plugins)
- **Auth approach**
  - Cookie session (recommended for same-origin) OR JWT stored in HttpOnly cookies
- **Data storage (for now)**
  - JSON file-backed (selected)
- **File storage**
  - Local only (recommended for now)
- **Do you need real-time updates**
  - Optional: WebSocket/SSE for “new notification” without refreshing

If you answer the items above, I can update this roadmap into a step-by-step build plan (concrete folder structure, routes, Prisma schema outline, and UI page list).

---

## 🔄 Implementation Choices

### Selected Stack
- **Backend Framework**: Express.js (selected for its simplicity and ecosystem)
- **Authentication**: Cookie-based sessions (secure, same-origin)
- **Data Storage**: JSON file-backed storage (for development)
- **File Storage**: Local file system (for development)
- **Real-time Updates**: Server-Sent Events (SSE) implemented

## 🚀 Future Enhancements

### High Priority
- [ ] Add comprehensive test coverage for all components
- [ ] Implement CI/CD pipeline
- [ ] Add input validation and sanitization
- [ ] Improve error handling and user feedback
- [ ] Add loading states and skeleton loaders

### Medium Priority
- [ ] Implement user roles and permissions
- [ ] Add activity due date reminders
- [ ] Support for multiple file uploads
- [ ] Add submission versioning
- [ ] Implement a proper database (PostgreSQL + Prisma)

### Low Priority
- [ ] Add dark mode support
- [ ] Implement activity templates
- [ ] Add export functionality (PDF, CSV)
- [ ] Add keyboard shortcuts
- [ ] Implement offline support with service workers

## 📈 Next Steps

1. **Immediate Next Steps**
   - [ ] Add comprehensive API documentation
   - [ ] Set up monitoring and error tracking
   - [ ] Implement rate limiting and security headers

2. **Testing & Quality**
   - [ ] Add end-to-end tests with Cypress
   - [ ] Set up code coverage reporting
   - [ ] Implement automated accessibility testing

3. **Documentation**
   - [ ] Add API documentation with Swagger/OpenAPI
   - [ ] Create user guides
   - [ ] Add contribution guidelines
