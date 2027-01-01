
require("dotenv").config();

const crypto = require("node:crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { createClient } = require("@supabase/supabase-js");
const { verifyTelegramInitData } = require("./telegram-auth");

const required = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TELEGRAM_BOT_TOKEN"
];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  }
);

const app = express();

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      allowedOrigins.length === 0 ||
      allowedOrigins.includes(origin)
    ) {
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

const spinLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const historyLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

// All values and weights are controlled by the server.
const MIN_STAKE = 5;
const MAX_STAKE = 100;

const WHEEL_SEGMENTS = [
  { key: "miss1", label: "No prize", multiplier: 0, weight: 20 },
  { key: "miss2", label: "No prize", multiplier: 0, weight: 20 },
  { key: "half", label: "Half prize", multiplier: 0.5, weight: 15 },
  { key: "even", label: "Even prize", multiplier: 1, weight: 15 },
  { key: "double", label: "Double prize", multiplier: 2, weight: 12 },
  { key: "bonus15", label: "Bonus prize", multiplier: 1.5, weight: 10 },
  { key: "bonus2", label: "Double bonus", multiplier: 2, weight: 6 },
  { key: "jackpot", label: "Jackpot", multiplier: 5, weight: 2 }
];

function chooseWheelSegment() {
  const number = crypto.randomInt(100);
  let total = 0;

  for (const segment of WHEEL_SEGMENTS) {
    total += segment.weight;

    if (number < total) {
      return segment;
    }
  }

  return WHEEL_SEGMENTS[0];
}

async function getActivePlayer(initData) {
  const profile = verifyTelegramInitData(
    initData,
    process.env.TELEGRAM_BOT_TOKEN
  );

  const { data: player, error } = await supabase
    .from("rv_players")
    .select("id, telegram_user_id, first_name, status")
    .eq("telegram_user_id", profile.telegram_user_id)
    .single();

  if (error || !player) {
    throw new Error("Player account not found.");
  }

  if (player.status !== "active") {
    throw new Error("This account is not active.");
  }

  return player;
}

async function requireAdmin(initData) {
  const profile = verifyTelegramInitData(
    initData,
    process.env.TELEGRAM_BOT_TOKEN
  );

  const { data: admin, error } = await supabase
    .from("rv_admins")
    .select("telegram_user_id, role")
    .eq("telegram_user_id", profile.telegram_user_id)
    .maybeSingle();

  if (error) throw error;

  if (!admin || !["owner", "admin"].includes(admin.role)) {
    const denied = new Error("Admin access required.");
    denied.status = 403;
    throw denied;
  }

  return { profile, admin };
}

async function countRows(table) {
  const { count, error } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true });

  if (error) throw error;

  return count || 0;
}

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "royal-vault-api",
    mode: "demo-credits",
    minimumStake: MIN_STAKE,
    maximumStake: MAX_STAKE
  });
});

// TELEGRAM AUTHENTICATION
app.post("/api/auth/telegram", authLimiter, async (req, res) => {
  try {
    const profile = verifyTelegramInitData(
      req.body?.initData,
      process.env.TELEGRAM_BOT_TOKEN
    );

    const { data: player, error: playerError } = await supabase
      .from("rv_players")
      .upsert(profile, { onConflict: "telegram_user_id" })
      .select(
        "id, telegram_user_id, telegram_username, first_name, last_name, photo_url, status, created_at"
      )
      .single();

    if (playerError) throw playerError;

    if (player.status !== "active") {
      return res.status(403).json({
        error: "This account is not currently active."
      });
    }

    const { error: walletError } = await supabase
      .from("rv_wallets")
      .upsert(
        { player_id: player.id },
        {
          onConflict: "player_id",
          ignoreDuplicates: true
        }
      );

    if (walletError) throw walletError;

    const { data: wallet, error: readWalletError } = await supabase
      .from("rv_wallets")
      .select("demo_balance, currency_label")
      .eq("player_id", player.id)
      .single();

    if (readWalletError) throw readWalletError;

    return res.json({
      player,
      wallet,
      mode: "demo-credits",
      notice: "Demo credits have no monetary value."
    });

  } catch (error) {
    console.error("Telegram sign-in failed:", error.message);

    return res.status(401).json({
      error: "Unable to sign in with Telegram."
    });
  }
});

