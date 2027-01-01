-- ============================================================
-- JANUARMENUEN + BOWLS TIL SALG (januar 2027)
-- Køres ÉN gang i Supabase → SQL Editor → Run.
--
-- · Dagens ret for uge 1, 2 og 3 – præcis som på månedssedlen
--   (109 kr., musikquiz-torsdagen 129 kr., 30 portioner pr. dag som før)
-- · Mandagene 4., 11. og 18. januar: ingen dagens ret, men bowls og tavleretter
-- · Musikquiz-besked torsdag 21. januar
-- · Alle bowls til salg (erstatter filen bowls-til-salg.sql)
-- · Har personalet selv lagt noget på en af dagene, vinder DERES
-- · Rører ikke ved bestillinger, bookinger, priser eller andre dage
-- ============================================================

-- 1) Dagens retter, mandage, musikquiz og teksten "ingen dagens ret"
update config
set data = data
  || jsonb_build_object('dagensRet', '{
  "2027-01-05": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Bao med nakkefilettrimler og ris med teriyaki på siden",
    "soldout": false
  },
  "2027-01-06": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Kyllingeoverlår med kartofler, rodfrugtmix og estragoncreme",
    "soldout": false
  },
  "2027-01-07": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Marokkanske oksekødboller i tomatsauce med ris og grøntsager",
    "soldout": false
  },
  "2027-01-12": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Medaljoner af svinemørbrad, flødekartofler og hvidløgsbønner",
    "soldout": false
  },
  "2027-01-13": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Toscana kylling med tomat, frisk spinat og ris",
    "soldout": false
  },
  "2027-01-14": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Pasta med udvalg af svampe i en cremet sauce med kylling og grøntsager",
    "soldout": false
  },
  "2027-01-19": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Pasta med laks, spinat, svampe og flødehvidvinssauce",
    "soldout": false
  },
  "2027-01-20": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 109,
    "stock": 30,
    "title": "Asiatiske kødboller i kokoskarrysuppe med ris og grøntsager",
    "soldout": false
  },
  "2027-01-21": {
    "img": "",
    "desc": "",
    "valg": [],
    "price": 129,
    "stock": 30,
    "title": "Kalvecuvette med knuste kartofler, sauce royale og hvidløgsbønner",
    "soldout": false
  }
}'::jsonb || coalesce(data->'dagensRet', '{}'::jsonb))
  || jsonb_build_object('closedItems', '{
  "2027-01-04": [
    "dagensret"
  ],
  "2027-01-11": [
    "dagensret"
  ],
  "2027-01-18": [
    "dagensret"
  ]
}'::jsonb || coalesce(data->'closedItems', '{}'::jsonb))
  || jsonb_build_object('dayMsg', '{
  "2027-01-21": "Musikquiz i Kiffen. Tilmeld jer på spiis.bestilling@gmail.com."
}'::jsonb || coalesce(data->'dayMsg', '{}'::jsonb))
  || jsonb_build_object('settings', jsonb_build_object('ingenRetTekst', 'Mulighed for at købe vores bowls og tavleretter.'::text) || (data->'settings'))
where id = 1;

-- 2) Bowls til salg
update config
set data = jsonb_set(data, '{menu,categories}', (
  select jsonb_agg(
    case when c->>'id' = 'cat-bowls' then jsonb_set(c, '{items}', (
      select jsonb_agg(i || '{"soldout": false, "left": null}'::jsonb order by n)
      from jsonb_array_elements(c->'items') with ordinality as y(i, n)))
    else c end
    order by nr)
  from jsonb_array_elements(data->'menu'->'categories') with ordinality as x(c, nr)
))
where id = 1
  and exists (
    select 1 from jsonb_array_elements(data->'menu'->'categories') k
    where k->>'id' = 'cat-bowls' and jsonb_array_length(k->'items') > 0);

-- Kontrol: 9 retter, og bowls_til_salg skal være 7
select d.key as dato, d.value->>'title' as ret, d.value->>'price' as pris,
  (select count(*) from jsonb_array_elements(data->'menu'->'categories') c, jsonb_array_elements(c->'items') i
   where c->>'id' = 'cat-bowls' and i->>'soldout' = 'false') as bowls_til_salg
from config, jsonb_each(data->'dagensRet') d
where id = 1 and d.key >= '2027-01-01'
order by d.key;
