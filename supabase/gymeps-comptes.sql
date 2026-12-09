-- Gym EPS : comptes élèves (code PIN), niveaux reliés au compte, « Mes fiches » et espace professeur
-- (projet Supabase « Road2Fit », vvsmienmspftdzqykhnt). Demande de Gabin (02/12/2026) : même système que CrossFit EPS
-- (supabase/crossfit-carnet.sql + crossfit-pin.sql, relus par architect), tous les élèves sur une même tablette,
-- niveaux des 6 familles remplis depuis le compte, tableau de réussite et fiches de toute la classe pour le professeur.
-- Comptes SÉPARÉS de CrossFit EPS (autres classes, autre site).
-- Données d'élèves mineurs : tables FERMÉES au public (RLS sans règle), accès seulement par les fonctions ci-dessous,
-- chacune vérifie le jeton de session. Codes PIN hachés (bcrypt), jetons de session stockés hachés (sha256).
-- Verrouillage progressif (un PIN n'a que 10 000 valeurs) : élève 5 échecs → 15 min, 10 → 1 h, 15 → 24 h ;
-- professeur 3 → 1 h, 6 → 24 h ; + plafond sur 7 jours glissants (20 élève, 8 professeur) qu'une connexion réussie
-- ne remet PAS à 0.
-- À l'inscription, les niveaux déjà envoyés avec l'ancien formulaire (table gymeps_progress, même prénom + nom)
-- sont recopiés dans le compte. L'ancien formulaire sans compte (gymeps_save) est fermé APRÈS la publication du site
-- (supabase/gymeps-fermer-ancien.sql), sinon le site encore en ligne ne pourrait plus enregistrer.
-- Relu par architect le 02/12/2026 (classe perdue à l'inscription corrigée, anciens niveaux filtrés).
-- Rendre Gabin administrateur APRÈS son inscription sur le site :
--   update public.gymeps_comptes set admin = true where cle = 'gabin|guyot';
-- Secours si le compte professeur est bloqué :
--   update public.gymeps_comptes set echecs = 0, bloque_jusqua = null, echecs_7j = 0, echecs_7j_debut = null where admin;

begin;

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------------ tables
create table if not exists public.gymeps_comptes (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique,                    -- prénom|nom normalisés (gymeps_norm)
  prenom text not null,
  nom text not null,
  classe text,
  mdp text not null,                           -- bcrypt du code PIN
  admin boolean not null default false,
  niveaux jsonb not null default '{}'::jsonb,  -- { "<famille>": { "niv": "C", "date": "2026-12-02" } }
  echecs int not null default 0,
  bloque_jusqua timestamptz,
  echecs_7j int not null default 0,
  echecs_7j_debut timestamptz,
  created_at timestamptz not null default now(),
  derniere_connexion timestamptz
);

create table if not exists public.gymeps_sessions (
  jeton text primary key,                      -- sha256 (hex) du jeton donné au navigateur
  compte uuid not null references public.gymeps_comptes(id) on delete cascade,
  expire timestamptz not null
);
create index if not exists gymeps_sessions_compte on public.gymeps_sessions(compte);

create table if not exists public.gymeps_pages (
  compte uuid not null references public.gymeps_comptes(id) on delete cascade,
  page text not null,
  donnees jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (compte, page)
);

alter table public.gymeps_comptes enable row level security;
alter table public.gymeps_sessions enable row level security;
alter table public.gymeps_pages enable row level security;
revoke all on table public.gymeps_comptes, public.gymeps_sessions, public.gymeps_pages from anon, authenticated;

-- ------------------------------------------------------------------ outils internes (non accessibles depuis le site)
-- gymeps_norm existe déjà (gymeps-progress.sql) : même normalisation que la clé de gymeps_progress.

create or replace function public.gymeps_propre(t text, n int) returns text
language sql immutable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), n));
$$;

create or replace function public.gymeps_pin_ok(p text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p, '') ~ '^[0-9]{4}$'; $$;

create or replace function public.gymeps_blocage(p_echecs int, p_admin boolean) returns interval
language sql immutable set search_path = '' as $$
  select case
    when p_admin then case when p_echecs >= 6 then interval '24 hours' when p_echecs >= 3 then interval '1 hour' end
    else case when p_echecs >= 15 then interval '24 hours' when p_echecs >= 10 then interval '1 hour' when p_echecs >= 5 then interval '15 minutes' end
  end;
