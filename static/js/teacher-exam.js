const token = localStorage.getItem("token");
const user = JSON.parse(localStorage.getItem("user") || "null");
if (!token || !user) {
    window.location.href = "/";
}
if (user && user.role !== "teacher") {
    window.location.href = "/courses-page";
}

const API = "";
const hdrs = () => ({
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
});

let createdExamId = null;
let createdAutoCheck = true;
let createdQuestions = [];
let examsCache = [];

// ── Toast ──────────────────────────────────────────────
function toast(msg, flagged = false) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = "toast" + (flagged ? " flagged" : "");
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(() => {
        el.style.display = "none";
    }, 5000);
}

// ── Escaping helpers ───────────────────────────────────
function esc(s) {
    return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}
function escAttr(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

// ── Datetime helpers (UTC <-> local datetime-local) ────
function fromLocalInput(val) {
    if (!val) return null;
    return new Date(val).toISOString();
}
function asUtc(iso) {
    return /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "Z";
}
function toLocalInput(iso) {
    if (!iso) return "";
    const d = new Date(asUtc(iso));
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
        d.getDate(),
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function toLocalDate(iso) {
    if (!iso) return "";
    const d = new Date(asUtc(iso));
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fmt(iso) {
    if (!iso) return "—";
    const d = new Date(asUtc(iso));
    return (
        d.toLocaleDateString() +
        " " +
        d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
}

// ── Tabs ───────────────────────────────────────────────
function tTab(name) {
    const order = ["create", "exams", "history"];
    document
        .querySelectorAll(".t-tab")
        .forEach((t, i) => t.classList.toggle("active", order[i] === name));
    document
        .querySelectorAll(".t-pane")
        .forEach((p) => p.classList.toggle("active", p.id === `tPane-${name}`));
    if (name === "exams") loadExams();
    if (name === "history") loadExamPicker();
}

// ══════════════════ CREATE WIZARD ══════════════════════
function updateAutoCheckHint() {
    const on = document.getElementById("examAutoCheck").checked;
    document.getElementById("autoCheckHint").textContent = on
        ? "Only 4-choice questions can be added; they are scored automatically."
        : "All question types allowed (text/file/choice); you score them manually.";
}

function populateQTypes(autoCheck) {
    const sel = document.getElementById("qType");
    sel.innerHTML = autoCheck
        ? `<option value="choice">Choice (4 options)</option>`
        : `<option value="text">Text</option>
           <option value="choice">Choice (4 options)</option>
           <option value="file">File Upload</option>`;
    toggleOptions();
}

function gotoStep(n) {
    for (let i = 1; i <= 3; i++) {
        document
            .getElementById(`wstep-${i}`)
            .classList.toggle("active", i === n);
        const ind = document.getElementById(`step-ind-${i}`);
        ind.classList.toggle("active", i === n);
        ind.classList.toggle("done", i < n);
    }
    if (n === 3) buildReviewSummary();
}

async function createExamStep() {
    const title = document.getElementById("examTitle").value.trim();
    const duration = parseInt(document.getElementById("examDuration").value);
    if (!title || !duration) {
        alert("Title and duration are required");
        return;
    }
    const auto_check = document.getElementById("examAutoCheck").checked;
    const available_from = fromLocalInput(
        document.getElementById("examFrom").value,
    );
    const available_until = fromLocalInput(
        document.getElementById("examUntil").value,
    );
    if (
        available_from &&
        available_until &&
        new Date(available_from) >= new Date(available_until)
    ) {
        alert("Available Until must be after Available From");
        return;
    }
    const r = await fetch(`${API}/exam/`, {
        method: "POST",
        headers: hdrs(),
        body: JSON.stringify({
            title,
            duration_minutes: duration,
            auto_check,
            available_from,
            available_until,
        }),
    });
    const d = await r.json();
    if (!r.ok) {
        alert(d.detail || "Failed to create exam");
        return;
    }
    createdExamId = d.id;
    createdAutoCheck = d.auto_check;
    createdQuestions = [];
    populateQTypes(createdAutoCheck);
    document.getElementById("questionList").innerHTML = "";
    document.getElementById("examInfo").innerHTML =
        `Exam <strong>#${d.id}</strong> "${esc(d.title)}" created — share the ID with students.` +
        (createdAutoCheck
            ? " Auto-check is ON: add 4-choice questions only."
            : " Manual scoring: add any question type.");
    gotoStep(2);
}

function toggleOptions() {
    const type = document.getElementById("qType").value;
    document.getElementById("optionsBlock").style.display =
        type === "choice" ? "block" : "none";
}

async function addQuestion() {
    const type = document.getElementById("qType").value;
    const prompt = document.getElementById("qPrompt").value.trim();
    if (!prompt) {
        alert("Prompt required");
        return;
    }
    let options = null,
        correct_answer = null;
    if (type === "choice") {
        options = Array.from(document.querySelectorAll("#optionsList input"))
            .map((i) => i.value.trim())
            .filter(Boolean);
        if (options.length < 2) {
            alert("Add at least 2 options");
            return;
        }
        correct_answer =
            document.getElementById("qCorrect").value.trim() || null;
        if (createdAutoCheck && !correct_answer) {
            alert("Auto-check questions require a correct answer");
            return;
        }
    }
    const r = await fetch(`${API}/exam/${createdExamId}/questions`, {
        method: "POST",
        headers: hdrs(),
        body: JSON.stringify({ type, prompt, options, correct_answer }),
    });
    const d = await r.json();
    if (!r.ok) {
        alert(d.detail || "Failed to add question");
        return;
    }
    document.getElementById("qPrompt").value = "";
    document.getElementById("qCorrect").value = "";
    document
        .querySelectorAll("#optionsList input")
        .forEach((i) => (i.value = ""));
    createdQuestions.push(d);
    appendQuestionCard(d);
}

function appendQuestionCard(q) {
    const list = document.getElementById("questionList");
    const div = document.createElement("div");
    div.className = "q-card";
    div.id = `qcard-${q.id}`;
    div.innerHTML = buildQCard(q);
    list.appendChild(div);
}

function buildQCard(q) {
    const optText = q.options ? q.options.join(", ") : "—";
    const correct = q.correct_answer
        ? `<span class="badge badge-green">✓ ${esc(q.correct_answer)}</span>`
        : "";
    return `
      <div class="q-card-header">
        <div>
          <strong>Q${q.id}:</strong> ${esc(q.prompt)}
          <div class="q-card-meta"><span class="badge badge-blue">${q.type}</span> ${q.type === "choice" ? `Options: ${esc(optText)}` : ""} ${correct}</div>
        </div>
        <button class="btn btn-ghost btn-sm" onclick="toggleEdit(${q.id})">Edit</button>
      </div>
      <div class="q-edit-form" id="qedit-${q.id}">
        <div class="form-row">
          <div>
            <label class="form-label">Prompt</label>
            <input class="form-input" id="ep-${q.id}" value="${escAttr(q.prompt)}" />
          </div>
          ${
              q.type === "choice"
                  ? `
          <div>
            <label class="form-label">Options (comma-separated)</label>
            <input class="form-input" id="eo-${q.id}" value="${escAttr((q.options || []).join(", "))}" />
          </div>
          <div>
            <label class="form-label">Correct Answer</label>
            <input class="form-input" id="ec-${q.id}" value="${escAttr(q.correct_answer || "")}" placeholder="Exact text of correct option" />
          </div>`
                  : ""
          }
          <div>
            <button class="btn btn-primary btn-sm" onclick="saveEdit(${q.id}, '${q.type}')">Save</button>
            <button class="btn btn-ghost btn-sm" style="margin-left:.4rem" onclick="toggleEdit(${q.id})">Cancel</button>
          </div>
        </div>
      </div>`;
}

function toggleEdit(qid) {
    const ef = document.getElementById(`qedit-${qid}`);
    ef.style.display = ef.style.display === "block" ? "none" : "block";
}

async function saveEdit(qid, type) {
    const prompt = document.getElementById(`ep-${qid}`).value.trim();
    const body = { prompt };
    if (type === "choice") {
        const optsRaw = document.getElementById(`eo-${qid}`).value;
        body.options = optsRaw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        body.correct_answer =
            document.getElementById(`ec-${qid}`).value.trim() || null;
    }
    const r = await fetch(`${API}/exam/questions/${qid}`, {
        method: "PUT",
        headers: hdrs(),
        body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) {
        alert(d.detail || "Save failed");
        return;
    }
    document.getElementById(`qcard-${qid}`).innerHTML = buildQCard(d);
}

function buildReviewSummary() {
    const el = document.getElementById("reviewSummary");
    const title = document.getElementById("examTitle").value.trim();
    const cnt = createdQuestions.length;
    el.innerHTML =
        `<div class="info-box">Exam "<strong>${esc(title)}</strong>" — ${cnt} question(s).` +
        (createdAutoCheck ? " Auto-checked (4-choice)." : " Manual scoring.") +
        `</div>` +
        (cnt
            ? createdQuestions
                  .map(
                      (q, i) =>
                          `<div class="q-card"><strong>Q${i + 1}:</strong> ${esc(q.prompt)} <span class="badge badge-blue">${q.type}</span></div>`,
                  )
                  .join("")
            : '<p class="empty">No questions added yet — go back to add some.</p>');
}

function finishWizard() {
    // reset wizard for the next exam
    document.getElementById("examTitle").value = "";
    document.getElementById("examDuration").value = "";
    document.getElementById("examFrom").value = "";
    document.getElementById("examUntil").value = "";
    document.getElementById("examAutoCheck").checked = true;
    document.getElementById("questionList").innerHTML = "";
    createdExamId = null;
    createdQuestions = [];
    gotoStep(1);
    toast("Exam saved.");
    tTab("exams");
}

// ══════════════════ MY EXAMS ═══════════════════════════
async function loadExams() {
    const r = await fetch(`${API}/exam/`, { headers: hdrs() });
    const data = await r.json();
    examsCache = r.ok ? data : [];
    const el = document.getElementById("examsList");
    if (!examsCache.length) {
        el.innerHTML = '<p class="empty">No exams yet. Create one above.</p>';
        return;
    }
    el.innerHTML = examsCache.map(buildExamRow).join("");
}

function scheduleText(e) {
    if (!e.available_from && !e.available_until) return "Open anytime";
    return `${e.available_from ? fmt(e.available_from) : "—"} → ${e.available_until ? fmt(e.available_until) : "—"}`;
}

function buildExamRow(e) {
    return `<div class="exam-row" id="examrow-${e.id}">
      <div class="exam-row-header">
        <div>
          <strong>#${e.id} — ${esc(e.title)}</strong>
          <div class="exam-row-meta">
            <span class="badge badge-gray">${e.duration_minutes} min</span>
            <span class="badge ${e.auto_check ? "badge-blue" : "badge-gray"}">${e.auto_check ? "Auto-check" : "Manual"}</span>
            <span>${scheduleText(e)}</span>
          </div>
        </div>
        <div style="display:flex;gap:.4rem">
          <button class="btn btn-ghost btn-sm" onclick="manageQuestions(${e.id})">Questions</button>
          <button class="btn btn-ghost btn-sm" onclick="toggleExamEdit(${e.id})">Edit</button>
        </div>
      </div>
      <div class="exam-edit-form" id="examedit-${e.id}">
        <div class="form-row">
          <div>
            <label class="form-label">Title</label>
            <input class="form-input" id="ee-title-${e.id}" value="${escAttr(e.title)}" />
          </div>
          <div>
            <label class="form-label">Duration (minutes)</label>
            <input class="form-input" type="number" min="1" id="ee-dur-${e.id}" value="${e.duration_minutes}" />
          </div>
          <div class="checkbox-row">
            <input type="checkbox" id="ee-auto-${e.id}" ${e.auto_check ? "checked" : ""} />
            <label for="ee-auto-${e.id}">Auto-check answers (4-choice only)</label>
          </div>
          <div>
            <label class="form-label">Available From</label>
            <input class="form-input" type="datetime-local" id="ee-from-${e.id}" value="${toLocalInput(e.available_from)}" />
          </div>
          <div>
            <label class="form-label">Available Until</label>
            <input class="form-input" type="datetime-local" id="ee-until-${e.id}" value="${toLocalInput(e.available_until)}" />
          </div>
          <div>
            <button class="btn btn-primary btn-sm" onclick="saveExamEdit(${e.id})">Save</button>
            <button class="btn btn-ghost btn-sm" style="margin-left:.4rem" onclick="toggleExamEdit(${e.id})">Cancel</button>
          </div>
        </div>
      </div>
    </div>`;
}

function toggleExamEdit(id) {
    const ef = document.getElementById(`examedit-${id}`);
    ef.style.display = ef.style.display === "block" ? "none" : "block";
}

async function saveExamEdit(id) {
    const title = document.getElementById(`ee-title-${id}`).value.trim();
    const duration = parseInt(document.getElementById(`ee-dur-${id}`).value);
    const auto_check = document.getElementById(`ee-auto-${id}`).checked;
    const available_from = fromLocalInput(
        document.getElementById(`ee-from-${id}`).value,
    );
    const available_until = fromLocalInput(
        document.getElementById(`ee-until-${id}`).value,
    );
    if (
        available_from &&
        available_until &&
        new Date(available_from) >= new Date(available_until)
    ) {
        alert("Available Until must be after Available From");
        return;
    }
    const r = await fetch(`${API}/exam/${id}`, {
        method: "PUT",
        headers: hdrs(),
        body: JSON.stringify({
            title,
            duration_minutes: duration,
            auto_check,
            available_from,
            available_until,
        }),
    });
    const d = await r.json();
    if (!r.ok) {
        alert(d.detail || "Save failed");
        return;
    }
    toast("Exam updated.");
    loadExams();
}

async function manageQuestions(id) {
    const exam = examsCache.find((e) => e.id === id);
    if (!exam) return;
    createdExamId = exam.id;
    createdAutoCheck = exam.auto_check;
    createdQuestions = [];
    populateQTypes(createdAutoCheck);
    document.getElementById("examInfo").innerHTML =
        `Managing questions for Exam <strong>#${exam.id}</strong> "${esc(exam.title)}".` +
        (createdAutoCheck
            ? " Auto-check ON: 4-choice only."
            : " Manual scoring: any type.");
    const r = await fetch(`${API}/exam/${exam.id}/questions`, {
        headers: hdrs(),
    });
    const qs = r.ok ? await r.json() : [];
    document.getElementById("questionList").innerHTML = "";
    qs.forEach((q) => {
        createdQuestions.push(q);
        appendQuestionCard(q);
    });
    tTab("create");
    gotoStep(2);
}

// ══════════════════ SUBMISSIONS ════════════════════════
async function loadExamPicker() {
    const r = await fetch(`${API}/exam/`, { headers: hdrs() });
    const data = await r.json();
    examsCache = r.ok ? data : [];
    renderExamPicker();
}

function renderExamPicker() {
    const nameQ = document
        .getElementById("histSearchName")
        .value.trim()
        .toLowerCase();
    const dateQ = document.getElementById("histSearchDate").value; // YYYY-MM-DD or ""
    const filtered = examsCache.filter((e) => {
        const nameOk = !nameQ || e.title.toLowerCase().includes(nameQ);
        const dateOk =
            !dateQ ||
            toLocalDate(e.available_from) === dateQ ||
            toLocalDate(e.created_at) === dateQ;
        return nameOk && dateOk;
    });
    const el = document.getElementById("examPicker");
    if (!filtered.length) {
        el.innerHTML = '<p class="empty">No exams match your search.</p>';
        return;
    }
    el.innerHTML = filtered
        .map(
            (e) => `<div class="exam-row">
        <div class="exam-row-header">
          <div>
            <strong>#${e.id} — ${esc(e.title)}</strong>
            <div class="exam-row-meta">
              <span class="badge badge-gray">Created ${fmt(e.created_at)}</span>
              <span>${scheduleText(e)}</span>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="openSessions(${e.id}, '${escAttr(e.title).replace(/'/g, "\\'")}')">View results</button>
        </div>
      </div>`,
        )
        .join("");
}

async function openSessions(examId, title) {
    closeReview();
    const r = await fetch(`${API}/exam/${examId}/sessions`, {
        headers: hdrs(),
    });
    const data = await r.json();
    const panel = document.getElementById("sessionsPanel");
    const content = document.getElementById("historyContent");
    document.getElementById("sessionsTitle").textContent =
        `Results — ${title}`;
    panel.style.display = "block";
    if (!r.ok) {
        content.innerHTML = `<p class="empty">${data.detail || "Error loading sessions"}</p>`;
        return;
    }
    if (!data.length) {
        content.innerHTML =
            '<p class="empty">No submissions yet for this exam.</p>';
        return;
    }
    content.innerHTML = `
      <table>
        <thead><tr><th>Student</th><th>National Code</th><th>Started</th><th>Submitted</th><th>Score</th><th>Flag</th><th></th></tr></thead>
        <tbody>${data
            .map(
                (s) => `
          <tr>
            <td>${esc(s.student_name)}</td>
            <td>${esc(s.student_national_code)}</td>
            <td>${fmt(s.started_at)}</td>
            <td>${s.submitted_at ? fmt(s.submitted_at) : '<span class="badge badge-gray">In progress</span>'}</td>
            <td>${s.total_scoreable > 0 ? `<span class="badge badge-blue">${s.auto_score}/${s.total_scoreable}</span>` : '<span class="badge badge-gray">—</span>'}</td>
            <td>${s.is_flagged ? '<span class="badge badge-red">Flagged</span>' : '<span class="badge badge-green">Clean</span>'}</td>
            <td><button class="btn btn-ghost btn-sm" onclick="loadReview(${s.id}, '${escAttr(s.student_name).replace(/'/g, "\\'")}')">Review</button></td>
          </tr>`,
            )
            .join("")}
        </tbody>
      </table>`;
}

function closeSessions() {
    document.getElementById("sessionsPanel").style.display = "none";
    document.getElementById("historyContent").innerHTML = "";
    closeReview();
}

async function loadReview(sid, name) {
    const r = await fetch(`${API}/exam/session/${sid}/review`, {
        headers: hdrs(),
    });
    const d = await r.json();
    if (!r.ok) {
        alert(d.detail || "Failed to load review");
        return;
    }
    document.getElementById("reviewTitle").textContent = `Review: ${name}`;
    document.getElementById("reviewPanel").style.display = "block";
    document.getElementById("reviewContent").innerHTML = d.answers
        .map((a) => {
            let cls = "neutral";
            if (a.is_correct === true) cls = "correct";
            if (a.is_correct === false) cls = "wrong";
            return `<div class="ans-block ${cls}">
        <div class="ans-prompt">${esc(a.prompt)} <span class="badge badge-blue">${a.type}</span></div>
        <div class="ans-row">Student: <span>${esc(a.student_answer ?? "(no answer)")}</span></div>
        ${a.correct_answer != null ? `<div class="ans-row">Correct: <span style="color:#276749">${esc(a.correct_answer)}</span></div>` : ""}
        ${a.is_correct === true ? '<div class="ans-row" style="color:#276749">✓ Correct</div>' : ""}
        ${a.is_correct === false ? '<div class="ans-row" style="color:#c53030">✗ Incorrect</div>' : ""}
      </div>`;
        })
        .join("");
    document
        .getElementById("reviewPanel")
        .scrollIntoView({ behavior: "smooth" });
}

function closeReview() {
    document.getElementById("reviewPanel").style.display = "none";
    document.getElementById("reviewContent").innerHTML = "";
}

// ── Init ───────────────────────────────────────────────
updateAutoCheckHint();
populateQTypes(true);
