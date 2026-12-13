document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;
  const queue = document.getElementById("queue");
  const payments = document.getElementById("payments");
  const notice = document.getElementById("notice");
  try {
    if (!await GH.isAdmin(user.id)) {
      queue.textContent = "Access denied. Your account is not registered as a Growth Hub administrator.";
      payments.textContent = "Admin access required.";
      return;
    }
    await loadProjects();
    await loadPayments();

    async function loadProjects() {
      const { data, error } = await gh.from("growth_hub_projects").select("*")
        .in("status", ["pending", "approved", "rejected"]).order("created_at", { ascending: false });
      if (error) throw error;
      queue.innerHTML = data?.length ? data.map(p => {
        const featured = p.featured_until && new Date(p.featured_until) > new Date();
        return `<article class="card project">
          ${p.image_url ? `<img src="${GH.escape(p.image_url)}" alt="Project screenshot" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px">` : ""}
          <span class="tag">${GH.escape(p.status)}</span><h3>${GH.escape(p.title)}</h3>
          <p>${GH.escape(p.category)} · ${new Date(p.created_at).toLocaleString()}</p><p>${GH.escape(p.description)}</p>
          <p class="small">Client ID: ${GH.escape(p.builder_id)} · Featured: ${featured ? "Active until " + new Date(p.featured_until).toLocaleDateString() : "No"}</p>
          ${p.website_url ? `<a href="${GH.escape(p.website_url)}" target="_blank" rel="noopener">Open project link</a>` : ""}
          <label>Rejection reason</label><textarea id="reason-${p.id}" rows="2">${GH.escape(p.rejection_reason || "")}</textarea>
          <div class="row">
            ${p.status === "pending" ? `<button data-review="${p.id}" data-status="approved">Approve</button><button class="secondary" data-review="${p.id}" data-status="rejected">Reject</button>` : ""}
            ${p.status === "approved" && !featured ? `<div><label>Featured duration (days)</label><input id="days-${p.id}" type="number" min="1" max="365" value="7"><button data-feature="${p.id}">Activate Featured</button></div>` : ""}
            ${featured ? `<button class="secondary" data-unfeature="${p.id}">Remove Featured</button>` : ""}
            <button class="secondary" data-delete="${p.id}">Delete project</button>
          </div>
        </article>`;
      }).join("") : "No projects found.";

      queue.querySelectorAll("[data-review]").forEach(b => b.onclick = async () => {
        const id = b.dataset.review, status = b.dataset.status;
        const reason = document.getElementById("reason-" + id)?.value.trim() || null;
        const { error } = await gh.from("growth_hub_projects").update({
          status, approved_by: user.id, approved_at: status === "approved" ? new Date().toISOString() : null,
          rejection_reason: status === "rejected" ? reason : null
        }).eq("id", id);
        if (error) return GH.message(notice, error.message, true);
        GH.message(notice, "Project " + status + "."); await loadProjects();
      });
      queue.querySelectorAll("[data-feature]").forEach(b => b.onclick = async () => {
        const id = b.dataset.feature;
        const days = Number(document.getElementById("days-" + id).value);
        if (!Number.isInteger(days) || days < 1 || days > 365) return GH.message(notice, "Choose a Featured duration from 1 to 365 days.", true);
        const { data: payment, error: paymentError } = await gh.from("growth_hub_payment_notifications")
          .select("id").eq("project_id", id).eq("status", "confirmed").limit(1).maybeSingle();
        if (paymentError) return GH.message(notice, paymentError.message, true);
        if (!payment) return GH.message(notice, "Confirm a PayPal payment for this project before activating Featured.", true);
        const until = new Date(Date.now() + days * 86400000).toISOString();
        const { error } = await gh.from("growth_hub_projects").update({ featured_activated_at: new Date().toISOString(), featured_until: until }).eq("id", id);
        if (error) return GH.message(notice, error.message, true);
        GH.message(notice, "Featured placement activated."); await loadProjects();
      });
      queue.querySelectorAll("[data-unfeature]").forEach(b => b.onclick = async () => {
        if (!confirm("Remove Featured placement from this project?")) return;
        const { error } = await gh.from("growth_hub_projects").update({ featured_until: new Date().toISOString() }).eq("id", b.dataset.unfeature);
        if (error) return GH.message(notice, error.message, true);
        GH.message(notice, "Featured placement removed."); await loadProjects();
      });
      queue.querySelectorAll("[data-delete]").forEach(b => b.onclick = async () => {
        if (!confirm("Permanently delete this project and its payment notifications? This cannot be undone.")) return;
        const { error } = await gh.from("growth_hub_projects").delete().eq("id", b.dataset.delete);
        if (error) return GH.message(notice, error.message, true);
        GH.message(notice, "Project deleted."); await loadProjects(); await loadPayments();
      });
    }

    async function loadPayments() {
      const { data, error } = await gh.from("growth_hub_payment_notifications").select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const projectIds = [...new Set((data || []).map(n => n.project_id))];
      let projectMap = {};
      if (projectIds.length) {
        const { data: projects, error: projectError } = await gh.from("growth_hub_projects")
          .select("id,title,status").in("id", projectIds);
        if (projectError) throw projectError;
        projectMap = Object.fromEntries((projects || []).map(p => [p.id, p]));
      }
      payments.innerHTML = data?.length ? data.map(n => {
        const p = projectMap[n.project_id];
        return `<article class="card">
          <span class="tag">Payment ${GH.escape(n.status)}</span>
          <h3>${GH.escape(p?.title || "Project unavailable")}</h3>
          <p>Client: ${GH.escape(n.client_id)}</p>
          <p>PayPal transaction: <strong>${GH.escape(n.paypal_transaction_id)}</strong></p>
          <p>Amount: ${GH.escape(n.currency)} ${GH.escape(n.amount)}</p>
          <p>${GH.escape(n.message || "No message supplied")}</p>
          <p class="small">Submitted ${new Date(n.created_at).toLocaleString()}</p>
          ${n.admin_note ? `<p>Admin note: ${GH.escape(n.admin_note)}</p>` : ""}
          ${n.status === "pending" ? `<label>Admin note (optional)</label><input id="paynote-${n.id}" maxlength="500"><div class="row"><button data-pay-review="${n.id}" data-pay-status="confirmed">Confirm PayPal payment</button><button class="secondary" data-pay-review="${n.id}" data-pay-status="rejected">Reject payment</button></div>` : ""}
        </article>`;
      }).join("") : "No payment notifications yet.";
      payments.querySelectorAll("[data-pay-review]").forEach(b => b.onclick = async () => {
        const id = b.dataset.payReview, status = b.dataset.payStatus;
        const note = document.getElementById("paynote-" + id)?.value.trim() || null;
        const { error } = await gh.from("growth_hub_payment_notifications").update({
          status, admin_note: note, reviewed_by: user.id, reviewed_at: new Date().toISOString()
        }).eq("id", id);
        if (error) return GH.message(notice, error.message, true);
        GH.message(notice, "Payment " + status + ". Featured placement still needs separate activation.");
        await loadPayments();
      });
    }
  } catch (error) {
    GH.message(notice, error.message || "Unable to load admin dashboard.", true);
    queue.textContent = "Unable to load project queue.";
  }
});