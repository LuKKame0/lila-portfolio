// Borra data/ para volver al contenido semilla en el próximo arranque (conserva el token).
import { rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const data = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
for (const f of await readdir(data).catch(() => [])) {
  if (f !== '.atelier-token') await rm(path.join(data, f), { recursive: true, force: true });
}
console.log('data/ reiniciado: el próximo arranque vuelve a sembrar el contenido de demostración.');
