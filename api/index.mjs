// Función única de Vercel: todo el tráfico pasa por acá para que la contraseña del sitio
// proteja también páginas, estáticos y medios (nada se sirve directo desde la CDN).
import { createApp } from '../server.mjs';

let app;

export default async function handler(req, res) {
  app ??= createApp({ dataDir: '/tmp/lila' });
  return (await app).handler(req, res);
}
