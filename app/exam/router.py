from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.auth.router import get_current_user, require_student, require_teacher
from app.database import get_db
from app.exam.anti_cheat import log_cheat_event
from app.exam.service import (
    ExamWindowError,
    add_question,
    build_session_history,
    build_session_review,
    create_exam,
    get_exam,
    get_exam_sessions,
    get_questions,
    get_remaining_seconds,
    get_session,
    get_user_exams,
    save_file_answer,
    start_session,
    submit_session,
    submit_text_answer,
    update_exam,
    update_question,
)
from app.models import Question, User
from app.schemas import (
    AnswerOut,
    AnswerSubmit,
    CheatSignal,
    CheatSignalResponse,
    ExamCreate,
    ExamOut,
    ExamSessionOut,
    ExamUpdate,
    QuestionCreate,
    QuestionOut,
    QuestionUpdate,
    RemainingTimeOut,
    SessionHistoryOut,
    SessionReviewOut,
)

router = APIRouter(prefix="/exam", tags=["exam"])


@router.post("/", response_model=ExamOut, status_code=201)
def create(
    body: ExamCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    return create_exam(
        db,
        user.id,
        body.title,
        body.duration_minutes,
        body.auto_check,
        body.available_from,
        body.available_until,
    )


@router.get("/", response_model=List[ExamOut])
def my_exams(db: Session = Depends(get_db), user: User = Depends(require_teacher)):
    return get_user_exams(db, user.id)


@router.put("/{exam_id}", response_model=ExamOut)
def edit_exam(
    exam_id: int,
    body: ExamUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    exam = get_exam(db, exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if exam.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your exam")
    fields = body.model_dump(exclude_unset=True)
    return update_exam(
        db,
        exam_id,
        title=body.title,
        duration_minutes=body.duration_minutes,
        auto_check=body.auto_check,
        available_from=body.available_from,
        available_until=body.available_until,
        set_from="available_from" in fields,
        set_until="available_until" in fields,
    )


@router.post("/{exam_id}/questions", response_model=QuestionOut, status_code=201)
def add_question_route(
    exam_id: int,
    body: QuestionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    exam = get_exam(db, exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if exam.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your exam")
    if body.type not in ("choice", "text", "file"):
        raise HTTPException(
            status_code=400, detail="type must be 'choice', 'text', or 'file'"
        )
    if exam.auto_check:
        if body.type != "choice":
            raise HTTPException(
                status_code=400,
                detail="Auto-check exams only allow 4-choice questions.",
            )
        if not (body.correct_answer and body.correct_answer.strip()):
            raise HTTPException(
                status_code=400,
                detail="Auto-check choice questions require a correct answer.",
            )
    return add_question(
        db, exam_id, body.type, body.prompt, body.options, body.correct_answer
    )


@router.put("/questions/{question_id}", response_model=QuestionOut)
def edit_question(
    question_id: int,
    body: QuestionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    exam = get_exam(db, q.exam_id)
    if not exam or exam.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your exam")
    updated = update_question(
        db, question_id, body.type, body.prompt, body.options, body.correct_answer
    )
    return updated


@router.get("/{exam_id}/questions", response_model=List[QuestionOut])
def questions(
    exam_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if not get_exam(db, exam_id):
        raise HTTPException(status_code=404, detail="Exam not found")
    return get_questions(db, exam_id)


@router.get("/{exam_id}/sessions", response_model=List[SessionHistoryOut])
def exam_history(
    exam_id: int, db: Session = Depends(get_db), user: User = Depends(require_teacher)
):
    exam = get_exam(db, exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if exam.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your exam")
    sessions = get_exam_sessions(db, exam_id)
    return [build_session_history(db, s) for s in sessions]


@router.get("/session/{session_id}/review", response_model=SessionReviewOut)
def review_session(
    session_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    session = get_session(db, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    exam = get_exam(db, session.exam_id)
    if not exam or exam.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your exam")
    return build_session_review(db, session)


@router.post("/{exam_id}/start", response_model=ExamSessionOut, status_code=201)
def start(
    exam_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)
):
    if not get_exam(db, exam_id):
        raise HTTPException(status_code=404, detail="Exam not found")
    try:
        return start_session(db, exam_id, user.id)
    except ExamWindowError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.get("/session/{session_id}/time", response_model=RemainingTimeOut)
def remaining_time(
    session_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    session = get_session(db, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    exam = get_exam(db, session.exam_id)
    return {
        "remaining_seconds": get_remaining_seconds(db, session_id),
        "duration_seconds": exam.duration_minutes * 60,
    }


@router.post("/session/{session_id}/answer", response_model=AnswerOut, status_code=201)
def submit_answer(
    session_id: int,
    body: AnswerSubmit,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    session = get_session(db, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.submitted_at:
        raise HTTPException(status_code=400, detail="Exam already submitted")
    return submit_text_answer(db, session_id, body.question_id, body.value)


@router.post(
    "/session/{session_id}/answer/file", response_model=AnswerOut, status_code=201
)
async def submit_file_answer(
    session_id: int,
    question_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    session = get_session(db, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.submitted_at:
        raise HTTPException(status_code=400, detail="Exam already submitted")
    return save_file_answer(db, session_id, question_id, file.filename, file.file)


@router.post("/session/{session_id}/submit", response_model=ExamSessionOut)
def submit(
    session_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    session = get_session(db, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.submitted_at:
        raise HTTPException(status_code=400, detail="Exam already submitted")
    return submit_session(db, session_id)


@router.post("/session/{session_id}/cheat-signal", response_model=CheatSignalResponse)
def cheat_signal(
    session_id: int,
    body: CheatSignal,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    if body.event not in ("tab_switch", "copy", "blur"):
        raise HTTPException(
            status_code=400, detail="event must be 'tab_switch', 'copy', or 'blur'"
        )
    session = get_session(db, session_id)
    if not session or session.student_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")

    count, is_flagged = log_cheat_event(db, session_id, body.event)

    if is_flagged:
        warning = f"Your session has been flagged for suspicious activity ({count} events recorded)."
    else:
        remaining = 3 - count
        warning = f"Warning: Suspicious activity detected ({count} event(s)). {remaining} more will flag your session."

    return {"warning": warning, "is_flagged": is_flagged, "cheat_count": count}
