# HomeCook AI

Cook what you already have — a fridge-photo recipe finder and weekly meal planner that runs entirely in your browser.

**Live:** https://jctansg.github.io/homecook-ai/

## Features
- Snap your fridge, leftovers or pantry — or type / dictate the ingredients — and get weeknight recipes
- Weekly meal plans with calorie-per-day, budget, diet and household-size targets
- Consolidated grocery list grouped by aisle, with tick-off checkboxes
- Diet, allergy and time-limit aware; adults/children headcount split
- On-device speech: browser voices for playback, Whisper for dictation — audio never leaves the machine
- Auto-detected currency, locale and timezone via browser Intl APIs
- BYOK settings panel: any OpenAI-compatible `/chat/completions` endpoint — vision models recommended for photos
- Dark/light theme, installable PWA; twelve UI languages

## Languages
English, 中文, हिन्दी, Español, Français, Bahasa Indonesia, Português, Русский, العربية, 日本語, 한국어, Tiếng Việt — pick a language in the topbar.

## How it works
- Runs entirely in the browser; no backend of its own
- Bring your own key: point it at any OpenAI-compatible `/chat/completions` endpoint — the API key stays in localStorage (`homecook-ai`) and requests go straight from your browser to your endpoint
- Photos are sent to your configured endpoint only; nothing is stored on any server
- Speech output uses the browser's built-in voices; dictation downloads a small Whisper model once and runs on-device via transformers.js (cached by the service worker)

## Run locally
Any static server from the repo root or this folder:
```bash
python3 -m http.server 8000
# → http://localhost:8000/homecook-ai/index.html
```
