# Royal Vault backend

This folder is a separate Render service inside the Megavallia website repository.

## Current scope
- Express API health check
- Server-side Telegram Mini App `initData` verification
- Player profile upsert in Supabase
- Demo wallet creation and read
- No real-money deposits, wagers, or cash withdrawals

## Render settings
- Root Directory: `royal-vault`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`

## Environment variables
Set these in the Render service dashboard. Never commit secrets:
- `SUPABASE_URL` = `https://qdmevpurhbrhgfcezcff.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` = the Royal Vault project's service-role/secret key
- `TELEGRAM_BOT_TOKEN` = the BotFather token
- `ALLOWED_ORIGINS` = the exact HTTPS origin hosting the Mini App (comma-separated if needed)

Do not put the service-role key or bot token in browser code or send them in chat.

## Test
After deployment, open `https://YOUR-RENDER-SERVICE.onrender.com/health`.
