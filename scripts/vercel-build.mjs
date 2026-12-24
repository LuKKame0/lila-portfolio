// Salida estática vacía a propósito: si Vercel sirviera public/ desde la CDN, la contraseña
// del sitio quedaría salteada. Todo se resuelve en la función api/index.mjs.
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await writeFile('dist/.keep', '');
console.log('dist/ vacío: todo el tráfico va a la función protegida.');
