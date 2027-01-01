/* ============================================================
   Spiis – fælles datalag
   Bruges af både hjemmesiden (index.html) og admin (admin.html).
   Data gemmes i localStorage og synkroniseres på tværs af faner
   via 'storage'-events, så nye bestillinger dukker op i admin
   med det samme.
   ============================================================ */

const SpiisStore = (() => {
  const KEY = 'spiis-data-v2';
  const listeners = new Set();

  /* ---------- dato-hjælpere (lokal tid, ikke UTC) ---------- */
  const pad = (n) => String(n).padStart(2, '0');

  function toISO(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  function fromISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function todayISO() {
    return toISO(new Date());
  }
  function addDays(iso, days) {
    const d = fromISO(iso);
    d.setDate(d.getDate() + days);
    return toISO(d);
  }
  /* 0 = mandag ... 6 = søndag */
  function weekdayIndex(iso) {
    return (fromISO(iso).getDay() + 6) % 7;
  }

  const WEEKDAYS = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag'];
  const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni',
    'juli', 'august', 'september', 'oktober', 'november', 'december'];

  function formatDate(iso, withWeekday = true) {
    const d = fromISO(iso);
    const base = `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
    return withWeekday ? `${WEEKDAYS[weekdayIndex(iso)]} d. ${base}` : base;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- seed-data (demo-indhold, kan redigeres i admin) ---------- */
  const DISH_ROTATION = [
    { title: 'Boller i karry', desc: 'Hjemmerørte kødboller i cremet karrysauce med løse ris og æble.', price: 75 },
    { title: 'Stegt flæsk med persillesauce', desc: 'Sprødt flæsk, nye kartofler og klassisk persillesauce.', price: 85 },
    { title: 'Lasagne med grøn salat', desc: 'Hjemmelavet lasagne med langtidssimret kødsauce og frisk salat.', price: 75 },
    { title: 'Kylling i paprikagryde', desc: 'Mør kylling i paprikasauce med kartoffelmos og grønt.', price: 79 },
    { title: 'Krebinetter med stuvede ærter', desc: 'Sprøde krebinetter med stuvede ærter, gulerødder og kartofler.', price: 79 },
    { title: 'Pasta med kødsauce', desc: 'Frisk pasta med langtidssimret kødsauce og revet ost.', price: 69 },
    { title: 'Glaseret skinke med flødekartofler', desc: 'Honningglaseret skinke, cremede flødekartofler og salat.', price: 85 },
    { title: 'Fiskefilet med remoulade', desc: 'Sprødstegt fiskefilet med hjemmerørt remoulade, citron og kartofler.', price: 79 },
    { title: 'Gule ærter med tilbehør', desc: 'Klassiske gule ærter med kogt flæsk, pølse og rugbrød.', price: 75 },
    { title: 'Kylling i karry', desc: 'Mør kylling i mild karrysauce med ris og mangochutney.', price: 75 },
  ];

  /* Er databasen sat op (js/config.js), kommer dagens ret KUN derfra. Eksempelretterne
     herover bruges kun, når siden kører lokalt uden database – en kunde må aldrig se dem. */
  const MED_DATABASE = !!(typeof window !== 'undefined' && window.SPIIS_CLOUD && window.SPIIS_CLOUD.url);
  const erEksempelRet = (d) => !!d && DISH_ROTATION.some((r) => r.title === d.title && r.desc === d.desc);

  function seed() {
    const data = {
      settings: {
        name: 'Spiis',
        tagline: 'Velsmag og kvalitet i hver en bid – nemt, hurtigt og altid en fornøjelse!',
        address: 'Karlslunde Idrætsforening, Kongens Enge 42, 2690 Karlslunde',
        phone: '93 99 58 58',
        email: 'spiis.bestilling@gmail.com',
        pin: '9399',
        orderFrom: '16:00', /* bestillinger kan tidligst vælges kl. */
        orderTo: '21:00',   /* bestillinger kan senest vælges kl. */
      },
      /* index 0 = mandag */
      hours: [
        { open: '16:00', close: '22:00', closed: false },
        { open: '16:00', close: '22:00', closed: false },
        { open: '16:00', close: '22:00', closed: false },
        { open: '16:00', close: '22:30', closed: false },
        { open: '16:00', close: '22:00', closed: false },
        { open: '16:00', close: '22:00', closed: false },
        { open: '16:00', close: '22:00', closed: false },
      ],
      dagensRet: {},   /* { 'YYYY-MM-DD': {title, desc, price} } */
      menu: {
        weekly: [[], [], [], [], [], [], []], /* ekstra retter pr. ugedag */
        categories: [
          {
            id: 'salater', name: 'Salater', availability: 'hverdage',
            items: [
              { name: 'Cæsar salat', desc: '', price: null },
              { name: 'Vegetarsalat', desc: '', price: null },
            ],
          },
          {
            id: 'retter', name: 'Retter', availability: 'hverdage',
            items: [
              { name: 'Spiis Burger', desc: 'Med to bøffer – i alt 250 g. Fås også som menu med sodavand, pommes og dip.', price: null },
              { name: 'Børneburger', desc: 'Som Spiis Burgeren, bare med én bøf på 125 g. Fås også som menu med sodavand, pommes og dip.', price: null },
              { name: 'Nachos med kylling', desc: '', price: null },
              { name: 'Pasta bolognese', desc: '', price: null },
            ],
          },
          {
            id: 'friture', name: 'Friture', availability: 'alle',
            items: [
              { name: 'Nuggets med pommes', desc: '', price: null },
              { name: 'Pommes frites', desc: 'Med eller uden dip.', price: null },
              { name: 'Chili cheese tops', desc: '', price: null },
              { name: 'Dip', desc: 'Ketchup, mayo, remoulade eller burgerdressing.', price: null },
            ],
          },
          {
            id: 'andet', name: 'Andet', availability: 'alle',
            items: [
              { name: 'Panini', desc: 'Med skinke og ost eller kylling og pesto.', price: null },
              { name: 'Stort hjemmelavet surdejsbrød', desc: '', price: 40 },
              { name: 'Halvt hjemmelavet surdejsbrød', desc: '', price: 25 },
            ],
          },
          {
            id: 'drikke', name: 'Drikkevarer', availability: 'alle',
            items: [
              { name: 'Sodavand', desc: 'Stort sortiment.', price: null },
              { name: 'Capri-Sun & juicebrik', desc: '', price: null },
              { name: 'Fadøl', desc: 'Rød Tuborg, Classic, Grøn Tuborg, Grimbergen og 1664 Blanc.', price: null },
              { name: 'Breezer & Somersby', desc: '', price: null },
              { name: 'Alkoholfri øl', desc: '', price: null },
              { name: 'Vin', desc: 'Rødvin, hvidvin og rosé.', price: null },
              { name: 'Snaps', desc: '', price: null },
            ],
          },
        ],
      },
      orders: [],       /* bestillinger af dagens ret */
      bookings: [],     /* arrangementer & møder */
      blockedDates: [], /* datoer chefen har lukket for booking */
      arrangementDates: [], /* dage med aftalt arrangement – blokeres automatisk for nye arrangement-forespørgsler */
      orderClosedDates: [], /* arrangement-dage hvor der OGSÅ er lukket for madbestillinger */
      notes: {},        /* chefens egne noter pr. dag { 'YYYY-MM-DD': tekst } */
      news: [],         /* nyheder på forsiden { id, title, text, image, cta, active, createdAt } */
      closure: { active: false, from: '', reopen: '', message: '' }, /* ferie/luk-periode */
      dayMarks: {},     /* hvorfor en dag er lukket { 'YYYY-MM-DD': { e: '👥', t: 'Personaledag' } } */
      closedTypes: {},  /* dage hvor KUN den ene måde er lukket { 'YYYY-MM-DD': ['spise'] } */
      dayTimes: {},     /* egne bestillingstider på én dag { 'YYYY-MM-DD': { from:'17:30' } } */
      dayMsg: {},       /* besked til KUNDERNE på én dag { 'YYYY-MM-DD': 'Kun take-away i dag' } */
      closedItems: {},  /* én slags lukket på én dag { 'YYYY-MM-DD': ['tapas'] } (25/11) */
      log: [],
    };

    /* Planlæg dagens ret 14 dage frem på åbne dage – 30 portioner pr. dag (kun uden database) */
    let iso = todayISO();
    let dishIdx = 0;
    for (let i = 0; !MED_DATABASE && i < 14; i++) {
      const w = weekdayIndex(iso);
      if (!data.hours[w].closed) {
        data.dagensRet[iso] = { ...DISH_ROTATION[dishIdx % DISH_ROTATION.length], stock: 30 };
        dishIdx++;
      }
      iso = addDays(iso, 1);
    }
    return data;
  }

  /* ---------- load / save ---------- */
  let data;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.settings) return null;
      /* blid migrering af felter, der er kommet til senere */
      if (!parsed.notes) parsed.notes = {};
      if (!parsed.arrangementDates) parsed.arrangementDates = [];
      if (!parsed.orderClosedDates) parsed.orderClosedDates = [];
      if (!parsed.news) parsed.news = [];
      if (!parsed.closure) parsed.closure = { active: false, from: '', reopen: '', message: '' };
      if (!parsed.dayMarks) parsed.dayMarks = {};
      if (!parsed.dayMsg) parsed.dayMsg = {};
      if (!parsed.closedTypes) parsed.closedTypes = {};
      if (!parsed.dayTimes) parsed.dayTimes = {};
      if (!parsed.closedItems) parsed.closedItems = {};
      return parsed;
    } catch {
      return null;
    }
  }
  function save(emitEvent = true) {
    localStorage.setItem(KEY, JSON.stringify(data));
    if (emitEvent) emit();
  }
  function emit() {
    listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  }

  data = load() || seed();
  /* en gammel browser-kopi fra før databasen kan stadig rumme eksempelretterne – de ryger ud
     her, så siden aldrig viser dem, mens den venter på databasen */
  if (MED_DATABASE && data.dagensRet) {
    Object.keys(data.dagensRet).forEach((iso) => {
      const v = data.dagensRet[iso];
      const rest = (Array.isArray(v) ? v : [v]).filter((d) => !erEksempelRet(d));
      if (!rest.length) delete data.dagensRet[iso];
      else data.dagensRet[iso] = Array.isArray(v) ? rest : rest[0];
    });
  }
  save(false);

  /* Synkronisér på tværs af faner (kunde bestiller -> admin opdaterer) */
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) {
      try {
        data = JSON.parse(e.newValue);
        emit();
      } catch { /* ignore */ }
    }
  });

  /* ============================================================
     SKY – fælles database via Supabase (js/config.js).
     Aktiveres automatisk, når databasen svarer; ellers kører alt
     lokalt i browseren som hidtil. Menu/tider/dagens ret læses af
     alle; bestillinger og bookinger kan alle OPRETTE, men kun
     chefen (login) kan læse og ændre dem.
     ============================================================ */
  const CLOUD = (typeof window !== 'undefined' && window.SPIIS_CLOUD && window.SPIIS_CLOUD.url)
    ? window.SPIIS_CLOUD : null;
  const SES_KEY = 'spiis-sb-session';
  let cloud = false;
  let cloudReady = null;
  let soldByDate = {}; /* { 'YYYY-MM-DD': solgte kuverter } fra get_sold */
  let soldDishByDate = {}; /* { 'YYYY-MM-DD': { 'Ret-titel': antal } } fra get_sold_dishes */
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SES_KEY) || 'null'); } catch { session = null; }

  async function sbFetch(path, { method = 'GET', body, headers = {}, auth = false, retry = true } = {}) {
    const h = {
      apikey: CLOUD.anonKey,
      'Content-Type': 'application/json',
      ...headers,
    };
    /* Authorization: brugerens token når logget ind. For anonyme kald
       sendes nøglen kun som Bearer, hvis den er en legacy-JWT ("eyJ…");
       nye publishable-nøgler (sb_publishable_…) må kun stå i apikey. */
    if (auth && session) {
      h.Authorization = `Bearer ${session.access_token}`;
    } else if (CLOUD.anonKey.startsWith('eyJ')) {
      h.Authorization = `Bearer ${CLOUD.anonKey}`;
    }
    const res = await fetch(CLOUD.url + path, { method, headers: h, body });
    if (res.status === 401 && auth && retry && session && session.refresh_token) {
      if (await refreshSession()) return sbFetch(path, { method, body, headers, auth, retry: false });
    }
    return res;
  }

  const CONFIG_KEYS = ['settings', 'hours', 'dagensRet', 'menu', 'blockedDates', 'arrangementDates', 'orderClosedDates', 'news', 'closure', 'dayMarks', 'closedTypes', 'dayTimes', 'dayMsg', 'closedItems'];

  function mergeConfig(remote) {
    if (!remote) return;
    CONFIG_KEYS.forEach((k) => {
      if (remote[k] != null) data[k] = remote[k];
    });
    /* pin bruges kun lokalt og ligger aldrig i skyen */
    if (!data.settings.pin) data.settings.pin = '9399';
  }

  function configSlice() {
    const { pin, ...settings } = data.settings;
    return {
      settings,
      hours: data.hours,
      dagensRet: data.dagensRet,
      menu: data.menu,
      blockedDates: data.blockedDates,
      arrangementDates: data.arrangementDates || [],
      orderClosedDates: data.orderClosedDates || [],
      dayMarks: data.dayMarks || {},
      dayMsg: data.dayMsg || {},
      closedTypes: data.closedTypes || {},
      dayTimes: data.dayTimes || {},
      closedItems: data.closedItems || {},
      news: data.news || [],
      closure: data.closure || { active: false, from: '', reopen: '', message: '' },
    };
  }

  function pushConfig() {
    if (!cloud) return;
    sbFetch('/rest/v1/config?id=eq.1', {
      method: 'PATCH',
      auth: true,
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ data: configSlice() }),
    }).then((res) => {
      if (!res.ok) console.error('Spiis: kunne ikke gemme i skyen (' + res.status + ')');
    }).catch(() => console.error('Spiis: netværksfejl ved gem i skyen'));
  }

  /* databasen bruger descr/created_at – js bruger desc/createdAt */
  const rowToOrder = (r) => ({ ...r, createdAt: r.created_at });
  const rowToBooking = (r) => ({ ...r, desc: r.descr, createdAt: r.created_at });

  /* spring gen-tegning over, når polling ikke bragte nyt – ellers
     genopbygges siden hvert minut uden grund */
  let lastPublicSnap = '';
  /* hvornår hentede vi sidst friske tal fra databasen? Bruges til at
     opdage en side, der har stået åben så længe, at det den viser kan
     være forældet – fx en dag køkkenet har lukket i mellemtiden. */
  let sidsteFriske = 0;
  const dataAlder = () => (sidsteFriske ? Date.now() - sidsteFriske : Infinity);

  async function refreshPublic() {
    if (!cloud) return;
    try {
      const [cfgRes, soldRes, dishRes] = await Promise.all([
        sbFetch('/rest/v1/config?id=eq.1&select=data'),
        sbFetch('/rest/v1/rpc/get_sold', { method: 'POST', body: '{}' }),
        /* pr.-ret-tal (til dage med flere dagens retter) – findes funktionen
           ikke endnu i databasen, klarer dag-totalen sig alene */
        sbFetch('/rest/v1/rpc/get_sold_dishes', { method: 'POST', body: '{}' }).catch(() => null),
      ]);
      let remoteCfg = null;
      if (cfgRes.ok) {
        const rows = await cfgRes.json();
        if (rows[0]) remoteCfg = rows[0].data;
      }
      let remoteSold = null;
      if (soldRes.ok) remoteSold = await soldRes.json();
      let remoteDish = null;
      if (dishRes && dishRes.ok) { try { remoteDish = await dishRes.json(); } catch { remoteDish = null; } }

      /* vi NÅEDE databasen – uanset om der var noget nyt. Tidspunktet
         bruges til at se, om siden har stået åben og er blevet gammel */
      sidsteFriske = Date.now();

      const snap = JSON.stringify([remoteCfg, remoteSold, remoteDish]);
      if (snap === lastPublicSnap) return;
      lastPublicSnap = snap;

      if (remoteCfg) mergeConfig(remoteCfg);
      if (remoteSold) {
        soldByDate = {};
        remoteSold.forEach((r) => { soldByDate[r.date] = Number(r.sold) || 0; });
      }
      if (remoteDish) {
        soldDishByDate = {};
        remoteDish.forEach((r) => {
          const bucket = (soldDishByDate[r.date] = soldDishByDate[r.date] || {});
          bucket[r.name] = (bucket[r.name] || 0) + (Number(r.sold) || 0);
        });
      }
      save(false);
      emit();
    } catch { /* prøver igen ved næste opdatering */ }
  }

  /* Hent alle rækker sidevist – databasen leverer højst 1000 pr. kald,
     så på travle dage (50+ bestillinger) skal der blades. */
  async function sbRows(basePath, auth = true) {
    const rows = [];
    for (let pageIdx = 0; pageIdx < 10; pageIdx++) {
      const from = pageIdx * 1000;
      const res = await sbFetch(basePath, {
        auth,
        headers: { 'Range-Unit': 'items', Range: `${from}-${from + 999}` },
      });
      if (!res.ok) throw new Error('fetch ' + res.status);
      const page = await res.json();
      rows.push(...page);
      if (page.length < 1000) break;
    }
    return rows;
  }

  let lastAdminSnap = '';
  async function fetchAdminData() {
    if (!cloud || !session) return;
    /* bestillinger fra de seneste 60 dage – rigeligt til ugeoverblik og
       tilbageblik, og holder mængden nede når der er drift hver dag */
    const ordersFrom = addDays(todayISO(), -60);
    const [orders, bookings, notes] = await Promise.all([
      sbRows(`/rest/v1/orders?select=*&date=gte.${ordersFrom}&order=created_at.asc`),
      sbRows('/rest/v1/bookings?select=*&order=created_at.asc'),
      sbRows('/rest/v1/notes?select=*'),
    ]);
    const snap = JSON.stringify([orders, bookings, notes]);
    /* Genvejen "intet nyt siden sidst" sparer en gentegning – men den
       må ALDRIG bruges, mens der stadig ligger en lokal ændring og
       overskriver det hentede. Ellers blev overskrivningen hængende
       for evigt: rettede en anden enhed noget tilbage, kom den her
       enhed aldrig med, fordi databasen jo "ikke havde ændret sig"
       siden sidste hentning. Så stod to skærme forskelligt, indtil
       appen blev genindlæst. */
    if (snap === lastAdminSnap && !pendingOps.length) return;
    lastAdminSnap = snap;
    data.orders = orders.map(rowToOrder);
    data.bookings = bookings.map(rowToBooking);
    data.notes = {};
    notes.forEach((r) => { data.notes[r.date] = r.text; });
    /* ubekræftede lokale ændringer vinder over den hentede øjebliksstatus */
    applyPending();
    save(false);
    emit();
  }

  async function refreshSession() {
    try {
      const res = await fetch(`${CLOUD.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: CLOUD.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) throw new Error();
      const out = await res.json();
      session = { access_token: out.access_token, refresh_token: out.refresh_token, email: out.user && out.user.email };
      localStorage.setItem(SES_KEY, JSON.stringify(session));
      if (rtClient) { try { rtClient.realtime.setAuth(session.access_token); } catch { /* ignorér */ } }
      return true;
    } catch {
      session = null;
      localStorage.removeItem(SES_KEY);
      emit();
      return false;
    }
  }

  async function adminLogin(email, password) {
    if (cloudReady) await cloudReady;
    if (!cloud) return { ok: false, msg: 'Databasen svarer ikke – prøv igen om lidt.' };
    try {
      const res = await fetch(`${CLOUD.url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: CLOUD.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.access_token) {
        return { ok: false, msg: 'Forkert e-mail eller adgangskode.' };
      }
      session = { access_token: out.access_token, refresh_token: out.refresh_token, email: out.user && out.user.email };
      localStorage.setItem(SES_KEY, JSON.stringify(session));
      await fetchAdminData().catch(() => {});
      return { ok: true };
    } catch {
      return { ok: false, msg: 'Netværksfejl – tjek forbindelsen og prøv igen.' };
    }
  }

  function logout() {
    session = null;
    localStorage.removeItem(SES_KEY);
  }

  const isCloud = () => cloud;
  let cloudDown = false; /* databasen er sat op, men svarer ikke */
  const isCloudConfigured = () => !!CLOUD;
  const isCloudDown = () => cloudDown;
  const hasSession = () => !!(session && session.access_token);

  let adminPollTimer = null;
  let lastWake = 0;
  function wakeRefresh() {
    /* hent ALT med det samme – men højst hvert 3. sekund */
    if (Date.now() - lastWake < 3000) return;
    lastWake = Date.now();
    fetchAdminData().catch(() => {});
    refreshPublic();
  }
  /* ---------- realtime: nye bestillinger/bookinger lander ØJEBLIKKELIGT ----------
     Kræver supabase-js (indlæses kun i admin) og at tabellerne er meldt
     til i databasen (update-9). Polling kører altid som sikkerhedsnet. */
  let rtClient = null;
  /* true = den direkte linje til databasen er oppe, og vi får besked
     om ændringer af os selv i stedet for at skulle spørge hele tiden */
  let rtLive = false;
  function startRealtime() {
    if (rtClient || !cloud || !session || typeof window === 'undefined' || !window.supabase) return;
    try {
      rtClient = window.supabase.createClient(CLOUD.url, CLOUD.anonKey);
      rtClient.realtime.setAuth(session.access_token);
      let t = null;
      const kick = () => {
        clearTimeout(t);
        t = setTimeout(() => { fetchAdminData().catch(() => {}); refreshPublic(); }, 350);
      };
      rtClient.channel('spiis-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, kick)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, kick)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'config' }, kick)
        /* Virker den direkte linje, får vi besked om hver eneste ændring
           inden for et sekund – og så behøver vi ikke spørge databasen
           hvert tiende. Falder den ud, går vi tilbage til at spørge tit. */
        .subscribe((status) => { rtLive = status === 'SUBSCRIBED'; });
    } catch { rtClient = null; rtLive = false; /* realtime er en bonus – polling dækker */ }
  }

  /* kundesiden: ændringer fra admin (menu, dagens ret, nyheder, ferie, lukkede
     dage) slår igennem ØJEBLIKKELIGT. Anonym forbindelse – ingen login. */
  let rtPublic = null;
  function startPublicRealtime() {
    /* admin har allerede sin egen live-forbindelse (session) */
    if (rtPublic || !cloud || session || typeof window === 'undefined' || !window.supabase) return;
    try {
      rtPublic = window.supabase.createClient(CLOUD.url, CLOUD.anonKey);
      let t = null;
      const kick = () => { clearTimeout(t); t = setTimeout(() => { lastPublicSnap = ''; refreshPublic(); }, 300); };
      rtPublic.channel('spiis-public')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'config' }, kick)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, kick)
        .subscribe();
    } catch { rtPublic = null; }
  }

  /* ------------------------------------------------------------
     HVOR OFTE SKAL ADMIN SPØRGE DATABASEN?

     Før: hvert tiende sekund, altid – også når iPad'en lå slukket på
     køkkenbordet. Hver gang blev ALLE bestillinger fra 60 dage hentet
     forfra. Én skærm tændt en arbejdsdag blev til omkring 3.600
     hentninger, og det var dét, der brugte databasens datamængde op.

     Nu spørger vi stadig hvert tiende sekund – men vi stiller et
     LILLE spørgsmål: "hvornår kom den nyeste bestilling ind?". Svaret
     er én dato. Er den den samme som sidst, er der ingen nye
     bestillinger, og så henter vi ingenting.

     Er der noget nyt, hentes hele listen med det samme. Derfor kan en
     ny bestilling ALDRIG ligge mere end ti sekunder, uden at køkkenet
     ser den – heller ikke hvis den direkte linje (realtime) er faldet
     ud uden at sige det. Til daglig kommer den alligevel inden for et
     sekund, fordi realtime skubber den ud.

     Hele listen hentes derudover en gang imellem for en sikkerheds
     skyld: hvert 5. minut når realtime kører, hvert minut når den
     ikke gør. Det fanger ændringer, en ANDEN skærm har lavet.

     Og er skærmen slukket eller fanen i baggrunden, henter vi
     ingenting: den henter friske data i samme sekund, den vågner
     (wakeRefresh nedenfor).
     ------------------------------------------------------------ */
  const POLL_KORT = 10000;  /* det lille spørgsmål – kører altid */
  /* hele hentningen: er den direkte linje oppe, kommer ændringer
     alligevel af sig selv, så den her er bare et sikkerhedsnet */
  const pollHelt = () => (rtLive ? 300000 : 60000);
  let sidsteHele = 0;
  let sidsteOrdreStempel = null;

  /* Et spørgsmål der kun henter ÉN dato: "hvornår kom den nyeste
     bestilling ind?". Svaret fylder under hundrede tegn – mod flere
     titusinder for hele listen. Er datoen den samme som sidst, er der
     ingen nye bestillinger, og så er der intet at hente. */
  async function erDerNyeBestillinger() {
    const rows = await sbRows('/rest/v1/orders?select=created_at&order=created_at.desc&limit=1');
    const stempel = rows[0] ? rows[0].created_at : '';
    if (stempel === sidsteOrdreStempel) return false;
    sidsteOrdreStempel = stempel;
    return true;
  }

  async function adminTjek() {
    try {
      const nyeOrdrer = await erDerNyeBestillinger();
      const forfalden = Date.now() - sidsteHele >= pollHelt();
      if (!nyeOrdrer && !forfalden) return;
      sidsteHele = Date.now();
      await fetchAdminData().catch(() => {});
      /* menukortet (fx "få tilbage"-antal, der tæller ned) skal også følge med */
      refreshPublic();
    } catch {
      /* nettet driller – næste tjek om ti sekunder prøver igen.
         Vi nulstiller stemplet, så vi hellere henter én gang for
         meget end går glip af en bestilling, der kom imens. */
      sidsteOrdreStempel = null;
    }
  }

  function startAdminPolling() {
    if (!cloud || adminPollTimer) return;
    startRealtime();
    const tjek = () => {
      adminPollTimer = setTimeout(tjek, POLL_KORT);
      if (typeof document !== 'undefined' && document.hidden) return;
      adminTjek();
    };
    adminPollTimer = setTimeout(tjek, POLL_KORT);
    /* telefonen fryser appen i baggrunden – hent friske data i SAMME
       sekund den åbnes igen, i stedet for at vente på næste tjek */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wakeRefresh();
    });
    window.addEventListener('focus', wakeRefresh);
    window.addEventListener('pageshow', wakeRefresh);
    window.addEventListener('online', wakeRefresh);
  }

  /* timere og lyttere må kun sættes op ÉN gang, uanset hvor mange
     gange vi har måttet prøve at få fat i databasen */
  let cloudOpsat = false;

  async function forbindTilSkyen(forsoeg = 0) {
    try {
      const res = await sbFetch('/rest/v1/config?id=eq.1&select=data');
      if (!res.ok) throw new Error();
      cloud = true;
      cloudDown = false;
      /* i sky-tilstand ejes bestillinger/bookinger/noter af databasen */
      data.orders = [];
      data.bookings = [];
      data.notes = {};
      const rows = await res.json();
      if (rows[0]) mergeConfig(rows[0].data);
      await refreshPublic();
      if (hasSession()) await fetchAdminData().catch(() => {});
      save(false);
      emit();
      if (cloudOpsat) return;
      cloudOpsat = true;
      startPublicRealtime();
      /* Ligger telefonen i lommen eller fanen i baggrunden, er der ingen
         der kigger – så er der heller ingen grund til at hente. Den
         henter alligevel med det samme, når skærmen vågner (nedenfor). */
      setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        refreshPublic();
      }, 60000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          refreshPublic();
          if (hasSession()) fetchAdminData().catch(() => {});
        }
      });
    } catch {
      /* Databasen svarer ikke. Kør lokalt og lad siderne sige det ærligt.
         FØR gav vi op efter første forsøg – og så var siden død, til
         nogen huskede at genindlæse den. Det kostede en aften, hvor
         databasen var oppe igen længe før køkkenet opdagede det.
         Nu bliver vi ved med at prøve i stilhed, med lidt længere
         mellemrum hver gang, og i det sekund databasen svarer, henter
         siden sig selv ind igen – uden at nogen rører noget. */
      cloud = false;
      cloudDown = true;
      emit();
      const vent = Math.min(30000, 2000 * 2 ** Math.min(forsoeg, 4));
      setTimeout(() => { forbindTilSkyen(forsoeg + 1); }, vent);
    }
  }

  function initCloud() {
    if (!CLOUD) return;
    cloudReady = forbindTilSkyen();
  }
  initCloud();

  /* ---------- settings & åbningstider ---------- */
  const getSettings = () => ({ ...data.settings });
  function updateSettings(patch) {
    data.settings = { ...data.settings, ...patch };
    save();
    pushConfig();
  }
  const getHours = () => data.hours.map((h) => ({ ...h }));
  function setHours(hours) {
    data.hours = hours;
    save();
    pushConfig();
  }
  function hoursFor(iso) {
    return data.hours[weekdayIndex(iso)];
  }
  function isOpenDay(iso) {
    return !hoursFor(iso).closed;
  }

  /* ---------- dagens ret (én ELLER flere pr. dag) ----------
     data.dagensRet[iso] kan være ét ret-objekt (som altid) eller en LISTE
     af retter. Alt læses gennem listen, så gamle data virker uændret. */
  const asDishList = (v) => {
    if (!v) return [];
    if (Array.isArray(v)) return v.filter((d) => d && d.title);
    return v.title ? [v] : [];
  };
  const getDagensRetList = (iso) => asDishList(data.dagensRet[iso]).map((d) => ({ ...d }));
  const getDagensRet = (iso) => {
    const l = asDishList(data.dagensRet[iso]);
    return l.length ? { ...l[0] } : null;
  };
  function setDagensRet(iso, dish) {
    if (dish && dish.title) data.dagensRet[iso] = dish;
    else delete data.dagensRet[iso];
    save();
    pushConfig();
  }
  function setDagensRetList(iso, dishes) {
    const clean = (dishes || []).filter((d) => d && d.title && String(d.title).trim());
    if (!clean.length) delete data.dagensRet[iso];
    else if (clean.length === 1) data.dagensRet[iso] = clean[0];
    else data.dagensRet[iso] = clean;
    save();
    pushConfig();
  }
  /* De næste `days` dage med dato, ugedag, ret(ter) og åben/lukket */
  function getPlan(days = 7, fromIso = todayISO()) {
    const plan = [];
    let iso = fromIso;
    for (let i = 0; i < days; i++) {
      /* "ingen dagens ret" (25/11): ingen ret går videre til hjemmesiden */
      const ingen = harIngenRet(iso);
      plan.push({
        iso,
        weekday: WEEKDAYS[weekdayIndex(iso)],
        dish: ingen ? null : getDagensRet(iso),
        dishes: ingen ? [] : getDagensRetList(iso),
        open: isOpenDay(iso),
        ingenRet: ingen,
      });
      iso = addDays(iso, 1);
    }
    return plan;
  }

  /* ---------- menukort ---------- */
  const getMenu = () => JSON.parse(JSON.stringify(data.menu));
  function setMenu(menu) {
    data.menu = menu;
    save();
    pushConfig();
  }

  /* ---------- lager for dagens ret ---------- */
  function getSold(iso) {
    const local = data.orders
      .filter((o) => o.date === iso)
      .reduce((sum, o) => sum + Number(o.qty || 0), 0);
    /* på kundesiden i sky-tilstand kommer tallet fra get_sold */
    return cloud ? Math.max(local, soldByDate[iso] || 0) : local;
  }
  /* solgt af NETOP denne ret (til dage med flere retter) – tælles på
     items-linjerne (kind 'dagensret'), med fald tilbage til gamle ordrer */
  function getSoldFor(iso, title) {
    let local = 0;
    data.orders.filter((o) => o.date === iso).forEach((o) => {
      const lines = (o.items || []).filter((l) => l.kind === 'dagensret' && l.name === title);
      if (lines.length) local += lines.reduce((s, l) => s + Number(l.qty || 0), 0);
      else if (o.dish === title) local += Number(o.qty || 0);
    });
    const remote = (soldDishByDate[iso] || {})[title];
    return cloud && remote != null ? Math.max(local, Number(remote)) : local;
  }
  /* null = intet loft sat; ellers antal tilbage af netop denne ret */
  function getRemainingFor(iso, title) {
    const dish = asDishList(data.dagensRet[iso]).find((d) => d.title === title);
    if (!dish) return 0;
    if (dish.soldout || harIngenRet(iso)) return 0;
    if (dish.stock == null || dish.stock === '') return null;
    const list = asDishList(data.dagensRet[iso]);
    /* én ret på dagen: brug dag-totalen (virker uden ny databasefunktion);
       flere retter: brug pr.-ret-tallet */
    const sold = list.length === 1 ? getSold(iso) : getSoldFor(iso, title);
    return Math.max(0, Number(dish.stock) - sold);
  }
  /* bagudkompatibel: dagens "tilbage"-tal – med flere retter = første ret */
  function getRemaining(iso) {
    const list = asDishList(data.dagensRet[iso]);
    if (!list.length) return null;
    return getRemainingFor(iso, list[0].title);
  }
  /* er ALLE dagens retter udsolgte/lukkede? (styrer "(udsolgt)"-mærket) */
  function dagensAllSoldOut(iso) {
    const list = asDishList(data.dagensRet[iso]);
    if (!list.length) return false;
    return list.every((d) => {
      const rem = getRemainingFor(iso, d.title);
      return rem !== null && rem <= 0;
    });
  }

  /* varer, chefen har markeret som udsolgt på menukortet */
  function soldoutNames() {
    const set = new Set();
    ((data.menu && data.menu.categories) || []).forEach((c) =>
      (c.items || []).forEach((i) => { if (i.soldout && i.name) set.add(i.name); }));
    return set;
  }
  function findMenuItem(name) {
    for (const c of ((data.menu && data.menu.categories) || [])) {
      const hit = (c.items || []).find((i) => i.name === name);
      if (hit) return hit;
    }
    return null;
  }

  /* ============================================================
     EN KVITTERING SKAL BETYDE, AT KØKKENET HAR DEN
     Databasen findes først, når håndtrykket med Supabase er færdigt.
     Bliver der bestilt i de første sekunder efter sideindlæsning – eller
     mens databasen er nede – må vi ALDRIG gemme bestillingen lokalt og
     sige "tak for din bestilling". Så ville kunden stå med en kvittering
     på en bestilling, der kun findes i kundens egen browser.
     ============================================================ */
  async function ventPaaSkyen() {
    if (cloudReady) { try { await cloudReady; } catch { /* håndteres nedenfor */ } }
  }
  /* true = databasen er sat op, men vi kan ikke nå den lige nu */
  const skyenSvarerIkke = () => !!CLOUD && !cloud;

  /* ---------- bestillinger (kurv med dagens ret + menukort) ---------- */
  async function addOrder(order) {
    await ventPaaSkyen();
    /* input-validering – spejler databasen 1:1, så tomme eller ugyldige
       ordrer aldrig sendes af sted (ekstra sikkerhedsnet ud over formularen) */
    const q = Number(order.qty);
    const nItems = (order.items || []).length;
    if (!Number.isFinite(q) || q < 0 || q > 100) return { ok: false, reason: 'ugyldig' };
    if (q === 0 && nItems === 0) return { ok: false, reason: 'tom' };
    if (!String(order.name || '').trim() || !String(order.phone || '').trim()) return { ok: false, reason: 'mangler' };
    /* Kan vi ikke nå databasen, ved vi INTET om lager, udsolgt eller
       lukkedage. Så skal vi sige "vi kan ikke lige nu" – ikke gætte og
       fortælle kunden at retten er udsolgt, når den slet ikke er det. */
    if (skyenSvarerIkke()) return { ok: false, error: 'net' };
    /* chefen kan slukke HELT for online bestillinger med én kontakt */
    if (data.settings.ordersPaused) return { ok: false, reason: 'pauset' };
    /* Spiis Tapas skal bestilles senest dagen FØR – aldrig samme dag.
       Tjekkes tidligt, så kunden får DEN forklaring og ikke bare
       "tidspunktet er passeret", som ikke hjælper nogen. */
    const erTapas = (order.items || []).some((l) => l && l.kind === 'tapas');
    if (erTapas && (!order.date || order.date < tapasFoersteDato())) {
      return { ok: false, reason: 'tapas-dato' };
    }
    /* dage med privat arrangement (eller lukkede dage) tager ikke imod bestillinger.
       Tapas har sine egne ugedage (10/11), maden følger ugedagens "online bestilling". */
    if (erTapas ? !kanBestilleTapas(order.date) : isOrderingClosed(order.date)) return { ok: false, reason: 'lukket' };
    /* … og en dag kan være lukket for KUN den ene måde at spise på */
    if (isTypeClosed(order.date, order.type)) {
      return { ok: false, reason: 'type-lukket', type: normType(order.type) };
    }
    /* bestillingsvinduet er forskelligt pr. type: to-go til kl. 19,
       spis her til kl. 20:30 (kan ændres i admin) */
    /* tiden skal være en af dem, kunden kunne vælge (og før lukketid) */
    if (order.time) {
      const muligt = erTapas ? tapasSlots(order.date, 30, order.type) : orderSlots(order.date, 30, order.type);
      if (!muligt.includes(order.time)) return { ok: false, reason: 'tid' };
    }
    /* datoen må ikke være passeret – og til i dag skal tiden være mindst
       20 min. ude i fremtiden (fanger fx en fane, der har stået åben i timevis) */
    const tToday = todayISO();
    if (!order.date || order.date < tToday) return { ok: false, reason: 'dato' };
    if (order.date === tToday && order.time) {
      const n = new Date();
      const [oh, om] = order.time.split(':').map(Number);
      if (oh * 60 + om < n.getHours() * 60 + n.getMinutes() + 20) {
        return { ok: false, reason: 'forbi' };
      }
    }
    /* udsolgte varer og "få tilbage"-antal stoppes før afsendelse
       – databasen tjekker og tæller også selv (kapløbs-sikkert) */
    const soldout = soldoutNames();
    for (const l of (order.items || [])) {
      if (l.kind === 'dagensret') continue;
      if (soldout.has(l.name)) return { ok: false, reason: 'udsolgt', item: l.name };
      const mi = findMenuItem(l.name);
      if (mi && mi.left != null && Number(l.qty) > Number(mi.left)) {
        return { ok: false, reason: 'antal', item: l.name, remaining: Math.max(0, Number(mi.left)) };
      }
    }
    /* dagens ret(ter): udsolgt-flag og pr.-ret-antal tjekkes pr. linje */
    for (const l of (order.items || [])) {
      if (l.kind !== 'dagensret') continue;
      const rem = getRemainingFor(order.date, l.name);
      if (rem !== null && rem <= 0) return { ok: false, reason: 'udsolgt', item: l.name, remaining: 0 };
      if (rem !== null && Number(l.qty) > rem) {
        return { ok: false, reason: 'antal', item: l.name, remaining: rem };
      }
    }
    if (cloud) {
      /* lagertjekket (kun dagens ret) sker atomisk i databasen */
      try {
        /* Kvitteringsnummeret følger bestillingen – også gennem et
           gensend. Nåede den frem sidste gang, siger databasen bare ja
           igen i stedet for at lave den to gange. */
        const krop = JSON.stringify({
          p_date: order.date, p_time: order.time, p_qty: order.qty, p_type: order.type,
          p_name: order.name, p_phone: order.phone, p_note: order.note || '',
          p_dish: order.dish || '', p_price: order.price,
          p_items: order.items || [], p_persons: order.persons || null,
          p_ref: order.ref || null,
        });
        /* Dårligt wifi i en idrætsforening må ikke koste et salg. Vi
           prøver tre gange med lidt luft imellem, før vi giver op. */
        let res = null;
        for (let forsoeg = 0; forsoeg < 3; forsoeg++) {
          if (forsoeg) await new Promise((r) => setTimeout(r, forsoeg * 1200));
          try {
            res = await sbFetch('/rest/v1/rpc/place_order', { method: 'POST', body: krop });
            if (res.ok) break;
            /* databasen svarede – men sagde nej. Det er ikke nettet,
               så der er ingen grund til at prøve igen */
            if (res.status < 500) break;
          } catch { res = null; }
        }
        if (!res || !res.ok) throw new Error();
        const out = await res.json();
        if (out.ok) {
          soldByDate[order.date] = (soldByDate[order.date] || 0) + Number(order.qty);
          emit();
          /* databasen har talt "få tilbage" ned – hent det friske menukort */
          lastPublicSnap = '';
          refreshPublic();
        }
        return out;
      } catch {
        return { ok: false, error: 'net' };
      }
    }
    /* Databasen er sat op, men svarer ikke. Sig nej – hellere en ærlig
       fejl end en kvittering på en bestilling, køkkenet aldrig ser. */
    if (skyenSvarerIkke()) return { ok: false, error: 'net' };
    /* gamle ordrer uden items-linjer: fald tilbage til dag-totalen */
    const hasDagensLines = (order.items || []).some((l) => l.kind === 'dagensret');
    if (!hasDagensLines && Number(order.qty) > 0) {
      const remaining = getRemaining(order.date);
      if (remaining !== null && Number(order.qty) > remaining) {
        return { ok: false, remaining };
      }
    }
    /* tæl "få tilbage" ned – rammer den 0, bliver retten selv UDSOLGT */
    (order.items || []).forEach((l) => {
      if (l.kind === 'dagensret') return;
      const mi = findMenuItem(l.name);
      if (mi && mi.left != null) {
        mi.left = Math.max(0, Number(mi.left) - Number(l.qty));
        if (mi.left <= 0) { mi.soldout = true; mi.left = null; }
      }
    });
    const entry = {
      id: uid(),
      createdAt: new Date().toISOString(),
      status: 'ny',
      read: false,
      ...order,
    };
    data.orders.push(entry);
    save();
    return { ok: true, order: entry };
  }
  function getOrders(dateIso = null) {
    let list = data.orders.slice();
    if (dateIso) list = list.filter((o) => o.date === dateIso);
    return list.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }
  /* Lokale ændringer (fx "✓ Færdig") må ikke overskrives af en
     samtidig hentning, før databasen har bekræftet dem – ellers
     kan rækken "blinke" frem og tilbage. */
  const pendingOps = [];
  function notePending(table, id, patch) {
    const op = { table, id, patch, until: Date.now() + 15000 };
    pendingOps.push(op);
    return op;
  }
  function donePending(op) {
    /* Bekræftet i databasen: hold ændringen i et lille nådevindue,
       så en hentning, der allerede var i gang, ikke ruller den tilbage. */
    op.until = Date.now() + 5000;
  }
  function dropPending(op) {
    const i = pendingOps.indexOf(op);
    if (i >= 0) pendingOps.splice(i, 1);
  }
  /* Glem en ubekræftet ændring HELT. Bruges når vi bevidst gør det
     modsatte af den: fortryder man en sletning, må sletningens
     nådevindue ikke blive ved med at fjerne rækken igen, hver gang
     vi henter data ned. */
  function glemPending(table, id) {
    for (let i = pendingOps.length - 1; i >= 0; i--) {
      const op = pendingOps[i];
      if (op.table === table && op.id === id) pendingOps.splice(i, 1);
    }
  }
  function applyPending() {
    const now = Date.now();
    for (let i = pendingOps.length - 1; i >= 0; i--) {
      const op = pendingOps[i];
      if (op.until < now) { pendingOps.splice(i, 1); continue; }
      if (op.patch === null) {
        data[op.table] = data[op.table].filter((x) => x.id !== op.id);
      } else {
        const row = data[op.table].find((x) => x.id === op.id);
        if (row) Object.assign(row, op.patch);
      }
    }
  }

  /* ============================================================
     INGEN TAVSE FEJL
     Alt hvad køkkenet og chefen trykker på skal enten LANDE i
     databasen – eller sige tydeligt fra. Før kunne fx "✓ Færdig"
     eller en fjernet notifikation se ud til at virke, mens den i
     virkeligheden aldrig blev gemt, og så kom den tilbage næste
     gang appen blev åbnet. Nu ruller vi ændringen tilbage med det
     samme og råber op, så man kan prøve igen.
     ============================================================ */
  const writeFailListeners = [];
  const onWriteFail = (fn) => { writeFailListeners.push(fn); };
  function reportWriteFail(what) {
    writeFailListeners.forEach((fn) => { try { fn(what); } catch { /* ignorér */ } });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* Skriver én ændring til skyen. patch === null betyder sletning.
     Ét ekstra forsøg, hvis nettet blinker (dårligt wifi i køkkenet). */
  async function cloudWrite({ table, id, patch, undo, what, quiet }) {
    if (!cloud) return true;
    const op = notePending(table, id, patch);
    const url = `/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`;
    const send = () => (patch === null
      ? sbFetch(url, { method: 'DELETE', auth: true })
      : sbFetch(url, {
        method: 'PATCH', auth: true, headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      }));
    for (let forsoeg = 0; forsoeg < 2; forsoeg++) {
      if (forsoeg) await wait(1500);
      try {
        const res = await send();
        if (res.ok) { donePending(op); return true; }
      } catch { /* prøv igen */ }
    }
    dropPending(op);
    if (undo) { undo(); save(); }
    if (!quiet) reportWriteFail(what);
    return false;
  }

  function updateOrder(id, patch) {
    const o = data.orders.find((x) => x.id === id);
    if (!o) return Promise.resolve(false);
    const foer = {};
    Object.keys(patch).forEach((k) => { foer[k] = o[k]; });
    Object.assign(o, patch);
    save();
    return cloudWrite({
      table: 'orders', id, patch,
      undo: () => { const row = data.orders.find((x) => x.id === id); if (row) Object.assign(row, foer); },
      what: 'Ændringen på bestillingen blev ikke gemt',
    }).then((ok) => { if (!ok) emit(); return ok; });
  }
  function deleteOrder(id) {
    const foer = data.orders.find((x) => x.id === id);
    data.orders = data.orders.filter((x) => x.id !== id);
    save();
    return cloudWrite({
      table: 'orders', id, patch: null,
      undo: () => { if (foer && !data.orders.some((x) => x.id === id)) data.orders.push(foer); },
      what: 'Bestillingen blev ikke slettet',
    }).then((ok) => { if (!ok) emit(); return ok; });
  }

  /* ============================================================
     LOGBOGEN
     En slettet bestilling er væk for altid – der findes ingen
     skraldespand. Til gengæld skriver databasen ned, hver gang en
     bestilling oprettes, ændres eller slettes, og af hvem. Her
     henter vi den ned, så personalet selv kan se hvad der skete,
     i stedet for at gætte.
     ============================================================ */
  async function getOrderHistory(limit = 200) {
    if (!cloud || !session) return { ok: false, grund: 'ikke-logget-ind' };
    try {
      const res = await sbFetch(
        `/rest/v1/order_log?select=*&order=hvornaar.desc&limit=${Number(limit) || 200}`,
        { auth: true },
      );
      /* 404 = tabellen findes ikke endnu (logbog.sql er ikke kørt) */
      if (res.status === 404) return { ok: false, grund: 'ingen-logbog' };
      if (!res.ok) return { ok: false, grund: 'fejl' };
      return { ok: true, rows: await res.json() };
    } catch {
      return { ok: false, grund: 'net' };
    }
  }

  /* ============================================================
     SKRALDESPANDEN
     En sletning fjerner bestillingen med det samme – det SKAL den,
     for ellers bliver portionerne ved med at være optaget efter en
     afbestilling. Men logbogen har gemt hele rækken, og herfra kan
     den lægges tilbage præcis som den var, i 30 dage.
     ============================================================ */
  async function getSlettede(dage = 30) {
    if (!cloud || !session) return { ok: false, grund: 'ikke-logget-ind' };
    const fra = new Date(Date.now() - Math.max(1, Number(dage) || 30) * 864e5).toISOString();
    try {
      const res = await sbFetch(
        '/rest/v1/order_log?select=log_id,hvornaar,af_hvem,kunde,dato,klokken,varer,order_id,hele_raden'
        + `&handling=eq.SLETTET&hvornaar=gte.${encodeURIComponent(fra)}`
        + '&order=hvornaar.desc&limit=300',
        { auth: true },
      );
      if (res.status === 404) return { ok: false, grund: 'ingen-logbog' };
      if (!res.ok) return { ok: false, grund: 'fejl' };
      const rows = await res.json();
      /* er den allerede lagt tilbage, skal den ikke se ud som om den mangler */
      const findes = new Set(data.orders.map((o) => o.id));
      return { ok: true, rows: rows.map((r) => ({ ...r, erTilbage: findes.has(r.order_id) })) };
    } catch {
      return { ok: false, grund: 'net' };
    }
  }

  async function gendanOrdre(raekke) {
    if (!cloud || !session) return { ok: false, grund: 'ikke-logget-ind' };
    if (!raekke || typeof raekke !== 'object') return { ok: false, grund: 'tom' };
    try {
      const res = await sbFetch('/rest/v1/rpc/gendan_bestilling', {
        method: 'POST', auth: true, body: JSON.stringify({ p_row: raekke }),
      });
      /* 404 = opdatering-skraldespand.sql er ikke kørt endnu */
      if (res.status === 404) return { ok: false, grund: 'ingen-funktion' };
      if (!res.ok) return { ok: false, grund: 'fejl' };
      const svar = await res.json();
      if (!svar || svar.ok !== true) return { ok: false, grund: (svar && svar.grund) || 'fejl' };
      /* Sletningen ligger stadig i nådevinduet og ville fjerne rækken
         igen, hver gang vi henter ned. Vi fortryder den bevidst nu –
         så den skal glemmes, ikke holdes i live. */
      glemPending('orders', svar.id || raekke.id);
      /* hent den ned med det samme, så den står i listen uden at vente
         på næste opdatering – og så klokken kan ringe */
      lastAdminSnap = '';
      await fetchAdminData();
      emit();
      return { ok: true, id: svar.id };
    } catch {
      return { ok: false, grund: 'net' };
    }
  }

  /* ---------- bookinger (arrangementer & møder) ---------- */
  async function addBooking(booking) {
    if (cloud) {
      try {
        const row = {
          kind: booking.kind, subject: booking.subject, descr: booking.desc || '',
          date: booking.date || null, time: booking.time || '', name: booking.name,
          phone: booking.phone, email: booking.email || '',
        };
        /* felter, som personalet selv kan sætte, når de opretter en booking
           i appen (telefon / i butikken). Kunder på hjemmesiden sender dem ikke. */
        if (booking.status) row.status = booking.status;
        if (booking.staff_note) row.staff_note = booking.staff_note;
        if (typeof booking.block_orders === 'boolean') row.block_orders = booking.block_orders;
        if (typeof booking.read === 'boolean') row.read = booking.read;
        /* admin (logget ind) må læse rækken tilbage – så vi henter den og viser
           den med det samme, i stedet for at vente på realtime/polling.
           Anonyme kunder må ikke læse bookinger (RLS), så der bruges minimal. */
        const wantRow = !!session;
        let res = await sbFetch('/rest/v1/bookings', {
          method: 'POST',
          auth: !!session,
          headers: { Prefer: wantRow ? 'return=representation' : 'return=minimal' },
          body: JSON.stringify([row]),
        });
        /* kender databasen endnu ikke block_orders-kolonnen (SQL ikke kørt),
           så oprettes bookingen alligevel – intet må gå tabt */
        if (!res.ok && 'block_orders' in row) {
          delete row.block_orders;
          res = await sbFetch('/rest/v1/bookings', {
            method: 'POST',
            auth: !!session,
            headers: { Prefer: wantRow ? 'return=representation' : 'return=minimal' },
            body: JSON.stringify([row]),
          });
        }
        if (!res.ok) throw new Error();
        if (wantRow) {
          try {
            const rows = await res.json();
            const r = Array.isArray(rows) ? rows[0] : rows;
            if (r && r.id && !data.bookings.some((b) => b.id === r.id)) {
              data.bookings.push(rowToBooking(r));
              save();
              syncArrangementDates();
              return { ok: true, booking: rowToBooking(r) };
            }
          } catch { /* rækken kom ikke retur – realtime henter den straks */ }
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'net' };
      }
    }
    const entry = {
      id: uid(),
      createdAt: new Date().toISOString(),
      status: 'ny',
      read: false,
      ...booking,
    };
    data.bookings.push(entry);
    save();
    syncArrangementDates();
    return { ok: true, booking: entry };
  }
  function getBookings() {
    return data.bookings.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }
  function updateBooking(id, patch) {
    const b = data.bookings.find((x) => x.id === id);
    if (!b) return Promise.resolve(false);
    const foer = {};
    Object.keys(patch).forEach((k) => { foer[k] = b[k]; });
    Object.assign(b, patch);
    save();
    /* kender databasen ikke block_orders-kolonnen endnu (SQL ikke kørt),
       gemmes resten af ændringen alligevel – intet må gå tabt */
    const { block_orders, ...uden } = patch;
    const reserve = ('block_orders' in patch && Object.keys(uden).length) ? uden : null;
    const p = cloudWrite({
      table: 'bookings', id, patch, what: 'Ændringen på bookingen blev ikke gemt',
      quiet: !!reserve,
      undo: reserve ? null : () => {
        const row = data.bookings.find((x) => x.id === id);
        if (row) Object.assign(row, foer);
      },
    }).then((ok) => {
      if (ok || !reserve) { if (!ok) emit(); return ok; }
      return cloudWrite({
        table: 'bookings', id, patch: reserve, what: 'Ændringen på bookingen blev ikke gemt',
        undo: () => { const row = data.bookings.find((x) => x.id === id); if (row) Object.assign(row, foer); },
      }).then((ok2) => { if (!ok2) emit(); return ok2; });
    });
    syncArrangementDates();
    return p;
  }
  function deleteBooking(id) {
    const foer = data.bookings.find((x) => x.id === id);
    data.bookings = data.bookings.filter((x) => x.id !== id);
    save();
    const p = cloudWrite({
      table: 'bookings', id, patch: null,
      undo: () => { if (foer && !data.bookings.some((x) => x.id === id)) data.bookings.push(foer); },
      what: 'Bookingen blev ikke slettet',
    }).then((ok) => { if (!ok) emit(); return ok; });
    syncArrangementDates();
    return p;
  }

  /* Dage med et aftalt arrangement blokeres automatisk for nye
     arrangement-forespørgsler på hjemmesiden – og som udgangspunkt
     lukkes der også for madbestillinger, medmindre chefen har
     fjernet fluebenet (små arrangementer, hvor Spiis holder åbent).
     Listerne genberegnes ved hver ændring, så de også rydder op,
     når et arrangement afvises, slettes eller flyttes. */
  function syncArrangementDates() {
    const confirmed = data.bookings.filter((b) =>
      b.kind === 'arrangement' && b.status === 'bekraeftet' && b.date && b.date >= todayISO());
    const arrDates = [...new Set(confirmed.map((b) => b.date))].sort();
    const closedDates = [...new Set(
      confirmed.filter((b) => b.block_orders !== false).map((b) => b.date)
    )].sort();
    if (JSON.stringify(arrDates) !== JSON.stringify(data.arrangementDates || [])
        || JSON.stringify(closedDates) !== JSON.stringify(data.orderClosedDates || [])) {
      data.arrangementDates = arrDates;
      data.orderClosedDates = closedDates;
      save();
      pushConfig();
    }
  }

  /* ---------- push-notifikationer (admin-appen) ----------
     Abonnementet fra browseren gemmes i databasen, så Supabase
     kan sende push, når der kommer nye bestillinger/bookinger. */
  async function savePushSubscription(sub) {
    if (!cloud) return { ok: false };
    try {
      const s = sub.toJSON ? sub.toJSON() : sub;
      const res = await sbFetch('/rest/v1/push_subscriptions?on_conflict=endpoint', {
        method: 'POST', auth: true,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }]),
      });
      return { ok: res.ok };
    } catch { return { ok: false }; }
  }
  async function deletePushSubscription(endpoint) {
    if (!cloud) return;
    sbFetch(`/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`, {
      method: 'DELETE', auth: true,
    }).catch(() => {});
  }

  /* ---------- tilgængelighed for booking ---------- */
  const getBlockedDates = () => data.blockedDates.slice();
  const getArrangementDates = () => (data.arrangementDates || []).slice();

  /* manuelt lukkede dage – og arrangement-dage hvor chefen har valgt
     at lukke – tager ikke imod almindelige madbestillinger */
  /* ferie/luk-periode: lukker for madbestillinger (booking + kontakt er stadig åbne) */
  const getClosure = () => data.closure || { active: false, from: '', reopen: '', message: '' };
  /* er en given dato inde i ferie-perioden? (fra ≤ dato < åbner-igen) */
  function isInClosure(iso) {
    const c = getClosure();
    if (!c.active || !c.reopen) return false;
    if (iso >= c.reopen) return false;
    if (c.from && iso < c.from) return false;
    return true;
  }
  /* er ferien i gang lige nu? (til banneret på hjemmesiden) */
  const isClosureNow = () => isInClosure(todayISO());
  function setClosure(patch) {
    data.closure = { ...getClosure(), ...patch };
    save();
    pushConfig();
  }

  /* det fysiske tapas-korts indhold – kan rettes i admin → Menukort */
  const DEFAULT_TAPAS_ITEMS = [
    'Fem forskellige oste', 'Lufttørret skinke', 'Chorizo', 'Lakserilette', 'Paté',
    'Hummus', 'Frugt', 'Oliven', 'Cornichoner', 'Spiis’ langtidshævede brød',
  ];

  /* ============================================================
     ONLINE BESTILLING PR. UGEDAG  (10/11)
     Mikkel: "i weekenderne vil de ikke have, at man kan bestille mad
     … men den indstilling skal vi give muligheden for at lave om".
     Caféen kan godt have ÅBENT en dag (folk kan komme forbi), uden
     at hjemmesiden tager imod bestillinger den dag. Det er feltet
     `noOrder` på ugedagens åbningstid (admin → Åbningstider).
     Står feltet ikke (gamle data), er lørdag og søndag lukket for
     online bestilling og resten åbent — Spiis' eget ønske.
     ============================================================ */
  const WEEKEND_UDEN_BESTILLING = [5, 6];
  function ugedagUdenBestilling(w) {
    const h = data.hours[w] || {};
    return typeof h.noOrder === 'boolean' ? h.noOrder : WEEKEND_UDEN_BESTILLING.includes(w);
  }
  const ingenOnlineBestilling = (iso) => ugedagUdenBestilling(weekdayIndex(iso));
  /* dage lukket af kalenderen (blokeret, arrangement, ferie) — uden ugedagsreglen */
  const kalenderLukket = (iso) =>
    data.blockedDates.includes(iso) || (data.orderClosedDates || []).includes(iso) || isInClosure(iso);
  const isOrderingClosed = (iso) => kalenderLukket(iso) || ingenOnlineBestilling(iso);

  /* ============================================================
     LUK KUN DEN ENE MÅDE
     Nogle dage kan køkkenet godt lave mad ud af huset, men ikke
     dække borde – eller omvendt. Før kunne man kun lukke HELE
     dagen, og så mistede man også den halvdel der sagtens kunne
     lade sig gøre. Her lukkes én måde ad gangen.
     'togo' = take-away · 'spise' = spiser her
     ============================================================ */
  const ORDER_TYPES = ['togo', 'spise'];
  const normType = (t) => (t === 'togo' ? 'togo' : 'spise');
  const getClosedTypes = (iso) => {
    const liste = (data.closedTypes || {})[iso];
    return Array.isArray(liste) ? liste.filter((t) => ORDER_TYPES.includes(t)) : [];
  };
  const isTypeClosed = (iso, type) => getClosedTypes(iso).includes(normType(type));
  /* hvad kan man overhovedet bestille denne dag? tom liste = ingenting */
  const openTypesFor = (iso) => (isOrderingClosed(iso)
    ? [] : ORDER_TYPES.filter((t) => !isTypeClosed(iso, t)));
  function setTypeClosed(iso, type, lukket) {
    if (!data.closedTypes) data.closedTypes = {};
    const t = normType(type);
    const nu = new Set(getClosedTypes(iso));
    if (lukket) nu.add(t); else nu.delete(t);
    if (nu.size) data.closedTypes[iso] = [...nu];
    else delete data.closedTypes[iso];
    save();
    pushConfig();
  }
  /* ============================================================
     LUK ÉN SLAGS PÅ ÉN DAG  (25/11)
     Mikkel: "de kan ikke aflyse en dag agtig … lukke ned for f.eks
     dagens ret og skrive en besked". Tapas kan lukkes for én dag her;
     dagens ret aflyses ved at melde alle dagens retter udsolgt
     (setDishesSoldout), så hjemmesiden viser det, den allerede kan.
     ============================================================ */
  const LUKBARE = ['tapas', 'dagensret'];
  const getClosedItems = (iso) => {
    const l = (data.closedItems || {})[iso];
    return Array.isArray(l) ? l.filter((k) => LUKBARE.includes(k)) : [];
  };
  const isItemClosed = (iso, k) => getClosedItems(iso).includes(k);
  function setItemClosed(iso, k, lukket) {
    if (!LUKBARE.includes(k)) return;
    if (!data.closedItems) data.closedItems = {};
    const nu = new Set(getClosedItems(iso));
    if (lukket) nu.add(k); else nu.delete(k);
    if (nu.size) data.closedItems[iso] = [...nu];
    else delete data.closedItems[iso];
    save();
    pushConfig();
  }
  /* alle dagens retter udsolgt (aflys) – eller til salg igen */
  /* INGEN DAGENS RET (25/11). Mikkel: "ingen dagens ret ser dårlig ud …
     ingen misvisende ting – 'ingen dagens ret, stadig normalt sortiment'".
     Dagen er markeret uden dagens ret: hjemmesiden viser ingen ret, ikke
     "følger snart", ikke "udsolgt" og ikke morgendagens ret, men teksten
     herunder, som kan rettes i admin. */
  /* Fredagen er caféen lukket, men der kan hentes tapas (bestilt dagen før).
     Så skal ugen ikke bare sige "Lukket" den dag (1/1-2027, januar-sedlen). */
  function erTapasdag(iso) {
    const r = tapasRegler();
    return !isOpenDay(iso) && !!r.dage && r.dage.includes(weekdayIndex(iso))
      && !kalenderLukket(iso) && !isItemClosed(iso, 'tapas');
  }
  const INGEN_RET_STD = 'Hele menukortet kan bestilles som normalt.';
  const ingenRetTekst = () => String((data.settings || {}).ingenRetTekst || '').trim() || INGEN_RET_STD;
  const harIngenRet = (iso) => isItemClosed(iso, 'dagensret');
  /* retterne, som HJEMMESIDEN skal vise og sælge den dag */
  const getSiteDishes = (iso) => (harIngenRet(iso) ? [] : getDagensRetList(iso));

  function setDishesSoldout(iso, udsolgt) {
    const l = getDagensRetList(iso);
    if (!l.length) return false;
    setDagensRetList(iso, l.map((d) => ({ ...d, soldout: !!udsolgt })));
    return true;
  }

  function blockDate(iso) {
    if (!data.blockedDates.includes(iso)) {
      data.blockedDates.push(iso);
      data.blockedDates.sort();
      save();
      pushConfig();
    }
  }
  function unblockDate(iso) {
    data.blockedDates = data.blockedDates.filter((d) => d !== iso);
    if (data.dayMarks && data.dayMarks[iso]) delete data.dayMarks[iso];
    save();
    pushConfig();
  }
  const getDayMark = (iso) => (data.dayMarks || {})[iso] || null;
  function setDayMark(iso, mark) {
    if (!data.dayMarks) data.dayMarks = {};
    if (mark && mark.e) data.dayMarks[iso] = { e: mark.e, t: mark.t || '' };
    else delete data.dayMarks[iso];
    save();
    pushConfig();
  }
  function isDateAvailable(iso, kind) {
    if (!iso || iso < todayISO()) return { ok: false, reason: 'Datoen er passeret.' };
    if (!isOpenDay(iso)) return { ok: false, reason: 'Vi holder lukket denne dag.' };
    if (data.blockedDates.includes(iso)) return { ok: false, reason: 'Dagen er desværre optaget – vælg en anden dag.' };
    /* dage med et aftalt arrangement er kun lukket for NYE arrangementer – møder kan stadig bookes */
    if (kind !== 'moede' && (data.arrangementDates || []).includes(iso)) {
      return { ok: false, reason: 'Dagen er allerede optaget af et arrangement – vælg en anden dag.' };
    }
    return { ok: true, reason: 'Dagen er ledig!' };
  }

  /* ---------- tidsintervaller ud fra åbningstider ----------
     useKitchenClose: true for madbestillinger, så tiderne stopper
     ved køkkenets lukketid i stedet for stedets lukketid. */
  /* bruges til booking-tider (møder/arrangementer) – hele åbningstiden */
  function timeslotsFor(iso, stepMinutes = 30) {
    const h = hoursFor(iso);
    if (h.closed || !h.open || !h.close) return [];
    const toMin = (hhmm) => {
      const [hh, mm] = hhmm.split(':').map(Number);
      return hh * 60 + mm;
    };
    const end = toMin(h.close);
    const slots = [];
    let t = toMin(h.open);
    while (t <= end) {
      slots.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
      t += stepMinutes;
    }
    return slots;
  }

  /* bestillingstider: ét fast vindue (16:00–21:00) på åbne dage.
     Vinduet lægges oven på dagens åbningstider, så vi aldrig tilbyder
     tider før køkkenet åbner eller efter det lukker. */
  /* ============================================================
     EGNE BESTILLINGSTIDER PÅ ÉN DAG
     Normalt gælder det samme vindue hver dag (16:00–19:00). Men
     "på mandag åbner vi først 17:30" – og så skal ingen kunne vælge
     16:00. Her kan én dag have sit eget vindue; står feltet tomt,
     bruges det almindelige, så man kun sætter det man vil ændre.
     ============================================================ */
  const erKlokkeslet = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  function getDayTimes(iso) {
    const d = (data.dayTimes || {})[iso] || {};
    return {
      from: erKlokkeslet(d.from) ? d.from : '',
      toTogo: erKlokkeslet(d.toTogo) ? d.toTogo : '',
      toDine: erKlokkeslet(d.toDine) ? d.toDine : '',
    };
  }
  const harEgneTider = (iso) => {
    const d = getDayTimes(iso);
    return !!(d.from || d.toTogo || d.toDine);
  };
  /* ============================================================
     BESKED TIL KUNDERNE PÅ ÉN DAG
     Er dagen HELT lukket, kan grunden skrives i kalenderen. Men er
     kun den ene måde lukket – "i dag er der kun take-away" – var der
     ingen linje at skrive i. Så skrev nogen beskeden som en RET, og
     den kunne kunden lægge i kurven. Nu har dagen sit eget felt.
     Denne besked er OFFENTLIG. Personalets egen note er en anden ting.
     ============================================================ */
  const getDayMsg = (iso) => String((data.dayMsg || {})[iso] || '');
  function setDayMsg(iso, tekst) {
    if (!data.dayMsg) data.dayMsg = {};
    const rent = String(tekst || '').trim().slice(0, 200);
    if (rent) data.dayMsg[iso] = rent;
    else delete data.dayMsg[iso];
    save();
    pushConfig();
  }

  function setDayTimes(iso, tider) {
    if (!data.dayTimes) data.dayTimes = {};
    const rent = {};
    ['from', 'toTogo', 'toDine'].forEach((k) => {
      if (erKlokkeslet(tider && tider[k])) rent[k] = tider[k];
    });
    if (Object.keys(rent).length) data.dayTimes[iso] = rent;
    else delete data.dayTimes[iso];
    save();
    pushConfig();
  }

  /* første bestillingstid – dagens egen, ellers den almindelige */
  function orderFromFor(iso) {
    return (iso && getDayTimes(iso).from) || data.settings.orderFrom || '16:00';
  }
  /* seneste bestillingstid pr. type: to-go / spis her */
  function orderToFor(type, iso) {
    const egen = iso ? getDayTimes(iso) : {};
    return type === 'spise'
      ? (egen.toDine || data.settings.orderToDine || '20:30')
      : (egen.toTogo || data.settings.orderToTogo || '19:00');
  }
  /* ⚠️ EN TID SKAL LIGGE FØR LUKKETID  (10/11). Lørdag og søndag har Spiis
     åbent 09:30–16:00, og bestillingsvinduet hedder 16:00–21:00. Det, de
     to havde til fælles, var PRÆCIS kl. 16:00 — så man kunne bestille mad
     og tapas til lukketid i weekenden. Nu skal tiden ligge før lukketid. */
  function vindueSlots(iso, from, to, stepMinutes) {
    const h = hoursFor(iso);
    if (h.closed || !h.open || !h.close || !erKlokkeslet(from) || !erKlokkeslet(to)) return [];
    const toMin = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };
    const start = Math.max(toMin(from), toMin(h.open));
    const end = Math.min(toMin(to), toMin(h.close) - 1);
    const slots = [];
    for (let t = start; t <= end; t += stepMinutes) {
      slots.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
    }
    return slots;
  }
  function orderSlots(iso, stepMinutes = 30, type = 'spise') {
    return vindueSlots(iso, orderFromFor(iso), orderToFor(type, iso), stepMinutes);
  }

  /* ============================================================
     TAPAS HAR SINE EGNE REGLER  (10/11)
     Mikkel: tapas "følger ikke åbningstiderne, hvornår de er åbne, og
     hvornår det kan bestilles fra". Nu kan chefen i admin sætte:
     · hvilke ugedage tapas kan bestilles til (tom = samme dage som maden)
     · tidsrummet (tomt = samme tider som maden)
     · hvor mange dage før, den skal bestilles (1 = dagen før, som altid)
     Og den følger ALTID åbningstiderne og kalenderens lukkedage.
     ============================================================ */
  function tapasRegler() {
    const st = data.settings || {};
    const dage = Array.isArray(st.tapasDage) ? st.tapasDage.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : null;
    const forud = Math.max(1, Math.min(14, Number(st.tapasForud) || 1));
    return {
      dage: dage && dage.length ? dage : null,
      fra: erKlokkeslet(st.tapasFra) ? st.tapasFra : '',
      til: erKlokkeslet(st.tapasTil) ? st.tapasTil : '',
      forud,
    };
  }
  /* første dato tapas kan bestilles til */
  const tapasFoersteDato = () => addDays(todayISO(), tapasRegler().forud);
  /* ⚠️ TAPAS-TIDEN LIGGER INDEN FOR DE ALMINDELIGE BESTILLINGSTIDER.
     Databasen (place_order) godkender kun tider i det almindelige vindue;
     en tapas kl. 12 ville blive afvist, efter kunden havde trykket bestil.
     Derfor kan tapas' tidsrum kun gøre vinduet MINDRE, ikke større. */
  function tapasSlots(iso, stepMinutes = 30, type = 'spise') {
    const r = tapasRegler();
    const almFra = orderFromFor(iso);
    const almTil = orderToFor(type, iso);
    const fra = r.fra && r.fra > almFra ? r.fra : almFra;
    const til = r.til && r.til < almTil ? r.til : almTil;
    return vindueSlots(iso, fra, til, stepMinutes);
  }
  /* kan tapas overhovedet bestilles til den dag? */
  function kanBestilleTapas(iso) {
    if (!iso || iso < tapasFoersteDato()) return false;
    if (!isOpenDay(iso) || kalenderLukket(iso)) return false;
    if (isItemClosed(iso, 'tapas')) return false;
    const r = tapasRegler();
    const w = weekdayIndex(iso);
    if (r.dage ? !r.dage.includes(w) : ugedagUdenBestilling(w)) return false;
    return ORDER_TYPES.some((t) => !isTypeClosed(iso, t) && tapasSlots(iso, 30, t).length > 0);
  }

  /* ---------- chefens dagsnoter ---------- */
  const getNote = (iso) => data.notes[iso] || '';
  function setNote(iso, text) {
    if (text && text.trim()) data.notes[iso] = text;
    else delete data.notes[iso];
    save();
    if (cloud) {
      if (text && text.trim()) {
        sbFetch('/rest/v1/notes', {
          method: 'POST', auth: true,
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ date: iso, text }]),
        }).catch(() => {});
      } else {
        sbFetch(`/rest/v1/notes?date=eq.${iso}`, { method: 'DELETE', auth: true }).catch(() => {});
      }
    }
  }

  /* ---------- uge-hjælpere ---------- */
  /* mandagen i den uge, som iso ligger i */
  function weekStart(iso) {
    return addDays(iso, -weekdayIndex(iso));
  }
  function weekNumber(iso) {
    const d = fromISO(iso);
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));
    const week1 = new Date(t.getFullYear(), 0, 4);
    return 1 + Math.round(((t - week1) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  }

  /* ---------- notifikationer ---------- */
  function getUnread() {
    const orders = data.orders.filter((o) => !o.read);
    const bookings = data.bookings.filter((b) => !b.read);
    return { orders, bookings, count: orders.length + bookings.length };
  }

  /* ============================================================
     NOTIFIKATIONER MÅ ALDRIG FORSVINDE
     "Læst" står ÉT sted – i databasen, på selve bestillingen. Det
     er meningen: fjerner én i køkkenet en notifikation, skal de
     andre ikke stå og køre den samme mad to gange. Men før faldt
     den så helt ud af klokken, og så var der ingen vej tilbage,
     hvis nogen kom til at trykke. Nu bliver den liggende under
     "Set for nylig", og kan sættes tilbage som ny.
     ============================================================ */
  const SET_VINDUE = 48 * 3600e3; /* hvor længe en set notifikation bliver hængende */
  function getSeenRecently() {
    const graense = Date.now() - SET_VINDUE;
    const nyligNok = (x) => {
      const t = x.createdAt ? new Date(x.createdAt).getTime() : NaN;
      return Number.isFinite(t) && t >= graense;
    };
    const orders = data.orders.filter((o) => o.read && nyligNok(o));
    const bookings = data.bookings.filter((b) => b.read && nyligNok(b));
    return { orders, bookings, count: orders.length + bookings.length };
  }

  /* fortryd: sæt en notifikation tilbage som ny – for alle enheder */
  function markUnread(kind, id) {
    const table = kind === 'booking' ? 'bookings' : 'orders';
    const row = data[table].find((x) => x.id === id);
    if (!row || !row.read) return Promise.resolve(true);
    row.read = false;
    save();
    return cloudWrite({
      table, id, patch: { read: false },
      undo: () => { const r = data[table].find((x) => x.id === id); if (r) r.read = true; },
      what: 'Notifikationen kunne ikke sættes tilbage som ny',
    }).then((ok) => { if (!ok) emit(); return ok; });
  }
  /* markér ÉN som læst – bruges når man swiper en notifikation væk.
     Lykkes det ikke i databasen, kommer notifikationen tilbage med
     det samme i stedet for at "forsvinde" og dukke op igen i morgen. */
  function markRead(kind, id) {
    const table = kind === 'booking' ? 'bookings' : 'orders';
    const row = data[table].find((x) => x.id === id);
    if (!row || row.read) return Promise.resolve(true);
    row.read = true;
    save();
    return cloudWrite({
      table, id, patch: { read: true },
      undo: () => { const r = data[table].find((x) => x.id === id); if (r) r.read = false; },
      what: 'Notifikationen kunne ikke fjernes – den kommer igen',
    }).then((ok) => { if (!ok) emit(); return ok; });
  }
  function markAllRead() {
    const foerO = data.orders.filter((o) => !o.read).map((o) => o.id);
    const foerB = data.bookings.filter((b) => !b.read).map((b) => b.id);
    if (!foerO.length && !foerB.length) return Promise.resolve(true);
    data.orders.forEach((o) => { o.read = true; });
    data.bookings.forEach((b) => { b.read = true; });
    save();
    if (!cloud) return Promise.resolve(true);
    const alle = (tabel) => sbFetch(`/rest/v1/${tabel}?read=eq.false`, {
      method: 'PATCH', auth: true, headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ read: true }),
    }).then((res) => res.ok).catch(() => false);
    return Promise.all([alle('orders'), alle('bookings')]).then(([o, b]) => {
      if (o && b) return true;
      /* rul de rækker tilbage der ikke kom igennem, så skærmen ikke lyver */
      if (!o) data.orders.forEach((r) => { if (foerO.includes(r.id)) r.read = false; });
      if (!b) data.bookings.forEach((r) => { if (foerB.includes(r.id)) r.read = false; });
      save();
      reportWriteFail('Notifikationerne kunne ikke fjernes – de kommer igen');
      return false;
    });
  }

  /* ---------- nyheder på forsiden ---------- */
  const getNews = () => (data.news || []).slice()
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  /* ============================================================
     NÅR EN NYHED SKAL VISES
     Et juleplatte-opslag skal ikke hænge til februar, fordi ingen
     huskede at slå det fra. Er der sat datoer, passer opslaget sig
     selv: det dukker op og forsvinder af sig selv. Ingen datoer =
     som før, altid synlig indtil den slås fra i hånden.
     ============================================================ */
  function newsVisibleNow(n, iDag = todayISO()) {
    if (!n || n.active === false) return false;
    if (n.from && iDag < n.from) return false;
    if (n.to && iDag > n.to) return false;
    return true;
  }
  /* status til admin-listen: venter / vises / udløbet / slået fra */
  function newsStatus(n, iDag = todayISO()) {
    if (!n) return 'slukket';
    if (n.active === false) return 'slukket';
    if (n.from && iDag < n.from) return 'venter';
    if (n.to && iDag > n.to) return 'udloebet';
    return 'vises';
  }
  function addNews(post) {
    const entry = { id: uid(), createdAt: new Date().toISOString(), active: true, ...post };
    data.news = [entry, ...(data.news || [])];
    save();
    pushConfig();
    return entry;
  }
  function updateNews(id, patch) {
    const n = (data.news || []).find((x) => x.id === id);
    if (!n) return;
    Object.assign(n, patch);
    save();
    pushConfig();
  }
  function deleteNews(id) {
    data.news = (data.news || []).filter((x) => x.id !== id);
    save();
    pushConfig();
  }

  /* kunden bestiller en special direkte fra en nyhed (fx juleplatter).
     Ordren lander i den ALMINDELIGE orders-tabel som en 'nyhed'-vare, så den
     dukker op i køreplanen og tælles i kalenderen ligesom alt andet – ingen huller. */
  async function placeNewsOrder(newsId, o) {
    await ventPaaSkyen();
    const news = (data.news || []).find((n) => n.id === newsId);
    if (!news) return { ok: false, reason: 'findes-ikke' };
    if (!news.orderable) return { ok: false, reason: 'ikke-bestilbar' };
    /* er nyheden slået fra – eller uden for sin egen periode – må den
       heller ikke kunne bestilles ad bagvejen */
    if (!newsVisibleNow(news)) return { ok: false, reason: 'ikke-aktiv' };
    const qty = Number(o.qty);
    if (!qty || qty < 1) return { ok: false, reason: 'antal' };
    if (!o.name || !o.phone) return { ok: false, reason: 'mangler' };
    if (!o.date || o.date < todayISO()) return { ok: false, reason: 'dato' };
    if (news.orderBy && todayISO() > news.orderBy) return { ok: false, reason: 'deadline' };
    if (cloud) {
      try {
        const res = await sbFetch('/rest/v1/rpc/place_news_order', {
          method: 'POST',
          body: JSON.stringify({
            p_news_id: newsId, p_date: o.date, p_qty: qty,
            p_name: o.name, p_phone: o.phone, p_note: o.note || '',
          }),
        });
        if (!res.ok) throw new Error();
        const out = await res.json();
        if (out.ok) { emit(); lastPublicSnap = ''; refreshPublic(); }
        return out;
      } catch {
        return { ok: false, error: 'net' };
      }
    }
    /* databasen er sat op men nede – aldrig en kvittering uden en ordre */
    if (skyenSvarerIkke()) return { ok: false, error: 'net' };
    /* lokal demo-tilstand */
    if (news.orderMax != null && news.orderMax !== '') {
      const sold = (data.orders || []).reduce((s, ord) =>
        s + (ord.items || []).filter((i) => i.news_id === newsId).reduce((a, i) => a + Number(i.qty), 0), 0);
      if (sold + qty > Number(news.orderMax)) {
        return { ok: false, reason: 'antal', remaining: Math.max(0, Number(news.orderMax) - sold) };
      }
    }
    const entry = {
      id: uid(), createdAt: new Date().toISOString(), status: 'ny', read: false,
      date: o.date, time: '', qty: 0, type: 'togo', name: o.name, phone: o.phone,
      note: o.note || '', dish: '', price: null, persons: qty,
      items: [{ name: news.title, qty, kind: 'nyhed', price: news.price ?? null, news_id: newsId }],
    };
    data.orders.push(entry);
    save();
    return { ok: true, order: entry };
  }
  /* billedet lægges i Supabase Storage (bucket "nyheder"), så config-rækken
     forbliver lille – hjemmesiden henter den jo hele tiden */
  async function uploadNewsImage(blob, name) {
    if (!cloud || !session) return { ok: false };
    const safe = (name || 'billede.jpg').toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60);
    const path = `${Date.now().toString(36)}-${safe}`;
    try {
      const res = await fetch(`${CLOUD.url}/storage/v1/object/nyheder/${path}`, {
        method: 'POST',
        headers: {
          apikey: CLOUD.anonKey,
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': blob.type || 'image/jpeg',
          'x-upsert': 'true',
        },
        body: blob,
      });
      if (!res.ok) return { ok: false };
      return { ok: true, url: `${CLOUD.url}/storage/v1/object/public/nyheder/${path}` };
    } catch {
      return { ok: false };
    }
  }

  /* ---------- eksport / nulstil ---------- */
  const exportData = () => JSON.stringify(data, null, 2);
  function resetData() {
    data = seed();
    save();
  }

  function subscribe(fn) {
    listeners.add(fn);
    /* Databasen kan nå at svare, FØR siden har nået at melde sig som
       lytter – især på en hurtig forbindelse. Så ville siden blive
       stående med de lokale demo-data og aldrig opdage at de rigtige
       er hentet. Derfor får en sen lytter altid ét kald, når skyen er
       på plads. */
    if (cloudReady) cloudReady.then(() => { try { fn(); } catch { /* ignorér */ } });
    return () => listeners.delete(fn);
  }

  return {
    WEEKDAYS, MONTHS,
    todayISO, addDays, weekdayIndex, formatDate, toISO, fromISO,
    getSettings, updateSettings,
    getHours, setHours, hoursFor, isOpenDay,
    getDagensRet, setDagensRet, getPlan,
    getDagensRetList, setDagensRetList,
    getSold, getRemaining, getSoldFor, getRemainingFor, dagensAllSoldOut,
    getNote, setNote, weekStart, weekNumber,
    getMenu, setMenu,
    addOrder, getOrders, updateOrder, deleteOrder, getOrderHistory,
    getSlettede, gendanOrdre,
    addBooking, getBookings, updateBooking, deleteBooking,
    getBlockedDates, getArrangementDates, isOrderingClosed, ingenOnlineBestilling, ugedagUdenBestilling,
    tapasRegler, tapasSlots, kanBestilleTapas, tapasFoersteDato, blockDate, unblockDate, isDateAvailable,
    getDayMark, setDayMark, getDayMsg, setDayMsg, DEFAULT_TAPAS_ITEMS,
    getClosedTypes, setTypeClosed, isTypeClosed, openTypesFor,
    getClosedItems, isItemClosed, setItemClosed, setDishesSoldout,
    harIngenRet, ingenRetTekst, getSiteDishes, INGEN_RET_STD, erTapasdag,
    getDayTimes, setDayTimes, harEgneTider, orderFromFor,
    getClosure, setClosure, isClosureNow, isInClosure,
    timeslotsFor, orderSlots, orderToFor,
    getNews, addNews, updateNews, deleteNews, uploadNewsImage, placeNewsOrder,
    newsVisibleNow, newsStatus,
    getUnread, getSeenRecently, markRead, markUnread, markAllRead, onWriteFail,
    exportData, resetData,
    subscribe,
    /* sky */
    isCloud, isCloudConfigured, isCloudDown, dataAlder,
    hasSession, adminLogin, logout, startAdminPolling,
    refreshAdmin: fetchAdminData, refreshPublic,
    savePushSubscription, deletePushSubscription,
  };
})();
