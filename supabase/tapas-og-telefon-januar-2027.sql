-- ============================================================
-- TAPAS-LISTEN + SMØRREBRØD PÅ TELEFON (1. januar 2027)
-- Køres ÉN gang i Supabase → SQL Editor → Run.
--
-- · "Det får I" under tapas følger den nye seddel (pesto er udgået)
-- · Teksten ved Smørrebrød siger nu mail ELLER telefon
-- · Rører ikke ved priser, bestillinger, bookinger eller andet
-- · Har personalet selv rettet listen eller teksten siden, røres den ikke
-- ============================================================

update config
set data = jsonb_set(data, '{settings,tapasItems}', '["Fem forskellige oste", "Lufttørret skinke", "Chorizo", "Lakserilette", "Paté", "Hummus", "Frugt", "Oliven", "Cornichoner", "Spiis’ langtidshævede brød"]'::jsonb)
where id = 1
  and data->'settings'->'tapasItems' = '["5 forskellige oste", "Chorizo", "Lufttørret skinke", "Paté", "Lakserilette", "Hummus", "Pesto", "Oliven", "Cornichoner", "Frugt", "Vores hjemmelavede langtidshævede Spiis-brød"]'::jsonb;

update config
set data = jsonb_set(data, '{menu,categories}', (
  select jsonb_agg(
    case when c->>'id' = 'cat-smoerrebroed'
          and c->>'note' = 'Serveret på friskbagt rugbrød. Bestil senest dagen før på spiis.bestilling@gmail.com. Der tages forbehold for udsolgte varer.'
      then jsonb_set(c, '{note}', '"Serveret på friskbagt rugbrød. Bestil senest dagen før på spiis.bestilling@gmail.com eller 93 99 58 58. Der tages forbehold for udsolgte varer."'::jsonb)
      else c end
    order by nr)
  from jsonb_array_elements(data->'menu'->'categories') with ordinality as x(c, nr)
))
where id = 1;

-- Kontrol: tapas-listen (10 punkter, ingen pesto) og smørrebrødsteksten
select data->'settings'->'tapasItems' as tapas,
  (select c->>'note' from jsonb_array_elements(data->'menu'->'categories') c
   where c->>'id' = 'cat-smoerrebroed') as smoerrebroed
from config where id = 1;
