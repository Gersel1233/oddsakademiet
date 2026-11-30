-- ============================================================
-- SPIIS – CALLSTER (AI-telefonsvareren) KAN TAGE IMOD BESTILLINGER
-- Kør ÉN gang i Supabase → SQL Editor → New query → indsæt det hele → Run.
-- Den kan køres igen uden problemer.
--
-- Hvad den gør:
--   · laver en lille tabel med adgangsnøgler (api_noegler). Selve
--     nøglen gemmes ALDRIG – kun et fingeraftryk (sha256) af den.
--   · giver Callster tre døre ind, som kun virker med en gyldig nøgle:
--       callster_info               – hvad kan bestilles på en dag?
--       callster_opret_bestilling   – læg en bestilling ind
--       callster_find_bestillinger  – find en kundes bestilling
--   · giver admin tre knapper: lav nøgle, se nøgler, slet nøgle
--     (admin → Indstillinger → Integrationer – Callster).
--
-- Bestillingen går gennem den SAMME place_order som hjemmesiden, så
-- alle køkkenets regler (lukkedage, pause, udsolgt, antal, tider)
-- gælder præcis som på spiis.dk. Den lander i admin som enhver anden
-- bestilling – med "📞 Bestilt over telefonen (Callster)" i beskeden.
--
-- Rører IKKE ved eksisterende data og ændrer IKKE place_order.
-- Se supabase/CALLSTER.md for vejledningen.
-- ============================================================

-- Forudsætning: place_order med kvitteringsnummer (opdatering-intet-gaar-tabt.sql).
-- Mangler den, stopper vi her med en klar besked – intet er ændret.
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'place_order'
                    and 'p_ref' = any(p.proargnames)) then
    raise exception 'Kør først supabase/opdatering-intet-gaar-tabt.sql – derefter denne fil igen.';
  end if;
end $$;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── 1) NØGLERNE ─────────────────────────────────────────────
create table if not exists public.api_noegler (
  id          uuid primary key default gen_random_uuid(),
  navn        text,
  noegle_hash text unique not null,   -- sha256 af nøglen (hex) – aldrig selve nøglen
  prefix      text,                   -- de første tegn, så chefen kan kende nøglen igen
  oprettet    timestamptz not null default now(),
  sidst_brugt timestamptz,
  aktiv       boolean not null default true
);

-- Ingen regler (policies) = ingen kan læse eller skrive tabellen direkte.
-- Kun funktionerne herunder (security definer) kommer til.
alter table public.api_noegler enable row level security;
revoke all on table public.api_noegler from public, anon, authenticated;


-- ── 2) SMÅ HJÆLPERE ─────────────────────────────────────────

-- tekst → heltal, uden at vælte på "to" eller "2 stk"
create or replace function public.callster_heltal(x text)
returns int language sql immutable as $$
  select case when x ~ '^\s*\d{1,6}\s*$' then trim(x)::int end
$$;

-- tekst/tal → beløb (accepterer "75", 75, "75,5")
create or replace function public.callster_beloeb(x text)
returns numeric language sql immutable as $$
  select case when x ~ '^\s*-?\d+([.,]\d+)?\s*$' then replace(trim(x), ',', '.')::numeric end
$$;

-- navne sammenlignes uden store/små bogstaver, bindestreger og dobbelte mellemrum
create or replace function public.callster_norm(x text)
returns text language sql immutable as $$
  select trim(regexp_replace(lower(coalesce(x, '')), '[\s\-_.,·/&+()]+', ' ', 'g'))
$$;

-- hvor meget ligner to navne hinanden? (0–1, trigram-agtigt, kræver ingen udvidelse)
create or replace function public.callster_lighed(a text, b text)
returns numeric language sql immutable as $$
  with x as (select '  ' || public.callster_norm(a) || ' ' as s),
       y as (select '  ' || public.callster_norm(b) || ' ' as s),
       ta as (select distinct substr(x.s, i, 3) as g from x, generate_series(1, greatest(length(x.s) - 2, 1)) i),
       tb as (select distinct substr(y.s, i, 3) as g from y, generate_series(1, greatest(length(y.s) - 2, 1)) i),
       u as (select g from ta union select g from tb)
  select case when (select count(*) from u) = 0 then 0
              else round((select count(*) from ta join tb using (g))::numeric / (select count(*) from u), 3) end
$$;

-- klokkeslæt "HH:MM" → minutter efter midnat (null hvis ugyldigt)
create or replace function public.callster_min(x text)
returns int language sql immutable as $$
  select case when x ~ '^([01]\d|2[0-3]):[0-5]\d$'
              then split_part(x, ':', 1)::int * 60 + split_part(x, ':', 2)::int end
$$;

-- "tirsdag d. 1. december"
create or replace function public.callster_dato_tekst(d date)
returns text language sql immutable as $$
  select (array['mandag','tirsdag','onsdag','torsdag','fredag','lørdag','søndag'])[extract(isodow from d)::int]
      || ' d. ' || extract(day from d)::int || '. '
      || (array['januar','februar','marts','april','maj','juni','juli','august',
                'september','oktober','november','december'])[extract(month from d)::int]
$$;


-- 330 → "330 kr."  ·  72.5 → "72,50 kr."
create or replace function public.callster_kr(x numeric)
returns text language sql immutable as $$
  select case when x = trunc(x) then trunc(x)::bigint::text
              else replace(to_char(x, 'FM9999990.00'), '.', ',') end || ' kr.'
$$;


-- ── 3) NØGLE-TJEKKET ────────────────────────────────────────
-- Læser nøglen fra headeren x-api-key. Er den ukendt eller slettet,
-- stopper kaldet med HTTP 401 og beskeden "ugyldig nøgle".
create or replace function public.callster_kraev_noegle()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_key  text;
  v_id   uuid;
  v_sidst timestamptz;
begin
  begin
    v_key := nullif(trim(current_setting('request.headers', true)::json ->> 'x-api-key'), '');
  exception when others then
    v_key := null;
  end;

  if v_key is not null then
    select id, sidst_brugt into v_id, v_sidst
      from api_noegler
     where noegle_hash = encode(extensions.digest(v_key, 'sha256'), 'hex')
       and aktiv;
  end if;

  if v_id is null then
    raise exception 'ugyldig nøgle'
      using errcode = 'PT401',
            hint = 'Send Spiis-nøglen (spiis_…) i headeren x-api-key. Nøglen laves i Spiis admin → Indstillinger.';
  end if;

  -- højst én skrivning i minuttet pr. nøgle
  if v_sidst is null or v_sidst < now() - interval '1 minute' then
    update api_noegler set sidst_brugt = now() where id = v_id;
  end if;
