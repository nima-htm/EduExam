from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


class Token(BaseModel):
    access_token: str
    token_type: str


class LoginRequest(BaseModel):
    national_code: str
    password: str


class RegisterRequest(BaseModel):
    name: str
    national_code: str
    password: str
    role: str


class UserOut(BaseModel):
    id: int
    name: str
    national_code: str
    role: str

    model_config = {"from_attributes": True}


class CourseCreate(BaseModel):
    title: str


class CourseOut(BaseModel):
    id: int
    title: str
    teacher_id: int

    model_config = {"from_attributes": True}


class EnrollmentOut(BaseModel):
    id: int
    student_id: int
    course_id: int

    model_config = {"from_attributes": True}


class ExamCreate(BaseModel):
    title: str
    duration_minutes: int
    auto_check: bool = True
    available_from: Optional[datetime] = None
    available_until: Optional[datetime] = None


class ExamUpdate(BaseModel):
    title: Optional[str] = None
    duration_minutes: Optional[int] = None
    auto_check: Optional[bool] = None
    available_from: Optional[datetime] = None
    available_until: Optional[datetime] = None


class ExamOut(BaseModel):
    id: int
    user_id: int
    title: str
    duration_minutes: int
    auto_check: bool
    available_from: Optional[datetime] = None
    available_until: Optional[datetime] = None
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class QuestionCreate(BaseModel):
    type: str
    prompt: str
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None


class QuestionUpdate(BaseModel):
    type: Optional[str] = None
    prompt: Optional[str] = None
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None


class QuestionOut(BaseModel):
    id: int
    exam_id: int
    type: str
    prompt: str
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None

    model_config = {"from_attributes": True}


class ExamSessionOut(BaseModel):
    id: int
    exam_id: int
    student_id: int
    started_at: datetime
    submitted_at: Optional[datetime] = None
    is_flagged: bool

    model_config = {"from_attributes": True}


class SessionHistoryOut(BaseModel):
    id: int
    exam_id: int
    student_id: int
    student_name: str
    student_national_code: str
    started_at: datetime
    submitted_at: Optional[datetime] = None
    is_flagged: bool
    auto_score: int
    total_scoreable: int


class AnswerReviewOut(BaseModel):
    question_id: int
    prompt: str
    type: str
    correct_answer: Optional[str]
    student_answer: Optional[str]
    is_correct: Optional[bool]


class SessionReviewOut(BaseModel):
    session: SessionHistoryOut
    answers: List[AnswerReviewOut]


class RemainingTimeOut(BaseModel):
    remaining_seconds: int
    duration_seconds: int


class AnswerSubmit(BaseModel):
    question_id: int
    value: str


class AnswerOut(BaseModel):
    id: int
    session_id: int
    question_id: int
    value: Optional[str] = None

    model_config = {"from_attributes": True}


class CheatSignal(BaseModel):
    event: str


class CheatSignalResponse(BaseModel):
    warning: str
    is_flagged: bool
    cheat_count: int
