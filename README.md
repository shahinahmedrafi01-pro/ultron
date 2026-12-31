# ULTRON Bot

ULTRON Discord bot, hosted on Railway. Brain stays in Muse; this bot is the body: online 24/7, slash commands, embeds, buttons, message logging.

## Railway setup

1. New Project -> Deploy from GitHub repo -> `shahinahmedrafi01-pro/ultron`
2. Variables -> add one variable:
   - `DISCORD_TOKEN` = ULTRON bot token (from Discord Developer Portal)
3. Deploy. Build command: `npm install`, Start command: `npm start` (Railway detects these automatically).

No other environment variables are needed. Never commit a token to this repo.

## Commands

- `/ping` - check bot is online, shows latency
- `/demo` - embed message with buttons demo
- `/joinvc` - ULTRON joins your voice channel, muted and deafened (in HavenCraft, joins Voice Lounge if you are not in a VC)
- `/leavevc` - ULTRON leaves the voice channel

## Discord Developer Portal

Enable these Privileged Gateway Intents for the bot:
- Message Content Intent (needed to read message text)
