-- Gym EPS, 09/12/2026 (demande de Gabin) : gradation dans chaque niveau. Les élèves enregistrent le code de la figure
-- la plus difficile validée (« B2 ») au lieu d'une lettre seule. Seule la règle de validation change (lettre + chiffre facultatif) ;
-- les anciennes lettres restent valides. Même signature : create or replace suffit.
create or replace function public.gymeps_fusion_niveaux(p_old jsonb, p_niveaux jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_fam text[] := array['renversements','sauts','maintiens','roulements','liaisons','acrobaties'];
  v_new jsonb := coalesce(p_old, '{}'::jsonb);
  k text; v text;
begin
  if p_niveaux is null or jsonb_typeof(p_niveaux) <> 'object' then raise exception 'niveaux invalides'; end if;
  if pg_column_size(p_niveaux) > 2000 then raise exception 'entrée trop longue'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(p_niveaux) loop
    if k = any(v_fam) then
      if v is null or v = '' then
        v_new := v_new - k;                                       -- « effacer » ce niveau (erreur de doigt)
      elsif v ~ '^[A-E][1-9]?$' and (v_new -> k ->> 'niv') is distinct from v then   -- « B2 » (gradation, 09/12/2026) ou ancienne lettre seule
        v_new := v_new || jsonb_build_object(k, jsonb_build_object('niv', v, 'date', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD')));
      end if;
    end if;
  end loop;
  return v_new;
end;
$$;
