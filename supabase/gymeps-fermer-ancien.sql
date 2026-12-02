-- Gym EPS : ferme l'ancien formulaire « Enregistrer ma progression » sans compte (n'importe qui pouvait écrire au nom
-- d'un élève). À lancer APRÈS la publication du site avec les comptes (02/12/2026). Les données de gymeps_progress
-- restent : recopiées à l'inscription, visibles du professeur tant que l'élève n'a pas de compte.
revoke execute on function public.gymeps_save(text, text, text, jsonb) from public, anon, authenticated;
