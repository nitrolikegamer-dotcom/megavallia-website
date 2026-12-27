const crypto = require("node:crypto");

function verifyTelegramInitData(initData, botToken) {
  if (!initData || typeof initData !== "string" || !botToken) {
    throw new Error("Telegram authentication is not configured.");
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const userValue = params.get("user");

  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash) || !authDate || !userValue) {
    throw new Error("Invalid Telegram authentication data.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);

  if (authDate > nowSeconds + 30 || nowSeconds - authDate > 60 * 60 * 24) {
    throw new Error("Telegram login has expired. Reopen the Mini App.");
  }

  // Exclude hash only. Keep signature if Telegram supplied it.
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const calculatedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const expected = Buffer.from(calculatedHash, "hex");
  const received = Buffer.from(receivedHash, "hex");

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    throw new Error("Telegram identity could not be verified.");
  }

  let user;

  try {
    user = JSON.parse(userValue);
  } catch {
    throw new Error("Telegram user data is invalid.");
  }

  if (!user || !Number.isSafeInteger(Number(user.id)) || Number(user.id) <= 0) {
    throw new Error("Telegram user ID is invalid.");
  }

  return {
    telegram_user_id: Number(user.id),
    telegram_username:
      typeof user.username === "string" ? user.username.slice(0, 64) : null,
    first_name: String(user.first_name || "Telegram user").slice(0, 128),
    last_name:
      typeof user.last_name === "string" ? user.last_name.slice(0, 128) : null,
    photo_url:
      typeof user.photo_url === "string" ? user.photo_url.slice(0, 1000) : null
  };
}

module.exports = { verifyTelegramInitData };
