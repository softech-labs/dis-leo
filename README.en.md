# Dis Léo

[Français](README.md)

**He prepares. You decide. He does it.**

Dis Léo is a personal assistant that does your chores for you. Léo prepares the work, then shows you a card. One card = one decision: **Yes**, **No** or **Later**. Nothing happens without your yes.

- **Everything stays on your PC.** Léo runs on your machine, at the address `127.0.0.1`. Your settings and his memory stay in your folder.
- **Nothing else to install.** Léo only needs Node.js. No other dependency.
- **AI is optional.** Without AI, Léo works with simple rules.

The app itself is in French today.

## Install

**Windows**: open PowerShell, paste this line, then press Enter.

```powershell
irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
```

TLS or SSL error on an older Windows? Paste this line instead (it turns on TLS 1.2 before downloading):

```powershell
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
```

**macOS and Linux**: you need Node.js 22 or later (from [nodejs.org](https://nodejs.org)). Open a terminal, then:

```sh
curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh
```

Then type `leo tableau` to start. On Windows, open a **new** PowerShell window first: the `leo` command only exists in windows opened after the install.

**Good to know**: this command downloads and runs the code of the `main` branch as is, with no checksum: any change published on `main` reaches everyone who installs afterwards. To read it first: download [`install.sh`](install.sh) or [`install.ps1`](install.ps1), read it (it then downloads the rest of the code from `main`, also with no checksum), then run it (`sh install.sh` on macOS and Linux, `powershell -ExecutionPolicy Bypass -File install.ps1` on Windows).

No administrator rights needed. On Windows, Léo downloads Node.js if it is missing, creates the « Dis Léo » icon and starts with Windows. On macOS and Linux, he does not start on his own at login.

Running the command again updates Léo. To uninstall:
- **Windows**: Settings > Apps > Dis Léo > Uninstall (or `desinstaller.ps1` in Léo's folder);
- **macOS and Linux**: `curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh -s -- --desinstaller`

Your settings and Léo's memory, in `~/.disleo` (by default), are kept.

## Three chores Léo does for you

| Chore | What Léo prepares | What he does after your yes |
| --- | --- | --- |
| **Tidy up your PC** | Duplicates, big forgotten files, a messy folder (Downloads, Desktop…) | He tidies up, or sets files aside in his bin `_corbeille_leo` |
| **Sort your Gmail** | Your inbox grouped by sender. He only reads the headers, never the content | He archives (he never deletes), or asks to unsubscribe, on a separate card |
| **Prepare LinkedIn** | Drafts of posts, follow-ups and messages, tips for your profile | He copies the text and opens the page: you are the one who clicks Post or Send |

**The golden rule: nothing is posted, sent, deleted or moved without your yes.**
For these three chores, what Léo moves and what he archives in Gmail can be undone: say « remets comme avant » ("put it back"). Two things cannot be undone: permanently deleting a file (never offered by default, it takes two clicks) and an unsubscribe request that has already been sent.

Outside these chores, other accepted actions cannot be undone either: a file written or a command run by an AI over MCP (a replaced file is overwritten with no backup copy), a post, a draft saved in your mailbox, a project created. Read the card carefully before you say yes.

On LinkedIn, Léo never clicks for you (no likes, no invitations): LinkedIn forbids it. And he never follows up with someone who has never answered you.

## Another way on Windows: `DisLeo-Setup.exe`

`DisLeo-Setup.exe` is not published as a download yet. When it is, it will be on the repository's Releases page. Until then, build it yourself on Windows with `npm run installateur` (see below).

1. Double-click **`DisLeo-Setup.exe`**.
2. That's it. Léo installs in your user folder (no administrator rights needed), downloads Node.js if it is missing, creates the « Dis Léo » icon on the Desktop, starts with Windows and opens in your browser.

Running `DisLeo-Setup.exe` again updates Léo. To remove it: Settings > Apps > Dis Léo > Uninstall. You choose whether to keep his settings and memory.

The installer is not signed yet. Windows may show "Windows protected your PC": click "More info", then "Run anyway".

## Talk with your own voice (VoiceStudio, optional)

Léo can read his answers in your voice, thanks to VoiceStudio, a free app that runs on your PC (Windows 10/11). You install it yourself (Microsoft Store or the official `.exe`), you create your voice, then in Léo: Paramètres → « Ma voix » → tick « Activer ma voix », pick your voice, Essayer; then turn on the speaker button « Lire les réponses à voix haute » next to the text box. Everything stays on your PC. Note: the default voice model does not allow commercial use. Step by step (in French): [docs/VOIX.md](docs/VOIX.md).

---

## Reading your documents

Give Léo a file with the paperclip (or drop it on the page) and ask your question, or name a file on your PC: "quel est le loyer dans Contrat bureau.pdf ?".

- **What it reads**: PDF (scanned pages and filled forms included), Word (.docx and old .doc), Excel (.xlsx, .xls, .ods), CSV, PowerPoint (.pptx and old .ppt), LibreOffice (.odt, .odp), .rtf, .epub books, saved web pages, photos of paper documents and plain text.
- **It shows where it found the answer**: page, cell, slide or section, with the line itself. Spreadsheet totals and averages are computed by Léo's code, not guessed by the AI.
- **It says what it could not read**: locked or damaged files, blurry pages, images not read yet.
- **"Shall I remember this?"**: after explaining a paper (contract, invoice, certificate, payslip…), Léo offers to keep the useful facts: everything, the essentials, just this once, or no. The list comes first and every line can be unticked; salary, health and personal numbers start unticked. Nothing is kept without your click, and it all stays on your PC.
- **Reading always happens on your PC.** With Ollama the answer is written there too. With an online model, Léo asks first, with a button, before sending pieces of the document.
- **A document never gives Léo orders**: hidden instructions are reported, not followed.

## Deep research

For scholarships, competitions, calls, grants, enrolments… (or when you say "recherche approfondie sur…"), Léo searches in several rounds: it reads, notes what is missing (deadline, amount, conditions, official site), follows the links and searches again, PDFs included. At most 18 pages, about a minute. Leads appear as they are found, and **Arrêter** keeps what is already there.

You get an ordered file: best lead first, then open, opening soon, to confirm, closed. Each card has the page's own image, the status, days left, amount, conditions and first thing to do, and every fact points to its page. The "official site" badge is only for recognised addresses. Conditions are compared with your profile **on your PC**: your profile never goes into a search or to an online model. Facts are read by code; your model only writes the short advice.

Search needs no key and no account: five independent engines open to assistants (Parallel, You.com, Exa, Keenable, Firecrawl), two at a time, rotating; when one refuses, the next takes over. DuckDuckGo and Wikipedia remain as backup. **Only the search words leave your PC**, never your profile, documents or chat. Those engines do see the words and your IP address, and Exa's terms let it keep and use the queries it receives. Free access has per-connection limits and may change. Set `"recherche": { "libres": false }` in `config.json` to opt out.

Léo also works out what words mean ("bourse": a scholarship or a stock exchange?) from the pages found, your sentence and the conversation; when unsure it says what it understood and offers the other meaning on a button. With a small local model, questions about the world are searched first and answered from the pages read.

## "Detailed animated explanation"

Under an answer that explains something, click **Explication animée détaillée**, or ask in your own words, typos included. With no topic in the request, Léo uses the one you were discussing, and it looks for sources by itself when some are missing. Ask for the news too and it adds up to three newspaper headlines less than a month old, word for word, each with its date on screen; opinions, questions and guides are left out. A topic about you or someone else never goes to the web without your click. On politics, both sides get the same space, in the words of their own platforms, and no AI rewrites the lines. Léo writes a 3 to 10 scene script from the facts in that answer, completed with exact sentences from Vikidia and Wikipedia (always credited; nothing is looked up for a private document). Each scene shows the thing itself: the virus gets in, antibodies stick to it, magma rises. For 42 common topics (vaccines, volcanoes, inflation, fridges, planes, GPS…), a sentence that is too technical is replaced by a plain one written by the team, tagged “À lire” (further reading) instead of “Source”. Each line shows the fact it comes from and its link. You edit it, then approve it. It plays in the chat, wide or phone format, and one button turns it into a video file in Videos › Léo Studio. Your browser makes the video (Edge or Chrome recommended), so there is nothing else to install.

**Voice**: one button adds free, natural French voices for Léo, Sam and Robi (about 245 MB, once), downloaded from github.com and huggingface.co only when you click, checked, then used offline. Léo then also reads its chat answers with its own voice (speaker button), unless "Ma voix" is on. Older computers (before about 2013) get a lighter voice. Without it the video is silent, with the lines on screen. No voice on macOS yet.

**Good to know**: the AI rewrites the facts in simple words. Léo rejects lines where it sees a changed number, name or meaning, but that check can miss some, so read the fact under each line. If you publish a video with this voice, say it is machine-made and credit "Pocket TTS, Kyutai, CC BY 4.0" (the page shows the exact line to copy).

## A simulation: one life, choices, numbers

Ask for the life of someone who becomes a billionaire, with an age and a price, in as long a message as you like. Léo tells the story of **Noé, an invented character**, and computes every number on your PC, offline, from real US market years 1928 to 2025 (Damodaran, NYU Stern) replayed 1,500 times. Move a slider and the film follows. It is a calculation about the past, never advice, and every frame says so. The message box grows as you type: Enter sends, Shift+Enter adds a line.

## "Make me…": the thing itself, not a list of tools

Posters, logos, banners, business cards and simple drawings open next to the chat; change them by talking, then save the image. "Animate this photo" or "a 30-second video with my photos" turns attached pictures into a short video (FFmpeg needed). Realistic image generation, photo retouching, music and 3D are not there yet: Léo says so in one sentence and offers what it can deliver. Tools are listed only when you ask for them.

## Léo learns from its mistakes

Nothing to set up. If Léo gets it wrong, tell it the way you would tell a person: "that's not right", or "no, I mean study grants". It starts again right away and remembers. Under each answer, **Good answer** and **Not right** do the same.

**Settings › Léo's progress** shows what it missed, what it learned and its exam score, before and now. A lesson that makes it understand less is dropped. Everything stays on your PC; a web page or a document never teaches it anything.

His brain can learn too: approve good answers, and from 25 of them Léo prepares a file for a free Google Colab page (`entrainement/entrainer-leo.ipynb`, Unsloth). The old and the new brain then take the same exam, and he keeps the better one. You carry the file yourself; Léo sends nothing.

For developers: `npm run foule -- --personnes 1000` has simulated people ask the real Léo about every feature and writes a report; `npm run entrainer` rebuilds its learned intent sorter from `src/entraineur/phrases.json`.

## Keep coding when Claude hits its limit

Tell Léo "travaille avec Claude", or run `leo coder` in your project folder. Claude Code opens with your own subscription. When it hits its limit, a small team of free AIs takes over with a handover note; when the limit resets, Claude takes the next request. This needs [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (MIT), a separate app that pools free tiers.

Free AIs read the project files online: Léo asks once per project, so say no for client code. The `claude` program runs unmodified; Léo never reads your sign-in and writes nothing to Windows or to Claude Code's settings. As one of Léo's own brains, FreeLLMAPI only gets general questions: never your documents, profile, memory or chat history.

Code team: pick one of your projects, then say what to fix. The team works on a copy, writes the code and a test, and Léo runs your project's real tests after your yes, shows the real output and sends failures back, three times at most. Without tests, Léo says it doesn't know whether it works. Nothing enters your project until you click, and "remets comme avant" takes it out. The copy is not a prison: code that wants the internet, another program or your files asks for a second yes.

## For developers

### Getting started

You need Node.js 22 or later. No dependency to install.

```bash
npm link          # creates the "leo" command (otherwise: node bin/leo.mjs …)
leo tableau       # opens the board at http://127.0.0.1:4747
```

| Command | What it does |
| --- | --- |
| `leo tableau` | Opens the decision board (default command). Another Léo still running is replaced by the version you launch |
| `leo arreter [--maintenant]` | Really turns Léo off (closing the page is not enough). `--maintenant`: even if it is working |
| `leo pc <folder>` | Looks for duplicates and big forgotten files |
| `leo emploi [keyword]` | Looks for job offers matching your profile |
| `leo mails` | Groups your Gmail inbox by sender |
| `leo connecter-gmail` | Links Léo to your Gmail (once) |
| `leo relancer` | Runs the actions that were waiting for a connection |
| `leo reseau` | Shows the detected connection quality |
| `leo mcp` | MCP entry point for AIs installed on the PC |
| `leo cle-mcp` | Shows the MCP address and key (for a tunnel) |
| `leo economies` | Tokens saved thanks to Léo |
| `leo nettoyer-secrets [--oui]` | Shows, then hides with `--oui`, old passwords, cards and IBANs stored in clear text (Léo must be closed) |
| `leo essai` | Real-life trial with your own AI brain and the internet, in a sandbox: nothing is sent, posted, deleted or paid; report in `~/.disleo/essais`; asks before using a paid AI brain (`--oui` accepts in advance) (details in French: README.md, « Essayer Léo en vrai ») |
| `leo version` (or `--version`, `-v`) | Shows the version |

The old `mandat` command still works.

Environment variables:

| Variable | Effect |
| --- | --- |
| `PORT` | Board port (4747 by default). Note: the browser extension and `leo cle-mcp` assume port 4747 |
| `DISLEO_DIR` | Data folder (`~/.disleo` by default; the old `MANDAT_DIR` still works) |
| `MANDAT_OUVRIR` | Opens the browser when the board starts |
| `MANDAT_SANS_NAVIGATEUR` | Never opens the browser (used when Windows starts) |

Build the installer (on Windows): `npm run installateur` creates `dist/DisLeo-Setup.exe` from the latest version committed in git.

### Your data

Everything is in `~/.disleo` (or in `DISLEO_DIR`). The old `~/.mandat` folder is renamed automatically. Your settings and secrets are kept there **in plain text**, on your PC: `config.json` (settings, Gmail OAuth client, Postiz key), `cles.json` (online brain keys), `courriel.json` (IMAP app password), `gmail.json` (Gmail sign-in token), `mcp.json` (MCP key). They never go into the repository. Do not sync this folder, do not share it and do not put it in git. If you turn on the public showcase (`leo vitrine`, off by default), only its small summary leaves your PC (who is working, department by department, never a name, text, file or key), to your own Cloudflare service; the token stays in `vitrine.json`. Setup: [`vitrine/LISEZMOI.md`](vitrine/LISEZMOI.md) (in French).

On first launch, Léo creates `config.json`:

```json
{
  "profil": { "nom": "", "ville": "", "site": "", "competences": [], "exclure": [], "langues": ["fr"] },
  "ia": { "fournisseur": "auto" },
  "pc": { "tailleMinGrosFichierMo": 200, "ageMinJours": 90 }
}
```

### Modules

The chores' code is in [`src/modules/`](src/modules/) (20 modules): `pc`, `rangement`, `rangement-intelligent`, `mails`, `linkedin`, `emploi`, `messages`, `publications`, `routines`, `rappels`, `projets`, `applis`, `sante`, `reglages`, `dev`, `atelier`, `boutique`, `profil`, `reunion`, `outils-proposes`. Each module prepares cards; the action only runs after your yes. Reminders (« rappelle-moi d'appeler maman demain à 18h ») are only scheduled after your yes; Léo never pays for you and refuses to help with hacking.

### AI

Setting `ia.fournisseur` in `config.json` (see [`src/ia.mjs`](src/ia.mjs)):

- **`auto`** (default): Léo looks for a local engine running on your PC: Ollama, LM Studio, Jan or llama.cpp. Free, private, works offline.
- **Ollama starts by itself** when you open Léo (if installed). A light in the menu shows whether it is on; you can turn this off in Settings.
- **With Ollama, Léo gets ready ahead of time**: the model reads the part that never changes as soon as you open the page or start typing, then only reads your new sentence. To measure it on your PC: `node scripts/essai-vitesse.mjs`.
- **Online brains** (optional): OpenRouter, Z.ai, NVIDIA, Groq, DeepSeek, Qwen (Alibaba), Kimi (Moonshot), FreeLLMAPI. You create your own key; it stays in `~/.disleo/cles.json`. If one is exhausted or down, Léo moves to the next. Note: what you ask them is sent to that service.
- **`workers-ai`**: Cloudflare's free quota (needs `ia.compte` and the `CLOUDFLARE_API_TOKEN` variable).
- **`aucune`**: no-AI mode, 0 tokens, rules only.

By default, the local engine comes before online brains. Léo masks the keys, passwords, cards and IBANs he recognises (the `masquer` function in [`src/memoire.mjs`](src/memoire.mjs)); he does not recognise them all, so never paste a secret into a request.

Verifiable sources: when Léo searches the web (prices, opening hours, official link…), he checks that each link really exists before showing it to you, without ever touching your computer or your local network ([`src/sources.mjs`](src/sources.mjs)). Verified sources appear under his bubble, in the board and in the extension; a link he could not check is removed from the answer. If he finds none, he says so instead of guessing.

### Connectors

- **Gmail (sorting)**: in Google Cloud Console, create an OAuth client ID of type "Desktop app" and enable the Gmail API. Add `"mails": { "clientId": "...", "clientSecret": "..." }` to `~/.disleo/config.json` (never to the repository), then run `leo connecter-gmail`. The sign-in token is kept in `~/.disleo/gmail.json`.
- **Mailbox over IMAP** (Gmail, Outlook, Yahoo): with an "app password", Léo sees your latest mails (sender, subject, date) and saves drafts. He never sends: you click Send. See [`src/courriel.mjs`](src/courriel.mjs).
- **LinkedIn**: drafts copied to the clipboard; you post yourself.
- **Postiz**: one account to schedule your posts (TikTok, YouTube, Instagram, Facebook, LinkedIn, X…). Each post needs its own yes.
- **Zapier** (over MCP): see [`src/connecteurs.mjs`](src/connecteurs.mjs).
- **GitHub**: planned, not wired up yet (just a catalogue entry, no call to GitHub).

### Browser extension

The [`extension/`](extension/) folder holds a Manifest V3 extension (Chrome, Edge, Opera, Brave…). It shows Léo on any web page. To install it: open the browser's extensions page, turn on "Developer mode", then "Load unpacked" and pick the `extension` folder. The board shows a 6-digit code to pair it; the extension gets its own revocable token that only opens the `/api/ext/*` routes.

Cards in the chat: when Léo asks you to decide something, the card and its Yes / No / Later buttons show up inside his chat bubble, on the board and in the extension. The popup keeps its own conversation (its title starts with "Navigateur · "); it can answer Yes / No / Later on the cards it shows, but click-only cards (uninstalling, an AI command, publishing…) are confirmed on the board. You can open the "Navigateur · " conversation from the board's conversation list.

### MCP: plug in your other AIs

Léo speaks MCP. An AI (Claude Desktop, Qwen Code, Cursor, ChatGPT…) can ask him to act on your PC. Léo exposes **32 tools** (list in [`src/outils.mjs`](src/outils.mjs)). Most of them only read.

- **Go through a card and wait for your yes**: `leo_creer_projet`, `leo_ecrire_fichier`, `leo_executer`, `leo_examiner`, `leo_routine`, and `leo_utiliser_outil` for an action. `leo_proposer_outil` shows a recommendation on a card: nothing is installed without your consent.
- **Act right away, without a card**: `leo_ouvrir_dans_editeur` (opens a file in VS Code), `leo_mission` (starts command-line agents, such as Codex or Claude Code, in an empty temporary folder), `leo_retenir` (adds a lesson to the notebook), `leo_prospect_maj` (adds or changes a tracked contact), `leo_profil_mettre_a_jour` (changes your profile; a card then lets you undo it).

An AI only touches the folders you declare in `config.json`:

```json
{ "espaces": ["C:\\Users\\you\\Documents\\Project"] }
```

AI installed on the PC (add to its MCP configuration):

```json
{ "mcpServers": { "dis-leo": { "command": "node", "args": ["C:\\path\\to\\dis-leo\\bin\\leo.mjs", "mcp"] } } }
```

Cloud AI (ChatGPT): make the board reachable with an HTTP tunnel (for example `cloudflared tunnel --url http://127.0.0.1:4747`), then give the address shown by `leo cle-mcp`. With an HTTP tunnel (`cloudflared`, `ngrok http`), only `/mcp` answers: the board and the `/api/*` API recognise the tunnel's relay headers and host name, and refuse the request. Never use a raw TCP tunnel (`ssh -R`, `ngrok tcp`): it does not add these headers and would open the whole board.

Prefer the key in the `Authorization: Bearer <key>` header; the key in the address (`/mcp/<key>`) can be refused with `"mcp": { "cleDansAdresse": false }`. The MCP key gives read access, without a card, to the allowed spaces (and to the tools that act right away, see above). Never share it. If it has leaked: delete `~/.disleo/mcp.json` and restart Léo; he creates a new key and the old one stops working.

### Tests and evaluation

```bash
npm test          # all tests (node --test), no dependency
npm run eval      # scores Léo on 30 typical requests + 8 multi-turn exchanges, no network, no AI
```

CI ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) runs `npm test` on Ubuntu and Windows, with Node 22 and 24, on every push to `main` and every pull request.

Option for those who code with Claude Code or Codex: [gstack](docs/GSTACK.md) (free, MIT) adds `/qa`, `/review` and `/careful` to the quality loop. Without gstack, nothing changes.

`npm run eval` works in a temporary folder and writes `eval/resultats/derniere.json`; `npm run eval -- --garder <name>` also keeps the score. It is a score, not a test: some cases may fail. Never change a case to make it pass.

### Security

The board only listens on `127.0.0.1` and requires a session token. To report a vulnerability: [SECURITY.md](SECURITY.md).

### Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Dis Léo is licensed under [AGPL-3.0-or-later](LICENSE). You can use, modify and share it. If you share a modified version, you also share its code under the same license. If you offer a modified version as an online service, you must also share your code. Third-party components and copyright: [NOTICE](NOTICE).
