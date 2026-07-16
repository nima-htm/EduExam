const token = localStorage.getItem("token");
const user = JSON.parse(localStorage.getItem("user") || "null");
if (!token || !user) {
    window.location.href = "/";
}

const params = new URLSearchParams(location.search);
const API = "";
const hdrs = (json = true) => ({
    Authorization: `Bearer ${token}`,
    ...(json ? { "Content-Type": "application/json" } : {}),
});

let sessionId = null;
let examId = params.get("exam_id") ? parseInt(params.get("exam_id")) : null;
let timerInterval = null;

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

// ── Anti-cheat listeners ───────────────────────────────
async function sendCheatSignal(event) {
    if (!sessionId) return;
    try {
        const r = await fetch(`${API}/exam/session/${sessionId}/cheat-signal`, {
            method: "POST",
            headers: hdrs(),
            body: JSON.stringify({ event }),
        });
        const d = await r.json();
        if (r.ok) toast(d.warning, d.is_flagged);
    } catch (_) {}
}
document.addEventListener("visibilitychange", () => {
    if (document.hidden) sendCheatSignal("tab_switch");
});
document.addEventListener("copy", () => sendCheatSignal("copy"));
window.addEventListener("blur", () => sendCheatSignal("blur"));

// ── Timer ──────────────────────────────────────────────
function startTimer(remainingSeconds) {
    const display = document.getElementById("timerDisplay");
    display.style.display = "block";
    let rem = remainingSeconds;
    const tick = () => {
        const m = String(Math.floor(rem / 60)).padStart(2, "0");
        const s = String(rem % 60).padStart(2, "0");
        display.textContent = `${m}:${s}`;
        display.className = rem <= 60 ? "urgent" : "";
        if (rem <= 0) {
            clearInterval(timerInterval);
            submitExam();
            return;
        }
        rem--;
    };
    tick();
    timerInterval = setInterval(tick, 1000);
}

// ── Start exam ─────────────────────────────────────────
async function startExam() {
    const r = await fetch(`${API}/exam/${examId}/start`, {
        method: "POST",
        headers: hdrs(),
    });
    const data = await r.json();
    if (!r.ok) {
        alert(data.detail || "Failed to start exam");
        return;
    }
    sessionId = data.id;

    const timeRes = await fetch(`${API}/exam/session/${sessionId}/time`, {
        headers: hdrs(),
    });
    const timeData = await timeRes.json();

    const qRes = await fetch(`${API}/exam/${examId}/questions`, {
        headers: hdrs(),
    });
    const questions = await qRes.json();

    document.getElementById("startPanel").style.display = "none";
    document.getElementById("examPanel").style.display = "block";
    document.getElementById("questionsContainer").innerHTML = questions
        .map((q, i) => buildStudentQ(q, i + 1))
        .join("");

    startTimer(timeData.remaining_seconds);
}

function esc(s) {
    return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function buildStudentQ(q, num) {
    let input = "";
    if (q.type === "choice" && q.options) {
        input = q.options
            .map(
                (opt) =>
                    `<label class="choice-label"><input type="radio" name="q${q.id}" value="${esc(opt)}" /> ${esc(opt)}</label>`,
            )
            .join("");
    } else if (q.type === "file") {
        input = `<input type="file" id="file_q${q.id}" />`;
    } else {
        input = `<textarea id="ans_${q.id}" placeholder="Your answer..."></textarea>`;
    }
    return `<div class="q-block" data-qid="${q.id}" data-type="${q.type}">
      <p class="q-prompt">${num}. ${esc(q.prompt)}<span class="q-type-badge">${q.type}</span></p>
      ${input}
    </div>`;
}

// ── Submit exam ────────────────────────────────────────
async function submitExam() {
    clearInterval(timerInterval);
    document.getElementById("timerDisplay").style.display = "none";
    for (const block of document.querySelectorAll(".q-block")) {
        const qid = parseInt(block.dataset.qid);
        const type = block.dataset.type;
        if (type === "file") {
            const fi = block.querySelector("input[type=file]");
            if (fi && fi.files[0]) {
                const fd = new FormData();
                fd.append("file", fi.files[0]);
                fd.append("question_id", qid);
                await fetch(`${API}/exam/session/${sessionId}/answer/file`, {
                    method: "POST",
                    headers: hdrs(false),
                    body: fd,
                });
            }
        } else if (type === "choice") {
            const sel = block.querySelector(`input[name="q${qid}"]:checked`);
            if (sel)
                await fetch(`${API}/exam/session/${sessionId}/answer`, {
                    method: "POST",
                    headers: hdrs(),
                    body: JSON.stringify({ question_id: qid, value: sel.value }),
                });
        } else {
            const ta = block.querySelector("textarea");
            if (ta && ta.value.trim())
                await fetch(`${API}/exam/session/${sessionId}/answer`, {
                    method: "POST",
                    headers: hdrs(),
                    body: JSON.stringify({ question_id: qid, value: ta.value }),
                });
        }
    }
    await fetch(`${API}/exam/session/${sessionId}/submit`, {
        method: "POST",
        headers: hdrs(),
    });
    document.getElementById("examPanel").style.display = "none";
    document.getElementById("successPanel").style.display = "block";
}

// ── Init ───────────────────────────────────────────────
if (!examId) examId = parseInt(prompt("Enter Exam ID:") || "0");
if (examId) {
    document.getElementById("startPanel").style.display = "block";
    document.getElementById("startMsg").textContent =
        `Ready to start Exam #${examId}?`;
}
