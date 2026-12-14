
document.addEventListener("DOMContentLoaded", async () => {
  const id = new URLSearchParams(location.search).get("id");
  const root = document.getElementById("detail");
  const form = document.getElementById("applyForm");
  const notice = document.getElementById("notice");

  if (!id) {
    root.textContent = "Project not found.";
    return;
  }

  try {
    const { data: project, error } = await gh
      .from("growth_hub_projects")
      .select("*")
      .eq("id", id)
      .eq("status", "approved")
      .gt("listing_expires_at", new Date().toISOString())
      .maybeSingle();

    if (error) throw error;

    if (!project) {
      root.textContent = "This project is unavailable or has expired.";
      return;
    }

    root.innerHTML = `
      <span class="tag">${GH.escape(project.category)}</span>
      <h1>${GH.escape(project.title)}</h1>
      <p>${GH.escape(project.description)}</p>
      <p>${GH.escape(project.help_needed || "")}</p>
      <p>Reward: ${
        project.reward_amount > 0
          ? `${project.reward_amount} ${GH.escape(project.reward_currency)}`
          : "Not specified"
      }</p>
      ${
        project.website_url
          ? `<p><a target="_blank" rel="noopener" href="${GH.escape(project.website_url)}">Visit project website</a></p>`
          : ""
      }
      <p class="small">Listing expires ${new Date(
        project.listing_expires_at
      ).toLocaleDateString()}</p>
    `;

    form.classList.remove("hidden");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const user = await GH.requireUser();
      if (!user) return;

      const membership = await GH.membership(user.id);

      if (!membership?.is_earner) {
        location.href = "choose-role.html";
        return;
      }

      const button = form.querySelector("button");
      button.disabled = true;

      try {
        // Check for an existing application first.
        const { data: existing, error: checkError } = await gh
          .from("growth_hub_applications")
          .select("id,status")
          .eq("project_id", id)
          .eq("earner_id", user.id)
          .maybeSingle();

        if (checkError) throw checkError;

        if (existing) {
          GH.message(
            notice,
            `You have already applied. Current status: ${existing.status}. Check My Applications.`
          );
          form.classList.add("hidden");
          return;
        }

        const message = new FormData(form).get("message") || null;

        const { error: insertError } = await gh
          .from("growth_hub_applications")
          .insert({
            project_id: id,
            earner_id: user.id,
            message
          });

        if (insertError) {
          if (insertError.code === "23505") {
            GH.message(
              notice,
              "You have already applied to this project. Check My Applications."
            );
            form.classList.add("hidden");
            return;
          }

          throw insertError;
        }

        GH.message(notice, "Application submitted successfully.");
        form.reset();
        form.classList.add("hidden");

      } catch (error) {
        GH.message(notice, error.message || "Unable to submit application.", true);
      } finally {
        button.disabled = false;
      }
    });

  } catch (error) {
    root.textContent = error.message || "Unable to load this project.";
  }
});
        
