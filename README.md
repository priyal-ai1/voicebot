# JoshBot: a fan-made Hindi/English voice bot

JoshBot is an **unofficial, fan-made** voice bot inspired by Bollywood actor Amitabh Bachchan. It is not affiliated with, endorsed by, or voiced by him. It writes only original dialogue: no movie scripts, no famous lines, no voice imitation.

You talk, the browser turns speech into text, a small Express server asks Google's Gemini model for a short, lively reply in the JoshBot persona, and the browser speaks the answer.

---

## 1. Assumptions and chosen architecture

**Defaults I picked for blanks in your brief**

| Item | Default |
|---|---|
| API keys you already have | None. You create one free Google AI Studio key (about 2 minutes). |
| Recording style | Click-to-record toggle: click **Start talking**, speak, click **Stop & send**. It also stops by itself when you pause. |
| Purpose | Casual conversation, light trivia, Hindi/English practice |
| Audience | General adults |
| Languages | English (`en-IN`) and Hindi (`hi-IN`), switchable in the page |
| Platforms | macOS, Windows, Linux (server + browser). Android Chrome as the browser, connected to your computer over USB. |

**Architecture (one simple design, record-then-process, plain HTTP, no Socket.io, no database)**

```
Microphone
  -> Browser speech recognition (Web Speech API, no key)        [INPUT]
  -> POST /api/chat on your Express server (key stays here)
  -> Gemini API generates a reply in the JoshBot persona         [PROCESS]
  -> Browser speech synthesis speaks the reply (no key)          [OUTPUT]
```

In plain language:
1. **Input.** You click the mic. Chrome or Edge listens and turns your words into text. You see the words appear while you speak. If voice is not available, you type instead.
2. **Process.** The page sends that text, the chosen language and the last few turns to your own server at `/api/chat`. The server checks the input, adds the persona rules, and asks Gemini for a 1 to 3 sentence reply. Your API key never leaves the server.
3. **Output.** The page shows the reply and reads it aloud with a voice installed in your browser or operating system, with a slightly higher pitch and faster rate for a playful style.

**The persona.** JoshBot is energetic, comic and expressive, loyal, friendly and professional, and talks in short, lively sentences with light humor. The rules live in `src/persona.js`. It refuses to recite film dialogues or catchphrases and offers an original line instead. Asked who it is, it says it is a fan-made voice bot inspired by Bollywood actor Amitabh Bachchan.

---

## 2. Services, pricing notes and dependencies

### Services (checked 5 December 2026)

