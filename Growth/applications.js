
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

        return `
          <article class="card">
            <span class="tag">${GH.escape(status)}</span>
            <h2>${GH.escape(projectMap[app.project_id] || "Project")}</h2>
            <p class="small">
              Applied: ${new Date(app.created_at).toLocaleString()}
            </p>
            <p>
              <strong>Applicant reference:</strong>
              ${GH.escape(app.earner_id.slice(0, 8))}
            </p>
            <p><strong>Application message</strong></p>
            <p>${GH.escape(app.message || "No message provided.")}</p>
            <div class="row">${actions}</div>
          </article>`;
      }).join("");

      root.querySelectorAll("button[data-status]").forEach(button => {
        button.addEventListener("click", async () => {
          const id = button.dataset.id;
          const newStatus = button.dataset.status;

          if (!confirm(`Change this application to ${newStatus}?`)) return;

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
            if (application) application.status = newStatus;

            GH.message(notice, `Application updated to ${newStatus}.`);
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
    root.textContent = error.message || "Unable to load applications.";
  }
});