end $$;


-- ── 4) DAGENS OVERBLIK (uden nøgletjek – bruges af de tre døre) ─────
-- Spejler hjemmesidens regler i js/store.js + js/main.js:
--   nødbremse, lukkede dage, arrangement-dage, ferie, lukket ugedag,
--   "ingen online bestilling" pr. ugedag (noOrder; weekend som standard),
--   kun den ene måde lukket (closedTypes), egne tider pr. dag (dayTimes),
--   tider før lukketid, 30-minutters tider, i dag mindst 20 min frem,
--   14 dage frem, "ingen dagens ret" (closedItems), hverdags-kategorier.
-- place_order er stadig den sidste dommer.
create or replace function public.callster_dag(p_dato date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_cfg      jsonb;
  v_set      jsonb;
  v_nu       timestamp := now() at time zone 'Europe/Copenhagen';
  v_idag     date := (now() at time zone 'Europe/Copenhagen')::date;
  v_iso      text := to_char(p_dato, 'YYYY-MM-DD');
  v_w        int := extract(isodow from p_dato)::int - 1;   -- 0 = mandag
  v_h        jsonb;
  v_dt       jsonb;
  v_grund    text;
  v_noorder  boolean;
  v_dr       jsonb;
  d          jsonb;
  it         jsonb;
  c          jsonb;
  v_retter   jsonb := '[]'::jsonb;
  v_menu     jsonb := '[]'::jsonb;
  v_udsolgt  jsonb := '[]'::jsonb;
  v_typer    jsonb := '{}'::jsonb;
  t          text;
  v_fra      text;
  v_til      text;
  v_start    int;
  v_slut     int;
  v_m        int;
  v_alle     jsonb;
  v_ledige   jsonb;
  v_tgrund   text;
  v_stock    int;
  v_sold     int;
  v_tilbage  int;
  v_pris     numeric;
  v_ud       boolean;
  v_valg     jsonb;
  v_aabne    int := 0;
  v_lukkede  int := 0;
  v_forsent  int := 0;
  v_besked   text;
  v_ugedag   text := (array['mandag','tirsdag','onsdag','torsdag','fredag','lørdag','søndag'])[extract(isodow from p_dato)::int];
begin
  select data into v_cfg from config where id = 1;
  v_cfg := coalesce(v_cfg, '{}'::jsonb);
  v_set := coalesce(v_cfg->'settings', '{}'::jsonb);
  v_h   := coalesce(v_cfg->'hours'->v_w, '{}'::jsonb);
  v_dt  := coalesce(v_cfg->'dayTimes'->v_iso, '{}'::jsonb);

  -- ---------- kan dagen overhovedet tage imod bestillinger? ----------
  if p_dato < v_idag then
    v_grund := 'dato';
  elsif p_dato > v_idag + 13 then
    v_grund := 'for-langt-frem';
  elsif coalesce((v_set->>'ordersPaused')::boolean, false) then
    v_grund := 'pauset';
  elsif coalesce(v_cfg->'blockedDates' ? v_iso, false)
        or coalesce(v_cfg->'orderClosedDates' ? v_iso, false) then
    v_grund := 'lukket';
  elsif coalesce((v_cfg->'closure'->>'active')::boolean, false)
        and coalesce(v_cfg->'closure'->>'reopen', '') <> ''
        and v_iso < (v_cfg->'closure'->>'reopen')
        and (coalesce(v_cfg->'closure'->>'from', '') = '' or v_iso >= (v_cfg->'closure'->>'from')) then
    v_grund := 'ferie';
  elsif coalesce((v_h->>'closed')::boolean, false) then
    v_grund := 'lukket-ugedag';
  else
    v_noorder := case when jsonb_typeof(v_h->'noOrder') = 'boolean'
                      then (v_h->>'noOrder')::boolean
                      else v_w in (5, 6) end;
    if v_noorder then v_grund := 'ingen-online-bestilling'; end if;
  end if;

  -- ---------- tider pr. måde (togo / spise) ----------
  foreach t in array array['togo', 'spise'] loop
    v_fra := coalesce(
      case when coalesce(v_dt->>'from', '') ~ '^([01]\d|2[0-3]):[0-5]\d$' then v_dt->>'from' end,
      nullif(v_set->>'orderFrom', ''), '16:00');
    v_til := case when t = 'spise'
      then coalesce(case when coalesce(v_dt->>'toDine', '') ~ '^([01]\d|2[0-3]):[0-5]\d$' then v_dt->>'toDine' end,
                    nullif(v_set->>'orderToDine', ''), '20:30')
      else coalesce(case when coalesce(v_dt->>'toTogo', '') ~ '^([01]\d|2[0-3]):[0-5]\d$' then v_dt->>'toTogo' end,
                    nullif(v_set->>'orderToTogo', ''), '19:00') end;

    -- vinduet lægges oven på dagens åbningstid, og sidste tid ligger før lukketid
    v_alle := '[]'::jsonb;
    v_ledige := '[]'::jsonb;
    if not coalesce((v_h->>'closed')::boolean, false)
       and public.callster_min(v_h->>'open') is not null
       and public.callster_min(v_h->>'close') is not null
       and public.callster_min(v_fra) is not null
       and public.callster_min(v_til) is not null then
      v_start := greatest(public.callster_min(v_fra), public.callster_min(v_h->>'open'));
      v_slut  := least(public.callster_min(v_til), public.callster_min(v_h->>'close') - 1);
      v_m := v_start;
      while v_m <= v_slut loop
        v_alle := v_alle || to_jsonb(lpad((v_m / 60)::text, 2, '0') || ':' || lpad((v_m % 60)::text, 2, '0'));
        -- i dag: mindst 20 minutter ude i fremtiden (som place_order)
        if p_dato > v_idag
           or (p_dato + make_time(v_m / 60, v_m % 60, 0)) >= v_nu + interval '20 minutes' then
          v_ledige := v_ledige || to_jsonb(lpad((v_m / 60)::text, 2, '0') || ':' || lpad((v_m % 60)::text, 2, '0'));
        end if;
        v_m := v_m + 30;
      end loop;
    end if;

    v_tgrund := null;
    if v_grund is not null then
      v_tgrund := v_grund;
    elsif coalesce(jsonb_typeof(v_cfg->'closedTypes'->v_iso) = 'array'
                   and (v_cfg->'closedTypes'->v_iso) ? t, false) then
      v_tgrund := 'type-lukket';
      v_lukkede := v_lukkede + 1;
    elsif jsonb_array_length(v_alle) = 0 then
      v_tgrund := 'ingen-tider';
    elsif jsonb_array_length(v_ledige) = 0 then
      v_tgrund := 'for-sent';
      v_forsent := v_forsent + 1;
    end if;
    if v_tgrund is null then v_aabne := v_aabne + 1; end if;

    v_typer := v_typer || jsonb_build_object(t, jsonb_build_object(
      'aaben', v_tgrund is null,
      'grund', v_tgrund,
      'fra', v_fra,
      'til', v_til,
      'ledige_tider', case when v_tgrund is null then v_ledige else '[]'::jsonb end));
  end loop;

  if v_grund is null and v_aabne = 0 then
    v_grund := case when v_lukkede = 2 then 'type-lukket'
                    when v_forsent > 0 then 'for-sent'
                    else 'ingen-tider' end;
  end if;

  -- ---------- dagens ret(ter) ----------
  if not coalesce(jsonb_typeof(v_cfg->'closedItems'->v_iso) = 'array'
                    and (v_cfg->'closedItems'->v_iso) ? 'dagensret', false) then
    v_dr := v_cfg->'dagensRet'->v_iso;
    if v_dr is not null and jsonb_typeof(v_dr) = 'object' then v_dr := jsonb_build_array(v_dr); end if;
    if v_dr is not null and jsonb_typeof(v_dr) = 'array' then
      for d in select value from jsonb_array_elements(v_dr) loop
        continue when jsonb_typeof(d) <> 'object' or coalesce(trim(d->>'title'), '') = '';
        v_pris := public.callster_beloeb(d->>'price');
        v_stock := public.callster_heltal(d->>'stock');
        v_tilbage := null;
        if v_stock is not null then
          -- samme optælling som place_order: items-linjer + ældre ordrer uden linjer
          select coalesce(sum(public.callster_heltal(i->>'qty')), 0) into v_sold
            from orders o, lateral jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) i
           where o.date = p_dato and i->>'kind' = 'dagensret' and i->>'name' = d->>'title';
          select v_sold + coalesce(sum(o.qty), 0) into v_sold
            from orders o
           where o.date = p_dato and o.qty > 0 and o.dish = d->>'title'
             and not exists (select 1 from jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) i2
                              where i2->>'kind' = 'dagensret');
          v_tilbage := greatest(v_stock - v_sold, 0);
        end if;
        v_ud := coalesce((d->>'soldout')::boolean, false) or coalesce(v_tilbage = 0, false);
        select coalesce(jsonb_agg(jsonb_build_object(
                 'navn', v->>'navn',
                 'tillaeg', coalesce(public.callster_beloeb(v->>'pris'), 0))), '[]'::jsonb)
          into v_valg
          from jsonb_array_elements(case when jsonb_typeof(d->'valg') = 'array' then d->'valg' else '[]'::jsonb end) v
         where jsonb_typeof(v) = 'object' and coalesce(trim(v->>'navn'), '') <> '';
        v_retter := v_retter || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
          'navn', d->>'title',
          'beskrivelse', nullif(d->>'desc', ''),
          'pris', v_pris,
          'tilbage', v_tilbage,
          'udsolgt', v_ud,
          -- uden pris kan retten heller ikke bestilles på hjemmesiden
          'kan_bestilles', not v_ud and coalesce(v_pris, 0) > 0,
          'valg', case when jsonb_array_length(v_valg) > 0 then v_valg end)));
      end loop;
    end if;
  end if;

  -- ---------- menukortet (ugedagens ekstra retter + kategorierne) ----------
  for c in
    select jsonb_build_object('name', 'Dagens ekstra retter',
                              'items', case when jsonb_typeof(v_cfg->'menu'->'weekly'->v_w) = 'array'
                                            then v_cfg->'menu'->'weekly'->v_w else '[]'::jsonb end) as value
    union all
    select x.value from (
      select value, ord from jsonb_array_elements(
        case when jsonb_typeof(v_cfg->'menu'->'categories') = 'array'
             then v_cfg->'menu'->'categories' else '[]'::jsonb end) with ordinality as e(value, ord)
       where coalesce(value->>'availability', '') <> 'hverdage' or v_w < 5
       order by ord) x
  loop
    for it in select value from jsonb_array_elements(
                case when jsonb_typeof(c->'items') = 'array' then c->'items' else '[]'::jsonb end) loop
      continue when jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'name'), '') = '';
      if coalesce((it->>'soldout')::boolean, false) then
        v_udsolgt := v_udsolgt || to_jsonb(it->>'name');
        continue;
      end if;
      select coalesce(jsonb_agg(jsonb_build_object(
               'navn', v->>'navn',
               'tillaeg', coalesce(public.callster_beloeb(v->>'pris'), 0))), '[]'::jsonb)
        into v_valg
        from jsonb_array_elements(case when jsonb_typeof(it->'valg') = 'array' then it->'valg' else '[]'::jsonb end) v
       where jsonb_typeof(v) = 'object' and coalesce(trim(v->>'navn'), '') <> '';
      v_menu := v_menu || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'navn', it->>'name',
        'kategori', coalesce(c->>'name', ''),
        'pris', public.callster_beloeb(it->>'price'),
        'beskrivelse', nullif(it->>'desc', ''),
        'tilbage', public.callster_heltal(it->>'left'),
        'valg', case when jsonb_array_length(v_valg) > 0 then v_valg end)));
    end loop;
  end loop;

  -- ---------- en sætning AI'en kan sige højt ----------
  v_besked := case v_grund
    when 'dato' then 'Den dato er passeret.'
    when 'for-langt-frem' then 'Vi tager kun imod bestillinger op til 14 dage frem.'
    when 'pauset' then 'Køkkenet har sat bestillinger på pause lige nu. Prøv igen lidt senere.'
    when 'lukket' then 'Vi har lukket for bestillinger ' || public.callster_dato_tekst(p_dato) || '.'
    when 'ferie' then 'Vi holder lukket i den periode og åbner igen '
                      || public.callster_dato_tekst((v_cfg->'closure'->>'reopen')::date) || '.'
    when 'lukket-ugedag' then 'Vi har lukket om ' || (v_ugedag || 'en') || '.'
    when 'ingen-online-bestilling' then 'Om ' || (v_ugedag || 'en')
                      || ' kan man ikke bestille mad på forhånd – men man er velkommen til at komme forbi.'
    when 'type-lukket' then 'Vi tager ikke imod madbestillinger den dag.'
    when 'for-sent' then 'Der er ikke flere bestillingstider i dag.'
    when 'ingen-tider' then 'Der er ingen bestillingstider den dag.'
    else case
      when (v_typer->'togo'->>'aaben')::boolean and (v_typer->'spise'->>'aaben')::boolean then
        'Der kan bestilles både take-away (' || (v_typer->'togo'->>'fra') || '–' || (v_typer->'togo'->>'til')
        || ') og spis her (' || (v_typer->'spise'->>'fra') || '–' || (v_typer->'spise'->>'til') || ').'
      when (v_typer->'togo'->>'aaben')::boolean then
        'Den dag kan der kun bestilles take-away (' || (v_typer->'togo'->>'fra') || '–' || (v_typer->'togo'->>'til') || ').'
      else
        'Den dag kan der kun bestilles til at spise her (' || (v_typer->'spise'->>'fra') || '–' || (v_typer->'spise'->>'til') || ').'
      end
    end;

  return jsonb_build_object(
    'ok', true,
    'dato', v_iso,
    'dato_tekst', public.callster_dato_tekst(p_dato),
    'ugedag', v_ugedag,
    'nu', to_char(v_nu, 'YYYY-MM-DD"T"HH24:MI'),
    'kan_bestilles', v_grund is null,
    'grund', v_grund,
    'besked', v_besked,
    'dagens_besked', nullif(coalesce(v_cfg->'dayMsg'->>v_iso, ''), ''),
    'ferie_besked', case when v_grund = 'ferie' then nullif(v_cfg->'closure'->>'message', '') end,
    'aabningstid', case when coalesce((v_h->>'closed')::boolean, false) then null
                        else jsonb_build_object('aabner', v_h->>'open', 'lukker', v_h->>'close') end,
    'typer', v_typer,
    'dagens_retter', v_retter,
    'menukort', v_menu,
    'udsolgt', v_udsolgt,
    'emballage', jsonb_build_object(
      'pris_pr_ret', 10,
      'regel', 'Ved take-away lægges 10 kr. emballage til pr. ret – ikke for drikkevarer og dip.')
  );
