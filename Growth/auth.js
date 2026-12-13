
document.addEventListener("DOMContentLoaded", () => {
  const login = document.getElementById("loginForm");
  const reg = document.getElementById("registerForm");
  const notice = document.getElementById("notice");

  const AUTH_API = "https://megavallia.onrender.com/api/auth";

  async function api(path, body) {
    const response = await fetch(`${AUTH_API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("The server returned an invalid response. Please try again.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  if (login) {
    login.addEventListener("submit", async (e) => {
      e.preventDefault();

      const btn = login.querySelector("button");
      btn.disabled = true;

      try {
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        const { error } = await gh.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        GH.message(notice, "Signed in. Opening your dashboard…");
        location.href = "choose-role.html";

      } catch (err) {
        GH.message(notice, err.message || "Login failed.", true);
      } finally {
        btn.disabled = false;
      }
    });
  }

  if (reg) {
    reg.addEventListener("submit", async (e) => {
      e.preventDefault();

      const btn = reg.querySelector("button");
      btn.disabled = true;

      try {
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        // Create the account using the shared Megavallia identity.
        const { data, error } = await gh.auth.signUp({
          email,
          password
        });

        if (error) throw error;

        if (!data.user) {
          throw new Error("Account creation failed. Please try again.");
        }

        // Clear any automatically-created session.
        if (data.session) {
          await gh.auth.signOut();
        }

        // Request the six-digit verification code through Resend.
        await api("/verification/request", { email });

        sessionStorage.setItem(
          "gh_pending_verification_email",
          email
        );

        GH.message(
          notice,
          "Verification code sent. Opening verification…"
        );

        location.href = "verify-email.html";

      } catch (err) {
        GH.message(
          notice,
          err.message || "Registration failed.",
          true
        );
      } finally {
        btn.disabled = false;
      }
    });
  }
});
          
