const API = "";

function showTab(tab) {
    document.getElementById("loginForm").style.display =
        tab === "login" ? "flex" : "none";
    document.getElementById("registerForm").style.display =
        tab === "register" ? "flex" : "none";
    document
        .querySelectorAll(".tab")
        .forEach((t, i) =>
            t.classList.toggle("active", (i === 0) === (tab === "login")),
        );
    showMsg("", "");
}

function showMsg(text, type) {
    const el = document.getElementById("msg");
    el.textContent = text;
    el.className = "msg " + type;
    el.style.display = text ? "block" : "none";
}

async function doLogin(e) {
    e.preventDefault();

    // FIX: Format payload as URLSearchParams for OAuth2PasswordRequestForm matching
    const formData = new URLSearchParams();
    formData.append("username", document.getElementById("l_code").value); // Map national_code or 'admin' to username
    formData.append("password", document.getElementById("l_pass").value);

    const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData,
    });

    const data = await res.json();
    if (!res.ok) {
        showMsg(data.detail || "Login failed", "error");
        return;
    }

    localStorage.setItem("token", data.access_token);

    const me = await fetch(`${API}/auth/me`, {
        headers: { Authorization: `Bearer ${data.access_token}` },
    });
    const user = await me.json();
    localStorage.setItem("user", JSON.stringify(user));

    showMsg("Logged in! Redirecting…", "success");

    setTimeout(() => {
        // Redirection Matrix depending on Role
        if (user.role === "admin") {
            window.location.href = "/admin";
        } else {
            window.location.href = "/courses-page";
        }
    }, 800);
}

async function doRegister(e) {
    e.preventDefault();
    const res = await fetch(`${API}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: document.getElementById("r_name").value,
            national_code: document.getElementById("r_code").value,
            password: document.getElementById("r_pass").value,
            role: document.getElementById("r_role").value,
        }),
    });
    const data = await res.json();
    if (!res.ok) {
        showMsg(data.detail || "Registration failed", "error");
        return;
    }
    document.getElementById("registerForm").reset();
    showMsg("Registered! Please login.", "success");
    showTab("login");
}

// Redirect if token exists
if (localStorage.getItem("token")) {
    const cachedUser = JSON.parse(localStorage.getItem("user") || "{}");
    if (cachedUser.role === "admin") {
        window.location.href = "/admin";
    } else {
        window.location.href = "/courses-page";
    }
}

// Check if the system admin is still unsecure on page load
async function checkAdminSecurity() {
    try {
        const res = await fetch("/auth/admin-status");
        if (res.ok) {
            const data = await res.json();
            const warningEl = document.getElementById("securityWarning");
            if (data.is_default) {
                warningEl.style.display = "block";
            } else {
                warningEl.style.display = "none";
            }
        }
    } catch (err) {
        console.error("Failed to fetch admin security configuration status.", err);
    }
}

// Fire check on load execution
window.addEventListener("DOMContentLoaded", checkAdminSecurity);