end $$;


-- ── 5) DØR 1: HVAD KAN BESTILLES? ──────────────────────────
create or replace function public.callster_info(
  p_dato date default (now() at time zone 'Europe/Copenhagen')::date
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.callster_kraev_noegle();
  return public.callster_dag(coalesce(p_dato, (now() at time zone 'Europe/Copenhagen')::date));
end $$;


-- ── 6) SVAR PÅ DANSK ───────────────────────────────────────
-- Én sætning pr. grund, som AI'en kan sige til den, der ringer.
create or replace function public.callster_tekst(p_grund text, p jsonb default '{}'::jsonb)
returns text language sql immutable as $$
  select case p_grund
    when 'ugyldig-forespoergsel' then 'Bestillingen kunne ikke læses. Send den som {"p": {...}}.'
    when 'dato-mangler' then 'Der mangler en gyldig dato (ÅÅÅÅ-MM-DD).'
    when 'tid-mangler' then 'Der mangler et gyldigt klokkeslæt (TT:MM).'
    when 'type' then 'Vælg om det er take-away (togo) eller spis her (spise).'
    when 'mangler-navn' then 'Der mangler et navn på bestillingen.'
    when 'telefon' then 'Telefonnummeret ser ikke rigtigt ud.'
    when 'personer' then 'Skriv hvor mange I er, når I spiser her.'
    when 'ingen-varer' then 'Der er ikke valgt noget at bestille.'
    when 'for-mange-varer' then 'Der er for mange forskellige varer i én bestilling – del den op, eller ring til køkkenet.'
    when 'antal-ugyldigt' then 'Antallet af ' || coalesce(p->>'navn', 'en vare') || ' skal være et helt tal mellem 1 og 50.'
    when 'ukendt-vare' then 'Vi kan ikke finde "' || coalesce(p->>'navn', '') || '" på kortet den dag.'
                            || coalesce(' Mente du: ' || nullif(p->>'forslag_tekst', '') || '?', '')
    when 'vaelg' then coalesce(p->>'navn', 'Retten') || ' fås i flere udgaver – spørg hvilken: '
                      || coalesce(p->>'muligheder_tekst', '') || '.'
    when 'ukendt-valg' then coalesce(p->>'navn', 'Retten') || ' fås kun som: ' || coalesce(p->>'muligheder_tekst', '') || '.'
    when 'mangler-pris' then coalesce(p->>'navn', 'Retten') || ' kan desværre ikke bestilles i dag.'
    when 'udsolgt' then coalesce(p->>'item', p->>'navn', 'Den ret') || ' er desværre udsolgt.'
    when 'antal' then 'Der er kun ' || coalesce(p->>'remaining', '0') || ' tilbage af '
                      || coalesce(p->>'item', p->>'navn', 'den ret') || '.'
    when 'dato' then 'Den dato er passeret.'
    when 'forbi' then 'Det tidspunkt er for tæt på eller passeret – vælg en tid mindst 20 minutter frem.'
    when 'for-langt-frem' then 'Vi tager kun imod bestillinger op til 14 dage frem.'
    when 'pauset' then 'Køkkenet har sat bestillinger på pause lige nu. Prøv igen lidt senere.'
    when 'lukket' then 'Vi har lukket for bestillinger den dag.'
    when 'ferie' then 'Vi holder lukket i den periode.'
    when 'lukket-ugedag' then 'Vi har lukket den dag.'
    when 'ingen-online-bestilling' then 'Den dag kan man ikke bestille mad på forhånd – men man er velkommen til at komme forbi.'
    when 'type-lukket' then case when p->>'type' = 'togo'
                                 then 'Den dag kan der ikke bestilles take-away – kun spis her.'
                                 when p->>'type' = 'spise'
                                 then 'Den dag kan der ikke bestilles til at spise her – kun take-away.'
                                 else 'Vi tager ikke imod madbestillinger den dag.' end
    when 'for-sent' then 'Der er ikke flere bestillingstider i dag.'
    when 'ingen-tider' then 'Der er ingen bestillingstider den dag.'
    when 'tid' then 'Det tidspunkt kan ikke vælges. Ledige tider: ' || coalesce(p->>'tider_tekst', 'ingen') || '.'
    when 'tapas-dato' then 'Tapas skal bestilles senest dagen før.'
    else 'Bestillingen kunne ikke gennemføres. Køkkenet kan hjælpe, hvis kunden ringer igen senere.'
  end
