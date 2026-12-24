
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const root = document.getElementById("applications");
  const notice = document.getElementById("notice");

  if (!root) return;

  const showNotice = (message, type = "info") => {
    if (!notice) return;

    notice.textContent = message;
    notice.className = `notice ${type}`;
  };

  root.textContent = "Loading applications...";

  try {
    // Load projects owned by this Builder.
    const { data: projects, error: projectsError } = await gh
      .from("growth_hub_projects")
      .select("id,title,category")
      .eq("builder_id", user.id);

    if (projectsError) throw projectsError;

    if (!projects || projects.length === 0) {
      root.innerHTML = `
        <article class="card">
          <h3>No projects found</h3>
          <p class="muted">
            Publish a project to start receiving applications
            from potential testers.
          </p>
          <a class="btn" href="publish.html">
            Publish a project
          </a>
        </article>
      `;
      return;
    }

    const projectIds = projects.map(project => project.id);

    // Load applications for this Builder's projects.
    const { data: applications, error: applicationsError } = await gh
      .from("growth_hub_applications")
      .select(`
        id,
        project_id,
        earner_id,
        message,
        status,
        created_at
      `)
      .in("project_id", projectIds)
      .order("created_at", { ascending: false });

    if (applicationsError) throw applicationsError;

    if (!applications || applications.length === 0) {
      root.innerHTML = `
        <article class="card">
          <h3>No applications yet</h3>
          <p class="muted">
            Applications from Earners interested in testing
            your projects will appear here.
          </p>
        </article>
      `;
      return;
    }

    // Load public professional profiles.
    const earnerIds = [
      ...new Set(applications.map(application => application.earner_id))
    ];

    const { data: profiles, error: profilesError } = await gh
      .from("growth_hub_profiles")
      .select("user_id,professional_name,skills,bio")
      .in("user_id", earnerIds);

    if (profilesError) throw profilesError;

    const profileMap = new Map(
      (profiles || []).map(profile => [
        profile.user_id,
        profile
      ])
    );

    const projectMap = new Map(
      projects.map(project => [
        project.id,
        project
      ])
    );

    const statusLabels = {
      pending: "Application received",
      accepted: "Previously accepted",
      rejected: "Previously rejected",
      completed: "Previously marked completed"
    };

    root.innerHTML = `
      <div class="card">
        <h3>Applications received</h3>
        <p class="muted">
          Review the professional profiles and application
          messages submitted by potential testers.
        </p>
        <p>
          <strong>${applications.length}</strong>
          application(s)
        </p>
      </div>

      ${applications.map(application => {
        const profile = profileMap.get(application.earner_id);
        const project = projectMap.get(application.project_id);

        const status = application.status || "pending";

        const date = application.created_at
          ? new Date(application.created_at).toLocaleDateString()
          : "Date unavailable";

        const statusLabel =
          statusLabels[status] || "Application status: " + status;

        return `
          <article class="card">
            <span class="tag">
              ${GH.escape(statusLabel)}
            </span>

            <h3>${GH.escape(project?.title || "Project")}</h3>

            <p class="muted">
              Category:
              ${GH.escape(project?.category || "General")}
            </p>

            <hr>

            <h3>Tester profile</h3>

            <p>
              <strong>Name:</strong>
              ${GH.escape(
                profile?.professional_name || "Name not provided"
              )}
            </p>

            <p>
              <strong>Skills:</strong>
              ${GH.escape(
                profile?.skills || "No skills provided"
              )}
            </p>

            <p>
              <strong>Professional bio:</strong>
              ${GH.escape(
                profile?.bio || "No professional bio provided"
              )}
            </p>

            <hr>

            <p>
              <strong>Application message:</strong>
              ${GH.escape(
                application.message || "No message provided"
              )}
            </p>

            <p>
              <strong>Applied:</strong>
              ${GH.escape(date)}
            </p>

            <p class="muted">
              Applicant contact and payment information are
              not displayed in this workspace.
            </p>
          </article>
        `;
      }).join("")}
    `;

    showNotice(
      "Applications are available for review. Tester selection, " +
      "official assignments, completion verification and payouts " +
      "will be managed by Megavallia."
    );

  } catch (error) {
    console.error("Builder applications error:", error);

    root.innerHTML = `
      <article class="card">
        <h3>Unable to load applications</h3>
        <p class="muted">
          ${GH.escape(error.message || "Please try again later.")}
        </p>
      </article>
    `;

    showNotice("There was a problem loading applications.");
  }
});
