// Pendant qu'on attend à table, les décors des jeux arrivent d'avance, un par un et sans gêner le reste : les portes s'ouvrent ensuite bien plus vite.
const PIECES = ['cafards', 'doigts', 'duel', 'menteur'];
const recus = new Set<string>();
let courant: AbortController | null = null;

/** `nombre` : combien de joueurs dans la room. À plusieurs, la grande table passe en premier. */
export async function prendreDAvance(nombre: number): Promise<void> {
  if (courant || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const arret = courant = new AbortController();
  try {
    for (const nom of [...(nombre > 1 ? ['tablee'] : []), ...PIECES]) {
      if (recus.has(nom)) continue;
      const r = await fetch(`${nom}/formes.json`, { priority: 'low', signal: arret.signal }); await r.arrayBuffer();
      if (r.ok) recus.add(nom);
    }
  } catch { /* le jeu le chargera lui-même */ } finally { if (courant === arret) courant = null; }
}
/** Un jeu s'ouvre : toute la connexion est pour lui. */
export function cesserLAvance(): void { courant?.abort(); courant = null; }
