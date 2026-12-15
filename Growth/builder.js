
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const notice = document.getElementById("performance-notice");

  const showNotice = (message, error = false) => {
    if (!notice) return;
    notice.textContent = message;
    notice.className = error ? "notice error" : "muted";
  };

  try {
    const membership = await GH.membership(user.id);

    if (!membership?.is_builder) {
      location.href = "choose-role.html";
      return;
    }

    // Load the Builder's projects.
    const { data: projects, error: projectError } = await gh
      .from("growth_hub_projects")
      .select("id,status,listing_expires_at")
      .eq("builder_id", user.id);

    if (projectError) throw projectError;

    const projectList = projects || [];
    const projectIds = projectList.map(project => project.id);

    let applications = [];

    // Load applications belonging to those projects.
    if (projectIds.length > 0) {
      const { data, error } = await gh
        .from("growth_hub_applications")
        .select("id,status")
        .in("project_id", projectIds);

      if (error) throw error;
      applications = data || [];
    }

    const now = Date.now();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;

    const expiring = projectList.filter(project => {
      if (
        !project.listing_expires_at ||
        !["approved", "pending"].includes(project.status)
      ) {
        return false;
      }

      const expiry = new Date(project.listing_expires_at).getTime();
      return expiry > now && expiry - now <= sevenDays;
    }).length;

    const totals = {
      projects: projectList.length,
      pending: applications.filter(a => a.status === "pending").length,
      accepted: applications.filter(a => a.status === "accepted").length,
      completed: applications.filter(a => a.status === "completed").length,
      expiring
    };

    const values = {
      "total-projects": totals.projects,
      "pending-applications": totals.pending,
      "accepted-applications": totals.accepted,
      "completed-projects": totals.completed,
      "expiring-projects": totals.expiring
    };

    Object.entries(values).forEach(([id, value]) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    });

    showNotice(
      "Your performance summary is up to date. Expiring opportunities are those ending within seven days."
    );

  } catch (error) {
    console.error("Builder performance error:", error);
    showNotice(
      error.message || "Unable to load your performance summary.",
      true
    );
  }
});
                                    
