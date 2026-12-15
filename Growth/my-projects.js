
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const root = document.getElementById("projects");
  const notice = document.getElementById("notice");

  if (!root) return;

  root.textContent = "Loading your projects...";

  const escape = value => GH.escape(String(value ?? ""));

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
    const days = Math.ceil(difference / (24 * 60 * 60 * 1000));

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
      (expiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000)
    );

    if (days <= 0) {
      return `Featured placement expired on ${expiry.toLocaleDateString()}`;
    }

    return `Active · ${days} day(s) remaining · Until ${expiry.toLocaleDateString()}`;
  }

  try {
    // Load the Builder's projects.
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

    // Load Featured placement payment notifications.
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

      const paymentPanel = `
        <section class="card">
          <h3>Featured placement payment</h3>

          <p class="small">
            Pay through PayPal, then submit your transaction ID
            and amount. Admin verifies payments manually.
          </p>

          ${latest ? `
            <p>
              <span class="tag">
                Payment: ${escape(latest.status)}
              </span>
            </p>

            <p class="small">
              Transaction: ${escape(latest.paypal_transaction_id)}
              · ${escape(latest.currency)} ${escape(latest.amount)}
            </p>

            ${latest.admin_note ? `
              <p>${escape(latest.admin_note)}</p>
            ` : ""}
          ` : `
            <p class="muted">No payment notification submitted yet.</p>
          `}

          ${latest?.status === "pending" ? `
            <p class="small">
              Your payment notification is awaiting admin review.
              You can submit another after this one is reviewed.
            </p>
          ` : `
            <form class="payment-form" data-project="${escape(project.id)}">
              <label>PayPal transaction ID</label>
              <input
                name="transaction"
                required
                maxlength="200"
              >

              <label>Amount paid (USD)</label>
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              >

              <label>Message to admin</label>
              <textarea
                name="message"
                rows="2"
                maxlength="1000"
                placeholder="I have paid for Featured placement. Please verify."
              ></textarea>

              <button type="submit">
                Send payment notification
              </button>
            </form>
          `}
        </section>
      `;

      return `
        <article class="card project">

          ${project.image_url ? `
            <img
              src="${escape(project.image_url)}"
              alt="Project screenshot"
              style="width:100%;max-height:220px;object-fit:cover;border-radius:10px"
            >
          ` : ""}

          <span class="tag">
            ${escape(project.status)}
          </span>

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

          ${paymentPanel}

        </article>
      `;
    }).join("");

    // Handle Featured placement payment notifications.
    root.querySelectorAll(".payment-form").forEach(form => {
      form.addEventListener("submit", async event => {
        event.preventDefault();

        const button = form.querySelector("button");
        button.disabled = true;
        button.textContent = "Sending...";

        try {
          const transaction =
            form.elements.transaction.value.trim();

          const amount = Number(form.elements.amount.value);

          if (
            !transaction ||
            !Number.isFinite(amount) ||
            amount <= 0
          ) {
            throw new Error(
              "Enter a valid PayPal transaction ID and amount."
            );
          }

          const { error } = await gh
            .from("growth_hub_payment_notifications")
            .insert({
              project_id: form.dataset.project,
              client_id: user.id,
              paypal_transaction_id: transaction,
              amount,
              currency: "USD",
              message:
                form.elements.message.value.trim() || null
            });

          if (error) throw error;

          if (notice) {
            GH.message(
              notice,
              "Payment notification sent to admin. Featured placement remains inactive until payment is verified and activated."
            );
          } else {
            alert(
              "Payment notification sent. Featured placement remains inactive until admin verification."
            );
          }

          location.reload();

        } catch (error) {
          alert(error.message || "Unable to send payment notification.");

          button.disabled = false;
          button.textContent = "Send payment notification";
        }
      });
    });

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
                                    
