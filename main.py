import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from pydantic import BaseModel

import app.models  # noqa: F401 – ensure all models are registered before create_all
from app.auth.router import router as auth_router, require_admin
from app.auth.service import hash_password, verify_password
from app.course.router import router as course_router
from app.database import Base, engine, SessionLocal, get_db
from app.exam.router import router as exam_router
from app.models import User

# --- Lifespan Event for Admin Check ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schemas are created
    Base.metadata.create_all(bind=engine)

    # Check/Create Default Admin
    db = SessionLocal()
    try:
        admin_user = db.query(User).filter(User.national_code == "admin").first()
        if not admin_user:
            admin_user = User(
                name="System Administrator",
                national_code="admin",
                role="admin",
                hashed_password=hash_password("123")
            )
            db.add(admin_user)
            db.commit()

        # If the password is still "123", show the loud terminal warning to the CEO
        if verify_password("123", admin_user.hashed_password):
            print("\n" + "!" * 70)
            print(" ⚠️  SECURITY WARNING: DEFAULT ADMIN CREDENTIALS DETECTED!")
            print(" The admin ID is 'admin' and the default password is '123'.")
            print(" You must log in and change this password immediately in production!")
            print("!" * 70 + "\n")
    finally:
        db.close()
    yield

# --- Initialize App with Lifespan ---
app = FastAPI(
    title="EduExam",
    description="Online exam platform with anti-cheat monitoring",
    lifespan=lifespan
)

# --- Static Directories & Routers ---
app.mount("/static", StaticFiles(directory="./static"), name="static")

app.include_router(auth_router)
app.include_router(course_router)
app.include_router(exam_router)


# --- Admin API Endpoints ---
class RoleChangeRequest(BaseModel):
    user_id: int
    new_role: str  # 'student', 'teacher', or 'admin'

@app.get("/admin/users", tags=["Admin Management"])
def list_users(db: Session = Depends(get_db), current_admin: User = Depends(require_admin)):
    """Fetch all registered users (Protected: Admin Only)"""
    users = db.query(User).all()
    return [{"id": u.id, "name": u.name, "national_code": u.national_code, "role": u.role} for u in users]

@app.put("/admin/change-role", tags=["Admin Management"])
def change_user_role(payload: RoleChangeRequest, db: Session = Depends(get_db), current_admin: User = Depends(require_admin)):
    """Modify any user's system role (Protected: Admin Only)"""
    if payload.new_role not in ("student", "teacher", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role type assignment.")

    target_user = db.query(User).filter(User.id == payload.user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    target_user.role = payload.new_role
    db.commit()
    return {"status": "success", "detail": f"Updated {target_user.name} to {payload.new_role}."}


# --- Frontend Page Serving Routes ---

@app.get("/", include_in_schema=False)
def index():
    return FileResponse("./static/index.html")

@app.get("/admin", include_in_schema=False)
def admin_page():
    return FileResponse("./static/admin.html")

@app.get("/courses-page", include_in_schema=False)
def courses_page():
    return FileResponse("./static/course.html")

@app.get("/teacher-exam-page", include_in_schema=False)
def teacher_exam_page():
    return FileResponse("./static/teacher-exam.html")

@app.get("/student-exam-page", include_in_schema=False)
def student_exam_page():
    return FileResponse("./static/student-exam.html")

@app.get("/auth/admin-status", tags=["auth"], include_in_schema=True)
def get_admin_status(db: Session = Depends(get_db)):
    """Returns True if the admin is still using the default password '123'"""
    admin_user = db.query(User).filter(User.national_code == "admin").first()
    if admin_user and verify_password("123", admin_user.hashed_password):
        return {"is_default": True}
    return {"is_default": False}

class ChangePasswordRequest(BaseModel):
    new_password: str

@app.put("/admin/change-password", tags=["Admin Management"])
def change_admin_password(payload: ChangePasswordRequest, db: Session = Depends(get_db), current_admin: User = Depends(require_admin)):
    """Allows the logged-in admin to update their password"""
    if len(payload.new_password) < 3:
        raise HTTPException(status_code=400, detail="Password must be at least 3 characters long.")

    # current_admin is fetched directly from the secure dependency token
    current_admin.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "success", "detail": "Password updated successfully! The warning will now disappear."}
