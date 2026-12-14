
document.addEventListener("DOMContentLoaded", async () => {
  const root = document.getElementById("applications");
  const notice = document.getElementById("notice");

  const user = await GH.requireUser();
  if (!user) return;

  try {
    const membership = await GH.membership(user.id);

    if (!membership?.is_builder) {
      location.href = "choose-role.html";
      return;
    }

    const { data: projects, error: projectError } = await gh
      .from("growth_hub_projects")
      .select("id,title")
      .eq("builder_id", user.id)
      .order("created_at", { ascending: false });

    if (projectError) throw projectError;

    if (!projects?.length) {
      root.innerHTML = `
        <article class="card">
          <h2>No projects yet</h2>
          <p>Publish a project to start receiving applications.</p>
          <a class="btn" href="submit-project.html">Publish project</a>
        </article>`;
      return;
    }

    const projectMap = Object.fromEntries(
      projects.map(project => [project.id, project.title])
    );

    const projectIds = projects.map(project => project.id);

    const { data: applications, error: applicationError } = await gh
      .from("growth_hub_applications")
      .select("id,project_id,earner_id,message,status,created_at")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false });

    if (applicationError) throw applicationError;

    const earnerIds = [...new Set(
      (applications || []).map(app => app.earner_id)
    )];

    let profileMap = {};
    const paypalMap = {};

    if (earnerIds.length) {
      const { data: profiles, error: profileError } = await gh
        .from("growth_hub_profiles")
        .select("user_id,professional_name,skills,bio")
        .in("user_id", earnerIds);

      if (profileError) throw profileError;

      profileMap = Object.fromEntries(
        (profiles || []).map(profile => [profile.user_id, profile])
      );
    }

    async function loadSharedPaypal(app) {
      if (!["accepted", "completed"].includes(app.status)) return;

      const { data, error } = await gh.rpc(
        "growth_hub_shared_paypal_for_application",
        { p_application_id: app.id }
      );

      if (error) {
        console.error("PayPal contact lookup failed:", error.message);
        return;
      }

      if (data) paypalMap[app.id] = data;
    }

    await Promise.all(
      (applications || []).map(loadSharedPaypal)
    );

    function render() {
      if (!applications?.length) {
        root.innerHTML = `
          <article class="card">
            <h2>No applications yet</h2>
            <p class="muted">
              Applications submitted to your projects will appear here.
            </p>
          </article>`;
        return;
      }

      root.innerHTML = applications.map(app => {
        const status = app.status || "pending";
        const profile = profileMap[app.earner_id] || {};

        const actions = status === "pending"
          ? `
            <button type="button" data-id="${GH.escape(app.id)}"
              data-status="accepted">Accept</button>
            <button type="button" class="secondary"
              data-id="${GH.escape(app.id)}"
              data-status="rejected">Reject</button>`
          : status === "accepted"
          ? `
            <button type="button"
              data-id="${GH.escape(app.id)}"
              data-status="completed">Mark completed</button>
            <button type="button" class="secondary"
              data-id="${GH.escape(app.id)}"
              data-status="rejected">Reject</button>`
          : "";

        const paypal = paypalMap[app.id]
          ? GH.escape(paypalMap[app.id])
          : "Not shared by applicant";

        return `
          <article class="card">
            <span class="tag">${GH.escape(status)}</span>

            <h2>${GH.escape(
              projectMap[app.project_id] || "Project"
            )}</h2>

            <p class="small">
              Applied: ${new Date(app.created_at).toLocaleString()}
            </p>

            <hr>

            <h3>Professional applicant profile</h3>

            <p>
              <strong>Professional name:</strong>
              ${GH.escape(
                profile.professional_name || "Name not added yet"
              )}
            </p>

            <p>
              <strong>Skills and expertise:</strong>
              ${GH.escape(profile.skills || "No skills added yet")}
            </p>

            <p>
              <strong>Professional bio:</strong>
              ${GH.escape(profile.bio || "No professional bio provided")}
            </p>

            <p>
              <strong>PayPal contact:</strong>
              ${paypal}
            </p>

            <hr>

            <p><strong>Application message</strong></p>
            <p>${GH.escape(app.message || "No message provided.")}</p>

            <div class="row">${actions}</div>
          </article>`;
      }).join("");

      root.querySelectorAll("button[data-status]").forEach(button => {
        button.addEventListener("click", async () => {
          const id = button.dataset.id;
          const newStatus = button.dataset.status;

          if (!confirm(`Change this application to ${newStatus}?`)) {
            return;
          }

          button.disabled = true;

          try {
            const { error } = await gh
              .from("growth_hub_applications")
              .update({
                status: newStatus,
                updated_at: new Date().toISOString()
              })
              .eq("id", id);

            if (error) throw error;

            const application = applications.find(a => a.id === id);

            if (application) {
              application.status = newStatus;
              await loadSharedPaypal(application);
            }

            GH.message(
              notice,
              `Application updated to ${newStatus}.`
            );

            render();

          } catch (error) {
            GH.message(notice, error.message, true);
            button.disabled = false;
          }
        });
      });
    }

    render();

  } catch (error) {
    root.textContent =
      error.message || "Unable to load applications.";
  }
});
          
