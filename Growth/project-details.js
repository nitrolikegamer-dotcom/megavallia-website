
document.addEventListener("DOMContentLoaded", async () => {
  const id = new URLSearchParams(location.search).get("id");
  const root = document.getElementById("detail");
  const form = document.getElementById("applyForm");
  const notice = document.getElementById("notice");

  function escape(value) {
    return GH.escape(String(value ?? ""));
  }

  function validDate(value) {
    if (!value) return null;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatDate(value) {
    const date = validDate(value);
    return date ? date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric"
    }) : "Not specified";
  }

  function remaining(value) {
    const date = validDate(value);

    if (!date) return "Not specified";

    const difference = date.getTime() - Date.now();

    if (difference <= 0) return "Expired";

    const days = Math.floor(difference / 86400000);

    if (days > 0) {
      return `${days} day${days === 1 ? "" : "s"} remaining`;
    }

    const hours = Math.floor(difference / 3600000);

    return `${hours} hour${hours === 1 ? "" : "s"} remaining`;
  }

  function safeUrl(value) {
    if (!value) return "";

    try {
      const url = new URL(value);

      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.href;
      }
    } catch (_) {
      // Invalid URL.
    }

    return "";
  }

  if (!id) {
    root.textContent = "Opportunity not found.";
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
      root.innerHTML = `
        <div class="detail-content">
          <span class="tag">Unavailable</span>
          <h1>Opportunity unavailable</h1>
          <p class="muted">
            This opportunity may have expired or is no longer available.
          </p>
          <a class="btn" href="explore.html">Explore other opportunities</a>
        </div>
      `;
      return;
    }

    const image = safeUrl(project.image_url);
    const website = safeUrl(project.website_url);
    const featuredDate = validDate(project.featured_until);

    const featured = featuredDate &&
      featuredDate.getTime() > Date.now();

    const deadline = project.application_deadline;
    const listingExpiry = project.listing_expires_at;

    root.innerHTML = `
      ${image ? `
        <img
          class="detail-cover"
          src="${escape(image)}"
          alt="${escape(project.title)}"
        >
      ` : ""}

      <div class="detail-content">

        <div class="detail-meta">
          ${featured ? `
            <span class="tag">Featured opportunity</span>
          ` : ""}

          <span class="tag">
            ${escape(project.category || "General")}
          </span>
        </div>

        <h1>${escape(project.title || "Untitled opportunity")}</h1>

        <p class="muted">
          Explore this opportunity and discover how you can contribute.
        </p>

        <hr>

        <h2>About this opportunity</h2>

        <div class="detail-description">${escape(
          project.description || "No additional description provided."
        )}</div>

        ${project.help_needed ? `
          <hr>
          <h2>Skills and assistance needed</h2>
          <div class="detail-description">${escape(project.help_needed)}</div>
        ` : ""}

        <hr>

        <h2>Opportunity information</h2>

        <div class="detail-information">

          <div class="info-item">
            <span>Reward</span>
            <strong>
              ${Number(project.reward_amount) > 0
                ? `${escape(Number(project.reward_amount))} ${escape(project.reward_currency || "")}`
                : "Not specified"
              }
            </strong>
          </div>

          <div class="info-item">
            <span>Category</span>
            <strong>${escape(project.category || "General")}</strong>
          </div>

          <div class="info-item">
            <span>Application deadline</span>
            <strong>${formatDate(deadline)}</strong>
          </div>

          <div class="info-item">
            <span>Listing expires</span>
            <strong>${formatDate(listingExpiry)}</strong>
          </div>

          <div class="info-item">
            <span>Time remaining</span>
            <strong>${escape(remaining(listingExpiry))}</strong>
          </div>

          ${featured ? `
            <div class="info-item">
              <span>Featured placement ends</span>
              <strong>${formatDate(project.featured_until)}</strong>
            </div>
          ` : ""}

        </div>

        ${website ? `
          <hr>
          <h2>Project website</h2>
          <p>
            <a href="${escape(website)}"
               target="_blank"
               rel="noopener noreferrer">
              Visit the project website →
            </a>
          </p>
        ` : ""}

        <hr>

        <p class="small">
          Applications are reviewed by the project owner.
          Make sure your professional profile is up to date before applying.
        </p>

      </div>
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
        // Prevent duplicate applications.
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

        const message = new FormData(form)
          .get("message")
          ?.trim() || null;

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
              "You have already applied to this opportunity. Check My Applications."
            );

            form.classList.add("hidden");
            return;
          }

          throw insertError;
        }

        GH.message(notice, "Your application has been submitted successfully.");

        form.reset();
        form.classList.add("hidden");

      } catch (error) {
        GH.message(
          notice,
          error.message || "Unable to submit your application.",
          true
        );
      } finally {
        button.disabled = false;
      }
    });

  } catch (error) {
    root.textContent =
      error.message || "Unable to load this opportunity.";
  }
});
    
