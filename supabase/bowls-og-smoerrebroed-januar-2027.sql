-- ============================================================
-- BOWLS OG SMØRREBRØD PÅ MENUKORTET (1. januar 2027)
-- Køres ÉN gang i Supabase → SQL Editor → Run.
--
-- · Ny kategori "Bowls" (75 kr.) lige efter "Panini & sandwich":
--   Thai Bowl, Græsk Bowl, Nordisk Bowl, Mexi Bowl, Grøn Falafel Bowl,
--   Pasta Pesto og Cæsarsalat – med indhold fra jeres bowl-plakat.
-- · De syv retter, der alle hed "Poke bowl", fjernes fra
--   "Panini & sandwich" (de er flyttet over i Bowls).
-- · Den løse "Thai bowl" under "Tilbehør" fjernes (den er i Bowls nu).
-- · "Nachos & bowls" hedder nu bare "Nachos".
-- · Ny kategori "Smørrebrød" (50 kr. pr. styk, 5 slags). Den VISES KUN:
--   den kan ikke lægges i kurven, men bestilles dagen før på mail.
-- · Udsolgt og "få tilbage" står, som personalet satte det.
-- · Rører IKKE ved bestillinger, bookinger, dagens ret, tider osv.
--
-- SIKKERHED: Ændringen sker kun, hvis menukortet stadig ser ud præcis
-- som da det blev læst. Har nogen rettet i menuen siden, ændres
-- INGENTING ("UPDATE 0") – så skal den laves om.
-- ============================================================

