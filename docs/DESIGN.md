# Sistema visual

Tres tradiciones, cada una con una función precisa. Ninguna se usa como cita decorativa.

| Fuente | Qué aporta | Dónde vive |
|---|---|---|
| **Esteticismo francés** | Didona (Didot → Bodoni Moda) en cursiva, márgenes generosos, colofón de libro, capitular, justificado con guiones | Títulos, nombre, lectura en prosa, pie |
| **Vanguardia alemana** (Bauhaus / tipografía nueva) | Grilla de 12 columnas visible en filetes, asimetría, grotesca geométrica (Jost ← Futura, Paul Renner 1927), rótulos en versalitas espaciadas, numeración como estructura | Navegación, folios «N.º 01», láminas, atelier |
| **Pizarnik** | Silencio: poemas centrados en caja angosta, mucho blanco, un solo ornamento (✶), modo **Noche** lila/tinta | Lectura de poemas, tema oscuro |
| **Frida Kahlo** | Colorimetría de la Casa Azul y la ofrenda: cobalto, rosa mexicano, cempasúchil, jade, granada | Un acento por pieza (`accent`), franja de paleta en el pie |
| **Darío** (legitimidad de la lengua) | Norma ortográfica, epígrafes con fuente, catálogo razonado, colofón: los signos de la tradición editorial | Datos y microtipografía |

## Tokens
`--paper #F2EDE4` · `--ink #161412` · acentos `--cobalto #1F4E9C` `--rosa #C8006E` `--cempasuchil #D98C1F` `--jade #2E7D5B` `--granada #9E1B32` `--lila #7D68A3`. En Noche, el papel pasa a `#100E14` y los acentos se aclaran para conservar contraste.

## Reglas
1. **Un acento por pieza.** Cada serie y cada escrito eligen uno; nunca dos colores Frida en el mismo bloque.
2. **La imagen manda.** Sin bordes, sombras ni esquinas redondeadas en la obra; sólo en la ampliación hay una sombra de pared.
3. **Numerar es componer.** Romanos para series, «Lám. 01» para láminas, «N.º» para secciones, catálogo para todo.
4. **El poema no se justifica.** Versos con salto manual (`hyphens: manual`), caja `fit-content` centrada.
5. **La UI habla en versalitas Jost; la obra, en Bodoni/Garamond.** Nunca al revés.
