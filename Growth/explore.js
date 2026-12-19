
document.addEventListener("DOMContentLoaded", async () => {
  const root = document.getElementById("projects");
  const featuredRoot = document.getElementById("featuredProjects");
  const search = document.getElementById("search");
  const category = document.getElementById("category");
  const sort = document.getElementById("sort");
  const clear = document.getElementById("clearFilters");
  const count = document.getElementById("resultCount");

  let projects = [];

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
    return date ? date.toLocaleDateString() : "Not available";
  }

  function timeRemaining(value) {
    const date = validDate(value);

    if (!date) return "Expiry date unavailable";

    const difference = date.getTime() - Date.now();

    if (difference <= 0) return "Expired";

    const days = Math.floor(difference / 86400000);
    const hours = Math.floor((difference % 86400000) / 3600000);

    if (days > 0) {
      return `${days} day${days === 1 ? "" : "s"} remaining`;
    }

    return `${hours} hour${hours === 1 ? "" : "s"} remaining`;
  }

  function safeImageUrl(value) {
    if (!value) return "";

    try {
      const url = new URL(value);

      if (url.protocol === "https:" || url.protocol === "http:") {
        return url.href;
      }
    } catch (_) {
      // Ignore invalid image URLs.
    }

    return "";
  }

  function isFeatured(project) {
    const expiry = validDate(project.featured_until);
    return expiry && expiry.getTime() > Date.now();
  }

  function packageDetails(project) {
    const packages = {
      premium: {
        name: "Premium Featured",
        priority: 3,
        badge: "🏆 Premium"
      },
      growth: {
        name: "Growth Featured",
        priority: 2,
        badge: "⭐ Growth"
      },
      starter: {
        name: "Starter Featured",
        priority: 1,
        badge: "✦ Starter"
      }
    };

    const packageId = String(
      project.featured_package || ""
    ).toLowerCase();

    return packages[packageId] || {
      name: "Featured",
      priority: Number(project.featured_priority) || 1,
      badge: "⭐ Featured"
    };
  }

  function projectCard(project, featured = false) {
    const description = project.description || "";
    const imageUrl = safeImageUrl(project.image_url);
    const listingExpiry = project.listing_expires_at;
    const featuredExpiry = project.featured_until;
    const packageInfo = packageDetails(project);

    return `
      <article class="card project ${featured ? "featured-project" : ""}">

        ${featured ? `
          <span class="tag">
            ${escape(packageInfo.badge)} opportunity
          </span>
        ` : ""}

        ${imageUrl ? `
          <img
            src="${escape(imageUrl)}"
            alt="${escape(project.title)}"
            loading="lazy"
            style="width:100%;max-height:190px;object-fit:cover;border-radius:12px">
        ` : ""}

        <span class="tag">
          ${escape(project.category || "General")}
        </span>

        <h3>${escape(project.title || "Untitled opportunity")}</h3>

        <p>${escape(
          description.length > 240
            ? description.slice(0, 240) + "..."
            : description
        )}</p>

        ${project.help_needed ? `
          <p>
            <strong>Looking for:</strong>
            ${escape(project.help_needed)}
          </p>
        ` : ""}

        <p>
          <strong>Reward:</strong>
          ${Number(project.reward_amount) > 0
            ? `${escape(Number(project.reward_amount))} ${escape(project.reward_currency || "")}`
            : "Not specified"
          }
        </p>

        <p class="small">
          <strong>Listing expires:</strong>
          ${formatDate(listingExpiry)}
          <br>
          ${escape(timeRemaining(listingExpiry))}
        </p>

        ${featured ? `
          <p class="small">
            <strong>${escape(packageInfo.name)} placement expires:</strong>
            ${formatDate(featuredExpiry)}
            <br>
            ${escape(timeRemaining(featuredExpiry))}
          </p>
        ` : ""}

        <a class="btn"
          href="project-details.html?id=${encodeURIComponent(project.id)}">
          View opportunity
        </a>

      </article>
    `;
  }

  function render() {
    const term = search.value.trim().toLowerCase();
    const selectedCategory = category.value;

    let filtered = projects.filter(project => {
      const searchable = [
        project.title,
        project.category,
        project.description,
        project.help_needed
      ].join(" ").toLowerCase();

      return searchable.includes(term) &&
        (!selectedCategory || project.category === selectedCategory);
    });

    const featured = filtered
      .filter(isFeatured)
      .sort((a, b) => {
        const priorityDifference =
          packageDetails(b).priority - packageDetails(a).priority;

        if (priorityDifference !== 0) {
          return priorityDifference;
        }

        return new Date(b.featured_until) -
          new Date(a.featured_until);
      });

    const ordinary = filtered.filter(project => !isFeatured(project));

    if (sort.value === "reward") {
      ordinary.sort((a, b) =>
        Number(b.reward_amount || 0) - Number(a.reward_amount || 0)
      );
    } else if (sort.value === "expiring") {
      ordinary.sort((a, b) =>
        new Date(a.listing_expires_at) -
        new Date(b.listing_expires_at)
      );
    } else {
      ordinary.sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
      );
    }

    count.textContent =
      `${filtered.length} ${filtered.length === 1 ? "opportunity" : "opportunities"} found`;

    if (featuredRoot) {
      featuredRoot.innerHTML = featured.length
        ? featured.map(project => projectCard(project, true)).join("")
        : `
          <article class="card">
            <h3>No featured opportunities right now</h3>
            <p class="muted">
              Check back soon for promoted opportunities.
            </p>
          </article>
        `;
    }

    if (!ordinary.length) {
      root.innerHTML = `
        <article class="card">
          <h2>No ordinary opportunities found</h2>
          <p class="muted">
            ${featured.length
              ? "All matching opportunities are currently Featured."
              : "Try another search or clear your filters."
            }
          </p>
        </article>
      `;
      return;
    }

    root.innerHTML = ordinary
      .map(project => projectCard(project, false))
      .join("");
  }

  try {
    const { data, error } = await gh
      .from("growth_hub_projects")
      .select("*")
      .eq("status", "approved")
      .gt("listing_expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });

    if (error) throw error;

    projects = data || [];

    const categories = [...new Set(
      projects.map(project => project.category).filter(Boolean)
    )].sort();

    categories.forEach(value => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      category.appendChild(option);
    });

    render();

  } catch (error) {
    count.textContent = "Unable to load opportunities.";

    root.textContent = error.message;

    if (featuredRoot) {
      featuredRoot.textContent =
        "Unable to load featured opportunities.";
    }
  }

  search.addEventListener("input", render);
  category.addEventListener("change", render);
  sort.addEventListener("change", render);

  clear.addEventListener("click", () => {
    search.value = "";
    category.value = "";
    sort.value = "newest";
    render();
  });
});