$$;


-- ── 7) DØR 2: LÆG EN BESTILLING IND ────────────────────────
-- Input (body: {"p": {...}}):
--   {"dato":"2026-12-01","tid":"17:30","type":"togo"|"spise",
--    "navn":"…","telefon":"…","besked":"…","personer":2,
--    "egen_emballage":false, "ref":"valgfrit opkalds-id",
--    "varer":[{"navn":"Smash-burger","antal":2,"valg":"valgfri udgave"}]}
-- Priser hentes KUN fra admin's menukort/dagens ret – aldrig fra input.
create or replace function public.callster_opret_bestilling(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_dato    date;
  v_tid     text;
  v_type    text;
  v_navn    text;
  v_tlf     text;
  v_besked  text;
  v_pers    int;
  v_ref     text;
  v_reuse   boolean;
  v_dag     jsonb;
  v_ti      jsonb;
  v_vare    jsonb;
  v_vnavn   text;
  v_valgnavn text;
  v_antal   int;
  v_hit     jsonb;
  v_kind    text;
  v_cat     text;
  v_pris    numeric;
  v_mul     jsonb;
  v_valgt   jsonb;
  v_linje   jsonb;
  v_lines   jsonb := '[]'::jsonb;
  v_idx     int;
  v_forslag jsonb;
  v_dqty    int := 0;
  v_packs   int := 0;
  v_dish    text := '';
  v_dprice  numeric;
  v_ndl     int;
  v_res     jsonb;
  v_total   numeric := 0;
  v_komplet boolean := true;
  v_sum     text;
  v_fejl    jsonb;
  r         record;
begin
  perform public.callster_kraev_noegle();

  if p is null or jsonb_typeof(p) <> 'object' then
    return jsonb_build_object('ok', false, 'reason', 'ugyldig-forespoergsel',
                              'besked', public.callster_tekst('ugyldig-forespoergsel'));
  end if;

  -- ---------- grundoplysninger ----------
  begin
    v_dato := nullif(trim(p->>'dato'), '')::date;
  exception when others then v_dato := null; end;
  if v_dato is null then
    return jsonb_build_object('ok', false, 'reason', 'dato-mangler', 'besked', public.callster_tekst('dato-mangler'));
  end if;

  v_tid := trim(coalesce(p->>'tid', ''));
  if v_tid ~ '^\d{1,2}[:.]\d{2}$' then
    v_tid := lpad(split_part(replace(v_tid, '.', ':'), ':', 1), 2, '0') || ':' || split_part(replace(v_tid, '.', ':'), ':', 2);
  end if;
  if public.callster_min(v_tid) is null then
    return jsonb_build_object('ok', false, 'reason', 'tid-mangler', 'besked', public.callster_tekst('tid-mangler'));
  end if;

  v_type := case
    when public.callster_norm(p->>'type') in ('togo', 'to go', 'take away', 'takeaway', 'med hjem', 'ud af huset', 'afhentning') then 'togo'
    when public.callster_norm(p->>'type') in ('spise', 'spis her', 'spiser her', 'i huset', 'spisning') then 'spise'
  end;
  if v_type is null then
    return jsonb_build_object('ok', false, 'reason', 'type', 'besked', public.callster_tekst('type'));
  end if;

  v_navn := trim(coalesce(p->>'navn', ''));
  if v_navn = '' then
    return jsonb_build_object('ok', false, 'reason', 'mangler-navn', 'besked', public.callster_tekst('mangler-navn'));
  end if;
  v_tlf := trim(coalesce(p->>'telefon', ''));
  -- samme regel som hjemmesiden: mindst 6 tegn af cifre, +, mellemrum og bindestreg
  if v_tlf !~ '^[0-9+\s-]{6,}$' then
    return jsonb_build_object('ok', false, 'reason', 'telefon', 'besked', public.callster_tekst('telefon'));
  end if;

  if v_type = 'spise' then
    v_pers := public.callster_heltal(p->>'personer');
    if v_pers is null or v_pers < 1 or v_pers > 500 then
      return jsonb_build_object('ok', false, 'reason', 'personer', 'besked', public.callster_tekst('personer'));
    end if;
  end if;

  v_besked := trim(coalesce(p->>'besked', ''));
  v_reuse := coalesce(lower(p->>'egen_emballage') in ('true', 'ja', '1'), false);
  v_ref := 'callster-' || coalesce(
    nullif(left(regexp_replace(coalesce(p->>'ref', ''), '[^A-Za-z0-9_.:-]', '', 'g'), 80), ''),
    gen_random_uuid()::text);

  if coalesce(jsonb_typeof(p->'varer'), '') <> 'array' or jsonb_array_length(p->'varer') = 0 then
    return jsonb_build_object('ok', false, 'reason', 'ingen-varer', 'besked', public.callster_tekst('ingen-varer'));
  end if;
  if jsonb_array_length(p->'varer') > 40 then
    return jsonb_build_object('ok', false, 'reason', 'for-mange-varer', 'besked', public.callster_tekst('for-mange-varer'));
  end if;

  -- ---------- er dagen og måden åben? ----------
  v_dag := public.callster_dag(v_dato);
  if not (v_dag->>'kan_bestilles')::boolean then
    return jsonb_build_object('ok', false, 'reason', v_dag->>'grund', 'besked', v_dag->>'besked');
  end if;
  v_ti := v_dag->'typer'->v_type;
  if not (v_ti->>'aaben')::boolean then
    v_fejl := jsonb_build_object('type', v_type);
    return jsonb_build_object('ok', false, 'reason', v_ti->>'grund', 'type', v_type,
      'besked', case when v_ti->>'grund' = 'type-lukket'
                     then public.callster_tekst('type-lukket', v_fejl)
                     else public.callster_tekst(v_ti->>'grund') end);
  end if;
  if not ((v_ti->'ledige_tider') ? v_tid) then
    return jsonb_build_object('ok', false, 'reason', 'tid', 'ledige_tider', v_ti->'ledige_tider',
      'besked', public.callster_tekst('tid', jsonb_build_object('tider_tekst',
        (select string_agg(value, ', ') from jsonb_array_elements_text(v_ti->'ledige_tider')))));
  end if;

  -- ---------- varerne: navn → dagens ret / menukort (priser fra admin) ----------
  for v_vare in select value from jsonb_array_elements(p->'varer') loop
    v_vnavn := trim(coalesce(case when jsonb_typeof(v_vare) = 'object' then v_vare->>'navn' else v_vare #>> '{}' end, ''));
    v_valgnavn := nullif(trim(coalesce(case when jsonb_typeof(v_vare) = 'object' then v_vare->>'valg' end, '')), '');
    v_antal := case when jsonb_typeof(v_vare) = 'object'
                    then coalesce(public.callster_heltal(v_vare->>'antal'), case when v_vare ? 'antal' then -1 else 1 end)
                    else 1 end;
    if v_antal < 1 or v_antal > 50 then
      return jsonb_build_object('ok', false, 'reason', 'antal-ugyldigt', 'navn', v_vnavn,
        'besked', public.callster_tekst('antal-ugyldigt', jsonb_build_object('navn', v_vnavn)));
    end if;

    -- 1) dagens ret(ter)
    select value into v_hit from jsonb_array_elements(v_dag->'dagens_retter')
     where public.callster_norm(value->>'navn') = public.callster_norm(v_vnavn) limit 1;
    -- "dagens ret" uden navn virker, når der kun er én
    if v_hit is null and public.callster_norm(v_vnavn) in ('dagens ret', 'dagens retter', 'dagensret')
       and jsonb_array_length(v_dag->'dagens_retter') = 1 then
      v_hit := v_dag->'dagens_retter'->0;
    end if;
    if v_hit is not null then
      v_kind := 'dagensret';
      v_cat := 'Dagens ret';
      if coalesce((v_hit->>'udsolgt')::boolean, false) then
        return jsonb_build_object('ok', false, 'reason', 'udsolgt', 'item', v_hit->>'navn',
          'besked', public.callster_tekst('udsolgt', jsonb_build_object('item', v_hit->>'navn')));
      end if;
      if not coalesce((v_hit->>'kan_bestilles')::boolean, false) then
        return jsonb_build_object('ok', false, 'reason', 'mangler-pris', 'navn', v_hit->>'navn',
          'besked', public.callster_tekst('mangler-pris', jsonb_build_object('navn', v_hit->>'navn')));
      end if;
    else
      -- 2) menukortet
      select value into v_hit from jsonb_array_elements(v_dag->'menukort')
       where public.callster_norm(value->>'navn') = public.callster_norm(v_vnavn) limit 1;
      if v_hit is not null then
        v_kind := 'menu';
        v_cat := v_hit->>'kategori';
      end if;
    end if;

    if v_hit is null then
      -- udsolgt på menukortet?
      select u into v_vnavn from jsonb_array_elements_text(v_dag->'udsolgt') u
       where public.callster_norm(u) = public.callster_norm(v_vnavn) limit 1;
      if found then
        return jsonb_build_object('ok', false, 'reason', 'udsolgt', 'item', v_vnavn,
          'besked', public.callster_tekst('udsolgt', jsonb_build_object('item', v_vnavn)));
      end if;
      v_vnavn := trim(coalesce(case when jsonb_typeof(v_vare) = 'object' then v_vare->>'navn' else v_vare #>> '{}' end, ''));
      -- ukendt: foreslå de tre nærmeste navne
      select coalesce(jsonb_agg(navn order by score desc, navn), '[]'::jsonb) into v_forslag
        from (select navn, score from (
                select n.navn,
                       public.callster_lighed(n.navn, v_vnavn)
                       + case when public.callster_norm(v_vnavn) <> ''
                               and (public.callster_norm(n.navn) like '%' || public.callster_norm(v_vnavn) || '%'
                                    or public.callster_norm(v_vnavn) like '%' || public.callster_norm(n.navn) || '%')
                              then 0.5 else 0 end as score
                  from (select value->>'navn' as navn from jsonb_array_elements(v_dag->'dagens_retter')
                         where coalesce((value->>'kan_bestilles')::boolean, false)
                        union
                        select value->>'navn' from jsonb_array_elements(v_dag->'menukort')) n
              ) s where score >= 0.15 order by score desc, navn limit 3) f;
      return jsonb_build_object('ok', false, 'reason', 'ukendt-vare', 'navn', v_vnavn, 'forslag', v_forslag,
        'besked', public.callster_tekst('ukendt-vare', jsonb_build_object('navn', v_vnavn,
          'forslag_tekst', (select string_agg(value, ' eller ') from jsonb_array_elements_text(v_forslag)))));
    end if;

    -- udgaver ("valg"): skal vælges, hvis varen har dem
    v_pris := public.callster_beloeb(v_hit->>'pris');
    v_mul := coalesce(v_hit->'valg', '[]'::jsonb);
    v_valgt := null;
    if jsonb_array_length(v_mul) > 0 then
      if v_valgnavn is null then
        return jsonb_build_object('ok', false, 'reason', 'vaelg', 'navn', v_hit->>'navn',
          'muligheder', (select jsonb_agg(value->>'navn') from jsonb_array_elements(v_mul)),
          'besked', public.callster_tekst('vaelg', jsonb_build_object('navn', v_hit->>'navn',
            'muligheder_tekst', (select string_agg(value->>'navn', ' eller ') from jsonb_array_elements(v_mul)))));
      end if;
      select value into v_valgt from jsonb_array_elements(v_mul)
       where public.callster_norm(value->>'navn') = public.callster_norm(v_valgnavn) limit 1;
      if v_valgt is null then
        return jsonb_build_object('ok', false, 'reason', 'ukendt-valg', 'navn', v_hit->>'navn',
          'muligheder', (select jsonb_agg(value->>'navn') from jsonb_array_elements(v_mul)),
          'besked', public.callster_tekst('ukendt-valg', jsonb_build_object('navn', v_hit->>'navn',
            'muligheder_tekst', (select string_agg(value->>'navn', ' eller ') from jsonb_array_elements(v_mul)))));
      end if;
      -- samme prisregel som hjemmesiden
      if v_kind = 'dagensret' then
        v_pris := coalesce(v_pris, 0) + coalesce(public.callster_beloeb(v_valgt->>'tillaeg'), 0);
      elsif v_pris is not null then
        v_pris := v_pris + coalesce(public.callster_beloeb(v_valgt->>'tillaeg'), 0);
      end if;
    end if;

    -- samme linje-form som hjemmesidens kurv: {name, qty, price, kind, cat[, valg]}
    v_linje := jsonb_build_object('name', v_hit->>'navn', 'qty', v_antal, 'price', v_pris,
                                  'kind', v_kind, 'cat', v_cat);
    if v_valgt is not null then
      v_linje := v_linje || jsonb_build_object('valg', v_valgt->>'navn');
    end if;

    -- samme vare to gange → læg antallet sammen
    select (ord - 1)::int into v_idx from jsonb_array_elements(v_lines) with ordinality e(value, ord)
     where value->>'name' = v_linje->>'name' and value->>'kind' = v_linje->>'kind'
       and coalesce(value->>'valg', '') = coalesce(v_linje->>'valg', '') limit 1;
    if v_idx is not null then
      v_lines := jsonb_set(v_lines, array[v_idx::text, 'qty'],
                           to_jsonb((v_lines->v_idx->>'qty')::int + v_antal));
      v_idx := null;
    else
      v_lines := v_lines || jsonb_build_array(v_linje);
    end if;
  end loop;

  -- ---------- antal: alle udgaver af samme ret deler de samme portioner ----------
  for r in select l->>'name' as navn, l->>'kind' as kind, sum((l->>'qty')::int) as antal
             from jsonb_array_elements(v_lines) l group by 1, 2 loop
    select value into v_hit from jsonb_array_elements(
             case when r.kind = 'dagensret' then v_dag->'dagens_retter' else v_dag->'menukort' end)
     where value->>'navn' = r.navn limit 1;
    if v_hit ? 'tilbage' and r.antal > (v_hit->>'tilbage')::int then
      return jsonb_build_object('ok', false, 'reason', 'antal', 'item', r.navn,
        'remaining', (v_hit->>'tilbage')::int,
        'besked', public.callster_tekst('antal', jsonb_build_object('item', r.navn, 'remaining', v_hit->>'tilbage')));
    end if;
    if r.antal > 50 then
      return jsonb_build_object('ok', false, 'reason', 'antal-ugyldigt', 'navn', r.navn,
        'besked', public.callster_tekst('antal-ugyldigt', jsonb_build_object('navn', r.navn)));
    end if;
  end loop;

  -- ---------- emballage ved take-away – præcis som hjemmesiden ----------
  select coalesce(sum((l->>'qty')::int), 0) into v_dqty
    from jsonb_array_elements(v_lines) l where l->>'kind' = 'dagensret';
  if v_type = 'togo' then
    v_reuse := v_reuse and v_dqty > 0;
    select coalesce(sum((l->>'qty')::int), 0) into v_packs
      from jsonb_array_elements(v_lines) l
     where (l->>'kind' = 'dagensret' and not v_reuse)
        or (l->>'kind' = 'menu' and coalesce(l->>'cat', '') !~* 'drik' and coalesce(l->>'name', '') !~* 'dip');
    if v_packs > 0 then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
        'name', 'Emballage (to-go)', 'qty', v_packs, 'price', 10, 'kind', 'emballage', 'cat', 'Emballage'));
    end if;
    if v_reuse then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object(
        'name', '♻️ Egen emballage til dagens ret', 'qty', v_dqty, 'price', 0, 'kind', 'genbrug', 'cat', 'Emballage'));
    end if;
  end if;

  -- ---------- dagens ret-felterne som hjemmesiden sætter dem ----------
  select count(*) into v_ndl from jsonb_array_elements(v_lines) l where l->>'kind' = 'dagensret';
  if v_ndl > 0 then
    select l->>'name' into v_dish from jsonb_array_elements(v_lines) l where l->>'kind' = 'dagensret' limit 1;
  end if;
  if v_ndl = 1 then
    select public.callster_beloeb(l->>'price') into v_dprice
      from jsonb_array_elements(v_lines) l where l->>'kind' = 'dagensret' limit 1;
  end if;

  -- ---------- send den gennem den samme dør som hjemmesiden ----------
  begin
    v_res := public.place_order(
      p_date    => v_dato,
      p_time    => v_tid,
      p_qty     => v_dqty,
      p_type    => v_type,
      p_name    => v_navn,
      p_phone   => v_tlf,
      p_note    => '📞 Bestilt over telefonen (Callster)' || case when v_besked <> '' then ' – ' || v_besked else '' end,
      p_dish    => v_dish,
      p_price   => v_dprice,
      p_items   => v_lines,
      p_persons => v_pers,
      p_ref     => v_ref);
  exception when others then
    -- vagterne på tabellen (fx nødbremsen) siger nej med en fejl
    v_res := jsonb_build_object('ok', false, 'reason', sqlerrm);
  end;

  -- ---------- kvittering ----------
  select coalesce(sum((l->>'qty')::int * public.callster_beloeb(l->>'price')), 0),
         bool_and(public.callster_beloeb(l->>'price') is not null),
         string_agg((l->>'qty') || ' × ' || (l->>'name') || coalesce(' (' || (l->>'valg') || ')', ''), ', ')
           filter (where l->>'kind' not in ('emballage', 'genbrug'))
    into v_total, v_komplet, v_sum
    from jsonb_array_elements(v_lines) l;

  if coalesce((v_res->>'ok')::boolean, false) then
    return v_res || jsonb_build_object(
      'ref', v_ref,
      'dato', to_char(v_dato, 'YYYY-MM-DD'),
      'tid', v_tid,
      'type', v_type,
      'varer', v_lines,
      'total', v_total,
      'total_er_komplet', coalesce(v_komplet, true),
      'besked', 'Bestillingen er modtaget: ' || v_sum
                || case when v_type = 'togo' then ' til take-away' else ' til at spise her' end
                || ' ' || public.callster_dato_tekst(v_dato) || ' kl. ' || v_tid || '. '
                || case when coalesce(v_komplet, true)
                        then 'I alt ' || public.callster_kr(v_total)
                             || case when v_packs > 0 then ' (inkl. ' || public.callster_kr(v_packs * 10) || ' emballage)' else '' end
                        else 'Prisen på en af varerne oplyses i caféen.' end
                || case when coalesce((v_res->>'gentaget')::boolean, false)
                        then ' (Den var allerede modtaget – den er ikke lagt ind to gange.)' else '' end);
  end if;

  v_res := v_res || jsonb_build_object('reason', coalesce(v_res->>'reason', 'afvist'));
  return v_res || jsonb_build_object('besked', public.callster_tekst(v_res->>'reason', v_res));
