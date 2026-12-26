// Sonde temporaire : que voit Node sous Windows quand deux programmes écrivent et lisent le même fichier ?
import { fork } from 'node:child_process';
import { mkdtempSync, writeFileSync, renameSync, readFileSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
const [, , role, f, ms] = process.argv, compte = {}, plus = k => { compte[k] = (compte[k] || 0) + 1; };
if (role) {
  const fin = Date.now() + Number(ms); let i = 0;
  while (Date.now() < fin) {
    if (role === 'ecrit') { const t = `${f}.${process.pid}.tmp`; try { writeFileSync(t, JSON.stringify({ i: i++, x: 'a'.repeat(20000) })); renameSync(t, f); plus('ecrit ok'); } catch (e) { plus(`ecrit ${e.code} ${e.syscall}`); } }
    else { if (!existsSync(f)) { plus('absent (existsSync)'); let c = '-'; try { statSync(f); c = 'revenu'; } catch (e) { c = e.code; } plus(`  statSync ${c}`); continue; } try { JSON.parse(readFileSync(f, 'utf8')); plus('lu ok'); } catch (e) { plus(`lu ${e.code || e.name} ${e.syscall || ''}`); } }
  }
  process.send(compte);
} else for (const [nom, roles] of [['1 écrit, 1 lit', ['ecrit', 'lit']], ['2 écrivent', ['ecrit', 'ecrit']], ['1 écrit, 3 lisent', ['ecrit', 'lit', 'lit', 'lit']]]) {
  const x = join(mkdtempSync(join(tmpdir(), 'sonde-')), 'config.json'); writeFileSync(x, '{}');
  console.log('==', nom); await Promise.all(roles.map(r => new Promise(ok => { const p = fork(fileURLToPath(import.meta.url), [r, x, '6000']); p.on('message', c => console.log(r, JSON.stringify(c))); p.on('exit', ok); })));
}
