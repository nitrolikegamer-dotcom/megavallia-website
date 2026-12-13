(() => {
  const cfg = window.GROWTH_CONFIG || {};
  window.gh = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  window.GH = {
    async user() {
      const { data, error } = await gh.auth.getUser();
      if (error) throw error;
      return data.user;
    },
    async requireUser() {
      const user = await GH.user();
      if (!user) { location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop()); return null; }
      return user;
    },
    async membership(userId) {
      const {data,error}=await gh.from("growth_hub_memberships").select("*").eq("user_id",userId).maybeSingle();
      if(error) throw error; return data;
    },
    async ensureMembership(userId, roles={}) {
      const current=await GH.membership(userId);
      if(current) return current;
      const {data,error}=await gh.from("growth_hub_memberships").insert({
        user_id:userId,is_builder:!!roles.builder,is_earner:!!roles.earner
      }).select().single();
      if(error) throw error; return data;
    },
    async isAdmin(userId) {
      const {data,error}=await gh.from("growth_hub_admins").select("user_id").eq("user_id",userId).maybeSingle();
      if(error) throw error; return !!data;
    },
    async logout(){ await gh.auth.signOut(); location.href="index.html"; },
    message(el,msg,error=false){el.textContent=msg;el.className="notice "+(error?"error":"success");},
    escape(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  };
  document.addEventListener("DOMContentLoaded", async()=>{
    const email=document.querySelector("[data-user-email]");
    const user=await GH.user().catch(()=>null);
    if(email) email.textContent=user?.email||"Not signed in";
    document.querySelectorAll("[data-logout]").forEach(b=>b.addEventListener("click",()=>GH.logout()));
  });
})();