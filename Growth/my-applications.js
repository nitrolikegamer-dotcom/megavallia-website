
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const root = document.getElementById("apps");

  const nameElement = document.getElementById("professional-name");
  const skillsElement = document.getElementById("professional-skills");
  const bioElement = document.getElementById("professional-bio");

  try {
    // Load the user's professional identity.
    const { data: profile, error: profileError } = await gh
      .from("growth_hub_profiles")
      .select("professional_name,skills,bio")
      .eq("user_id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    nameElement.textContent =
      profile?.professional_name?.trim() || "Professional name not added";

    skillsElement.textContent =
      profile?.skills?.trim()
        ? `Skills: ${profile.skills}`
        : "No skills added yet.";

    bioElement.textContent =
      profile?.bio?.trim() || "No professional bio added yet.";

    // Load submitted applications.
    const { data, error } = await gh
      .from("growth_hub_applications")
      .select(`
        id,
        status,
        message,
        created_at,
        project_id,
        growth_hub_projects(title,category)
      `)
      .eq("earner_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      root.innerHTML = `
        <article class="card">
          <h3>No applications yet</h3>
          <p class="muted">
            Explore opportunities and apply for projects
            that match your skills.
          </p>
          <a class="btn" href="explore.html">
            Explore opportunities
          </a>
        </article>
      `;
      return;
    }

    root.innerHTML = data.map(application => {
      const project = application.growth_hub_projects;

      const date = application.created_at
        ? new Date(application.created_at).toLocaleDateString()
        : "Date unavailable";

      return `
        <article class="card">
          <span class="tag">${GH.escape(application.status)}</span>

          <h3>${GH.escape(project?.title || "Project")}</h3>

          <p class="muted">
            Category: ${GH.escape(project?.category || "General")}
          </p>

          <p>
            <strong>Professional applicant:</strong>
            ${GH.escape(profile?.professional_name || "Name not added")}
          </p>

          <p>
            <strong>Skills:</strong>
            ${GH.escape(profile?.skills || "Not added")}
          </p>

          <p>
            <strong>Application date:</strong>
            ${GH.escape(date)}
          </p>

          <p>
            <strong>Your application message:</strong>
            ${GH.escape(application.message || "No message provided")}
          </p>
        </article>
      `;
    }).join("");

  } catch (error) {
    console.error("My applications error:", error);
    root.innerHTML = `
      <article class="card">
        Unable to load your applications. Please try again later.
      </article>
    `;
  }
});
      
