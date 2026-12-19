
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const root = document.getElementById("projects");
  const notice = document.getElementById("notice");

  if (!root) return;

  const cfg = window.GROWTH_CONFIG || {};
  const API_BASE = (cfg.API_BASE_URL || "").replace(/\/$/, "");

  root.textContent = "Loading your projects...";

  const escape = value => GH.escape(String(value ?? ""));
  const ACTIVATION_MARKER = "[FEATURED_ACTIVATED:";

  const EXPECTED_PACKAGES = [
    { id: "starter", name: "Starter", amount: "3.99", days: 7 },
    { id: "growth", name: "Growth", amount: "6.99", days: 14 },
    { id: "premium", name: "Premium", amount: "9.99", days: 30 }
  ];

  let accessToken = "";
  let packages = [];

  function showMessage(message, isError = false) {
    if (notice) {
      GH.message(notice, message, isError);
    } else {
      alert(message);
    }
  }

  async function getAccessToken() {
    const { data, error } = await gh.auth.getSession();

    if (error) throw error;

    const token = data.session?.access_token;

    if (!token) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    return token;
  }

  async function apiRequest(path, options = {}) {
    if (!API_BASE) {
      throw new Error("Growth Hub API address is missing.");
    }

    accessToken = accessToken || await getAccessToken();

    const response = await fetch(`${API_BASE}/api/paypal${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.error || "Payment request failed.");
    }

    return result;
  }

  function getExpiryInfo(dateValue) {
    if (!dateValue) {
      return {
        label: "Expiry date not set",
        status: "Not scheduled"
      };
    }

    const expiry = new Date(dateValue);

    if (Number.isNaN(expiry.getTime())) {
      return {
        label: "Invalid expiry date",
        status: "Unavailable"
      };
    }

    const difference = expiry.getTime() - Date.now();
    const days = Math.ceil(difference / 86400000);

    if (difference <= 0) {
      return {
        label: `Expired on ${expiry.toLocaleDateString()}`,
        status: "Expired"
      };
    }

    if (days <= 7) {
      return {
        label: `${days} day(s) remaining · Expires ${expiry.toLocaleDateString()}`,
        status: "Expiring soon"
      };
    }

    return {
      label: `${days} days remaining · Expires ${expiry.toLocaleDateString()}`,
      status: "Active"
    };
  }

  function getFeaturedInfo(project) {
    if (!project.featured_until) {
      return "Not featured";
    }

    const expiry = new Date(project.featured_until);

    if (Number.isNaN(expiry.getTime())) {
      return "Featured expiry unavailable";
    }

    const days = Math.ceil(
      (expiry.getTime() - Date.now()) / 86400000
    );

    if (days <= 0) {
      return `Featured placement expired on ${expiry.toLocaleDateString()}`;
    }

    const packageName = {
      starter: "Starter",
      growth: "Growth",
      premium: "Premium"
    }[project.featured_package] || "Featured";

    return `${packageName} · Active · ${days} day(s) remaining · Until ${expiry.toLocaleDateString()}`;
  }

  function isListingActive(project) {
    if (!project.listing_expires_at) return true;

    const expiry = new Date(project.listing_expires_at);

    return !Number.isNaN(expiry.getTime()) &&
      expiry.getTime() > Date.now();
  }

  function isFeatured(project) {
    if (!project.featured_until) return false;

    const expiry = new Date(project.featured_until);

    return !Number.isNaN(expiry.getTime()) &&
      expiry.getTime() > Date.now();
  }

  function isPaymentUsed(payment) {
    return String(payment?.admin_note || "")
      .includes(ACTIVATION_MARKER);
  }

  function getCheckoutPanel(project, latest) {
    // Never show another Featured purchase option
    // while this project already has an active Featured placement.
    if (isFeatured(project)) {
      return "";
    }

    const eligible =
      project.status === "approved" &&
      isListingActive(project);

    if (!eligible) {
      return `
        <section class="card">
          <h3>Featured placement</h3>

          <p class="small muted">
            ${project.status !== "approved"
              ? "Featured Checkout becomes available after project approval."
              : "This listing has expired."
            }
          </p>
        </section>
      `;
    }

    const paymentPending = latest?.status === "pending";

    const paymentAwaitingActivation =
      latest?.status === "confirmed" &&
      !isPaymentUsed(latest);

    const paymentUsed =
      latest?.status === "confirmed" &&
      isPaymentUsed(latest);

    return `
      <section class="card">
        <h3>Featured placement</h3>

        <p class="small">
          Increase your project's visibility with a Featured placement.
          Select your package and continue to secure PayPal checkout.
        </p>

        ${latest ? `
          <p>
            <span class="tag">
              Payment: ${escape(latest.status)}
            </span>
          </p>

          <p class="small">
            Transaction:
            ${escape(latest.paypal_transaction_id || "Not available")}
            · ${escape(latest.currency)}
            ${escape(latest.amount)}
          </p>

          ${latest.admin_note ? `
            <p class="small">${escape(latest.admin_note)}</p>
          ` : ""}
        ` : `
          <p class="muted small">
            No Featured payment has been made yet.
          </p>
        `}

        ${paymentPending ? `
          <p class="small">
            Your payment notification is awaiting admin review.
            Please wait before making another payment.
          </p>
        ` : paymentAwaitingActivation ? `
          <p class="small">
            Your payment is confirmed and awaiting Featured activation
            by an administrator. You do not need to pay again.
          </p>
        ` : `
          <div class="checkout-area">
            <label>Choose your Featured package</label>

            <div class="package-options">
              ${packages.map(item => `
                <label class="package-option">
                  <input
                    type="radio"
                    name="package-${escape(project.id)}"
                    value="${escape(item.id)}"
                    ${item.id === "growth" ? "checked" : ""}
                  >

                  <strong>${escape(item.name)}</strong>

                  <span>
                    $${escape(item.amount)} USD
                  </span>

                  <small>
                    ${escape(item.days)} days
                  </small>

                  ${item.id === "premium"
                    ? '<span class="tag">Highest priority</span>'
                    : item.id === "growth"
                      ? '<span class="tag">Popular choice</span>'
                      : ""
                  }
                </label>
              `).join("")}
            </div>

            <button
              type="button"
              class="paypal-button"
              data-project="${escape(project.id)}"
            >
              Continue to PayPal
            </button>
          </div>
        `}

        ${paymentUsed ? `
          <p class="small muted">
            Your previous Featured payment has already been used.
            You can make another purchase when eligible.
          </p>
        ` : ""}
      </section>
    `;
  }

  async function loadPackages() {
    const result = await apiRequest("/packages");

    if (!Array.isArray(result.packages)) {
      throw new Error("The PayPal server returned an invalid package list.");
    }

    const serverPackages = result.packages;

    packages = EXPECTED_PACKAGES.map(expected => {
      const actual = serverPackages.find(
        item => item.id === expected.id
      );

      if (!actual) {
        throw new Error(
          `The ${expected.name} package is missing from the PayPal server.`
        );
      }

      if (
        Number(actual.amount) !== Number(expected.amount) ||
        Number(actual.days) !== expected.days
      ) {
        throw new Error(
          `The ${expected.name} package configuration does not match.`
        );
      }

      return expected;
    });
  }

  async function handlePayPalReturn() {
    const params = new URLSearchParams(location.search);
    const paypalStatus = params.get("paypal");

    if (paypalStatus === "cancel") {
      showMessage(
        "PayPal checkout was cancelled. No Featured placement was activated."
      );

      history.replaceState({}, "", location.pathname);
      return;
    }

    if (paypalStatus !== "return") return;

    const orderId = params.get("token");
    const projectId = params.get("projectId");
    const packageId = params.get("packageId");

    if (!orderId || !projectId || !packageId) {
      showMessage(
        "PayPal returned incomplete payment information. Please contact support before trying another payment.",
        true
      );
      return;
    }

    showMessage("Verifying your PayPal payment. Please wait...");

    try {
      const result = await apiRequest("/capture", {
        method: "POST",
        body: JSON.stringify({
          orderId,
          projectId,
          packageId
        })
      });

      showMessage(
        result.message ||
        "Payment verified. Your Featured placement is awaiting admin activation."
      );

      history.replaceState({}, "", location.pathname);

    } catch (error) {
      showMessage(
        error.message ||
        "Unable to verify your PayPal payment. Do not pay again until the existing transaction has been checked.",
        true
      );
    }
  }

  async function loadProjects() {
    const { data, error } = await gh
      .from("growth_hub_projects")
      .select("*")
      .eq("builder_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!data?.length) {
      root.innerHTML = `
        <article class="card">
          <h3>No projects submitted yet</h3>

          <p class="muted">
            Publish your first opportunity and start finding contributors.
          </p>

          <a class="btn" href="submit-project.html">
            Publish an opportunity
          </a>
        </article>
      `;

      return;
    }

    const { data: notices, error: noticeError } = await gh
      .from("growth_hub_payment_notifications")
      .select("*")
      .eq("client_id", user.id)
      .order("created_at", { ascending: false });

    if (noticeError) throw noticeError;

    const payments = notices || [];

    root.innerHTML = data.map(project => {
      const related = payments.filter(
        payment => payment.project_id === project.id
      );

      const latest = related[0];

      const expiry = getExpiryInfo(project.listing_expires_at);
      const featured = getFeaturedInfo(project);

      return `
        <article class="card project">

          ${project.image_url ? `
            <img
              src="${escape(project.image_url)}"
              alt="Project screenshot"
              style="width:100%;max-height:220px;object-fit:cover;border-radius:10px"
            >
          ` : ""}

          <span class="tag">${escape(project.status)}</span>

          <h3>${escape(project.title)}</h3>

          <p>${escape(project.description)}</p>

          <hr>

          <h3>Listing information</h3>

          <p class="small">
            <strong>Listing expiry:</strong>
            ${escape(expiry.label)}
          </p>

          <p class="small">
            <strong>Listing status:</strong>
            ${escape(expiry.status)}
          </p>

          <p class="small">
            <strong>Featured placement:</strong>
            ${escape(featured)}
          </p>

          ${project.rejection_reason ? `
            <p class="notice error">
              ${escape(project.rejection_reason)}
            </p>
          ` : ""}

          <div class="actions">
            <a class="btn secondary" href="applications.html">
              Manage applications
            </a>
          </div>

          ${getCheckoutPanel(project, latest)}

        </article>
      `;
    }).join("");

    attachCheckoutHandlers();
  }

  function attachCheckoutHandlers() {
    root.querySelectorAll(".paypal-button").forEach(button => {
      button.addEventListener("click", async () => {
        const projectId = button.dataset.project;

        const selected = root.querySelector(
          `input[name="package-${CSS.escape(projectId)}"]:checked`
        );

        if (!selected) {
          showMessage("Please choose a Featured package.", true);
          return;
        }

        const packageId = selected.value;

        if (!packages.some(item => item.id === packageId)) {
          showMessage("Invalid Featured package selection.", true);
          return;
        }

        button.disabled = true;
        button.textContent = "Connecting to PayPal...";

        try {
          const result = await apiRequest("/orders", {
            method: "POST",
            body: JSON.stringify({
              projectId,
              packageId
            })
          });

          if (!result.approvalUrl) {
            throw new Error("PayPal approval link is missing.");
          }

          location.assign(result.approvalUrl);

        } catch (error) {
          showMessage(
            error.message || "Unable to start PayPal checkout.",
            true
          );

          button.disabled = false;
          button.textContent = "Continue to PayPal";
        }
      });
    });
  }

  try {
    accessToken = await getAccessToken();

    await handlePayPalReturn();

    await loadPackages();

    await loadProjects();

  } catch (error) {
    console.error("My projects error:", error);

    root.innerHTML = `
      <article class="card">
        <h3>Unable to load projects</h3>
        <p class="muted">${escape(error.message)}</p>
      </article>
    `;
  }
});
