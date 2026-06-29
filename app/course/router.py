from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.router import get_current_user, require_student, require_teacher
from app.course.service import (
    create_course,
    enroll_student,
    get_all_courses,
    get_student_enrollments,
    get_teacher_courses,
)
from app.database import get_db
from app.models import Course, User
from app.schemas import CourseCreate, CourseOut, EnrollmentOut

router = APIRouter(prefix="/courses", tags=["courses"])


@router.post("/", response_model=CourseOut, status_code=201)
def create(
    body: CourseCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_teacher),
):
    return create_course(db, body.title, user.id)


@router.get("/my", response_model=List[CourseOut])
def my_courses(db: Session = Depends(get_db), user: User = Depends(require_teacher)):
    return get_teacher_courses(db, user.id)


@router.get("/", response_model=List[CourseOut])
def all_courses(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return get_all_courses(db)


@router.post("/{course_id}/enroll", response_model=EnrollmentOut)
def enroll(
    course_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)
):
    if not db.query(Course).filter(Course.id == course_id).first():
        raise HTTPException(status_code=404, detail="Course not found")
    return enroll_student(db, user.id, course_id)


@router.get("/enrolled", response_model=List[EnrollmentOut])
def enrolled(db: Session = Depends(get_db), user: User = Depends(require_student)):
    return get_student_enrollments(db, user.id)
