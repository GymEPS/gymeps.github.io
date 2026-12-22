// L'animation telle que le SITE la montre : mouvement calculé (js/calcul) s'il existe, sinon ancien calcul.
import { charger, resultat } from '../js/engine/calcul.js';
import { CALCULES } from '../js/calcul/index.js';
import { bakeDef } from '../js/engine/skeleton.js';
import { animDef } from '../js/anims/index.js';
await charger(CALCULES, 60000);
export const cuire = id => resultat(id) || bakeDef(animDef(id));
export const calcule = id => !!resultat(id);
