// À charger EN PREMIER dans l'ouvrier (ouvrier.mjs) : le fil qui lit un document n'a ni réseau, ni programme à lancer,
// ni autre fil, ni écriture sur le disque. Même un fichier piégé qui tromperait une bibliothèque ne peut rien faire sortir.
import { createRequire, syncBuiltinESMExports } from 'node:module';
const req = createRequire(import.meta.url), refus = quoi => function () { throw new Error(`Bloqué pendant la lecture d’un document : ${quoi}`); };
const couper = (o, noms, quoi) => { for (const n of noms) if (o && typeof o[n] === 'function') { try { o[n] = refus(quoi); } catch { /* déjà figé */ } } };
globalThis.fetch = refus('internet');
for (const n of ['WebSocket', 'EventSource', 'XMLHttpRequest']) if (n in globalThis) globalThis[n] = refus('internet');
req('net').Socket.prototype.connect = refus('internet');
couper(req('net'), ['connect', 'createConnection', 'createServer'], 'internet'); couper(req('tls'), ['connect'], 'internet');
for (const m of ['http', 'https']) couper(req(m), ['request', 'get', 'createServer'], 'internet');
couper(req('http2'), ['connect', 'createServer'], 'internet'); couper(req('dgram'), ['createSocket'], 'internet');
couper(req('child_process'), ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'], 'un programme');
req('worker_threads').Worker = refus('un autre fil');
const ECRIRE = ['writeFile', 'appendFile', 'unlink', 'rename', 'rm', 'rmdir', 'mkdir', 'copyFile', 'cp', 'truncate', 'symlink', 'link', 'chmod', 'chown', 'utimes'], fs = req('fs');
couper(fs, [...ECRIRE.flatMap(n => [n, n + 'Sync']), 'createWriteStream', 'write', 'writeSync'], 'écrire sur le disque'); couper(fs.promises, ECRIRE, 'écrire sur le disque');
couper(fs, ['writev', 'writevSync', 'mkdtemp', 'mkdtempSync', 'ftruncate', 'ftruncateSync'], 'écrire sur le disque'); couper(fs.promises, ['mkdtemp'], 'écrire sur le disque');
// Ouvrir un fichier : seulement pour le lire (Node s'en sert lui-même pour lire un fichier).
for (const [o, n] of [[fs, 'open'], [fs, 'openSync'], [fs.promises, 'open']]) { const vrai = o[n]; o[n] = function (chemin, mode, ...suite) { if (!(mode === undefined || typeof mode === 'function' || mode === 'r' || mode === 0)) throw new Error('Bloqué pendant la lecture d’un document : écrire sur le disque'); return vrai.call(this, chemin, mode, ...suite); }; }
req('child_process').ChildProcess.prototype.spawn = refus('un programme');
const dns = req('dns'); for (const o of [dns, dns.promises]) couper(o, Object.keys(o).filter(n => /^(?:lookup|resolve|reverse)/.test(n)), 'internet'); dns.Resolver.prototype.resolve = refus('internet');
for (const n of ['binding', '_linkedBinding', 'dlopen']) { try { Object.defineProperty(process, n, { value: refus('un accès interne'), configurable: false, writable: false }); } catch { /* absent */ } }
syncBuiltinESMExports();
