from sqlalchemy.orm import Session

from app.models import Course, Enrollment


def create_course(db: Session, title: str, teacher_id: int) -> Course:
    course = Course(title=title, teacher_id=teacher_id)
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


def get_teacher_courses(db: Session, teacher_id: int) -> list[Course]:
    return db.query(Course).filter(Course.teacher_id == teacher_id).all()


def get_all_courses(db: Session) -> list[Course]:
    return db.query(Course).all()


def enroll_student(db: Session, student_id: int, course_id: int) -> Enrollment:
    existing = (
        db.query(Enrollment)
        .filter(Enrollment.student_id == student_id, Enrollment.course_id == course_id)
        .first()
    )
    if existing:
        return existing
    enrollment = Enrollment(student_id=student_id, course_id=course_id)
    db.add(enrollment)
    db.commit()
    db.refresh(enrollment)
    return enrollment


def get_student_enrollments(db: Session, student_id: int) -> list[Enrollment]:
    return db.query(Enrollment).filter(Enrollment.student_id == student_id).all()
