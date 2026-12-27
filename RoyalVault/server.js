require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { createClient } = require("@supabase/supabase-js");
const { verifyTelegramInitData } = require("./telegram-auth");

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "TELEGRAM_BOT_TOKEN"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const app = express();
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(value => value.trim()).filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed."));
  }
}));

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "royal-vault-api", mode: "demo-credits" });
});

app.post("/api/auth/telegram", authLimiter, async (req, res) => {
  try {
    const profile = verifyTelegramInitData(req.body?.initData, process.env.TELEGRAM_BOT_TOKEN);

    const { data: player, error: playerError } = await supabase
      .from("rv_players")
      .upsert(profile, { onConflict: "telegram_user_id" })
      .select("id, telegram_user_id, telegram_username, first_name, last_name, photo_url, status, created_at")
      .single();

    if (playerError) throw playerError;
    if (player.status !== "active") {
      return res.status(403).json({ error: "This account is not currently active." });
    }

    const { error: walletError } = await supabase
      .from("rv_wallets")
      .upsert({ player_id: player.id }, { onConflict: "player_id", ignoreDuplicates: true });

    if (walletError) throw walletError;

    const { data: wallet, error: readWalletError } = await supabase
      .from("rv_wallets")
      .select("demo_balance, currency_label")
      .eq("player_id", player.id)
      .single();

    if (readWalletError) throw readWalletError;

    res.json({
      player,
      wallet,
      mode: "demo-credits",
      notice: "Demo credits have no cash value and cannot be deposited or withdrawn."
    });
  } catch (error) {
    console.error("Telegram sign-in failed:", error.message);
    res.status(401).json({ error: error.message || "Unable to sign in with Telegram." });
  }
});

app.use((error, _req, res, _next) => {
  console.error("Request error:", error.message);
  res.status(400).json({ error: "Request could not be processed." });
});

const port = Number(process.env.PORT || 10000);
app.listen(port, "0.0.0.0", () => {
  console.log(`Royal Vault API listening on port ${port}`);
});
