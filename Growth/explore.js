
document.addEventListener("DOMContentLoaded", async () => {
  const root = document.getElementById("projects");
  const search = document.getElementById("search");
  const category = document.getElementById("category");
  const sort = document.getElementById("sort");
  const clear = document.getElementById("clearFilters");
  const count = document.getElementById("resultCount");

  let projects = [];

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

    if (sort.value === "reward") {
      filtered.sort((a, b) =>
        Number(b.reward_amount || 0) - Number(a.reward_amount || 0)
      );
    } else if (sort.value === "expiring") {
      filtered.sort((a, b) =>
        new Date(a.listing_expires_at) -
        new Date(b.listing_expires_at)
      );
    } else {
      filtered.sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
      );
    }

    count.textContent =
      `${filtered.length} ${filtered.length === 1 ? "opportunity" : "opportunities"} found`;

    if (!filtered.length) {
      root.innerHTML = `
        <article class="card">
          <h2>No opportunities found</h2>
          <p class="muted">
            Try another search or clear your filters.
          </p>
        </article>
      `;
      return;
    }

    root.innerHTML = filtered.map(project => `
      <article class="card project">
        ${project.image_url
          ? `<img src="${GH.escape(project.image_url)}"
              alt="${GH.escape(project.title)}"
              loading="lazy"
              style="width:100%;max-height:170px;object-fit:cover;border-radius:9px">`
          : ""
        }

        <span class="tag">${GH.escape(project.category)}</span>

        <h3>${GH.escape(project.title)}</h3>

        <p>${GH.escape(
          project.description.length > 240
            ? project.description.slice(0, 240) + "..."
            : project.description
        )}</p>

        ${project.help_needed
          ? `<p><strong>Looking for:</strong>
              ${GH.escape(project.help_needed)}</p>`
          : ""
        }

        <p>
          <strong>Reward:</strong>
          ${Number(project.reward_amount) > 0
            ? `${Number(project.reward_amount)} ${GH.escape(project.reward_currency || "")}`
            : "Not specified"
          }
        </p>

        <p class="small">
          Listing expires ${new Date(
            project.listing_expires_at
          ).toLocaleDateString()}
        </p>

        <a class="btn"
          href="project-details.html?id=${encodeURIComponent(project.id)}">
          View opportunity
        </a>
      </article>
    `).join("");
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
      projects.map(p => p.category).filter(Boolean)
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
              
