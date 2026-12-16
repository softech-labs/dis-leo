# Dis Léo

[Français](README.md)

**He prepares. You decide. He does it.**

Dis Léo is a personal assistant that does your chores for you. Léo prepares the work, then shows you a card. One card = one decision: **Yes**, **No** or **Later**. Nothing happens without your yes.

- **Everything stays on your PC.** Léo runs on your machine, at the address `127.0.0.1`. Your settings and his memory stay in your folder.
- **Nothing else to install.** Léo only needs Node.js. No other dependency.
- **AI is optional.** Without AI, Léo works with simple rules.

The app itself is in French today.

## Three chores Léo does for you

| Chore | What Léo prepares | What he does after your yes |
| --- | --- | --- |
| **Tidy up your PC** | Duplicates, big forgotten files, a messy folder (Downloads, Desktop…) | He tidies up, or sets files aside in his bin `_corbeille_leo` |
| **Sort your Gmail** | Your inbox grouped by sender. He only reads the headers, never the content | He archives (he never deletes), or asks to unsubscribe, on a separate card |
| **Prepare LinkedIn** | Drafts of posts, follow-ups and messages, tips for your profile | He copies the text and opens the page: you are the one who clicks Post or Send |

**The golden rule: nothing is posted, sent, deleted or moved without your yes.**
What Léo moves and what he archives in Gmail can be undone: say « remets comme avant » ("put it back"). Two things cannot be undone: permanently deleting a file (never offered by default, it takes two clicks) and an unsubscribe request that has already been sent.

On LinkedIn, Léo never clicks for you (no likes, no invitations): LinkedIn forbids it. And he never follows up with someone who has never answered you.

## Install on Windows

1. Double-click **`DisLeo-Setup.exe`**.
2. That's it. Léo installs in your user folder (no administrator rights needed), downloads Node.js if it is missing, creates the « Dis Léo » icon on the Desktop, starts with Windows and opens in your browser.

Running `DisLeo-Setup.exe` again updates Léo. To remove it: Settings > Apps > Dis Léo > Uninstall. You choose whether to keep his settings and memory.

The installer is not signed yet. Windows may show "Windows protected your PC": click "More info", then "Run anyway".

---

## For developers

### Getting started

You need Node.js 22 or later. No dependency to install.

```bash
npm link          # creates the "leo" command (otherwise: node bin/leo.mjs …)
leo tableau       # opens the board at http://127.0.0.1:4747
```

| Command | What it does |
| --- | --- |
| `leo tableau` | Opens the decision board (default command) |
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
| `leo version` (or `--version`, `-v`) | Shows the version |

The old `mandat` command still works.

Environment variables:

| Variable | Effect |
| --- | --- |
| `PORT` | Board port (4747 by default) |
| `DISLEO_DIR` | Data folder (`~/.disleo` by default; the old `MANDAT_DIR` still works) |
| `MANDAT_OUVRIR` | Opens the browser when the board starts |
| `MANDAT_SANS_NAVIGATEUR` | Never opens the browser (used when Windows starts) |

Build the installer (on Windows): `npm run installateur` creates `dist/DisLeo-Setup.exe` from the latest version committed in git.

### Your data

Everything is in `~/.disleo` (or in `DISLEO_DIR`). The old `~/.mandat` folder is renamed automatically. On first launch, Léo creates `config.json`:

```json
{
  "profil": { "nom": "", "ville": "", "site": "", "competences": [], "exclure": [], "langues": ["fr"] },
  "ia": { "fournisseur": "auto" },
  "pc": { "tailleMinGrosFichierMo": 200, "ageMinJours": 90 }
}
```

### Modules

The chores' code is in [`src/modules/`](src/modules/) (17 modules): `pc`, `rangement`, `rangement-intelligent`, `mails`, `linkedin`, `emploi`, `messages`, `publications`, `routines`, `projets`, `applis`, `sante`, `reglages`, `dev`, `atelier`, `boutique`, `profil`. Each module prepares cards; the action only runs after your yes.

### AI

Setting `ia.fournisseur` in `config.json` (see [`src/ia.mjs`](src/ia.mjs)):

