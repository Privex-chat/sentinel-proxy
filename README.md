# sentinel-proxy

> Lightweight Windows proxy that lets the Sentinel Vencord plugin connect to a selfbot running on a remote server. Runs silently in the background and starts automatically on boot.

Part of the [Sentinel](https://github.com/Privex-chat/sentinel) project.

---

## When You Need This

**You need the proxy if:**
- Your selfbot runs on a remote server (Railway, Fly.io, a VPS)
- You're using the Vencord plugin on Windows
- You want to connect the plugin to the remote selfbot

**You don't need the proxy if:**
- Your selfbot runs on the same machine as Discord
- You're using [sentinel-web](https://github.com/Privex-chat/sentinel-web) instead of the plugin

---

## How It Works

The proxy runs locally on `http://localhost:42969` and forwards all requests — including SSE streams — to your configured remote selfbot URL. The Vencord plugin connects to the proxy as if it were a local selfbot.

This gets around browser CORS restrictions and mixed-content rules that can interfere with long-lived SSE connections to remote HTTPS servers. The proxy also logs every request to the console, making it a useful debugging tool.

---

## Requirements

- Windows 10 or newer
- Node.js 18 or newer

---

## Setup

### Step 1 — Get the files

```bash
git clone https://github.com/Privex-chat/sentinel-proxy.git
```

Or download the ZIP and extract it.

### Step 2 — Configure

Edit `config.json`:

```json
{
  "port": 42969,
  "target": "https://your-selfbot-url.com"
}
```

Replace the target with your remote selfbot's URL.

### Step 3 — Test it

```bash
node sentinel-proxy.js
```

Then test:

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" http://localhost:42969/api/status
```

### Step 4 — Install autostart

Double-click `install-startup.bat`. This creates a startup entry so the proxy runs silently every time you log in to Windows, and also starts it immediately.

---

## Plugin Configuration

Set your Vencord plugin's **Sentinel URL** to:

```
http://localhost:42969
```

Keep your **Sentinel Token** the same — the proxy forwards it to your remote selfbot.

---

## Removing Autostart

1. Press `Win+R`, type `shell:startup`, press Enter
2. Delete `SentinelProxy.vbs`

---

## Full Setup Guide

[docs/proxy.md](https://github.com/Privex-chat/sentinel/blob/main/docs/proxy.md)

---

## Related

- [sentinel-selfbot](https://github.com/Privex-chat/sentinel-selfbot) — The data collection engine
- [sentinel-plugin](https://github.com/Privex-chat/sentinel-plugin) — Vencord plugin UI
- [sentinel-web](https://github.com/Privex-chat/sentinel-web) — Browser dashboard (no proxy needed)

---

## License

[PolyForm Noncommercial License 1.0.0](LICENSE)
