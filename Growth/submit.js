document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;
  const membership = await GH.membership(user.id);
  if (!membership?.is_builder) { location.href = "choose-role.html"; return; }

  const form = document.getElementById("projectForm");
  const notice = document.getElementById("notice");

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const values = new FormData(form);
      const image = values.get("project_image");
      if (!(image instanceof File) || !image.size) throw new Error("Please upload a project screenshot.");
      if (image.size > 5 * 1024 * 1024) throw new Error("The screenshot must be 5 MB or smaller.");
      if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) throw new Error("Use a JPG, PNG or WebP screenshot.");

      const ext = image.type === "image/png" ? "png" : image.type === "image/webp" ? "webp" : "jpg";
      const imagePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const upload = await gh.storage.from("growth-hub-project-images").upload(imagePath, image, {
        contentType: image.type, upsert: false
      });
      if (upload.error) throw upload.error;
      const { data: imageData } = gh.storage.from("growth-hub-project-images").getPublicUrl(imagePath);

      const payload = {
        builder_id: user.id,
        title: String(values.get("title")).trim(),
        category: values.get("category"),
        description: String(values.get("description")).trim(),
        website_url: values.get("website_url") || null,
        image_url: imageData.publicUrl,
        help_needed: values.get("help_needed") || null,
        tester_slots: Number(values.get("tester_slots") || 0),
        reward_amount: Number(values.get("reward_amount") || 0),
        reward_currency: values.get("reward_currency") || "USD",
        application_deadline: values.get("application_deadline") ? new Date(values.get("application_deadline")).toISOString() : null,
        status: "pending"
      };
      const { data: project, error } = await gh.from("growth_hub_projects").insert(payload).select("id").single();
      if (error) throw error;

      const transactionId = String(values.get("paypal_transaction_id") || "").trim();
      const amount = Number(values.get("payment_amount") || 0);
      const message = String(values.get("payment_message") || "").trim();
      if (transactionId || amount || message) {
        if (!transactionId || !amount || amount <= 0) {
          GH.message(notice, "Project submitted. Payment notification was not saved: enter both the PayPal transaction ID and amount in My Projects.", true);
          form.reset();
          return;
        }
        const { error: paymentError } = await gh.from("growth_hub_payment_notifications").insert({
          project_id: project.id, client_id: user.id,
          paypal_transaction_id: transactionId, amount, currency: "USD", message: message || null
        });
        if (paymentError) throw new Error("Project submitted, but payment notification could not be saved: " + paymentError.message);
      }
      GH.message(notice, transactionId
        ? "Project submitted for review and your PayPal payment notification was sent to admin. Featured placement waits for manual verification."
        : "Project submitted for review. You can send a PayPal payment notification later from My Projects.");
      form.reset();
    } catch (error) {
      GH.message(notice, error.message || "Unable to submit project.", true);
    } finally {
      button.disabled = false;
    }
  });
});