// VARIABLE-STAKE DEMO SPIN
app.post("/api/spin", spinLimiter, async (req, res) => {
  try {
    const player = await getActivePlayer(req.body?.initData);

    const idempotencyKey = req.body?.idempotencyKey;
    const stake = req.body?.stake;

    if (
      typeof idempotencyKey !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(idempotencyKey)
    ) {
      return res.status(400).json({
        error: "Invalid spin request."
      });
    }

    // Never trust the browser's stake value.
    if (
      !Number.isInteger(stake) ||
      stake < MIN_STAKE ||
      stake > MAX_STAKE
    ) {
      return res.status(400).json({
        error: `Choose a whole-number stake between ${MIN_STAKE} and ${MAX_STAKE} demo credits.`
      });
    }

    // The server independently chooses the wheel result.
    const segment = chooseWheelSegment();

    const payout = Number(
      (stake * segment.multiplier).toFixed(2)
    );

    const dynamicLabel =
      segment.multiplier === 0
        ? "No prize"
        : `${payout} credits · ${segment.multiplier}x`;

    const { data, error } = await supabase.rpc(
      "rv_apply_demo_spin",
      {
        p_player_id: player.id,
        p_idempotency_key: idempotencyKey,
        p_stake: stake,
        p_segment_key: segment.key,
        p_segment_label: dynamicLabel,
        p_payout: payout,
        p_random_outcome: {
          source: "server",
          mode: "demo-credits",
          stake,
          multiplier: segment.multiplier
        }
      }
    );

    if (error) {
      if (error.message?.includes("Not enough demo credits")) {
        return res.status(400).json({
          error: "Not enough demo credits."
        });
      }

      throw error;
    }

    return res.json({
      ...data,
      stake,
      multiplier: segment.multiplier,
      segment_key: segment.key,
      segment_label: dynamicLabel,
      payout,
      mode: "demo-credits",
      notice: "Demo credits have no monetary value."
    });

  } catch (error) {
    console.error("Demo spin failed:", error.message);

    return res.status(400).json({
      error: error.message === "Player account not found."
        ? error.message
        : "Unable to complete the demo spin."
    });
  }
});

// PLAYER SPIN HISTORY
app.post("/api/spin-history", historyLimiter, async (req, res) => {
  try {
    const player = await getActivePlayer(req.body?.initData);

    const { data: spins, error } = await supabase
      .from("rv_spins")
      .select(
        "id, stake, segment_key, segment_label, payout, net_result, created_at"
      )
      .eq("player_id", player.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw error;

    return res.json({
      spins: spins || [],
      mode: "demo-credits"
    });

  } catch (error) {
    console.error("Spin history failed:", error.message);

    return res.status(400).json({
      error: "Unable to load spin history."
    });
  }
});

// FAMILY WALLET RATE LIMIT
const familyLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

// GET INDIVIDUAL FAMILY WALLET AND HISTORY
app.post("/api/family/wallet", familyLimiter, async (req, res) => {
  try {
    const player = await getActivePlayer(req.body?.initData);

    const { error: createError } = await supabase
      .from("rv_family_wallets")
      .upsert(
        { player_id: player.id },
        { onConflict: "player_id", ignoreDuplicates: true }
      );

    if (createError) throw createError;

    const [walletResult, paymentsResult, ledgerResult, withdrawalsResult] =
      await Promise.all([
        supabase
          .from("rv_family_wallets")
          .select("id, balance, currency, updated_at")
          .eq("player_id", player.id)
          .single(),

        supabase
          .from("rv_family_payment_requests")
          .select("id, provider, amount, currency, provider_reference, status, admin_note, created_at")
          .eq("player_id", player.id)
          .order("created_at", { ascending: false })
          .limit(20),

        supabase
          .from("rv_family_ledger")
          .select("id, entry_type, amount, balance_after, description, created_at")
          .eq("player_id", player.id)
          .order("created_at", { ascending: false })
          .limit(30),

        supabase
          .from("rv_family_withdrawal_requests")
          .select("id, amount, currency, payout_method, status, admin_note, created_at, paid_at")
          .eq("player_id", player.id)
          .order("created_at", { ascending: false })
          .limit(20)
      ]);

    for (const result of [
      walletResult,
      paymentsResult,
      ledgerResult,
      withdrawalsResult
    ]) {
      if (result.error) throw result.error;
    }

    return res.json({
      wallet: walletResult.data,
      payments: paymentsResult.data || [],
      transactions: ledgerResult.data || [],
      withdrawals: withdrawalsResult.data || [],
      currency: "KES",
      mode: "family-wallet"
    });

  } catch (error) {
    console.error("Family wallet failed:", error.message);
    return res.status(400).json({
      error: "Unable to load family wallet."
    });
  }
});

// SUBMIT A FAMILY CONTRIBUTION PAYMENT
// This does NOT credit the wallet. Admin approval is required.
app.post("/api/family/payments/request", familyLimiter, async (req, res) => {
  try {
    const player = await getActivePlayer(req.body?.initData);

    const {
      provider,
      amount,
      payerPhone,
      providerReference,
      note
    } = req.body || {};

    const allowedProviders = [
      "airtel_money",
      "mpesa",
      "bank_transfer",
      "other"
    ];

    if (!allowedProviders.includes(provider)) {
      return res.status(400).json({
        error: "Choose a valid payment method."
      });
    }

    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount < 1 ||
      amount > 1000000
    ) {
      return res.status(400).json({
        error: "Enter a valid contribution amount in KSh."
      });
    }

    if (
      payerPhone != null &&
      (typeof payerPhone !== "string" || payerPhone.length > 40)
    ) {
      return res.status(400).json({
        error: "Invalid phone number."
      });
    }

    if (
      providerReference != null &&
      (typeof providerReference !== "string" ||
        providerReference.trim().length > 120)
    ) {
      return res.status(400).json({
        error: "Invalid payment reference."
      });
    }

    if (
      note != null &&
      (typeof note !== "string" || note.length > 500)
    ) {
      return res.status(400).json({
        error: "Your note is too long."
      });
    }

    const { data, error } = await supabase
      .from("rv_family_payment_requests")
      .insert({
        player_id: player.id,
        provider,
        amount: Number(amount.toFixed(2)),
        currency: "KES",
        payer_phone: payerPhone?.trim() || null,
        provider_reference: providerReference?.trim() || null,
        player_note: note?.trim() || null
      })
      .select("id, provider, amount, currency, status, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({
          error: "That payment reference has already been submitted."
        });
      }
      throw error;
    }

    return res.status(201).json({
      request: data,
      message: "Payment submitted for manual verification. Your wallet has not yet been credited."
    });

  } catch (error) {
    console.error("Family payment request failed:", error.message);
    return res.status(400).json({
      error: "Unable to submit payment request."
    });
  }
});

