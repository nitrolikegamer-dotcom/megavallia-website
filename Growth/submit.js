
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  const membership = await GH.membership(user.id);

  if (!membership?.is_builder) {
    location.href = "choose-role.html";
    return;
  }

  const form = document.getElementById("projectForm");
  const notice = document.getElementById("notice");

  if (!form || !notice) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const button = form.querySelector('button[type="submit"]');
    const originalButtonText = button.textContent;

    button.disabled = true;
    button.textContent = "Submitting...";

    let projectCreated = false;

    try {
      const values = new FormData(form);

      // Project image validation
      const image = values.get("project_image");

      if (!(image instanceof File) || !image.size) {
        throw new Error("Please upload a project screenshot.");
      }

      if (image.size > 5 * 1024 * 1024) {
        throw new Error("The screenshot must be 5 MB or smaller.");
      }

      if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
        throw new Error("Use a JPG, PNG or WebP screenshot.");
      }

      // Project information
      const title = String(values.get("title") || "").trim();
      const category = String(values.get("category") || "").trim();
      const description = String(values.get("description") || "").trim();
      const websiteUrl = String(values.get("website_url") || "").trim();
      const helpNeeded = String(values.get("help_needed") || "").trim();

      if (title.length < 3 || title.length > 100) {
        throw new Error("Project name must be between 3 and 100 characters.");
      }

      if (!category) {
        throw new Error("Please choose a project category.");
      }

      if (description.length < 30 || description.length > 5000) {
        throw new Error("Project description must be between 30 and 5,000 characters.");
      }

      if (websiteUrl && !/^https?:\/\//i.test(websiteUrl)) {
        throw new Error("Website links must start with https:// or http://.");
      }

      // Worker and reward validation
      const testerSlots = Number(values.get("tester_slots") || 0);
      const rewardAmount = Number(values.get("reward_amount") || 0);
      const rewardCurrency = values.get("reward_currency") || "USD";

      if (!Number.isInteger(testerSlots) || testerSlots < 0 || testerSlots > 10000) {
        throw new Error("Workers needed must be a whole number between 0 and 10,000.");
      }

      if (!Number.isFinite(rewardAmount) || rewardAmount < 0) {
        throw new Error("Enter a valid non-negative reward amount.");
      }

      if (!["USD", "KES", "EUR", "GBP"].includes(rewardCurrency)) {
        throw new Error("Please select a valid reward currency.");
      }

      // Application deadline validation
      const deadlineValue = values.get("application_deadline");
      let applicationDeadline = null;

      if (deadlineValue) {
        const deadline = new Date(deadlineValue);

        if (Number.isNaN(deadline.getTime())) {
          throw new Error("Please enter a valid application deadline.");
        }

        if (deadline.getTime() <= Date.now()) {
          throw new Error("Application deadline must be in the future.");
        }

        applicationDeadline = deadline.toISOString();
      }

      // Featured payment validation BEFORE creating the project
      const transactionId = String(
        values.get("paypal_transaction_id") || ""
      ).trim();

      const amountValue = String(
        values.get("payment_amount") || ""
      ).trim();

      const amount = amountValue ? Number(amountValue) : 0;

      const message = String(
        values.get("payment_message") || ""
      ).trim();

      const hasPaymentDetails = Boolean(transactionId || amountValue || message);

      if (hasPaymentDetails) {
        if (!transactionId || !amountValue || !Number.isFinite(amount) || amount <= 0) {
          throw new Error(
            "For Featured payment verification, enter both the PayPal transaction ID and a valid amount. You can also leave all payment fields empty and submit the project."
          );
        }

        if (transactionId.length > 200 || message.length > 1000) {
          throw new Error("Please check the Featured payment details.");
        }
      }

      // Upload project screenshot
      const ext = image.type === "image/png"
        ? "png"
        : image.type === "image/webp"
          ? "webp"
          : "jpg";

      const imagePath =
        `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const upload = await gh.storage
        .from("growth-hub-project-images")
        .upload(imagePath, image, {
          contentType: image.type,
          upsert: false
        });

      if (upload.error) throw upload.error;

      const { data: imageData } = gh.storage
        .from("growth-hub-project-images")
        .getPublicUrl(imagePath);

      if (!imageData?.publicUrl) {
        throw new Error("Unable to retrieve the uploaded project image.");
      }

      // Create project
      const payload = {
        builder_id: user.id,
        title,
        category,
        description,
        website_url: websiteUrl || null,
        image_url: imageData.publicUrl,
        help_needed: helpNeeded || null,
        tester_slots: testerSlots,
        reward_amount: rewardAmount,
        reward_currency: rewardCurrency,
        application_deadline: applicationDeadline,
        status: "pending"
      };

      const { data: project, error } = await gh
        .from("growth_hub_projects")
        .insert(payload)
        .select("id")
        .single();

      if (error) throw error;

      projectCreated = true;

      // Optional Featured payment notification
      if (hasPaymentDetails) {
        const { error: paymentError } = await gh
          .from("growth_hub_payment_notifications")
          .insert({
            project_id: project.id,
            client_id: user.id,
            paypal_transaction_id: transactionId,
            amount,
            currency: "USD",
            message: message || null
          });

        if (paymentError) {
          GH.message(
            notice,
            "Your project was submitted successfully, but the Featured payment notification could not be saved. Please contact admin or use My Projects.",
            true
          );

          form.reset();
          return;
        }
      }

      // Success
      GH.message(
        notice,
        hasPaymentDetails
          ? "Project submitted for review. Your PayPal payment notification was sent to admin. Featured placement remains pending manual verification."
          : "Project submitted for review. You can submit a Featured payment notification later from My Projects."
      );

      form.reset();

    } catch (error) {
      const message = projectCreated
        ? "Your project was created, but another step failed: " + (error.message || "Unknown error.")
        : error.message || "Unable to submit project.";

      GH.message(notice, message, true);

    } finally {
      button.disabled = false;
      button.textContent = originalButtonText;
    }
  });
});
        
