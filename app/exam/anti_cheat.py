from sqlalchemy.orm import Session

from app.models import CheatLog, ExamSession

CHEAT_THRESHOLD = 3


def log_cheat_event(db: Session, session_id: int, event: str) -> tuple[int, bool]:
    log = CheatLog(session_id=session_id, event=event)
    db.add(log)
    db.commit()

    count = db.query(CheatLog).filter(CheatLog.session_id == session_id).count()

    is_flagged = False
    if count > CHEAT_THRESHOLD:
        session = db.query(ExamSession).filter(ExamSession.id == session_id).first()
        if session and not session.is_flagged:
            session.is_flagged = True
            db.commit()
        is_flagged = True

    return count, is_flagged
