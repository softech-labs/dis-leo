// Mesure : que vaut qwen3:4b quand on l'empêche de « réfléchir en silence » (réflexion vide déjà écrite), pour comprendre une phrase ?
const U = 'http://127.0.0.1:11434', M = process.argv[2] || 'qwen3:4b';
const SCHEMA = { type: 'object', properties: { sens: { type: 'string' }, demande: { type: 'string' }, genre: { type: 'string', enum: ['question', 'relance', 'autre'] }, recherches: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 } }, required: ['sens', 'demande', 'genre', 'recherches'] };
const consigne = (avant, m) => `Tu aides Léo, un assistant, à comprendre ce que veut dire une personne. Nous sommes le 24 décembre 2026.

L’échange juste avant :
${avant || '(rien)'}

Son nouveau message : « ${m} »

Remplis ces champs en français :
- sens : si un mot du message a plusieurs sens possibles, dis en une phrase courte lequel est le bon ici et lequel ne l’est pas ; sinon, ce que la personne veut.
- demande : sa demande complète et claire, compréhensible sans lire l’échange, avec les mots précis à la place des mots à plusieurs sens. Si son message répond à Léo ou lui dit de recommencer, reprends la demande d’avant. Ne garde pas les consignes données à Léo (« utilise tel outil »).
- genre : « question » si elle demande une information, « relance » si elle répond à Léo pour qu’il reprenne la demande d’avant, « autre » si elle bavarde, remercie ou abandonne.
- recherches : 3 recherches web courtes (3 à 8 mots), différentes, qui trouveraient la réponse, avec les mots précis.`;
const ECHEC = 'Lui : regarde les bourses encore ouvertes en Belgique\nLéo : Je n’arrive pas à chercher sur internet : la connexion ne répond pas.';
const CAS = [['', 'regarde les bourses encore ouvertes en Belgique'], [ECHEC, 'la connexion est disponible'], [ECHEC, 'utilise ollama pour répondre : regarde les bourses encore ouvertes en Belgique'], ['', 'la bourse de Paris est ouverte demain ?'], ['', 'comment savoir si un avocat est mûr'], ['', 'je cherche un avocat à Yaoundé pour un contrat'], ['', 'quelle souris choisir pour travailler sans fil'], [ECHEC, 'laisse tomber, merci'], ['Lui : regarde les bourses encore ouvertes en Belgique\nLéo : Voici 5 bourses d’études ouvertes.', 'et au Canada ?'], ['', 'les concours de la police au Cameroun 2027 c’est quand'], ['', 'python c’est dangereux pour un enfant de 12 ans qui débute ?']];
const net = s => String(s).replace(/<\|[^|]*\|>/g, ' ');
async function brut(prompt, format, max) { const r = await fetch(U + '/api/generate', { method: 'POST', body: JSON.stringify({ model: M, raw: true, stream: false, prompt: `<|im_start|>user\n${net(prompt)}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`, ...(format ? { format } : {}), options: { temperature: 0, num_predict: max, num_ctx: 4096 } }), signal: AbortSignal.timeout(240000) }); return r.json(); }
for (const [a, m] of CAS) { const t0 = Date.now(); try { const j = await brut(consigne(a, m), SCHEMA, 260); console.log(`\n>>> ${m}   [${Date.now() - t0} ms, lu ${j.prompt_eval_count}, écrit ${j.eval_count}, chargement ${Math.round((j.load_duration || 0) / 1e6)} ms]\n${j.response ?? JSON.stringify(j)}`); } catch (e) { console.log(m, 'ÉCHEC', e.message); } }
{ const p = `Nous sommes le 24 décembre 2026. Écris seulement ton conseil, 110 mots au plus, en français simple, en le tutoyant :\n**Par où commencer :** la meilleure piste et pourquoi [n].\n**À préparer maintenant :** 2 ou 3 choses concrètes [n].\n**Le piège à éviter :** une phrase [n].\nAppuie-toi UNIQUEMENT sur ces faits.\n[1] MASTER IN (WBI) : ouvert, date limite 31 mars 2027, 12 744 € par an, il faut d’abord demander l’admission dans une université, licence obligatoire.\n[2] Master Mind (Flandre) : ouvert, date limite 15 janvier 2027 à la KU Leuven, 10 225 € par an, l’université te présente, moyenne élevée exigée.\n\nSa question : regarde les bourses encore ouvertes en Belgique`;
  let t0 = Date.now(); const j = await brut(p, null, 300); console.log(`\n>>> CONSEIL sans réflexion [${Date.now() - t0} ms, écrit ${j.eval_count}]\n${j.response}`); }
