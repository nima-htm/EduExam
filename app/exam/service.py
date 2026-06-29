import os
import shutil
from datetime import datetime

from sqlalchemy.orm import Session

from app.models import Answer, Exam, ExamSession, Question, User


def create_exam(db: Session, user_id: int, title: str, duration_minutes: int) -> Exam:
    exam = Exam(user_id=user_id, title=title, duration_minutes=duration_minutes)
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return exam


def get_exam(db: Session, exam_id: int) -> Exam | None:
    return db.query(Exam).filter(Exam.id == exam_id).first()


def add_question(
    db: Session,
    exam_id: int,
    qtype: str,
    prompt: str,
    options=None,
    correct_answer: str | None = None,
) -> Question:
    question = Question(
        exam_id=exam_id,
        type=qtype,
        prompt=prompt,
        options=options,
        correct_answer=correct_answer,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return question


def update_question(
    db: Session,
    question_id: int,
    qtype: str | None,
    prompt: str | None,
    options,
    correct_answer: str | None,
) -> Question | None:
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        return None
    if qtype is not None:
        q.type = qtype
    if prompt is not None:
        q.prompt = prompt
    if options is not None:
        q.options = options
    if correct_answer is not None:
        q.correct_answer = correct_answer
    db.commit()
    db.refresh(q)
    return q


def get_questions(db: Session, exam_id: int) -> list[Question]:
    return db.query(Question).filter(Question.exam_id == exam_id).all()


def start_session(db: Session, exam_id: int, student_id: int) -> ExamSession:
    session = ExamSession(exam_id=exam_id, student_id=student_id)
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def get_session(db: Session, session_id: int) -> ExamSession | None:
    return db.query(ExamSession).filter(ExamSession.id == session_id).first()


def get_exam_sessions(db: Session, exam_id: int) -> list[ExamSession]:
    return db.query(ExamSession).filter(ExamSession.exam_id == exam_id).all()


def get_remaining_seconds(db: Session, session_id: int) -> int:
    session = db.query(ExamSession).filter(ExamSession.id == session_id).first()
    exam = db.query(Exam).filter(Exam.id == session.exam_id).first()
    elapsed = (datetime.utcnow() - session.started_at).total_seconds()
    return max(0, int(exam.duration_minutes * 60 - elapsed))


def submit_text_answer(
    db: Session, session_id: int, question_id: int, value: str
) -> Answer:
    answer = Answer(session_id=session_id, question_id=question_id, value=value)
    db.add(answer)
    db.commit()
    db.refresh(answer)
    return answer


def save_file_answer(
    db: Session, session_id: int, question_id: int, filename: str, file_data
) -> Answer:
    upload_dir = os.path.join("uploads", str(session_id))
    os.makedirs(upload_dir, exist_ok=True)
    file_path = os.path.join(upload_dir, filename)
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file_data, f)
    answer = Answer(session_id=session_id, question_id=question_id, value=file_path)
    db.add(answer)
    db.commit()
    db.refresh(answer)
    return answer


def get_session_answers(db: Session, session_id: int) -> list[Answer]:
    return db.query(Answer).filter(Answer.session_id == session_id).all()


def submit_session(db: Session, session_id: int) -> ExamSession:
    session = db.query(ExamSession).filter(ExamSession.id == session_id).first()
    session.submitted_at = datetime.utcnow()
    db.commit()
    db.refresh(session)
    return session


def build_session_history(db: Session, session: ExamSession) -> dict:
    student = db.query(User).filter(User.id == session.student_id).first()
    questions = get_questions(db, session.exam_id)
    answers = get_session_answers(db, session.id)
    answer_map = {a.question_id: a.value for a in answers}

    auto_score = 0
    total_scoreable = 0
    for q in questions:
        if q.type == "choice" and q.correct_answer:
            total_scoreable += 1
            if answer_map.get(q.id) == q.correct_answer:
                auto_score += 1

    return {
        "id": session.id,
        "exam_id": session.exam_id,
        "student_id": session.student_id,
        "student_name": student.name if student else "Unknown",
        "student_national_code": student.national_code if student else "",
        "started_at": session.started_at,
        "submitted_at": session.submitted_at,
        "is_flagged": session.is_flagged,
        "auto_score": auto_score,
        "total_scoreable": total_scoreable,
    }


def build_session_review(db: Session, session: ExamSession) -> dict:
    history = build_session_history(db, session)
    questions = get_questions(db, session.exam_id)
    answers = get_session_answers(db, session.id)
    answer_map = {a.question_id: a.value for a in answers}

    answer_review = []
    for q in questions:
        student_answer = answer_map.get(q.id)
        is_correct = None
        if q.type == "choice" and q.correct_answer:
            is_correct = student_answer == q.correct_answer
        answer_review.append(
            {
                "question_id": q.id,
                "prompt": q.prompt,
                "type": q.type,
                "correct_answer": q.correct_answer,
                "student_answer": student_answer,
                "is_correct": is_correct,
            }
        )

    return {"session": history, "answers": answer_review}