$$;

-- un code faux : compteurs d'échecs + blocage éventuel
create or replace function public.gymeps_echec(p_compte uuid) returns void
language sql set search_path = '' as $$
  update public.gymeps_comptes set
    echecs = echecs + 1,
    echecs_7j = case when echecs_7j_debut is null or echecs_7j_debut < now() - interval '7 days' then 1 else echecs_7j + 1 end,
    echecs_7j_debut = case when echecs_7j_debut is null or echecs_7j_debut < now() - interval '7 days' then now() else echecs_7j_debut end,
    bloque_jusqua = greatest(
      now() + public.gymeps_blocage(echecs + 1, admin),
      case when (case when echecs_7j_debut is null or echecs_7j_debut < now() - interval '7 days' then 1 else echecs_7j + 1 end)
                >= case when admin then 8 else 20 end
           then coalesce(echecs_7j_debut, now()) + interval '7 days' end)
  where id = p_compte;
$$;

-- niveaux envoyés → seulement les 6 familles connues, un code A1 → E9 (ou une lettre A → E) ; renvoie les niveaux fusionnés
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

create or replace function public.gymeps_ouvrir(p_compte uuid, p_longue boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.gymeps_sessions where expire < now();
  delete from public.gymeps_sessions where jeton in (
    select jeton from public.gymeps_sessions where compte = p_compte order by expire desc offset 9);
  insert into public.gymeps_sessions (jeton, compte, expire)
  values (encode(extensions.digest(v_jeton, 'sha256'), 'hex'), p_compte,
          now() + case when (select admin from public.gymeps_comptes where id = p_compte) then interval '30 days' else interval '5 hours' end);  -- élève 5 h, professeur 1 mois (03/12/2026) ; p_longue ignoré
  update public.gymeps_comptes set derniere_connexion = now(), echecs = 0, bloque_jusqua = null where id = p_compte;
  return v_jeton;
end;
$$;

create or replace function public.gymeps_qui(p_jeton text) returns public.gymeps_comptes
language plpgsql stable security definer set search_path = '' as $$
declare v public.gymeps_comptes;
begin
  if p_jeton is null or p_jeton !~ '^[0-9a-f]{64}$' then raise exception 'session invalide'; end if;
  select c.* into v from public.gymeps_sessions s join public.gymeps_comptes c on c.id = s.compte
  where s.jeton = encode(extensions.digest(p_jeton, 'sha256'), 'hex') and s.expire > now();
  if not found then raise exception 'session expirée : reconnecte-toi'; end if;
  return v;
end;
$$;

create or replace function public.gymeps_reponse(v public.gymeps_comptes, p_jeton text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('jeton', p_jeton, 'prenom', v.prenom, 'nom', v.nom, 'classe', v.classe, 'admin', v.admin);
$$;

-- ------------------------------------------------------------------ fonctions appelées par le site
create or replace function public.gymeps_inscription(p_prenom text, p_nom text, p_classe text, p_mdp text, p_longue boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_prenom text := public.gymeps_propre(p_prenom, 40);
  v_nom text := public.gymeps_propre(p_nom, 40);
  v_classe text := nullif(public.gymeps_propre(p_classe, 20), '');
  v_cle text;
  v_anciens jsonb;
  v_classe_ancienne text;
  v public.gymeps_comptes;
begin
  if length(coalesce(p_prenom, '')) > 200 or length(coalesce(p_nom, '')) > 200 or length(coalesce(p_classe, '')) > 100 then raise exception 'entrée trop longue'; end if;
  if length(v_prenom) < 1 or length(v_nom) < 1 then raise exception 'prénom et nom obligatoires'; end if;
  if not public.gymeps_pin_ok(p_mdp) then raise exception 'le code doit faire 4 chiffres'; end if;
  if public.gymeps_norm(v_prenom) = '' or public.gymeps_norm(v_nom) = '' then raise exception 'prénom et nom obligatoires'; end if;
  v_cle := public.gymeps_norm(v_prenom) || '|' || public.gymeps_norm(v_nom);
  perform pg_advisory_xact_lock(hashtext('gymeps_inscription'));
  if exists (select 1 from public.gymeps_comptes where cle = v_cle) then raise exception 'ce compte existe déjà : connecte-toi'; end if;
  if (select count(*) from public.gymeps_comptes) >= 400 then raise exception 'limite de comptes atteinte, préviens ton professeur'; end if;
  if (select count(*) from public.gymeps_comptes where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'trop d’inscriptions en même temps, réessaie dans une minute';
  end if;
  -- niveaux déjà envoyés avec l'ancien formulaire (même prénom + nom) : on les garde
  -- (SELECT INTO sans ligne met tout à NULL : la classe tapée est gardée à part)
  select niveaux, classe into v_anciens, v_classe_ancienne from public.gymeps_progress where cle = v_cle;
  v_classe := coalesce(v_classe, v_classe_ancienne);
  -- seulement les 6 familles et une lettre A → E (l'ancienne table a connu d'autres clés)
  v_anciens := (select coalesce(jsonb_object_agg(e.key, jsonb_build_object('niv', e.value->>'niv', 'date', e.value->>'date')), '{}'::jsonb)
                from jsonb_each(coalesce(v_anciens, '{}'::jsonb)) e
                where e.key = any(array['renversements','sauts','maintiens','roulements','liaisons','acrobaties'])
                  and jsonb_typeof(e.value) = 'object' and (e.value->>'niv') ~ '^[A-E]$');
  insert into public.gymeps_comptes (cle, prenom, nom, classe, mdp, niveaux)
  values (v_cle, v_prenom, v_nom, v_classe, extensions.crypt(p_mdp, extensions.gen_salt('bf', 10)),
          coalesce(v_anciens, '{}'::jsonb))
  returning * into v;
  return public.gymeps_reponse(v, public.gymeps_ouvrir(v.id, coalesce(p_longue, false) and not v.admin));
end;
$$;

create or replace function public.gymeps_connexion(p_prenom text, p_nom text, p_mdp text, p_longue boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cle text;
  v public.gymeps_comptes;
begin
  if length(coalesce(p_prenom, '')) > 200 or length(coalesce(p_nom, '')) > 200 or octet_length(coalesce(p_mdp, '')) > 72 then
    raise exception 'entrée trop longue';
  end if;
  v_cle := public.gymeps_norm(public.gymeps_propre(p_prenom, 40)) || '|' || public.gymeps_norm(public.gymeps_propre(p_nom, 40));
  select * into v from public.gymeps_comptes where cle = v_cle for update;
  if not found then
    perform extensions.crypt(coalesce(p_mdp, ''), extensions.gen_salt('bf', 10));   -- même temps de réponse
    return jsonb_build_object('erreur', 'prénom, nom ou code incorrect');
  end if;
  if v.bloque_jusqua is not null and v.bloque_jusqua > now() then
    return jsonb_build_object('erreur', 'trop d’essais : compte bloqué jusqu’à ' || to_char(v.bloque_jusqua at time zone 'Europe/Paris', 'HH24"h"MI') || ' (ou demande à ton professeur)');
  end if;
  if v.mdp <> extensions.crypt(coalesce(p_mdp, ''), v.mdp) then
    perform public.gymeps_echec(v.id);
    return jsonb_build_object('erreur', 'prénom, nom ou code incorrect');   -- pas d'exception : le compteur doit être enregistré
  end if;
  return public.gymeps_reponse(v, public.gymeps_ouvrir(v.id, coalesce(p_longue, false) and not v.admin));
end;
$$;

create or replace function public.gymeps_deconnexion(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_jeton ~ '^[0-9a-f]{64}$' then
    delete from public.gymeps_sessions where jeton = encode(extensions.digest(p_jeton, 'sha256'), 'hex');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.gymeps_deconnexion_partout(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  delete from public.gymeps_sessions where compte = v.id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.gymeps_moi(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  return jsonb_build_object('prenom', v.prenom, 'nom', v.nom, 'classe', v.classe, 'admin', v.admin);
end;
$$;

-- niveaux + toutes les fiches de l'élève connecté
create or replace function public.gymeps_carnet(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  return jsonb_build_object('niveaux', v.niveaux, 'pages',
    coalesce((select jsonb_object_agg(page, jsonb_build_object('donnees', donnees, 'maj', updated_at))
              from public.gymeps_pages where compte = v.id), '{}'::jsonb));
end;
$$;

-- niveaux validés aujourd'hui : { famille: "C" } (une lettre remplace l'ancienne ; "" efface)
create or replace function public.gymeps_niveaux(p_jeton text, p_niveaux jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.gymeps_comptes := public.gymeps_qui(p_jeton);
  v_new jsonb;
begin
  select niveaux into v_new from public.gymeps_comptes where id = v.id for update;
  if not found then raise exception 'session expirée : reconnecte-toi'; end if;
  v_new := public.gymeps_fusion_niveaux(v_new, p_niveaux);
  update public.gymeps_comptes set niveaux = v_new where id = v.id;
  return jsonb_build_object('ok', true, 'niveaux', v_new);
end;
$$;

create or replace function public.gymeps_enregistrer(p_jeton text, p_page text, p_donnees jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if p_page is null or p_page !~ '^[a-z0-9-]{1,40}$' then raise exception 'page inconnue'; end if;
  if p_donnees is null or jsonb_typeof(p_donnees) <> 'object' then raise exception 'données invalides'; end if;
  if pg_column_size(p_donnees) > 8000 then raise exception 'page trop longue'; end if;
  if not exists (select 1 from public.gymeps_pages where compte = v.id and page = p_page)
     and (select count(*) from public.gymeps_pages where compte = v.id) >= 30 then
    raise exception 'trop de pages';
  end if;
  if (select coalesce(sum(pg_column_size(donnees)), 0) from public.gymeps_pages) > 100000000 then
    raise exception 'espace plein, préviens ton professeur';
  end if;
  insert into public.gymeps_pages (compte, page, donnees) values (v.id, p_page, p_donnees)
  on conflict (compte, page) do update set donnees = excluded.donnees, updated_at = now();
  return jsonb_build_object('ok', true, 'maj', now());
end;
$$;

create or replace function public.gymeps_changer_mdp(p_jeton text, p_ancien text, p_nouveau text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not public.gymeps_pin_ok(p_nouveau) then raise exception 'le nouveau code doit faire 4 chiffres'; end if;
  if octet_length(coalesce(p_ancien, '')) > 72 then raise exception 'entrée trop longue'; end if;
  select * into v from public.gymeps_comptes where id = v.id for update;
  if v.bloque_jusqua is not null and v.bloque_jusqua > now() then return jsonb_build_object('erreur', 'trop d’essais : réessaie plus tard'); end if;
  if v.mdp <> extensions.crypt(coalesce(p_ancien, ''), v.mdp) then
    perform public.gymeps_echec(v.id);
    return jsonb_build_object('erreur', 'ancien code incorrect');
  end if;
  update public.gymeps_comptes set mdp = extensions.crypt(p_nouveau, extensions.gen_salt('bf', 10)), echecs = 0, bloque_jusqua = null where id = v.id;
  delete from public.gymeps_sessions where compte = v.id and jeton <> encode(extensions.digest(p_jeton, 'sha256'), 'hex');
  return jsonb_build_object('ok', true);
end;
$$;

-- ------------------------------------------------------------------ professeur
-- tous les élèves (niveaux + fiches) ; + les anciens résultats du formulaire sans compte pas encore reliés à un compte
create or replace function public.gymeps_admin_liste(p_jeton text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  return jsonb_build_object(
    'eleves', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'prenom', c.prenom, 'nom', c.nom, 'classe', c.classe, 'niveaux', c.niveaux,
        'cree', c.created_at, 'connexion', c.derniere_connexion,
        'bloque', c.bloque_jusqua is not null and c.bloque_jusqua > now(),
        'pages', coalesce((select jsonb_object_agg(p.page, jsonb_build_object('donnees', p.donnees, 'maj', p.updated_at))
                           from public.gymeps_pages p where p.compte = c.id), '{}'::jsonb))
        order by c.nom, c.prenom)
      from public.gymeps_comptes c where not c.admin), '[]'::jsonb),
    'anciens', coalesce((
      select jsonb_agg(jsonb_build_object('prenom', g.prenom, 'nom', g.nom, 'classe', g.classe, 'niveaux', g.niveaux) order by g.nom, g.prenom)
      from public.gymeps_progress g where not exists (select 1 from public.gymeps_comptes c where c.cle = g.cle)), '[]'::jsonb));
end;
$$;

create or replace function public.gymeps_admin_niveaux(p_jeton text, p_compte uuid, p_niveaux jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.gymeps_comptes := public.gymeps_qui(p_jeton);
  v_new jsonb;
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  select niveaux into v_new from public.gymeps_comptes where id = p_compte and not admin for update;
  if not found then raise exception 'élève introuvable'; end if;
  v_new := public.gymeps_fusion_niveaux(v_new, p_niveaux);
  update public.gymeps_comptes set niveaux = v_new where id = p_compte;
  return jsonb_build_object('ok', true, 'niveaux', v_new);
end;
$$;

create or replace function public.gymeps_admin_classe(p_jeton text, p_compte uuid, p_classe text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  if length(coalesce(p_classe, '')) > 100 then raise exception 'entrée trop longue'; end if;
  update public.gymeps_comptes set classe = nullif(public.gymeps_propre(p_classe, 20), '') where id = p_compte and not admin;
  if not found then raise exception 'élève introuvable'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.gymeps_admin_mdp(p_jeton text, p_compte uuid, p_nouveau text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  if not public.gymeps_pin_ok(p_nouveau) then raise exception 'le code doit faire 4 chiffres'; end if;
  update public.gymeps_comptes
    set mdp = extensions.crypt(p_nouveau, extensions.gen_salt('bf', 10)), echecs = 0, bloque_jusqua = null, echecs_7j = 0, echecs_7j_debut = null
    where id = p_compte and not admin;
  if not found then raise exception 'élève introuvable'; end if;
  delete from public.gymeps_sessions where compte = p_compte;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.gymeps_admin_debloquer(p_jeton text, p_compte uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  update public.gymeps_comptes set echecs = 0, bloque_jusqua = null, echecs_7j = 0, echecs_7j_debut = null
    where id = p_compte and not admin;
  if not found then raise exception 'élève introuvable'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.gymeps_admin_supprimer(p_jeton text, p_compte uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.gymeps_comptes := public.gymeps_qui(p_jeton);
begin
  if not v.admin then raise exception 'réservé au professeur'; end if;
  delete from public.gymeps_comptes where id = p_compte and not admin;
  if not found then raise exception 'élève introuvable'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ------------------------------------------------------------------ droits
revoke all on function public.gymeps_propre(text, int), public.gymeps_pin_ok(text), public.gymeps_blocage(int, boolean),
  public.gymeps_echec(uuid), public.gymeps_fusion_niveaux(jsonb, jsonb), public.gymeps_ouvrir(uuid, boolean),
  public.gymeps_qui(text), public.gymeps_reponse(public.gymeps_comptes, text) from public, anon, authenticated;
revoke all on function public.gymeps_inscription(text, text, text, text, boolean), public.gymeps_connexion(text, text, text, boolean),
  public.gymeps_deconnexion(text), public.gymeps_deconnexion_partout(text), public.gymeps_moi(text), public.gymeps_carnet(text),
  public.gymeps_niveaux(text, jsonb), public.gymeps_enregistrer(text, text, jsonb), public.gymeps_changer_mdp(text, text, text),
  public.gymeps_admin_liste(text), public.gymeps_admin_niveaux(text, uuid, jsonb), public.gymeps_admin_classe(text, uuid, text),
  public.gymeps_admin_mdp(text, uuid, text), public.gymeps_admin_debloquer(text, uuid), public.gymeps_admin_supprimer(text, uuid) from public;
grant execute on function public.gymeps_inscription(text, text, text, text, boolean), public.gymeps_connexion(text, text, text, boolean),
  public.gymeps_deconnexion(text), public.gymeps_deconnexion_partout(text), public.gymeps_moi(text), public.gymeps_carnet(text),
  public.gymeps_niveaux(text, jsonb), public.gymeps_enregistrer(text, text, jsonb), public.gymeps_changer_mdp(text, text, text),
  public.gymeps_admin_liste(text), public.gymeps_admin_niveaux(text, uuid, jsonb), public.gymeps_admin_classe(text, uuid, text),
  public.gymeps_admin_mdp(text, uuid, text), public.gymeps_admin_debloquer(text, uuid), public.gymeps_admin_supprimer(text, uuid) to anon, authenticated;

commit;
