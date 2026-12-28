// Un faux « claude » pour essayer le relais sur Windows, Linux et Mac, sans compte : il lit ses réglages comme le vrai, déclenche les mêmes
// crochets, note comment il a été lancé, puis attend qu'on l'arrête. SCENARIO (fichier JSON) dit quoi faire à chaque lancement.
import { readFileSync, appendFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Pose « claude » et « codex » dans un dossier à mettre dans le PATH (un .cmd sous Windows, comme npm).
export function poser(dossier) {
  mkdirSync(dossier, { recursive: true }); const ici = fileURLToPath(import.meta.url);
  for (const n of ['claude', 'codex']) {
    writeFileSync(join(dossier, n + '.cmd'), `@"${process.execPath}" "${ici}" --moi ${n} %*\r\n`);
    writeFileSync(join(dossier, n), `#!/bin/sh\nexec "${process.execPath}" "${ici}" --moi ${n} "$@"\n`); chmodSync(join(dossier, n), 0o755);
  }
  return dossier;
}

if (process.argv[2] === '--moi') {
  const nom = process.argv[3], args = process.argv.slice(4), lire = f => JSON.parse(readFileSync(f, 'utf8'));
  const suivi = process.env.SUIVI, passes = (() => { try { return readFileSync(suivi, 'utf8').split('\n').filter(Boolean).length; } catch { return 0; } })();
  const quoi = lire(process.env.SCENARIO)[passes] || {}, f = args[args.indexOf('--settings') + 1], reg = args.includes('--settings') ? lire(f) : {};
  const crochet = (evt, donnees, filtre) => (reg.hooks?.[evt] || []).filter(h => !h.matcher || filtre === undefined || new RegExp(`^(?:${h.matcher})$`).test(filtre)).flatMap(h => h.hooks)
    .map(h => spawnSync(h.command, h.args, { input: JSON.stringify({ hook_event_name: evt, transcript_path: quoi.journal, session_id: 'seance-' + passes, ...donnees }), encoding: 'utf8', windowsHide: true }).stdout).join('');
  const source = args.includes('--resume') ? 'resume' : 'startup', note = crochet('SessionStart', { source }, source);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(ANTHROPIC_|CLAUDE|FREELLMAPI|NO_PROXY|no_proxy)/i.test(k)));
  appendFileSync(suivi, JSON.stringify({ nom, args, env, note, cwd: process.cwd(), reglages: reg }) + '\n');
  if (quoi.usage) { const e = reg.statusLine?.command; if (e) spawnSync(e, { shell: process.platform === 'win32' ? 'powershell.exe' : true, input: JSON.stringify({ rate_limits: quoi.usage }), windowsHide: true }); }
  if (quoi.agent) crochet('SubagentStart', { agent_id: 'a1' });
  if (quoi.agentEnPanne) crochet('StopFailure', { error: 'rate_limit', last_assistant_message: 'All providers exhausted', agent_id: 'a1' }, 'rate_limit');
  let bloquee = false;
  if (quoi.demande) bloquee = /"block"/.test(crochet('UserPromptSubmit', { prompt: quoi.demande }));
  appendFileSync(suivi + '.fin', JSON.stringify({ bloquee }) + '\n');
  if (quoi.erreur) crochet('StopFailure', { error: quoi.erreur, last_assistant_message: quoi.message || '' }, quoi.erreur);
  if (quoi.erreur || bloquee) setTimeout(() => process.exit(9), 30_000); // il attend, comme le vrai : c'est au relais de l'arrêter
  else process.exit(quoi.code || 0);
}
