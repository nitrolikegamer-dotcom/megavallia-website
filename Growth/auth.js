
document.addEventListener("DOMContentLoaded", () => {
  const login = document.getElementById("loginForm");
  const reg = document.getElementById("registerForm");
  const notice = document.getElementById("notice");

  const AUTH_API = "https://megavallia.onrender.com/api/auth";

  async function requestCode(email) {
    const response = await fetch(
      `${AUTH_API}/verification/request`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not send verification code.");
    }

    return data;
  }

  async function verifyCode(email, code) {
    const response = await fetch(
      `${AUTH_API}/verification/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Email verification failed.");
    }

    return data;
  }

  async function submit(form, mode) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const btn = form.querySelector("button");
      btn.disabled = true;

      try {
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        if (mode === "login") {
          const result = await gh.auth.signInWithPassword({
            email,
            password
          });

          if (result.error) throw result.error;

          GH.message(notice, "Signed in. Opening your dashboard…");
          location.href = "choose-role.html";
          return;
        }

        // Register using the existing Megavallia Supabase account.
        const result = await gh.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: location.origin + "/login.html"
          }
        });

        if (result.error) throw result.error;

        // Do not create a second account if this email already exists.
        if (!result.data.user || result.data.session) {
          throw new Error(
            "Registration could not be completed. Please try logging in."
          );
        }

        // Prevent an unverified signup session from remaining active.
        await gh.auth.signOut();

        await requestCode(email);

        // Keep the email for the verification form.
        sessionStorage.setItem("gh_pending_verification_email", email);

        GH.message(
          notice,
          "Account created. A six-digit verification code has been sent to your email."
        );

        // The verification page will be added separately.
        location.href = "verify-email.html";

      } catch (err) {
        GH.message(
          notice,
          err.message || "Could not authenticate.",
          true
        );
      } finally {
        btn.disabled = false;
      }
    });
  }

  if (login) submit(login, "login");
  if (reg) submit(reg, "register");
});
       
