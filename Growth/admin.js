
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const queue = document.getElementById("queue");
  const payments = document.getElementById("payments");
  const notice = document.getElementById("notice");

  if (!queue || !payments) return;

  const escape = value => GH.escape(String(value ?? ""));
  const ACTIVATION_MARKER = "[FEATURED_ACTIVATED:";

  function isAutomaticPayment(payment) {
    const message = String(payment.message || "");

    return message.includes("Automatic PayPal Checkout") ||
      (
        /Package:/i.test(message) &&
        /Order:/i.test(message) &&
        /Capture:/i.test(message)
      );
  }

  function getAutomaticDuration(payment) {
    const message = String(payment.message || "");
    const match = message.match(/Duration:\s*(7|14|30)\s*days/i);

    return match ? Number(match[1]) : null;
  }

  function getAutomaticPackage(payment) {
    const message = String(payment.message || "");
    const match = message.match(/Package:\s*([^|]+)/i);
    const name = match ? match[1].trim().toLowerCase() : "";

    const packages = {
      starter: { id: "starter", priority: 1 },
      growth: { id: "growth", priority: 2 },
      premium: { id: "premium", priority: 3 }
    };

    return packages[name] || null;
  }

  function isPaymentUsed(payment) {
    return String(payment.admin_note || "")
      .includes(ACTIVATION_MARKER);
  }

  function getPaymentLabel(payment) {
    if (isAutomaticPayment(payment)) {
      const packageMatch = String(payment.message || "")
        .match(/Package:\s*([^|]+)/i);

      const packageName = packageMatch
        ? packageMatch[1].trim()
        : "PayPal package";

      return `${packageName} · ${getAutomaticDuration(payment) || "Unknown"} days · ${payment.currency} ${payment.amount}`;
    }

    return `Manual payment · ${payment.currency} ${payment.amount}`;
  }

  try {
    if (!await GH.isAdmin(user.id)) {
      queue.textContent =
        "Access denied. Your account is not registered as a Growth Hub administrator.";

      payments.textContent = "Admin access required.";
      return;
    }

    await loadProjects();
    await loadPayments();

    // =========================================
    // PROJECT QUEUE
    // =========================================

    async function loadProjects() {
      const { data, error } = await gh
        .from("growth_hub_projects")
        .select("*")
        .in("status", ["pending", "approved", "rejected"])
        .order("created_at", { ascending: false });

      if (error) throw error;

      const projectList = data || [];
      const projectIds = projectList.map(project => project.id);

      let paymentRows = [];

      if (projectIds.length) {
        const { data: paymentData, error: paymentError } = await gh
          .from("growth_hub_payment_notifications")
          .select("*")
          .in("project_id", projectIds)
          .eq("status", "confirmed")
          .order("created_at", { ascending: false });

        if (paymentError) throw paymentError;

        paymentRows = paymentData || [];
      }

      queue.innerHTML = projectList.length
        ? projectList.map(project => {
            const featured =
              project.featured_until &&
              new Date(project.featured_until).getTime() > Date.now();

            const relatedPayments = paymentRows.filter(
              payment => payment.project_id === project.id
            );

            const availablePayments = relatedPayments.filter(payment => {
              if (isPaymentUsed(payment)) return false;

              if (
                isAutomaticPayment(payment) &&
                (!getAutomaticDuration(payment) ||
                 !getAutomaticPackage(payment))
              ) {
                return false;
              }

              return true;
            });

            const firstPayment = availablePayments[0];
            const firstIsAutomatic = firstPayment
              ? isAutomaticPayment(firstPayment)
              : false;

            const activationPanel =
              project.status === "approved" && !featured
                ? availablePayments.length
                  ? `
                    <div class="card">
                      <h4>Activate Featured placement</h4>

                      <label>Choose confirmed payment</label>

                      <select
                        data-payment-select="${escape(project.id)}"
                      >
                        ${availablePayments.map(payment => {
                          const automatic = isAutomaticPayment(payment);
                          const days = automatic
                            ? getAutomaticDuration(payment)
                            : "";

                          return `
                            <option
                              value="${escape(payment.id)}"
                              data-automatic="${automatic}"
                              data-days="${days}"
                            >
                              ${escape(getPaymentLabel(payment))}
                            </option>
                          `;
                        }).join("")}
                      </select>

                      <label>Featured duration (days)</label>

                      <input
                        type="number"
                        min="1"
                        max="365"
                        value="${firstIsAutomatic
                          ? getAutomaticDuration(firstPayment)
                          : 7}"
                        data-payment-days="${escape(project.id)}"
                        ${firstIsAutomatic ? "readonly" : ""}
                      >

                      <button data-feature="${escape(project.id)}">
                        Activate Featured
                      </button>

                      <p class="small muted">
                        PayPal package durations are fixed.
                        Manual payments allow admin-selected durations.
                      </p>
                    </div>
                  `
                  : `
                    <p class="small muted">
                      No unused confirmed payment is available for this project.
                    </p>
                  `
                : "";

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

                <p>
                  ${escape(project.category)}
                  · ${new Date(project.created_at).toLocaleString()}
                </p>

                <p>${escape(project.description)}</p>

                <p class="small">
                  Client ID: ${escape(project.builder_id)}
                  · Featured:
                  ${featured
                    ? "Active until " + new Date(project.featured_until).toLocaleDateString()
                    : "No"}
                </p>

                <p class="small">
                  Confirmed payments: ${relatedPayments.length}
                  · Available for activation: ${availablePayments.length}
                </p>

                ${project.website_url ? `
                  <a
                    href="${escape(project.website_url)}"
                    target="_blank"
                    rel="noopener"
                  >
                    Open project link
                  </a>
                ` : ""}

                <label>Rejection reason</label>

                <textarea
                  id="reason-${escape(project.id)}"
                  rows="2"
                >${escape(project.rejection_reason || "")}</textarea>

                <div class="row">

                  ${project.status === "pending" ? `
                    <button
                      data-review="${escape(project.id)}"
                      data-status="approved"
                    >
                      Approve
                    </button>

                    <button
                      class="secondary"
                      data-review="${escape(project.id)}"
                      data-status="rejected"
                    >
                      Reject
                    </button>
                  ` : ""}

                  ${activationPanel}

                  ${featured ? `
                    <button
                      class="secondary"
                      data-unfeature="${escape(project.id)}"
                    >
                      Remove Featured
                    </button>
                  ` : ""}

                  <button
                    class="secondary"
                    data-delete="${escape(project.id)}"
                  >
                    Delete project
                  </button>

                </div>
              </article>
            `;
          }).join("")
        : "No projects found.";

      // Update duration when payment selection changes.

      queue.querySelectorAll("[data-payment-select]").forEach(select => {
        select.addEventListener("change", () => {
          const projectId = select.dataset.paymentSelect;
          const option = select.selectedOptions[0];

          const durationInput = queue.querySelector(
            `[data-payment-days="${projectId}"]`
          );

          if (!durationInput || !option) return;

          const automatic = option.dataset.automatic === "true";

          durationInput.value = automatic
            ? option.dataset.days
            : "7";

          durationInput.readOnly = automatic;
        });
      });

      // Approve and reject projects.

      queue.querySelectorAll("[data-review]").forEach(button => {
        button.onclick = async () => {
          button.disabled = true;

          try {
            const id = button.dataset.review;
            const status = button.dataset.status;

            const reason =
              document.getElementById("reason-" + id)
                ?.value.trim() || null;

            const { error } = await gh
              .from("growth_hub_projects")
              .update({
                status,
                approved_by: user.id,
                approved_at:
                  status === "approved"
                    ? new Date().toISOString()
                    : null,
                rejection_reason:
                  status === "rejected" ? reason : null
              })
              .eq("id", id);

            if (error) throw error;

            GH.message(notice, "Project " + status + ".");

            await loadProjects();

          } catch (error) {
            GH.message(notice, error.message, true);
            button.disabled = false;
          }
        };
      });

      // Activate Featured using one specific confirmed payment.

      queue.querySelectorAll("[data-feature]").forEach(button => {
        button.onclick = async () => {
          button.disabled = true;

          try {
            const projectId = button.dataset.feature;

            const selector = queue.querySelector(
              `[data-payment-select="${projectId}"]`
            );

            const durationInput = queue.querySelector(
              `[data-payment-days="${projectId}"]`
            );

            if (!selector || !durationInput) {
              throw new Error("Select a confirmed payment first.");
            }

            const paymentId = selector.value;
            const option = selector.selectedOptions[0];
            const automatic = option.dataset.automatic === "true";
            const days = Number(durationInput.value);

            if (
              !Number.isInteger(days) ||
              days < 1 ||
              days > 365
            ) {
              throw new Error(
                "Choose a Featured duration from 1 to 365 days."
              );
            }

            if (
              automatic &&
              days !== Number(option.dataset.days)
            ) {
              throw new Error(
                "The automatic package duration cannot be changed."
              );
            }

            // Verify the project is still approved and not featured.

            const { data: project, error: projectCheckError } = await gh
              .from("growth_hub_projects")
              .select("id,status,featured_until")
              .eq("id", projectId)
              .maybeSingle();

            if (projectCheckError) throw projectCheckError;

            if (!project || project.status !== "approved") {
              throw new Error("This project is not approved.");
            }

            if (
              project.featured_until &&
              new Date(project.featured_until).getTime() > Date.now()
            ) {
              throw new Error(
                "This project already has an active Featured placement."
              );
            }

            // Verify the selected payment.

            const { data: payment, error: paymentError } = await gh
              .from("growth_hub_payment_notifications")
              .select("*")
              .eq("id", paymentId)
              .eq("project_id", projectId)
              .eq("status", "confirmed")
              .maybeSingle();

            if (paymentError) throw paymentError;

            if (!payment) {
              throw new Error(
                "Confirmed payment could not be verified."
              );
            }

            if (isPaymentUsed(payment)) {
              throw new Error(
                "This payment has already been used."
              );
            }

            const automaticPayment = isAutomaticPayment(payment);
            const automaticPackage = automaticPayment
              ? getAutomaticPackage(payment)
              : null;

            const verifiedDays = automaticPayment
              ? getAutomaticDuration(payment)
              : days;

            if (
              !verifiedDays ||
              verifiedDays !== days
            ) {
              throw new Error(
                "The selected payment duration is invalid."
              );
            }

            if (automaticPayment && !automaticPackage) {
              throw new Error(
                "The PayPal package could not be identified. Do not activate this payment manually; review its package details first."
              );
            }

            const featuredPackage = automaticPackage
              ? automaticPackage.id
              : null;

            // Manual payments receive the baseline priority.
            const featuredPriority = automaticPackage
              ? automaticPackage.priority
              : 1;

            const now = new Date();
            const activatedAt = now.toISOString();

            const until = new Date(
              now.getTime() + verifiedDays * 86400000
            ).toISOString();

            const marker =
              `${ACTIVATION_MARKER}${payment.id}]`;

            const originalNote = payment.admin_note || "";

            const activationNote = [
              originalNote,
              `${marker} Activated for ${verifiedDays} days on ${activatedAt} by admin ${user.id}.`
            ].filter(Boolean).join("\n");

            // Mark the payment as used before activating the project.

            const { data: markedPayment, error: markError } = await gh
              .from("growth_hub_payment_notifications")
              .update({
                admin_note: activationNote,
                reviewed_by: user.id,
                reviewed_at: activatedAt
              })
              .eq("id", payment.id)
              .eq("project_id", projectId)
              .eq("status", "confirmed")
              .select("id")
              .maybeSingle();

            if (markError) throw markError;

            if (!markedPayment) {
              throw new Error(
                "Payment could not be marked as used. Refresh and try again."
              );
            }

            // Activate the project.

            const { data: updatedProject, error: activationError } = await gh
              .from("growth_hub_projects")
              .update({
                featured_activated_at: activatedAt,
                featured_until: until,
                featured_package: featuredPackage,
                featured_priority: featuredPriority
              })
              .eq("id", projectId)
              .eq("status", "approved")
              .select("id")
              .maybeSingle();

            if (activationError || !updatedProject) {
              // Attempt to restore the payment note if activation fails.

              const { error: rollbackError } = await gh
                .from("growth_hub_payment_notifications")
                .update({
                  admin_note: originalNote,
                  reviewed_by: payment.reviewed_by,
                  reviewed_at: payment.reviewed_at
                })
                .eq("id", payment.id);

              if (rollbackError) {
                throw new Error(
                  "Project activation failed, and the payment marker could not be restored. Please review this payment manually."
                );
              }

              if (activationError) throw activationError;

              throw new Error(
                "Project activation failed. The payment marker was restored."
              );
            }

            GH.message(
              notice,
              `Featured placement activated for ${verifiedDays} days using ${getPaymentLabel(payment)}.`
            );

            await loadProjects();
            await loadPayments();

          } catch (error) {
            GH.message(
              notice,
              error.message || "Featured activation failed.",
              true
            );

            button.disabled = false;
          }
        };
      });

      // Remove Featured placement.

      queue.querySelectorAll("[data-unfeature]").forEach(button => {
        button.onclick = async () => {
          if (!confirm("Remove Featured placement from this project?")) {
            return;
          }

          button.disabled = true;

          try {
            const { error } = await gh
              .from("growth_hub_projects")
              .update({
                featured_until: new Date().toISOString(),
                featured_package: null,
                featured_priority: null
              })
              .eq("id", button.dataset.unfeature);

            if (error) throw error;

            GH.message(notice, "Featured placement removed.");

            await loadProjects();

          } catch (error) {
            GH.message(notice, error.message, true);
            button.disabled = false;
          }
        };
      });

      // Delete projects.

      queue.querySelectorAll("[data-delete]").forEach(button => {
        button.onclick = async () => {
          if (!confirm(
            "Permanently delete this project and its payment notifications? This cannot be undone."
          )) {
            return;
          }

          button.disabled = true;

          try {
            const { error } = await gh
              .from("growth_hub_projects")
              .delete()
              .eq("id", button.dataset.delete);

            if (error) throw error;

            GH.message(notice, "Project deleted.");

            await loadProjects();
            await loadPayments();

          } catch (error) {
            GH.message(notice, error.message, true);
            button.disabled = false;
          }
        };
      });
    }

    // =========================================
    // PAYMENT HISTORY AND REVIEW
    // =========================================

    async function loadPayments() {
      const { data, error } = await gh
        .from("growth_hub_payment_notifications")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const projectIds = [
        ...new Set((data || []).map(payment => payment.project_id))
      ];

      let projectMap = {};

      if (projectIds.length) {
        const { data: projects, error: projectError } = await gh
          .from("growth_hub_projects")
          .select("id,title,status")
          .in("id", projectIds);

        if (projectError) throw projectError;

        projectMap = Object.fromEntries(
          (projects || []).map(project => [
            project.id,
            project
          ])
        );
      }

      payments.innerHTML = data?.length
        ? data.map(payment => {
            const project = projectMap[payment.project_id];
            const automatic = isAutomaticPayment(payment);
            const used = isPaymentUsed(payment);

            return `
              <article class="card">

                <span class="tag">
                  Payment ${escape(payment.status)}
                </span>

                <h3>
                  ${escape(project?.title || "Project unavailable")}
                </h3>

                <p>Client: ${escape(payment.client_id)}</p>

                <p>
                  PayPal transaction:
                  <strong>${escape(payment.paypal_transaction_id || "Not supplied")}</strong>
                </p>

                <p>
                Amount:
                  ${escape(payment.currency)} ${escape(payment.amount)}
                </p>

                <p>${escape(payment.message || "No message supplied")}</p>

                <p class="small">
                  ${automatic ? "Automatic PayPal Checkout" : "Manual payment"}
                </p>

                ${used ? `
                  <p class="small">
                    Featured activation recorded. This payment cannot be reused.
                  </p>
                ` : ""}
                <p class="small">
                  Submitted ${new Date(payment.created_at).toLocaleString()}
                </p>

                ${payment.admin_note ? `
                  <p>Admin note: ${escape(payment.admin_note)}</p>
                ` : ""}

                ${payment.status === "pending" ? `
                  <label>Admin note (optional)</label>

                  <input
                    id="paynote-${escape(payment.id)}"
                    maxlength="500"
                        >

                  <div class="row">
                    <button
                      data-pay-review="${escape(payment.id)}"
                      data-pay-status="confirmed"
                    >
                      Confirm payment
                    </button>

                    <button
                      class="secondary"
                      data-pay-review="${escape(payment.id)}"
                      data-pay-status="rejected"
                    >
                      Reject payment
                    </button>
                  </div>
                ` : ""}

              </article>
            `;
          }).join("")
        : "No payment notifications yet.";

      // Confirm or reject pending payments.
      payments.querySelectorAll("[data-pay-review]").forEach(button => {
        button.onclick = async () => {
          button.disabled = true;

          try {
            const paymentId = button.dataset.payReview;
            const status = button.dataset.payStatus;

            if (!["confirmed", "rejected"].includes(status)) {
              throw new Error("Invalid payment review status.");
            }

            const noteInput = document.getElementById(
              "paynote-" + paymentId
            );

            const adminNote = noteInput?.value.trim() || "";

            const { data: updatedPayment, error: updateError } = await gh
              .from("growth_hub_payment_notifications")
              .update({
                status,
                admin_note: adminNote || null,
                reviewed_by: user.id,
                reviewed_at: new Date().toISOString()
              })
              .eq("id", paymentId)
              .eq("status", "pending")
              .select("id")
              .maybeSingle();
            if (updateError) throw updateError;

            if (!updatedPayment) {
              throw new Error(
                "This payment is no longer pending. Refresh the page."
              );
            }

            GH.message(
              notice,
              status === "confirmed"
                ? "Payment confirmed. It is now available for Featured activation."
                : "Payment rejected."
            );

            await loadProjects();
            await loadPayments();

          } catch (error) {
            GH.message(
              notice,
              error.message || "Could not update payment.",
              true
            );

            button.disabled = false;
          }
        };
      });
    }
      } catch (error) {
    console.error("Growth Hub admin error:", error);

    GH.message(
      notice,
      error.message || "Could not load the admin dashboard.",
      true
    );
  }
});

    
            