end $$;


-- ── 8) DØR 3: FIND EN BESTILLING ───────────────────────────
-- Telefonnummeret sammenlignes på de sidste 8 cifre (mellemrum, +45
-- og 0045 betyder ingenting) – samme regel som admin bruger.
create or replace function public.callster_find_bestillinger(
  p_telefon text default null,
  p_dato    date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_nr  text := right(regexp_replace(coalesce(p_telefon, ''), '\D', '', 'g'), 8);
  v_res jsonb;
begin
  perform public.callster_kraev_noegle();

  if coalesce(trim(p_telefon), '') = '' and p_dato is null then
    return jsonb_build_object('ok', false, 'reason', 'mangler-soegning',
      'besked', 'Søg på telefonnummer og/eller dato.');
  end if;
  if coalesce(trim(p_telefon), '') <> '' and length(v_nr) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'telefon',
      'besked', 'Telefonnummeret skal have mindst 8 cifre.');
  end if;

  select coalesce(jsonb_agg(x.o order by x.date desc, x.tid desc, x.created_at desc), '[]'::jsonb)
    into v_res
    from (
      select o.date, coalesce(o."time", '') as tid, o.created_at,
             jsonb_build_object(
               'dato', to_char(o.date, 'YYYY-MM-DD'),
               'dato_tekst', public.callster_dato_tekst(o.date),
               'tid', o."time",
               'type', o.type,
               'navn', o.name,
               'telefon_slutter_paa', right(regexp_replace(o.phone, '\D', '', 'g'), 2),
               'varer', coalesce((
                 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                          'navn', i->>'name', 'antal', public.callster_heltal(i->>'qty'), 'valg', i->>'valg')))
                   from jsonb_array_elements(coalesce(o.items, '[]'::jsonb)) i
                  where coalesce(i->>'kind', '') not in ('emballage', 'genbrug')),
                 case when o.qty > 0
                      then jsonb_build_array(jsonb_build_object('navn', coalesce(nullif(o.dish, ''), 'Dagens ret'), 'antal', o.qty))
                      else '[]'::jsonb end),
               'personer', o.persons,
               'status', o.status,
               'status_tekst', case o.status
                                 when 'ny' then 'Modtaget – køkkenet har den'
                                 when 'haandteret' then 'Færdig – køkkenet har lavet den'
                                 when 'udeblevet' then 'Markeret som ikke afhentet'
                                 else o.status end,
               'bestilt_via', case when o.client_ref like 'callster-%' then 'telefon (Callster)'
                                   when o.client_ref like 'w-%' then 'hjemmesiden'
                                   else 'køkkenet' end,
               'oprettet', o.created_at
             ) as o
        from orders o
       where (v_nr = '' or right(regexp_replace(o.phone, '\D', '', 'g'), 8) = v_nr)
         and (p_dato is null or o.date = p_dato)
       order by o.date desc, coalesce(o."time", '') desc, o.created_at desc
       limit 20
    ) x;

  return jsonb_build_object('ok', true, 'antal', jsonb_array_length(v_res), 'bestillinger', v_res,
    'besked', case when jsonb_array_length(v_res) = 0
                   then 'Vi kan ikke finde nogen bestilling.'
                   else 'Fandt ' || jsonb_array_length(v_res) || ' bestilling' ||
                        case when jsonb_array_length(v_res) = 1 then '' else 'er' end || '.' end);