- **`auto`** (default): Léo looks for a local engine running on your PC: Ollama, LM Studio, Jan or llama.cpp. Free, private, works offline.
- **Online brains** (optional): OpenRouter, Z.ai, NVIDIA, Groq, DeepSeek, Qwen (Alibaba), Kimi (Moonshot). You create your own key; it stays in `~/.disleo/cles.json`. If one is exhausted or down, Léo moves to the next. Note: what you ask them is sent to that service.
- **`workers-ai`**: Cloudflare's free quota (needs `ia.compte` and the `CLOUDFLARE_API_TOKEN` variable).
- **`aucune`**: no-AI mode, 0 tokens, rules only.

By default, the local engine comes before online brains. Any key or password is masked before anything is sent to a brain.

### Connectors

- **Gmail (sorting)**: in Google Cloud Console, create an OAuth client ID of type "Desktop app" and enable the Gmail API. Add `"mails": { "clientId": "...", "clientSecret": "..." }` to `config.json`, then run `leo connecter-gmail`.
- **Mailbox over IMAP** (Gmail, Outlook, Yahoo): with an "app password", Léo sees your latest mails (sender, subject, date) and saves drafts. He never sends: you click Send. See [`src/courriel.mjs`](src/courriel.mjs).
- **LinkedIn**: drafts copied to the clipboard; you post yourself.
- **Postiz**: one account to schedule your posts (TikTok, YouTube, Instagram, Facebook, LinkedIn, X…). Each post needs its own yes.
- **Zapier** (over MCP) and **GitHub**: see [`src/connecteurs.mjs`](src/connecteurs.mjs).

### Browser extension

The [`extension/`](extension/) folder holds a Manifest V3 extension (Chrome, Edge, Opera, Brave…). It shows Léo on any web page. To install it: open the browser's extensions page, turn on "Developer mode", then "Load unpacked" and pick the `extension` folder. The board shows a 6-digit code to pair it; the extension gets its own revocable token that only opens the `/api/ext/*` routes.

### MCP: plug in your other AIs

Léo speaks MCP. An AI (Claude Desktop, Qwen Code, Cursor, ChatGPT…) can ask him to act on your PC. Léo exposes **32 tools** (list in [`src/outils.mjs`](src/outils.mjs)). Those that act on your machine create a card and wait for your yes on the board: `leo_creer_projet`, `leo_ecrire_fichier`, `leo_executer`, `leo_examiner`, `leo_routine`, and `leo_utiliser_outil` for an action.

An AI only touches the folders you declare in `config.json`:

```json
{ "espaces": ["C:\\Users\\you\\Documents\\Project"] }
```

AI installed on the PC (add to its MCP configuration):

```json
{ "mcpServers": { "dis-leo": { "command": "node", "args": ["C:\\path\\to\\dis-leo\\bin\\leo.mjs", "mcp"] } } }
```

Cloud AI (ChatGPT): make the board reachable with an HTTP tunnel (for example `cloudflared tunnel --url http://127.0.0.1:4747`), then give the address shown by `leo cle-mcp`. The tunnel only opens `/mcp`: the board and the `/api/*` API refuse requests coming through a tunnel. Prefer the key in the `Authorization: Bearer <key>` header; the key in the address (`/mcp/<key>`) can be refused with `"mcp": { "cleDansAdresse": false }`. Never share the key.

### Tests and evaluation

```bash
npm test          # all tests (node --test), no dependency
npm run eval      # scores Léo on 30 typical requests, no network, no AI
```

CI ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) runs `npm test` on Ubuntu and Windows, with Node 22 and 24, on every push to `main` and every pull request.

`npm run eval` works in a temporary folder and writes `eval/resultats/derniere.json`; `npm run eval -- --garder <name>` also keeps the score. It is a score, not a test: some cases may fail. Never change a case to make it pass.

### Security

The board only listens on `127.0.0.1` and requires a session token. To report a vulnerability: [SECURITY.md](SECURITY.md).

### Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Dis Léo is licensed under [AGPL-3.0-or-later](LICENSE). You can use, modify and share it. If you offer a modified version as an online service, you must also share your code. Third-party components and copyright: [NOTICE](NOTICE).
