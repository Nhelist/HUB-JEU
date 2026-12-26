import { EnFace } from '../enface';
import { regles } from '../multi/menteur';
import { jouerSeul } from '../seul';
import { SceneMenteur } from './scene';

jouerSeul({
  jeu: 'menteur', entrer: 'S’asseoir', regles, conseil: 'Quand il ment, son œil le trahit. Pas toujours.',
  accueil: nom => `« On paie comptant${nom ? `, ${nom}` : ''}. »`,
  table: r => new EnFace(r, 'menteur', ['revolver', 'barillet'], 17), spectacle: t => SceneMenteur.monter(t, t.plan.revolver!),
  gagne: 'Il avait la balle.', perdu: 'C’était la bonne chambre.\nIl ramasse les cartes.',
});
