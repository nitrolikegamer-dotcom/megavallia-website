document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;
  const root = document.getElementById("projects");
  const { data, error } = await gh.from("growth_hub_projects").select("*").eq("builder_id", user.id).order("created_at", { ascending: false });
  if (error) { root.textContent = error.message; return; }
  if (!data?.length) { root.textContent = "No projects submitted yet."; return; }

  const { data: notices, error: noticeError } = await gh.from("growth_hub_payment_notifications")
    .select("*").eq("client_id", user.id).order("created_at", { ascending: false });
  if (noticeError) { root.textContent = noticeError.message; return; }

  root.innerHTML = data.map(project => {
    const related = notices.filter(n => n.project_id === project.id);
    const latest = related[0];
    const paymentPanel = `<section class="card">
      <h3>Featured placement payment</h3>
      <p class="small">Pay through PayPal, then send the transaction ID and amount. Admin verifies it manually.</p>
      ${latest ? `<p><span class="tag">Payment: ${GH.escape(latest.status)}</span></p><p class="small">Transaction: ${GH.escape(latest.paypal_transaction_id)} · ${GH.escape(latest.currency)} ${GH.escape(latest.amount)}</p>${latest.admin_note ? `<p>${GH.escape(latest.admin_note)}</p>` : ""}` : ""}
      ${latest?.status === "pending" ? `<p class="small">Your notification is awaiting admin review. You can send another after this one is reviewed.</p>` : `
      <form class="payment-form" data-project="${project.id}">
        <label>PayPal transaction ID</label><input name="transaction" required maxlength="200">
        <label>Amount paid (USD)</label><input name="amount" type="number" min="0.01" step="0.01" required>
        <label>Message to admin</label><textarea name="message" rows="2" maxlength="1000" placeholder="I have paid for Featured placement. Please verify."></textarea>
        <button type="submit">Send payment notification</button>
      </form>`}
    </section>`;
    return `<article class="card project">
      ${project.image_url ? `<img src="${GH.escape(project.image_url)}" alt="Project screenshot" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px">` : ""}
      <span class="tag">${GH.escape(project.status)}</span>
      <h3>${GH.escape(project.title)}</h3><p>${GH.escape(project.description)}</p>
      <p class="small">Project expires: ${project.listing_expires_at ? new Date(project.listing_expires_at).toLocaleDateString() : "Not set"}</p>
      <p class="small">Featured: ${project.featured_until && new Date(project.featured_until) > new Date() ? "Active until " + new Date(project.featured_until).toLocaleDateString() : "Not featured"}</p>
      ${project.rejection_reason ? `<p class="notice error">${GH.escape(project.rejection_reason)}</p>` : ""}
      ${paymentPanel}
    </article>`;
  }).join("");

  root.querySelectorAll(".payment-form").forEach(form => form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector("button"); button.disabled = true;
    try {
      const transaction = form.elements.transaction.value.trim();
      const amount = Number(form.elements.amount.value);
      if (!transaction || !Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid PayPal transaction ID and amount.");
      const { error } = await gh.from("growth_hub_payment_notifications").insert({
        project_id: form.dataset.project, client_id: user.id,
        paypal_transaction_id: transaction, amount, currency: "USD",
        message: form.elements.message.value.trim() || null
      });
      if (error) throw error;
      GH.message(notice, "Payment notification sent to admin. Featured placement remains inactive until payment is verified and activated.");
      location.reload();
    } catch (error) {
      alert(error.message);
      button.disabled = false;
    }
  }));
});