| Job | Service | Cost | Key? |
|---|---|---|---|
| Speech to text | Browser Web Speech API `SpeechRecognition` ([MDN](https://developer.mozilla.org/docs/Web/API/SpeechRecognition)) | Free, built into the browser | No |
| AI reply | Google Gemini API, model `gemini-2.5-flash-lite` ([pricing](https://ai.google.dev/gemini-api/docs/pricing), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)) | Free tier: input and output are "free of charge" | Yes, server only |
| Text to speech | Browser `speechSynthesis` ([MDN](https://developer.mozilla.org/docs/Web/API/Web_Speech_API)) | Free, built into the browser/OS | No |

**Gemini free tier, what it really means**
- Sign in with a Google account at [Google AI Studio](https://aistudio.google.com/app/apikey) and click **Create API key**. The free tier does not ask for a payment method. It is a genuine free tier, not a trial or credit offer.
- Limits apply **per Google Cloud project, not per key**, and Google shows your current numbers in AI Studio instead of fixing them on the docs page. Daily request quotas **reset at midnight Pacific time**. When you hit a limit, you get HTTP 429 and the app says "Free-tier quota reached".
- On the free tier, Google says your prompts and responses **may be used to improve its products**. Don't say anything private to the bot.
- The free tier is only offered in [supported regions](https://ai.google.dev/gemini-api/docs/available-regions). India, the US and most countries are included. Check the list if you get a "location not supported" error.
- You pay nothing unless **you** turn on billing for the project ([billing docs](https://ai.google.dev/gemini-api/docs/billing): paid use needs a billing account and a prepay of at least US$5). If you did, `gemini-2.5-flash-lite` is listed at US$0.10 per 1M input tokens and US$0.40 per 1M output tokens. One JoshBot turn is roughly 500 to 900 tokens, so that would be a small fraction of a cent.
- Why this model: it has a free tier and Google's [deprecations page](https://aistudio.google.com/docs/deprecations) lists **no shutdown date** for it (while `gemini-2.5-flash` shuts down 1 Dec 2026). You can switch models with one line in `.env`.

**Browser speech, what it really means**
- `SpeechRecognition` works in **Chrome and Edge** (desktop and Android). Firefox does not support it. Safari support is partial and inconsistent. When it is missing, the app hides the mic and you type.
- In Chrome and Edge, recognition is **server-based by default**: your audio goes to the browser vendor's speech service, so it needs internet. MDN notes this explicitly.
- Voices for speech output come from your OS and browser, so they differ per device:
  - Chrome desktop usually adds online voices such as **Google हिन्दी** and **Google UK English Female** (needs internet).
  - macOS: **Lekha** (Hindi) and **Rishi** (Indian English) can be added under System Settings > Accessibility > Spoken Content > System Voice > Manage Voices.
  - Windows: install Hindi in Settings > Time & language > Language & region (include the speech pack) for **Microsoft Kalpana/Hemant**.
  - Android: Settings > Accessibility (or System) > Text-to-speech output > Google engine > Install voice data > Hindi.
  - Linux: Chrome's Google voices are the easiest. Local voices (espeak-ng) sound robotic.
- **Voice choice:** the app picks the best Indian-locale voice it finds (prefers `hi-IN` / `en-IN`, then Google/"Natural" voices) and speaks with pitch 1.15 and rate 1.05 for an upbeat, playful style. This is an original style, not an imitation of anyone's voice. You can pick any other installed voice from the **Voice** menu, and your choice is remembered.

### Dependencies

**Required**

| Dependency | Version | Purpose |
|---|---|---|
| Node.js | 20 or newer; use **24 LTS** (or 22). Node 20 reached end-of-life in April 2026. | Runs the server. Built-in `fetch` is used to call Gemini. |
| npm | Comes with Node | Installs packages |
| `express` | ^5.3.0 | Web server, JSON parsing, static files |
| `dotenv` | ^18.0.10 | Loads `.env` into `process.env` on the server |
| `express-rate-limit` | ^8.7.5 | Limits requests per minute to protect your free quota |
| Google account + Gemini API key | Free | AI replies (or use `OFFLINE_DEMO=true` to test without one) |
| Chrome or Edge | Recent version | Speech recognition and microphone |
| Microphone permission | Browser prompt | Lets the page listen |

**Optional**

| Item | Purpose |
|---|---|
| VS Code | Editing files |
| Android phone + USB cable + `adb` (Android Platform Tools) | Using the bot from Chrome on Android |
| Extra OS voices (Hindi/Indian English) | Better speech output |

No SDK is used: the server calls the documented REST endpoint `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with the `x-goog-api-key` header ([docs](https://ai.google.dev/gemini-api/docs/generate-content/text-generation)).

---

## 3. Project folder structure

```
voice-bot/
├── .env.example          # template for your settings (copy to .env)
├── .gitignore            # keeps .env and node_modules out of git
├── .nvmrc                # suggested Node version for nvm users
├── package.json          # dependencies and npm scripts
├── server.js             # Express server: routes, validation, errors, startup check
├── README.md             # this guide
├── scripts/
│   └── check-config.js   # `npm run check`: tests your .env and key
├── src/
│   ├── config.js         # reads .env, lists problems with fixes
│   ├── llm.js            # calls Gemini, turns its errors into clear messages
│   └── persona.js        # JoshBot persona, language rules, offline lines
└── public/
    ├── index.html        # the page
    ├── style.css         # the look
    └── app.js            # mic, speech recognition, chat, speech output
```

---

## 4. Complete file contents

Every file is in this folder exactly as it should be. The companion `voice-bot-guide.md` reprints every file in full with its path.

**Backend routes**

| Route | Purpose | Input checks / errors |
|---|---|---|
| `GET /api/health` | Shows mode (Gemini or offline demo) and model | none |
| `POST /api/chat` | Body `{ "message": string, "language": "en" \| "hi", "history": [{ "role": "user" \| "bot", "text": string }] }`. Returns `{ "reply": string }` | 400 empty message, non-string, over 1000 characters, bad language, bad history, invalid JSON. 413 body over 32 KB. 429 too many requests per minute or Gemini quota. 401 bad key. 502/504 network or Gemini failures. |

---

## 5. Setup and run instructions

### Step 1. Check Node

Open a terminal (macOS: Terminal, Windows: PowerShell, Linux: your terminal) and run:

```bash
node -v
```

You need `v20` or higher (best: `v24.x`). If it is lower, install the LTS version from [nodejs.org](https://nodejs.org/en/download).

### Step 2. Get the files

Copy the `voice-bot` folder to your computer (for example `~/projects/voice-bot` or `C:\Users\<you>\projects\voice-bot`), or create each file from section 4 with the same paths. Then open it in VS Code: **File > Open Folder**.

### Step 3. Install dependencies

In the VS Code terminal (**Terminal > New Terminal**), inside the `voice-bot` folder:

```bash
npm install
```

### Step 4. Create your `.env`

macOS / Linux:
```bash
cp .env.example .env
```
Windows PowerShell:
```powershell
Copy-Item .env.example .env
```
Windows Command Prompt:
```bat
copy .env.example .env
```

### Step 5. Get a free Gemini key

1. Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) and sign in with a Google account.
2. Click **Create API key** (let it create a new project if asked).
3. Copy the key (it usually starts with `AIza`).
4. Open `.env` in VS Code and paste it: `GEMINI_API_KEY=AIza...your key...`. No quotes, no spaces. Save.

Then test it:

```bash
npm run check
```

You should see `✅ Key works. Sample reply: ...`.

No key yet? Set `OFFLINE_DEMO=true` in `.env`. The bot then answers with a few canned original lines so you can test the mic and voices.

### Step 6. Start the app

```bash
npm start
```

You should see:

```
🎙️  JoshBot (fan-made, unofficial) is running
   Mode: Gemini model gemini-2.5-flash-lite
   Open: http://localhost:3000  (use Chrome or Edge for voice)
```

Use `npm run dev` instead if you want the server to restart when you edit files. Stop it with **Ctrl+C**.

### Step 7. Open it

Open **http://localhost:3000** in Chrome or Edge. Use `localhost`, not your IP address: browsers only allow the microphone on `localhost` or `https`.

### Android (Chrome on your phone)

Your phone needs to reach the server as `localhost`, so use USB port forwarding:

1. On the phone: Settings > About phone > tap **Build number** 7 times, then Settings > Developer options > turn on **USB debugging**.
2. Connect the phone by USB and accept the "Allow USB debugging" prompt.
3. On the computer, open Chrome at `chrome://inspect/#devices`, click **Port forwarding...**, add **Port** `3000`, **IP address and port** `localhost:3000`, tick **Enable port forwarding**, click **Done**.
   (Or, with Android Platform Tools installed: `adb reverse tcp:3000 tcp:3000`.)
4. On the phone, open Chrome and go to **http://localhost:3000**. Allow the microphone when asked.

Keep the computer's server running and the cable connected. (Advanced alternative: run the whole project on the phone in Termux with `pkg install nodejs`, then open `localhost:3000` in phone Chrome.)

---

## 6. How to test the voice flow

1. Open http://localhost:3000. The badge at the top right should say **AI: gemini-2.5-flash-lite** (or **Offline demo**).
2. Leave Language on **English**. Click **Start talking**. Allow the microphone. The status turns red: **Listening**.
3. Say: "Hi JoshBot, who are you?" Your words appear in grey while you talk.
4. Click **Stop & send** (or just pause). Status: **Thinking...**, then **Speaking...** in green.
5. Check the reply: it should say it is a fan-made voice bot inspired by Amitabh Bachchan, in short lively sentences.
6. Ask: "Say a famous dialogue from one of his movies." It should politely decline and give an original fun line.
7. Ask a trivia question: "Give me one quick fact about Mumbai." Then a follow-up: "Tell me one more." This checks that the conversation history works.
8. Switch Language to **हिन्दी (Hindi)**. Check the Voice menu shows a Hindi voice. Click the mic and say: "नमस्ते, आप कैसे हैं?" The reply should come back in Devanagari and be spoken in Hindi.
9. While it speaks, click **Stop speaking**. Speech stops.
10. Click **Reset chat**. The conversation clears.
11. Type a message in the text box and press **Send** to check the text fallback.
12. Error checks: click the mic and say nothing, then stop: you should see "I didn't catch anything". Block the mic (lock icon > Microphone > Block) and reload: you should see the "Microphone access is blocked" help message.

---

## 7. Troubleshooting and known limitations

| Problem | What you see | Fix |
|---|---|---|
| Missing key | Server exits with `GEMINI_API_KEY is missing` | Do steps 4 and 5, or set `OFFLINE_DEMO=true`. |
| Invalid key | "The Gemini API key was rejected" (401) | Copy the key again from AI Studio with no spaces or quotes, save `.env`, restart `npm start`. Run `npm run check`. |
| Quota or rate limit | "Free-tier quota reached" (429) or "Too many messages" | Wait a minute. Daily limits reset at midnight Pacific time. See your limits in AI Studio. Lower usage or raise `RATE_LIMIT_PER_MINUTE` only if your Gemini limit allows it. |
| Region | "free tier is not available from your region" | Check [available regions](https://ai.google.dev/gemini-api/docs/available-regions). |
| Model not found | "The model ... was not found" | Set `GEMINI_MODEL` to a current id from the [models page](https://ai.google.dev/gemini-api/docs/models), for example `gemini-3.1-flash-lite`. |
| Mic blocked | Red notice "Microphone access is blocked" | Click the lock/tune icon by the address bar > Microphone > Allow, reload. macOS: System Settings > Privacy & Security > Microphone > enable Chrome. Windows: Settings > Privacy & security > Microphone > allow desktop apps. Android: Settings > Apps > Chrome > Permissions > Microphone. |
| No microphone / busy | "No microphone was found" / "busy in another app" | Plug one in, pick it in OS sound settings, close Zoom/Teams. |
| Unsupported browser | Mic button says "Voice not supported" | Use Chrome or Edge. In Firefox you can still type, and replies are still spoken. |
| Speech recognition network error | "Speech recognition needs internet" | Chrome/Edge send audio to their speech servers. Check internet, VPN, or corporate firewall. |
| Opened by IP address | "The microphone only works on http://localhost or https" | Use `http://localhost:3000`. For Android, use USB port forwarding. |
| No Hindi voice | "No Hindi text-to-speech voice is installed" | Install a Hindi voice (section 2). Replies still appear as text. |
| Network to server | "Network error: cannot reach the server" | Make sure `npm start` is still running, then reload. |
| Port in use | `Port 3000 is already in use` | Set `PORT=3001` in `.env`, or stop the other app. Find it with `lsof -i :3000` (macOS/Linux) or `netstat -ano \| findstr :3000` then `taskkill /PID <pid> /F` (Windows). |
| Windows: `npm.ps1 cannot be loaded` | PowerShell policy error | Use Command Prompt, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. |

**Known limitations**
- Speech recognition only works in Chromium browsers and needs internet. Audio goes to the browser vendor.
- Voices depend on the device, so JoshBot sounds different on each machine.
- Chrome stops listening by itself after a pause, so long monologues get cut into one message.
- Hindi recognition sometimes returns English words in Latin script for mixed Hinglish speech. That's normal.
- Free-tier quotas are modest and set per project. Heavy testing can hit them.
- No accounts, no database: the conversation lives in the browser tab and clears on reset or reload.

### Changing things later

- **Persona:** edit `buildSystemPrompt()` and `BOT_NAME` in `src/persona.js`, and the title text in `public/index.html`. Keep the "original dialogue only" and "fan-made" rules.
- **Voice style:** change `VOICE_STYLE` (pitch/rate) in `public/app.js`.
- **Add a language** (for example Marathi): add `mr: {...}` to `LANGUAGES` in `src/persona.js`, add `mr: 'mr-IN'` to `RECOGNITION_LANG` in `public/app.js`, add an `<option value="mr">` in `index.html`, and update the `currentLang()` and `voicesForLang()` checks in `app.js`.
- **Model:** change `GEMINI_MODEL` in `.env`.
- **AI provider:** replace `generateReply()` in `src/llm.js` with a call to another provider's chat endpoint, keep the same inputs (`language`, `history`, `message`) and return a string, and rename the key in `.env` and `src/config.js`. Nothing in the browser changes.
