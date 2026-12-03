-- Durées de session (demande de Gabin 03/12/2026) : élève déconnecté au bout de 5 h, professeur au bout d'un mois.
-- p_longue (ancienne case « Rester connecté ») est ignoré : la durée dépend seulement du compte.
create or replace function public.gymeps_ouvrir(p_compte uuid, p_longue boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.gymeps_sessions where expire < now();
  delete from public.gymeps_sessions where jeton in (
    select jeton from public.gymeps_sessions where compte = p_compte order by expire desc offset 9);
  insert into public.gymeps_sessions (jeton, compte, expire)
  values (encode(extensions.digest(v_jeton, 'sha256'), 'hex'), p_compte,
          now() + case when (select admin from public.gymeps_comptes where id = p_compte) then interval '30 days' else interval '5 hours' end);
  update public.gymeps_comptes set derniere_connexion = now(), echecs = 0, bloque_jusqua = null where id = p_compte;
  return v_jeton;
end;
$$;
revoke execute on function public.gymeps_ouvrir(uuid, boolean) from public, anon, authenticated;

-- Sessions d'élèves déjà ouvertes : pas plus de 5 h à partir de maintenant.
update public.gymeps_sessions s set expire = least(s.expire, now() + interval '5 hours')
where not (select c.admin from public.gymeps_comptes c where c.id = s.compte);
