
document.addEventListener("DOMContentLoaded", async () => {
  const user = await GH.requireUser();
  if (!user) return;

  try {
    const membership = await GH.membership(user.id);

    if (!membership?.is_earner) {
      location.href = "choose-role.html";
      return;
    }

    const percentage = document.getElementById("profile-percentage");
    const progress = document.getElementById("profile-progress");
    const message = document.getElementById("profile-progress-message");

    if (!percentage || !progress || !message) return;

    const { data, error } = await gh
      .from("growth_hub_profiles")
      .select("professional_name,skills,bio")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    const profile = data || {};

    const completedFields = [
      profile.professional_name,
      profile.skills,
      profile.bio
    ].filter(value => typeof value === "string" && value.trim()).length;

    const totalFields = 3;
    const score = Math.round((completedFields / totalFields) * 100);

    percentage.textContent = `${score}%`;
    progress.style.width = `${score}%`;

    if (score === 100) {
      message.textContent = "🎉 Excellent! Your professional profile is complete.";
    } else if (score >= 67) {
      message.textContent = "Almost there! Complete the remaining information.";
    } else if (score >= 33) {
      message.textContent = "Good start! Add more information to strengthen your profile.";
    } else {
      message.textContent = "Start building your professional identity by adding your details.";
    }

  } catch (error) {
    console.error("Profile completion error:", error);

    const message = document.getElementById("profile-progress-message");
    const percentage = document.getElementById("profile-percentage");

    if (message) {
      message.textContent = "Unable to load profile completion. Please try again later.";
    }

    if (percentage) percentage.textContent = "Unavailable";
  }
});
    
