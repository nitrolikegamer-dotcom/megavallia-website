
document.addEventListener("DOMContentLoaded", async () => {
  const notice = document.getElementById("notice");
  const user = await GH.requireUser();

  if (!user) return;

  document.querySelectorAll("[data-role]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const role = btn.dataset.role;

      if (!["builder", "earner", "both"].includes(role)) {
        GH.message(notice, "Please select a valid role.", true);
        return;
      }

      btn.disabled = true;

      try {
        const roles = {
          builder: role === "builder" || role === "both",
          earner: role === "earner" || role === "both"
        };

        const old = await GH.membership(user.id);

        let q = old
          ? gh.from("growth_hub_memberships")
              .update({
                is_builder: old.is_builder || roles.builder,
                is_earner: old.is_earner || roles.earner,
                updated_at: new Date().toISOString()
              })
              .eq("user_id", user.id)
          : gh.from("growth_hub_memberships").insert({
              user_id: user.id,
              is_builder: roles.builder,
              is_earner: roles.earner
            });

        const { error } = await q;
        if (error) throw error;

        location.href = roles.builder
          ? "builder.html"
          : "earner.html";

      } catch (e) {
        GH.message(
          notice,
          e.message || "We couldn't save your selection. Please try again.",
          true
        );
      } finally {
        btn.disabled = false;
      }
    });
  });
});
