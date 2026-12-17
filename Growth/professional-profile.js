
document.addEventListener("DOMContentLoaded", async () => {
  const form = document.getElementById("profile-form");
  const notice = document.getElementById("notice");
  const saveButton = document.getElementById("save-profile");

  const nameInput = document.getElementById("professional-name");
  const skillsInput = document.getElementById("skills");
  const bioInput = document.getElementById("bio");
  const paypalInput = document.getElementById("paypal-email");
  const shareInput = document.getElementById("share-paypal");

  if (!form || !saveButton || !notice) return;

  const originalButtonText = "Save professional profile";

  saveButton.disabled = true;
  saveButton.textContent = "Loading profile...";

  const user = await GH.requireUser();
  if (!user) return;

  try {
    const membership = await GH.membership(user.id);

    if (!membership) {
      location.href = "choose-role.html";
      return;
    }

    const [professionalResult, privateResult] = await Promise.all([
      gh.from("growth_hub_profiles")
        .select("professional_name,skills,bio")
        .eq("user_id", user.id)
        .maybeSingle(),

      gh.from("growth_hub_private_profiles")
        .select("paypal_email,share_paypal_with_builders")
        .eq("user_id", user.id)
        .maybeSingle()
    ]);

    if (professionalResult.error) {
      throw professionalResult.error;
    }

    if (privateResult.error) {
      throw privateResult.error;
    }

    const professional = professionalResult.data || {};
    const privateProfile = privateResult.data || {};

    nameInput.value = professional.professional_name || "";
    skillsInput.value = professional.skills || "";
    bioInput.value = professional.bio || "";

    paypalInput.value = privateProfile.paypal_email || "";

    shareInput.checked =
      privateProfile.share_paypal_with_builders === true;

  } catch (error) {
    GH.message(
      notice,
      error.message || "Unable to load your profile. You can still try saving.",
      true
    );
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = originalButtonText;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (saveButton.disabled) return;

    const professionalName = nameInput.value.trim();
    const skills = skillsInput.value.trim();
    const bio = bioInput.value.trim();
    const paypalEmail = paypalInput.value.trim();
    const sharePaypal = shareInput.checked && paypalEmail.length > 0;

    if (
      professionalName.length > 100 ||
      skills.length > 2000 ||
      bio.length > 1000
    ) {
      GH.message(
        notice,
        "Please check the length of your professional information.",
        true
      );
      return;
    }

    if (
      paypalEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(paypalEmail)
    ) {
      GH.message(
        notice,
        "Please enter a valid PayPal email address.",
        true
      );
      return;
    }

    if (shareInput.checked && !paypalEmail) {
      GH.message(
        notice,
        "Add your PayPal email before allowing builders to see it.",
        true
      );
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving your profile...";

    let professionalSaved = false;

    try {
      const now = new Date().toISOString();

      const { error: professionalError } = await gh
        .from("growth_hub_profiles")
        .upsert({
          user_id: user.id,
          professional_name: professionalName,
          skills,
          bio,
          updated_at: now
        }, {
          onConflict: "user_id"
        });

      if (professionalError) throw professionalError;

      professionalSaved = true;

      const { error: privateError } = await gh
        .from("growth_hub_private_profiles")
        .upsert({
          user_id: user.id,
          paypal_email: paypalEmail,
          share_paypal_with_builders: sharePaypal,
          updated_at: now
        }, {
          onConflict: "user_id"
        });

      if (privateError) {
        throw privateError;
      }

      GH.message(
        notice,
        "Your professional profile and payment preferences have been saved."
      );

    } catch (error) {
      const message = professionalSaved
        ? "Your professional information was saved, but your payment preferences could not be saved. Please try again."
        : error.message || "Unable to save your professional profile.";

      GH.message(notice, message, true);

    } finally {
      saveButton.disabled = false;
      saveButton.textContent = originalButtonText;
    }
  });
});
      
