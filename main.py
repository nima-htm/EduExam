from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import app.models  # noqa: F401 – ensure all models are registered before create_all
from app.auth.router import router as auth_router
from app.course.router import router as course_router
from app.database import Base, engine
from app.exam.router import router as exam_router

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="EduExam", description="Online exam platform with anti-cheat monitoring"
)

app.mount("/static", StaticFiles(directory="./static"), name="static")

app.include_router(auth_router)
app.include_router(course_router)
app.include_router(exam_router)


@app.get("/", include_in_schema=False)
def index():
    return FileResponse("./static/index.html")


@app.get("/courses-page", include_in_schema=False)
def courses_page():
    return FileResponse("./static/course.html")


@app.get("/exam-page", include_in_schema=False)
def exam_page():
    return FileResponse("./static/exam.html")