// REQUEST A FAMILY WALLET WITHDRAWAL
// This records a request; it does not send money.
app.post("/api/family/withdrawals/request", familyLimiter, async (req, res) => {
  try {
    const player = await getActivePlayer(req.body?.initData);

    const {
      amount,
      payoutMethod,
      payoutPhone,
      payoutAccount,
      note
    } = req.body || {};

    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount < 1 ||
      amount > 1000000
    ) {
      return res.status(400).json({
        error: "Enter a valid withdrawal amount."
      });
    }

    if (
      !["airtel_money", "mpesa", "bank_transfer"].includes(payoutMethod)
    ) {
      return res.status(400).json({
        error: "Choose a valid payout method."
      });
    }

    for (const value of [payoutPhone, payoutAccount]) {
      if (value != null && (typeof value !== "string" || value.length > 150)) {
        return res.status(400).json({
          error: "Invalid payout details."
        });
      }
    }

    if (note != null && (typeof note !== "string" || note.length > 500)) {
      return res.status(400).json({
        error: "Your note is too long."
      });
    }

    const { data, error } = await supabase.rpc(
      "rv_request_family_withdrawal",
      {
        p_player_id: player.id,
        p_amount: Number(amount.toFixed(2)),
        p_payout_method: payoutMethod,
        p_payout_phone: payoutPhone?.trim() || null,
        p_payout_account: payoutAccount?.trim() || null,
        p_player_note: note?.trim() || null
      }
    );

    if (error) {
      if (error.message?.includes("Insufficient available")) {
        return res.status(400).json({
          error: "Insufficient available family wallet balance."
        });
      }
      throw error;
    }

    return res.status(201).json({
      request: data,
      message: "Withdrawal request submitted for manual processing."
    });

  } catch (error) {
    console.error("Family withdrawal request failed:", error.message);
    return res.status(400).json({
      error: "Unable to submit withdrawal request."
    });
  }
});