end $$;


-- ── 9) ADMIN: LAV, SE OG SLET NØGLER ───────────────────────
-- Kun chefens login (is_admin). Selve nøglen vises KUN i svaret fra
-- admin_opret_api_noegle – bagefter findes kun fingeraftrykket.
create or replace function public.admin_opret_api_noegle(p_navn text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_key  text;
  v_id   uuid;
  v_navn text := left(coalesce(nullif(trim(p_navn), ''), 'Callster'), 80);
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'grund', 'ikke-adgang');
  end if;
  v_key := 'spiis_' || encode(extensions.gen_random_bytes(20), 'hex');   -- 40 hex-tegn
  insert into api_noegler (navn, noegle_hash, prefix)
  values (v_navn, encode(extensions.digest(v_key, 'sha256'), 'hex'), left(v_key, 12))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'navn', v_navn, 'prefix', left(v_key, 12), 'noegle', v_key);
end $$;

create or replace function public.admin_api_noegler()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'grund', 'ikke-adgang');
  end if;
  return jsonb_build_object('ok', true, 'noegler', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', id, 'navn', navn, 'prefix', prefix, 'oprettet', oprettet,
             'sidst_brugt', sidst_brugt, 'aktiv', aktiv) order by oprettet desc)
      from api_noegler), '[]'::jsonb));
