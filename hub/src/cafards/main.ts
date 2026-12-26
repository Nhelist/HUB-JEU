import { EnFace } from '../enface';
import { regles } from '../multi/cafards';
import { jouerSeul } from '../seul';
import { SceneCafards, type PlanCafards } from './scene';

jouerSeul({
  jeu: 'cafards', entrer: 'S’attabler', regles, conseil: 'Quand il ment, son œil le trahit. Pas toujours.',
  accueil: nom => `« Ne fais pas attention à eux${nom ? `, ${nom}` : ''}. »`,
  table: r => new EnFace(r, 'cafards', ['vrai', 'faux', 'insecte'], 13), spectacle: t => SceneCafards.monter(t, t.plan.objets as PlanCafards),
  gagne: 'Ils ont choisi l’autre.', perdu: 'Quatre pareils devant toi.\nIls sont tous sortis.',
});
