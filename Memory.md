# EduExam – Session Memory

## Status
All features implemented and verified. Run with: `uvicorn app.main:app --reload`

## Structure
- `main.py` (root) — actual FastAPI app; mounts `./static`, registers routers
- `app/main.py` — one-liner: `from main import app` (fixes `uvicorn app.main:app`)
- `app/` — database, models, schemas; auth/, course/, exam/ sub-packages
- `static/` — served HTML pages (index, course, exam)
- `uploads/` — student file upload destination

## Models
- User: id, name, national_code, role, hashed_password
- Course: id, title, teacher_id
- Enrollment: id, student_id, course_id
- Exam: id, user_id, title, duration_minutes, **created_at**
- Question: id, exam_id, type, prompt, options (JSON), **correct_answer**
- ExamSession: id, exam_id, student_id, started_at, submitted_at, is_flagged
- Answer: id, session_id, question_id, value
- CheatLog: id, session_id, event, timestamp

## Key Decisions
- `bcrypt` used directly (passlib 1.7.4 incompatible with bcrypt ≥ 4.x)
- Anti-cheat: flags session after >3 events
- Auto-scoring: choice questions with `correct_answer` set are auto-scored on review
- DB schema changes require deleting `eduexam.db` and restarting (SQLite, no migrations)

## Endpoints added (beyond MVP)
- `PUT  /exam/questions/{qid}` — teacher edits question prompt/options/correct_answer
- `GET  /exam/{id}/sessions`  — teacher views submission history with auto-scores
- `GET  /exam/session/{id}/review` — teacher reviews all answers vs correct answers
- `GET  /exam/session/{id}/time`   — student fetches remaining seconds (server-side)

## Frontend features
- `index.html`: login + register tabs; register form clears after submission
- `exam.html` teacher: Setup tab (create exam, add/edit questions, set correct answer) + Submissions tab (history table, per-session review)
- `exam.html` student: server-synced countdown timer (urgent red below 60s), anti-cheat signals
- `course.html`: teacher create/list courses; student list/enroll/go to exam

## Possible Next Steps
- Alembic migrations instead of dropping DB on schema changes
- Pagination for history/course lists
- Manual score field for text/file questions
- Docker + deployment config
- Seed/demo data script