update config
set data = jsonb_set(data, '{menu}', '{
  "weekly": [
    [],
    [],
    [],
    [],
    [],
    [],
    []
  ],
  "categories": [
    {
      "id": "cat-bh1lu7",
      "name": "Burgere",
      "items": [
        {
          "desc": "",
          "left": null,
          "name": "Smash-burger",
          "valg": [],
          "price": 99,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med pommes, dip og sodavand.",
          "left": null,
          "name": "Smash-burger som menu",
          "valg": [],
          "price": 149,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "",
          "left": null,
          "name": "Børneburger",
          "valg": [],
          "price": 69,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med pommes, dip og sodavand.",
          "left": null,
          "name": "Børneburger som menu",
          "valg": [],
          "price": 119,
          "soldout": false,
          "valgTitel": ""
        }
      ],
      "availability": "hverdage"
    },
    {
      "id": "cat-6c77uy",
      "name": "Frituren",
      "items": [
        {
          "desc": "",
          "left": null,
          "name": "Pommes med dip",
          "valg": [],
          "price": 35,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "",
          "left": null,
          "name": "Pommes med nuggets og dip",
          "valg": [],
          "price": 79,
          "soldout": false,
          "valgTitel": ""
        }
      ],
      "availability": "alle"
    },
    {
      "id": "cat-7vrwbt",
      "name": "Salater",
      "items": [],
      "availability": "hverdage"
    },
    {
      "id": "cat-ky1ok5",
      "name": "Panini & sandwich",
      "items": [
        {
          "desc": "Skinke/ost eller kylling/ost/pesto.",
          "left": 24,
          "name": "Panini",
          "valg": [],
          "price": 35,
          "soldout": false,
          "valgTitel": ""
        }
      ],
      "availability": "hverdage"
    },
    {
      "id": "cat-bowls",
      "name": "Bowls",
      "items": [
        {
          "desc": "Thaimarineret kylling, edamamebønner, tangsalat, gomadressing og dagens grønt.",
          "left": 5,
          "name": "Thai Bowl",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Små græske dunser, bulgur, feta, oliven, tzatziki og dagens grønt.",
          "left": 5,
          "name": "Græsk Bowl",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Koldrøget laks, æble, mandler, sesamristede kartofler, citrondilddressing og dagens grønt.",
          "left": 5,
          "name": "Nordisk Bowl",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Oksekødboller, ris, sorte bønner, majs, salsa, creme fraiche, nachos og dagens grønt.",
          "left": 5,
          "name": "Mexi Bowl",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Falafel, edamamebønner, granatæble, gomadressing og dagens grønt.",
          "left": 5,
          "name": "Grøn Falafel Bowl",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Kylling, pasta, grøn pesto, mandler og dagens grønt.",
          "left": 5,
          "name": "Pasta Pesto",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "Kylling, romainesalat, parmesan, croutoner og cæsardressing.",
          "left": 5,
          "name": "Cæsarsalat",
          "valg": [],
          "price": 75,
          "soldout": true,
          "valgTitel": ""
        }
      ],
      "availability": "hverdage"
    },
    {
      "id": "cat-smoerrebroed",
      "name": "Smørrebrød",
      "kunVis": true,
      "availability": "alle",
      "note": "Serveret på friskbagt rugbrød. Bestil senest dagen før på spiis.bestilling@gmail.com. Der tages forbehold for udsolgte varer.",
      "items": [
        {
          "desc": "Tynde strimler af kalv med trøffelmayo, cornichoner og friterede løg.",
          "left": null,
          "name": "Kalv med trøffelmayo",
          "valg": [],
          "price": 50,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med citronmayo og dild.",
          "left": null,
          "name": "Æg og rejer",
          "valg": [],
          "price": 50,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med grov remoulade, citron og syltet agurk.",
          "left": null,
          "name": "Fiskefilet",
          "valg": [],
          "price": 50,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med appelsinmayo, rødkål og ristede mandler.",
          "left": null,
          "name": "Andebryst",
          "valg": [],
          "price": 50,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Med estragonmayo, syltede rødløg og sprøde kartoffelchips.",
          "left": null,
          "name": "Kartoffelmad",
          "valg": [],
          "price": 50,
          "soldout": false,
          "valgTitel": ""
        }
      ]
    },
    {
      "id": "cat-h8ak9e",
      "name": "Nachos",
      "items": [
        {
          "desc": "Med kylling, ost, salsa og creme fraiche.",
          "left": null,
          "name": "Nachos",
          "valg": [],
          "price": 89,
          "soldout": false,
          "valgTitel": ""
        }
      ],
      "availability": "hverdage"
    },
    {
      "id": "cat-5oedz0",
      "name": "Drikkevarer",
      "items": [
        {
          "desc": "Stort sortiment.",
          "left": null,
          "name": "Sodavand",
          "valg": [],
          "price": 20,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "",
          "left": null,
          "name": "Breezer & Somersby",
          "valg": [],
          "price": 25,
          "soldout": true,
          "valgTitel": ""
        },
        {
          "desc": "",
          "left": null,
          "name": "Alkoholfri øl",
          "valg": [],
          "price": 25,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "Rødvin, hvidvin og rosé.",
          "left": null,
          "name": "Vin",
          "valg": [],
          "price": 40,
          "soldout": false,
          "valgTitel": ""
        },
        {
          "desc": "",
          "left": null,
          "name": "Snaps",
          "valg": [],
          "price": 25,
          "soldout": false,
          "valgTitel": ""
        }
      ],
      "availability": "alle"
    },
    {
      "id": "cat-lx7ryn",
      "name": "Tilbehør",
      "items": [
        {
          "desc": "",
          "left": null,
          "name": "Spiis-brød",
          "valg": [],
          "price": 40,
          "soldout": true,
          "valgTitel": ""
        }
      ],
      "availability": "alle"
    }
  ]
}'::jsonb)
where id = 1
  and data->'menu' = '{"weekly":[[],[],[],[],[],[],[]],"categories":[{"id":"cat-bh1lu7","name":"Burgere","items":[{"desc":"","left":null,"name":"Smash-burger","valg":[],"price":99,"soldout":false,"valgTitel":""},{"desc":"Med pommes, dip og sodavand.","left":null,"name":"Smash-burger som menu","valg":[],"price":149,"soldout":false,"valgTitel":""},{"desc":"","left":null,"name":"Børneburger","valg":[],"price":69,"soldout":false,"valgTitel":""},{"desc":"Med pommes, dip og sodavand.","left":null,"name":"Børneburger som menu","valg":[],"price":119,"soldout":false,"valgTitel":""}],"availability":"hverdage"},{"id":"cat-6c77uy","name":"Frituren","items":[{"desc":"","left":null,"name":"Pommes med dip","valg":[],"price":35,"soldout":false,"valgTitel":""},{"desc":"","left":null,"name":"Pommes med nuggets og dip","valg":[],"price":79,"soldout":false,"valgTitel":""}],"availability":"alle"},{"id":"cat-7vrwbt","name":"Salater","items":[],"availability":"hverdage"},{"id":"cat-ky1ok5","name":"Panini & sandwich","items":[{"desc":"Skinke/ost eller kylling/ost/pesto.","left":24,"name":"Panini","valg":[],"price":35,"soldout":false,"valgTitel":""},{"desc":"Thai bowl m. thaimarineret kylling, edamamebønner, tangsalat, gomadressing og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Græsk bowl m. små græske dunser, bulgur, feta, oliven, tzatziki og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Nordisk bowl m. koldrøget laks, æble, mandler, sesamristede kartofler, citrondilddressing og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Mexi bowl m. oksekødboller, ris, sorte bønner, majs, salsa, creme fraiche, nachos og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Grøn falafel bowl m. falafel, edamamebønner, granatæble, gomadressing og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Pasta pesto m. kylling, pasta, grøn pesto, mandler og dagens grønt.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""},{"desc":"Cæsarsalat m. kylling, romainesalat, parmesan, croutoner og cæsardressing.","left":5,"name":"Poke bowl","valg":[],"price":75,"soldout":true,"valgTitel":""}],"availability":"hverdage"},{"id":"cat-h8ak9e","name":"Nachos & bowls","items":[{"desc":"Med kylling, ost, salsa og creme fraiche.","left":null,"name":"Nachos","valg":[],"price":89,"soldout":false,"valgTitel":""}],"availability":"hverdage"},{"id":"cat-5oedz0","name":"Drikkevarer","items":[{"desc":"Stort sortiment.","left":null,"name":"Sodavand","valg":[],"price":20,"soldout":false,"valgTitel":""},{"desc":"","left":null,"name":"Breezer & Somersby","valg":[],"price":25,"soldout":true,"valgTitel":""},{"desc":"","left":null,"name":"Alkoholfri øl","valg":[],"price":25,"soldout":false,"valgTitel":""},{"desc":"Rødvin, hvidvin og rosé.","left":null,"name":"Vin","valg":[],"price":40,"soldout":false,"valgTitel":""},{"desc":"","left":null,"name":"Snaps","valg":[],"price":25,"soldout":false,"valgTitel":""}],"availability":"alle"},{"id":"cat-lx7ryn","name":"Tilbehør","items":[{"desc":"","left":null,"name":"Spiis-brød","valg":[],"price":40,"soldout":true,"valgTitel":""},{"desc":"","left":null,"name":"Thai bowl","valg":[],"price":75,"soldout":false,"valgTitel":""}],"availability":"alle"}]}'::jsonb;

-- Kontrol: skal vise Bowls med 7 retter og Smørrebrød med 5
select c->>'name' as kategori, jsonb_array_length(c->'items') as retter
from config, jsonb_array_elements(data->'menu'->'categories') c
where id = 1;
