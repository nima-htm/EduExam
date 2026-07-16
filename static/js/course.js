const token = localStorage.getItem("token");
const user = JSON.parse(localStorage.getItem("user") || "null");
if (!token || !user) {
    window.location.href = "/";
}

const API = "";
const headers = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
});

document.getElementById("userName").textContent =
    user.name + " (" + user.role + ")";

function logout() {
    localStorage.clear();
    window.location.href = "/";
}

function showMsg(text, type) {
    const el = document.getElementById("msg");
    el.textContent = text;
    el.className = "msg " + type;
    el.style.display = text ? "block" : "none";
}

function courseCard(c, actions) {
    return `<div class="card">
      <div>
        <h3>${c.title}</h3>
        <span class="badge">ID: ${c.id}</span>
      </div>
      <div style="display:flex;gap:.5rem">${actions}</div>
    </div>`;
}

async function loadTeacher() {
    document.getElementById("teacherSection").style.display = "block";
    const res = await fetch(`${API}/courses/my`, { headers: headers() });
    const courses = await res.json();
    const el = document.getElementById("myCourses");
    if (!courses.length) {
        el.innerHTML = '<p class="empty">No courses yet.</p>';
        return;
    }
    el.innerHTML = courses
        .map((c) =>
            courseCard(
                c,
                `<a href="/teacher-exam-page" class="btn btn-secondary">Exams</a>`,
            ),
        )
        .join("");
}

async function loadStudent() {
    document.getElementById("studentSection").style.display = "block";
    const res = await fetch(`${API}/courses/`, { headers: headers() });
    const courses = await res.json();
    const enrollRes = await fetch(`${API}/courses/enrolled`, {
        headers: headers(),
    });
    const enrollments = await enrollRes.json();
    const enrolledIds = new Set(enrollments.map((e) => e.course_id));
    const el = document.getElementById("allCourses");
    if (!courses.length) {
        el.innerHTML = '<p class="empty">No courses available.</p>';
        return;
    }
    el.innerHTML = courses
        .map((c) => {
            const enrolled = enrolledIds.has(c.id);
            const action = enrolled
                ? `<button class="btn btn-secondary" onclick="goExam(${c.id})">Take Exam</button>`
                : `<button class="btn btn-primary" onclick="enroll(${c.id})">Enroll</button>`;
            return courseCard(c, action);
        })
        .join("");
}

async function createCourse() {
    const title = document.getElementById("newTitle").value.trim();
    if (!title) {
        showMsg("Title is required", "error");
        return;
    }
    const res = await fetch(`${API}/courses/`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ title }),
    });
    const data = await res.json();
    if (!res.ok) {
        showMsg(data.detail || "Failed to create course", "error");
        return;
    }
    document.getElementById("newTitle").value = "";
    showMsg("Course created!", "success");
    loadTeacher();
}

async function enroll(courseId) {
    const res = await fetch(`${API}/courses/${courseId}/enroll`, {
        method: "POST",
        headers: headers(),
    });
    const data = await res.json();
    if (!res.ok) {
        showMsg(data.detail || "Enrollment failed", "error");
        return;
    }
    showMsg("Enrolled successfully!", "success");
    loadStudent();
}

function goExam(courseId) {
    window.location.href = `/student-exam-page?course_id=${courseId}`;
}

if (user.role === "teacher") loadTeacher();
else loadStudent();
