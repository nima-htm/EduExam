import requests

BASE = "http://localhost:8000"


def hdrs(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


teacher_token = requests.post(
    f"{BASE}/auth/login", json={"national_code": "1234567890", "password": "secret"}
).json()["access_token"]
student_token = requests.post(
    f"{BASE}/auth/login", json={"national_code": "0987654321", "password": "secret"}
).json()["access_token"]

print("=== Create course ===")
r = requests.post(
    f"{BASE}/courses/", json={"title": "Python 101"}, headers=hdrs(teacher_token)
)
print(r.status_code, r.json())
course_id = r.json()["id"]

print("=== Enroll student ===")
r = requests.post(f"{BASE}/courses/{course_id}/enroll", headers=hdrs(student_token))
print(r.status_code, r.json())

print("=== Create exam ===")
r = requests.post(
    f"{BASE}/exam/",
    json={"title": "Midterm", "duration_minutes": 60},
    headers=hdrs(teacher_token),
)
print(r.status_code, r.json())
exam_id = r.json()["id"]

print("=== Add choice question ===")
r = requests.post(
    f"{BASE}/exam/{exam_id}/questions",
    json={"type": "choice", "prompt": "What is 2+2?", "options": ["3", "4", "5"]},
    headers=hdrs(teacher_token),
)
print(r.status_code, r.json())
q1 = r.json()["id"]

print("=== Add text question ===")
r = requests.post(
    f"{BASE}/exam/{exam_id}/questions",
    json={"type": "text", "prompt": "Explain Python GIL."},
    headers=hdrs(teacher_token),
)
print(r.status_code, r.json())
q2 = r.json()["id"]

print("=== Start session ===")
r = requests.post(f"{BASE}/exam/{exam_id}/start", headers=hdrs(student_token))
print(r.status_code, r.json())
session_id = r.json()["id"]

print("=== Submit answers ===")
r = requests.post(
    f"{BASE}/exam/session/{session_id}/answer",
    json={"question_id": q1, "value": "4"},
    headers=hdrs(student_token),
)
print(r.status_code, r.json())
r = requests.post(
    f"{BASE}/exam/session/{session_id}/answer",
    json={"question_id": q2, "value": "GIL prevents true multi-threading."},
    headers=hdrs(student_token),
)
print(r.status_code, r.json())

print("=== Cheat signals ===")
for evt in ["tab_switch", "copy", "blur", "tab_switch"]:
    r = requests.post(
        f"{BASE}/exam/session/{session_id}/cheat-signal",
        json={"event": evt},
        headers=hdrs(student_token),
    )
    print(r.status_code, r.json())

print("=== Submit exam ===")
r = requests.post(
    f"{BASE}/exam/session/{session_id}/submit", headers=hdrs(student_token)
)
print(r.status_code, r.json())