// ADMIN: REVIEW A FAMILY CONTRIBUTION
app.post("/api/family/admin/payments/review", adminLimiter, async (req, res) => {
  try {
    const { profile } = await requireAdmin(req.body?.initData);

    const {
      requestId,
      approved,
      adminNote
    } = req.body || {};

    if (
      typeof requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
      typeof approved !== "boolean"
    ) {
      return res.status(400).json({
        error: "Invalid payment review request."
      });
    }

    if (
      adminNote != null &&
      (typeof adminNote !== "string" || adminNote.length > 500)
    ) {
      return res.status(400).json({
        error: "Admin note is too long."
      });
    }

    const { data, error } = await supabase.rpc(
      "rv_review_family_payment",
      {
        p_request_id: requestId,
        p_approved: approved,
        p_admin_telegram_user_id: String(profile.telegram_user_id),
        p_admin_note: adminNote?.trim() || null
      }
    );

    if (error) throw error;

    return res.json({
      result: data,
      message: approved
        ? "Contribution approved and family wallet credited."
        : "Contribution rejected."
    });

  } catch (error) {
    if (error.status === 403) {
      return res.status(403).json({
        error: "Admin access required."
      });
    }

    console.error("Family payment review failed:", error.message);
    return res.status(400).json({
      error: "Unable to review payment request."
    });
  }
});


