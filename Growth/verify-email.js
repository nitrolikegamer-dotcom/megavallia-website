
document.addEventListener("DOMContentLoaded", () => {
  const AUTH_API = "https://megavallia.onrender.com/api/auth";
  const email = sessionStorage.getItem("gh_pending_verification_email");
  const form = document.getElementById("verifyForm");
  const resend = document.getElementById("resendCode");
  const notice = document.getElementById("notice");

  if (!email) {
    GH.message(notice, "No pending registration found. Please register first.", true);
    form.querySelector("button").disabled = true;
    resend.disabled = true;
    return;
  }

  async function api(path, body) {
    const response = await fetch(`${AUTH_API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const button = form.querySelector("button");
    button.disabled = true;

    try {
      const code = document.getElementById("verificationCode").value.trim();

      await api("/verification/verify", { email, code });

      sessionStorage.removeItem("gh_pending_verification_email");

      GH.message(notice, "Email verified successfully. Please log in.");

      setTimeout(() => {
        location.href = "login.html";
      }, 1200);

    } catch (err) {
      GH.message(notice, err.message || "Verification failed.", true);
    } finally {
      button.disabled = false;
    }
  });

  resend.addEventListener("click", async () => {
    resend.disabled = true;

    try {
      await api("/verification/request", { email });
      GH.message(notice, "A new verification code has been sent.");
    } catch (err) {
      GH.message(notice, err.message || "Could not resend code.", true);
    } finally {
      resend.disabled = false;
    }
  });
});
        
