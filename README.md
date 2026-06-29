# EduExam

An online exam platform with anti-cheat monitoring built with FastAPI.

## Stack

- **FastAPI** – web framework
- **SQLAlchemy + SQLite** – database ORM
- **Jinja2** – HTML page rendering
- **python-jose** – JWT authentication
- **passlib[bcrypt]** – password hashing

## Project Structure

```
EduExam/
├── app/
│   ├── main.py          # App entry point, router registration
│   ├── database.py      # SQLAlchemy engine & session
│   ├── models.py        # ORM models
│   ├── schemas.py       # Pydantic request/response schemas
│   ├── auth/
│   │   ├── router.py    # Login, register, /me + auth dependencies
│   │   └── service.py   # JWT & password utilities
│   ├── course/
│   │   ├── router.py    # Course CRUD + enrollment endpoints
│   │   └── service.py   # Course DB operations
│   ├── exam/
│   │   ├── router.py    # Exam, question, session & answer endpoints
│   │   ├── service.py   # Exam DB operations & file upload
│   │   └── anti_cheat.py# Cheat event logging & flag logic
│   └── static/
│       ├── index.html   # Login / register page
│       ├── course.html  # Course listing & enrollment
│       └── exam.html    # Exam-taking UI with anti-cheat JS
├── uploads/             # Student file uploads (auto-created)
├── requirements.txt
├── .env
└── README.md
```

## Setup

### 1. Create a virtual environment

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment

Edit `.env` and set a strong `SECRET_KEY`:

```env
SECRET_KEY=your-long-random-secret-here
DATABASE_URL=sqlite:///./eduexam.db
```

### 4. Run the server

```bash
uvicorn app.main:app --reload
```

The app will be available at **http://localhost:8000**.

## API Overview

### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register` | Register a new user (teacher or student) |
| POST | `/auth/login` | Login and receive a JWT token |
| GET | `/auth/me` | Get current user info |

### Courses
| Method | Path | Access | Description |
|--------|------|--------|-------------|
| POST | `/courses/` | Teacher | Create a course |
| GET | `/courses/my` | Teacher | List own courses |
| GET | `/courses/` | Any | List all courses |
| POST | `/courses/{id}/enroll` | Student | Enroll in a course |
| GET | `/courses/enrolled` | Student | List enrolled courses |

### Exams
| Method | Path | Access | Description |
|--------|------|--------|-------------|
| POST | `/exam/` | Teacher | Create an exam |
| POST | `/exam/{id}/questions` | Teacher | Add a question |
| GET | `/exam/{id}/questions` | Any | List questions |
| POST | `/exam/{id}/start` | Student | Start an exam session |
| POST | `/exam/session/{id}/answer` | Student | Submit a text/choice answer |
| POST | `/exam/session/{id}/answer/file` | Student | Upload a file answer |
| POST | `/exam/session/{id}/submit` | Student | Submit the exam |
| POST | `/exam/session/{id}/cheat-signal` | Student | Report a cheat event |

## Anti-Cheat

The student exam page monitors for:
- **tab_switch** – `visibilitychange` event (tab hidden)
- **copy** – `copy` event
- **blur** – window `blur` event

Each event is POSTed to `/exam/session/{id}/cheat-signal`. After **3 events**, the session is permanently flagged (`is_flagged = true`) and a warning is shown to the student.

## Interactive Docs

FastAPI auto-generates docs at:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
