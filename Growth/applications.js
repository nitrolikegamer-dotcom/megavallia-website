
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const root = document.getElementById("apps");

  if (!root) return;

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
            Publish an opportunity to start receiving applications.
          </p>
          <a class="btn" href="publish.html">Publish an opportunity</a>
        </article>
      `;
      return;
    }

    const projectIds = projects.map(project => project.id);

    // Load applications for the Builder's projects.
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
            Applications from Earners will appear here when they apply
            to your opportunities.
          </p>
        </article>
      `;
      return;
    }

    // Load public Growth Hub professional profiles.
    const earnerIds = [
      ...new Set(applications.map(application => application.earner_id))
    ];

    const { data: profiles, error: profilesError } = await gh
      .from("growth_hub_profiles")
      .select("user_id,professional_name,skills,bio")
      .in("user_id", earnerIds);

    if (profilesError) throw profilesError;

    const profileMap = new Map(
      (profiles || []).map(profile => [profile.user_id, profile])
    );

    const projectMap = new Map(
      projects.map(project => [project.id, project])
    );

    // Render applications.
    root.innerHTML = applications.map(application => {
      const profile = profileMap.get(application.earner_id);
      const project = projectMap.get(application.project_id);

      const status = application.status || "pending";

      const date = application.created_at
        ? new Date(application.created_at).toLocaleDateString()
        : "Date unavailable";

      let actions = "";

      if (status === "pending") {
        actions = `
          <div class="actions">
            <button class="btn" data-action="accepted"
              data-id="${GH.escape(application.id)}">
              Accept applicant
            </button>

            <button class="btn secondary" data-action="rejected"
              data-id="${GH.escape(application.id)}">
              Reject
            </button>
          </div>
        `;
      } else if (status === "accepted") {
        actions = `
          <div class="actions">
            <button class="btn" data-action="completed"
              data-id="${GH.escape(application.id)}">
              Mark completed
            </button>

            <button class="btn secondary" data-action="rejected"
              data-id="${GH.escape(application.id)}">
              Reject
            </button>
          </div>
        `;
      }

      return `
        <article class="card">
          <span class="tag">${GH.escape(status)}</span>

          <h3>${GH.escape(project?.title || "Project")}</h3>

          <p class="muted">
            Category: ${GH.escape(project?.category || "General")}
          </p>

          <hr>

          <h3>Applicant profile</h3>

          <p>
            <strong>Name:</strong>
            ${GH.escape(profile?.professional_name || "Name not added yet")}
          </p>

          <p>
            <strong>Skills:</strong>
            ${GH.escape(profile?.skills || "No skills added yet")}
          </p>

          <p>
            <strong>Professional bio:</strong>
            ${GH.escape(profile?.bio || "No professional bio provided")}
          </p>

          <hr>

          <p>
            <strong>Application message:</strong>
            ${GH.escape(application.message || "No message provided")}
          </p>

          <p>
            <strong>Applied:</strong>
            ${GH.escape(date)}
          </p>

          <div id="paypal-${GH.escape(application.id)}">
            <p class="muted">Payment contact is private.</p>
          </div>

          ${actions}
        </article>
      `;
    }).join("");

    // Retrieve PayPal email only through the secure database function.
    for (const application of applications) {
      if (!["accepted", "completed"].includes(application.status)) {
        continue;
      }

      try {
        const { data: paypalEmail, error: paypalError } = await gh.rpc(
          "growth_hub_shared_paypal_for_application",
          {
            p_application_id: application.id
          }
        );

        if (paypalError) {
          console.error("PayPal privacy lookup failed:", paypalError);
          continue;
        }

        const paypalContainer = document.getElementById(
          `paypal-${application.id}`
        );

        if (!paypalContainer) continue;

        if (paypalEmail) {
          paypalContainer.innerHTML = `
            <p>
              <strong>Shared PayPal email:</strong>
              ${GH.escape(paypalEmail)}
            </p>
          `;
        } else {
          paypalContainer.innerHTML = `
            <p class="muted">
              PayPal email not shared by applicant.
            </p>
          `;
        }
      } catch (error) {
        console.error("PayPal lookup error:", error);
      }
    }

    // Handle application status changes.
    root.addEventListener("click", async event => {
      const button = event.target.closest("button[data-action][data-id]");

      if (!button || !root.contains(button)) return;

      const newStatus = button.dataset.action;
      const applicationId = button.dataset.id;

      if (!["accepted", "rejected", "completed"].includes(newStatus)) {
        return;
      }

      const labels = {
        accepted: "accept this applicant",
        rejected: "reject this application",
        completed: "mark this work as completed"
      };

      if (!confirm(`Are you sure you want to ${labels[newStatus]}?`)) {
        return;
      }

      button.disabled = true;
      button.textContent = "Updating...";

      try {
        const { error } = await gh
          .from("growth_hub_applications")
          .update({
            status: newStatus,
            updated_at: new Date().toISOString()
          })
          .eq("id", applicationId);

        if (error) throw error;

        // Reload to show the updated status and permitted PayPal details.
        location.reload();

      } catch (error) {
        console.error("Application update failed:", error);
        alert(error.message || "Unable to update application.");

        button.disabled = false;
        button.textContent = labels[newStatus];
      }
    });

  } catch (error) {
    console.error("Builder applications error:", error);

    root.innerHTML = `
      <article class="card">
        <h3>Unable to load applications</h3>
        <p class="muted">${GH.escape(error.message || "Please try again later.")}</p>
      </article>
    `;
  }
});
