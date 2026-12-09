import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-agents-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: ['dev'] } }));
writeFileSync(join(process.env.MANDAT_DIR, 'conversations.json'), JSON.stringify([{ moi: 'je cherche des clients pour mon site', leo: '' }, { moi: 'trouve des prospects à Douala', leo: '' }, { moi: 'il me faut des clients', leo: '' }]));
const Ag = await import('../src/agents.mjs');

test('Agents : classés selon le métier et les discussions ; Harvey jamais présenté pour la prospection', async () => {
  const v = await Ag.vue();
  assert.ok(v.equipe.some(a => a.id === 'leo-web') && v.equipe.some(a => a.id === 'leo-studio'));
  assert.ok(v.prioritaires.some(a => a.id === 'apollo'), 'prospection détectée');
  assert.ok(v.besoins[0].competence === 'prospection' || v.besoins.some(b => b.competence === 'prospection'));
  const h = [...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles].find(a => a.id === 'harvey');
  assert.ok(!h.competences.includes('prospection') && /pas un outil pour trouver des clients/.test(h.fait));
  Ag.ajouter('apollo'); assert.ok((await Ag.vue()).equipe.some(a => a.id === 'apollo'));
  Ag.retirer('apollo'); assert.ok(!(await Ag.vue()).equipe.some(a => a.id === 'apollo'));
});