end $$;

create or replace function public.admin_slet_api_noegle(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'grund', 'ikke-adgang');
  end if;
  delete from api_noegler where id = p_id;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'slettet', v_n > 0);
end $$;


-- ── 10) HVEM MÅ KALDE HVAD ─────────────────────────────────
-- Supabase giver som udgangspunkt alle lov til nye funktioner. Vi
-- tager retten fra alle først og giver den så kun til dem, der skal.
revoke execute on function public.callster_heltal(text)            from public, anon, authenticated;
revoke execute on function public.callster_beloeb(text)            from public, anon, authenticated;
revoke execute on function public.callster_norm(text)              from public, anon, authenticated;
revoke execute on function public.callster_lighed(text, text)      from public, anon, authenticated;
revoke execute on function public.callster_min(text)               from public, anon, authenticated;
revoke execute on function public.callster_dato_tekst(date)        from public, anon, authenticated;
revoke execute on function public.callster_kr(numeric)             from public, anon, authenticated;
revoke execute on function public.callster_tekst(text, jsonb)      from public, anon, authenticated;
revoke execute on function public.callster_kraev_noegle()          from public, anon, authenticated;
revoke execute on function public.callster_dag(date)               from public, anon, authenticated;

revoke execute on function public.callster_info(date)                    from public;
revoke execute on function public.callster_opret_bestilling(jsonb)       from public;
revoke execute on function public.callster_find_bestillinger(text, date) from public;
grant  execute on function public.callster_info(date)                    to anon, authenticated;
grant  execute on function public.callster_opret_bestilling(jsonb)       to anon, authenticated;
grant  execute on function public.callster_find_bestillinger(text, date) to anon, authenticated;

revoke execute on function public.admin_opret_api_noegle(text) from public, anon;
revoke execute on function public.admin_api_noegler()          from public, anon;
revoke execute on function public.admin_slet_api_noegle(uuid)  from public, anon;
grant  execute on function public.admin_opret_api_noegle(text) to authenticated;
grant  execute on function public.admin_api_noegler()          to authenticated;
grant  execute on function public.admin_slet_api_noegle(uuid)  to authenticated;

-- PostgREST skal kende de nye funktioner med det samme
notify pgrst, 'reload schema';

-- ── Kvittering ──────────────────────────────────────────────
select 'Callster er klar. Lav nu en nøgle i admin → Indstillinger → '
    || 'Integrationer – Callster, og giv den til Callster.' as besked;