// ADMIN: LOAD FAMILY WALLET REQUESTS AND MEMBER BALANCES
app.post("/api/family/admin/requests", adminLimiter, async (req, res) => {
  try {
    const { profile, admin } = await requireAdmin(req.body?.initData);

    const [paymentsResult, withdrawalsResult, walletsResult] =
      await Promise.all([
        supabase
          .from("rv_family_payment_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),

        supabase
          .from("rv_family_withdrawal_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),

        supabase
          .from("rv_family_wallets")
          .select("player_id, balance, currency, updated_at")
          .order("updated_at", { ascending: false })
          .limit(500)
      ]);

    for (const result of [
      paymentsResult,
      withdrawalsResult,
      walletsResult
    ]) {
      if (result.error) throw result.error;
    }

    const rows = [
      ...(paymentsResult.data || []),
      ...(withdrawalsResult.data || [])
    ];

    const playerIds = [...new Set([
      ...rows.map(row => row.player_id),
      ...(walletsResult.data || []).map(row => row.player_id)
    ])];

    let players = [];

    if (playerIds.length) {
      const { data, error } = await supabase
        .from("rv_players")
        .select(
          "id, telegram_user_id, telegram_username, first_name, last_name"
        )
        .in("id", playerIds);

      if (error) throw error;
      players = data || [];
    }

    const playerMap = new Map(
      players.map(player => [
        player.id,
        {
          player_id: player.id,
          telegram_user_id: player.telegram_user_id,
          telegram_username: player.telegram_username,
          player_name:
            [player.first_name, player.last_name]
              .filter(Boolean)
              .join(" ") ||
            (player.telegram_username
              ? "@" + player.telegram_username
              : "Telegram member")
        }
      ])
    );

    const attachPlayer = row => ({
      ...row,
      ...(playerMap.get(row.player_id) || {
        player_name: "Unknown member",
        telegram_username: null,
        telegram_user_id: null
      })
    });

    return res.json({
      admin: {
        telegram_user_id: profile.telegram_user_id,
        role: admin.role
      },
      payments: (paymentsResult.data || []).map(attachPlayer),
      withdrawals: (withdrawalsResult.data || []).map(attachPlayer),
      wallets: (walletsResult.data || []).map(wallet => ({
        ...wallet,
        ...(playerMap.get(wallet.player_id) || {
          player_name: "Unknown member"
        })
      }))
    });

  } catch (error) {
    if (error.status === 403) {
      return res.status(403).json({
        error: "Admin access required."
      });
    }

    console.error("Family admin queue failed:", error.message);

    return res.status(400).json({
      error: "Unable to load family wallet requests."
    });
  }
});


// ADMIN: APPROVE, REJECT OR MARK WITHDRAWAL AS PAID
app.post(
  "/api/family/admin/withdrawals/review",
  adminLimiter,
  async (req, res) => {
    try {
      const { profile } = await requireAdmin(req.body?.initData);

      const { requestId, action, adminNote } = req.body || {};

      if (
        typeof requestId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
        !["approve", "reject", "paid"].includes(action)
      ) {
        return res.status(400).json({
          error: "Invalid withdrawal review request."
        });
      }

      if (
        adminNote != null &&
        (typeof adminNote !== "string" || adminNote.length > 500)
      ) {
        return res.status(400).json({
          error: "Admin note is too long."
        });
      }

      const { data, error } = await supabase.rpc(
        "rv_admin_review_family_withdrawal",
        {
          p_request_id: requestId,
          p_action: action,
          p_admin_telegram_user_id: String(profile.telegram_user_id),
          p_admin_note: adminNote?.trim() || null
        }
      );

      if (error) throw error;

      return res.json({
        result: data,
        message:
          action === "paid"
            ? "Withdrawal marked paid and wallet debited."
            : action === "approve"
              ? "Withdrawal approved. Funds remain reserved."
              : "Withdrawal rejected. Reserved funds released."
      });

    } catch (error) {
      if (error.status === 403) {
        return res.status(403).json({
          error: "Admin access required."
        });
      }

      console.error("Family withdrawal review failed:", error.message);

      return res.status(400).json({
        error:
          error.message?.includes("already") ||
          error.message?.includes("Only ")
            ? error.message
            : "Unable to process withdrawal request."
      });
    }
  }
);


// PRIVATE ADMIN DASHBOARD
app.post("/api/admin/overview", adminLimiter, async (req, res) => {
  try {
    const { profile, admin } = await requireAdmin(req.body?.initData);

    const [
      playerCount,
      spinCount,
      playersResult,
      recentSpinsResult
    ] = await Promise.all([
      countRows("rv_players"),
      countRows("rv_spins"),

      supabase
        .from("rv_players")
        .select(
          "id, telegram_user_id, telegram_username, first_name, last_name, status, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(200),

      supabase
        .from("rv_spins")
        .select(
          "id, player_id, stake, segment_key, segment_label, payout, net_result, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(50)
    ]);

    if (playersResult.error) throw playersResult.error;
    if (recentSpinsResult.error) throw recentSpinsResult.error;

    const players = playersResult.data || [];
    const playerIds = players.map(player => player.id);

    let wallets = [];

    if (playerIds.length > 0) {
      const { data, error } = await supabase
        .from("rv_wallets")
        .select("player_id, demo_balance, currency_label, updated_at")
        .in("player_id", playerIds);

      if (error) throw error;

      wallets = data || [];
    }

    const walletByPlayer = new Map(
      wallets.map(wallet => [wallet.player_id, wallet])
    );

    const playerRows = players.map(player => ({
      ...player,
      wallet: walletByPlayer.get(player.id) || {
        demo_balance: 0,
        currency_label: "demo credits",
        updated_at: null
      }
    }));

    let totalWalletCredits = 0;

    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("rv_wallets")
        .select("demo_balance")
        .range(from, from + 999);

      if (error) throw error;

      const page = data || [];

      for (const wallet of page) {
        totalWalletCredits += Number(wallet.demo_balance || 0);
      }

      if (page.length < 1000) break;
      if (from >= 99000) break;
    }

    const recentSpins = recentSpinsResult.data || [];
    const recentPrizeDistribution = {};

    for (const spin of recentSpins) {
      const label = spin.segment_label || spin.segment_key || "Unknown";

      recentPrizeDistribution[label] =
        (recentPrizeDistribution[label] || 0) + 1;
    }

    const nameByPlayer = new Map(
      players.map(player => [
        player.id,
        [player.first_name, player.last_name]
          .filter(Boolean)
          .join(" ") ||
          (player.telegram_username
            ? "@" + player.telegram_username
            : "Telegram player")
      ])
    );

    return res.json({
      mode: "demo-credits",

      admin: {
        telegram_user_id: profile.telegram_user_id,
        role: admin.role
      },

      stats: {
        totalPlayers: playerCount,
        totalSpins: spinCount,
        totalWalletDemoCredits: totalWalletCredits,
        playersShown: playerRows.length,
        recentSpinsShown: recentSpins.length
      },

      players: playerRows,

      recentSpins: recentSpins.map(spin => ({
        ...spin,
        player_name: nameByPlayer.get(spin.player_id) || "Player"
      })),

      recentPrizeDistribution
    });

  } catch (error) {
    if (error.status === 403) {
      return res.status(403).json({
        error: "Admin access required."
      });
    }

    console.error("Admin overview failed:", error.message);

    return res.status(401).json({
      error: "Unable to verify admin access or load dashboard."
    });
  }
});

// GENERAL ERROR HANDLER
app.use((error, _req, res, _next) => {
  console.error("Request error:", error.message);

  res.status(400).json({
    error: "Request could not be processed."
  });
});

const port = Number(process.env.PORT || 10000);

app.listen(port, "0.0.0.0", () => {
  console.log(`Royal Vault API listening on port ${port}`);
});
