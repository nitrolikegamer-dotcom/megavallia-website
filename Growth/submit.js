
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

      // Create project for admin review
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

      const { error } = await gh
        .from("growth_hub_projects")
        .insert(payload);

      if (error) throw error;

      GH.message(
        notice,
        "Your project has been submitted successfully for admin review. Once approved, open My Projects to choose a Featured package and pay securely through PayPal."
      );

      form.reset();

    } catch (error) {
      GH.message(
        notice,
        error.message || "Unable to submit project.",
        true
      );

    } finally {
      button.disabled = false;
      button.textContent = originalButtonText;
    }
  });
});
