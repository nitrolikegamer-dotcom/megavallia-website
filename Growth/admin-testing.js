
document.addEventListener("DOMContentLoaded", async () => {
  const applicationsRoot = document.getElementById("testingApplications");
  const submissionsRoot = document.getElementById("testingSubmissions");
  const notice = document.getElementById("notice");

  if (!applicationsRoot || !submissionsRoot) return;

  const API_BASE = (
    window.GROWTH_CONFIG?.API_BASE_URL ||
    "https://megavallia.onrender.com"
  ).replace(/\/$/, "");

  const escape = value => GH.escape(String(value ?? ""));

  let projectMap = {};

  async function apiRequest(path, options = {}) {
    const { data, error } = await gh.auth.getSession();

    if (error) throw error;

    const token = data.session?.access_token;

    if (!token) {
      throw new Error("Your login session has expired. Please log in again.");
    }

    const response = await fetch(API_BASE + path, {
      ...options,

      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token,
        ...(options.headers || {})
      }
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.error || "The request failed.");
    }

    return result;
  }

  function showError(root, error) {
    root.innerHTML = `
      <article class="card">
        <p class="muted">
          ${escape(error.message || "Could not load information.")}
        </p>
      </article>
    `;
  }

  function localDate(value) {
    if (!value) return "Not specified";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Invalid date"
      : date.toLocaleString();
  }

  async function loadProjectMap() {
    const { data, error } = await gh
      .from("growth_hub_projects")
      .select("id,title,category,status,reward_amount,reward_currency,website_url");

    if (error) throw error;

    projectMap = Object.fromEntries(
      (data || []).map(project => [project.id, project])
    );
  }

  // =========================================
  // LOAD APPLICATIONS
  // =========================================

  async function loadApplications() {
    applicationsRoot.textContent = "Loading applications…";

    try {
      const result = await apiRequest(
        "/api/growth-hub/admin/applications"
      );

      const applications = result.applications || [];

      if (!applications.length) {
        applicationsRoot.textContent = "No applications found.";
        return;
      }

      applicationsRoot.innerHTML = applications.map(application => {
        const project = projectMap[application.project_id];

        const canAssign =
          application.status === "pending" &&
          project?.status === "approved" &&
          Boolean(project?.website_url);

        return `
          <article class="card">

            <span class="tag">
              ${escape(application.status)}
            </span>

            <h3>
              ${escape(project?.title || "Project unavailable")}
            </h3>

            <p class="small">
              Category: ${escape(project?.category || "Unknown")}
            </p>

            <p>
              Earner ID:
              <br>
              <strong>${escape(application.earner_id)}</strong>
            </p>

            <p>
              Application ID:
              <br>
              <span class="small">${escape(application.id)}</span>
            </p>

            <p>
              Application message:
              <br>
              ${escape(application.message || "No message supplied")}
            </p>

            <p class="small">
              Applied: ${escape(localDate(application.created_at))}
            </p>

            <p>
              Project reward:
              ${escape(project?.reward_currency || "")}
              ${escape(project?.reward_amount ?? "Not available")}
            </p>

            ${
              !project
                ? `<p class="small">Project information unavailable.</p>`
                : ""
            }

            ${
              project && project.status !== "approved"
                ? `<p class="small">Project must be approved before assignment.</p>`
                : ""
            }

            ${
              canAssign
                ? `
                  <hr>

                  <h4>Assign this tester</h4>

                  <label>Testing instructions</label>

                  <textarea
                    data-instructions="${escape(application.id)}"
                    rows="4"
                    maxlength="5000"
                    placeholder="Explain what the tester should test..."
                  ></textarea>

                  <label>Start date (optional)</label>

                  <input
                    type="datetime-local"
                    data-start="${escape(application.id)}"
                  >

                  <label>Deadline (optional)</label>

                  <input
                    type="datetime-local"
                    data-deadline="${escape(application.id)}"
                  >

                  <button
                    data-assign="${escape(application.id)}"
                  >
                    Assign tester
                  </button>
                `
                : application.status === "pending"
                  ? `<p class="small muted">This application cannot currently be assigned.</p>`
                  : ""
            }

            ${
              application.status === "accepted"
                ? `<p class="small">This application has already been accepted.</p>`
                : ""
            }

          </article>
        `;
      }).join("");

      applicationsRoot
        .querySelectorAll("[data-assign]")
        .forEach(button => {
          button.onclick = async () => {
            const applicationId = button.dataset.assign;

            const instructions = applicationsRoot
              .querySelector(`[data-instructions="${applicationId}"]`)
              ?.value.trim() || "";

            const startValue = applicationsRoot
              .querySelector(`[data-start="${applicationId}"]`)
              ?.value;

            const deadlineValue = applicationsRoot
              .querySelector(`[data-deadline="${applicationId}"]`)
              ?.value;

            const startsAt = startValue
              ? new Date(startValue).toISOString()
              : null;

            const dueAt = deadlineValue
              ? new Date(deadlineValue).toISOString()
              : null;

            if (startsAt && dueAt && new Date(dueAt) <= new Date(startsAt)) {
              GH.message(notice, "Deadline must be after the start date.", true);
              return;
            }

            button.disabled = true;

            try {
              const result = await apiRequest(
                "/api/growth-hub/admin/assignments",
                {
                  method: "POST",
                  body: JSON.stringify({
                    applicationId,
                    instructions,
                    startsAt,
                    dueAt
                  })
                }
              );

              GH.message(
                notice,
                result.message || "Tester assigned successfully."
              );

              await loadApplications();

            } catch (error) {
              GH.message(
                notice,
                error.message || "Could not assign tester.",
                true
              );

              button.disabled = false;
            }
          };
        });

    } catch (error) {
      showError(applicationsRoot, error);
    }
  }

  // =========================================
  // LOAD SUBMISSIONS
  // =========================================

  async function loadSubmissions() {
    submissionsRoot.textContent = "Loading submissions…";

    try {
      const result = await apiRequest(
        "/api/growth-hub/admin/submissions"
      );

      const submissions = result.submissions || [];

      if (!submissions.length) {
        submissionsRoot.textContent = "No testing submissions yet.";
        return;
      }

      submissionsRoot.innerHTML = submissions.map(submission => {
        const project = projectMap[submission.project_id];

        return `
          <article class="card">

            <span class="tag">
              ${escape(submission.status)}
            </span>

            <h3>
              ${escape(project?.title || "Testing assignment")}
            </h3>

            <p>
              Earner ID:
              <br>
              <span class="small">${escape(submission.earner_id)}</span>
            </p>

            <p>
              Assignment ID:
              <br>
              <span class="small">${escape(submission.assignment_id)}</span>
            </p>

            <p>
              Feedback:
            </p>

            <div style="white-space:pre-wrap;overflow-wrap:anywhere">
              ${escape(submission.feedback || "No feedback supplied.")}
            </div>

            <h4>Evidence</h4>

            ${
              Array.isArray(submission.evidence_urls) &&
              submission.evidence_urls.length
                ? `
                  <ul>
                    ${submission.evidence_urls.map(url => `
                      <li>
                        <a
                          href="${escape(url)}"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open evidence
                        </a>
                      </li>
                    `).join("")}
                  </ul>
                `
                : `<p class="small">No evidence links supplied.</p>`
            }

            <p class="small">
              Submitted: ${escape(localDate(submission.submitted_at))}
            </p>

            ${
              submission.review_note
                ? `<p>Previous review note: ${escape(submission.review_note)}</p>`
                : ""
            }

            ${
              submission.status === "pending_review"
                ? `
                  <label>Review note</label>

                  <textarea
                    data-review-note="${escape(submission.id)}"
                    rows="3"
                    maxlength="3000"
                    placeholder="Optional feedback for the Earner..."
                  ></textarea>

                  <div class="row">

                    <button
                      data-review="${escape(submission.id)}"
                      data-decision="approved"
                    >
                      Approve submission
                    </button>

                    <button
                      class="secondary"
                      data-review="${escape(submission.id)}"
                      data-decision="changes_requested"
                    >
                      Request changes
                    </button>

                    <button
                      class="secondary"
                      data-review="${escape(submission.id)}"
                      data-decision="rejected"
                    >
                      Reject
                    </button>

                  </div>
                `
                : ""
            }

          </article>
        `;
      }).join("");

      submissionsRoot
        .querySelectorAll("[data-review]")
        .forEach(button => {
          button.onclick = async () => {
            const submissionId = button.dataset.review;
            const decision = button.dataset.decision;

            const note = submissionsRoot
              .querySelector(`[data-review-note="${submissionId}"]`)
              ?.value.trim() || "";

            const labels = {
              approved: "Approve this submission?",
              changes_requested: "Request changes from this tester?",
              rejected: "Reject this submission?"
            };

            if (!confirm(labels[decision])) return;

            button.disabled = true;

            try {
              const result = await apiRequest(
                `/api/growth-hub/admin/submissions/${submissionId}/review`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    decision,
                    note
                  })
                }
              );

              GH.message(
                notice,
                result.message || "Submission reviewed successfully."
              );

              await loadSubmissions();

            } catch (error) {
              GH.message(
                notice,
                error.message || "Could not review submission.",
                true
              );

              button.disabled = false;
            }
          };
        });

    } catch (error) {
      showError(submissionsRoot, error);
    }
  }

  // =========================================
  // ADMIN INITIALIZATION
  // =========================================

  try {
    const user = await GH.requireUser();

    if (!user) return;

    if (!await GH.isAdmin(user.id)) {
      applicationsRoot.textContent = "Administrator access required.";
      submissionsRoot.textContent = "Administrator access required.";
      return;
    }

    await loadProjectMap();

    await Promise.all([
      loadApplications(),
      loadSubmissions()
    ]);

  } catch (error) {
    console.error("Testing admin error:", error);

    GH.message(
      notice,
      error.message || "Could not initialize testing management.",
      true
    );
  }
});
