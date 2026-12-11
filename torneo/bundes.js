/* La Bundes · lógica del torneo y almacenamiento.
   Los datos viven en Supabase (tabla public.torneo, lectura pública).
   Solo se escribe con la función guardar_estado, que valida la clave en el servidor. */
(function () {
  'use strict';

  /* ---------- equipos (planilla "Bundesbirra · Inscriptos 1ª edición") ----------
     El género de cada equipo (solo para el sorteo) vive en la base, en un esquema privado. */
  const TEAMS_SEED = [
    { players: ['Joaquín Vallve', 'Chona Guevara', 'Guty Bacigaluppi'] },
    { players: ['Juan Ahuad', 'Santiago Molina', 'Juampi Alva'] },
    { players: ['Marcos de Iriondo', 'Kikín Balparda', 'Santiago Bustos Fernandez'] },
    { players: ['Sofía Derudder', 'Juana Subirá', 'Violeta Sarkany'] },
    { players: ['Francisco Vacas', 'Luigi Miranda', 'Balta Allende'] },
    { players: ['Valentina Elías Ongania', 'Valeria Citro', 'Lourdes De Roia'] },
    { players: ['Francisco Arning', 'Joaquín Raffinetti', 'Erno López Jordán'] },
    { players: ['Felipe Gahan', 'Juan Mazzuca', 'Francisco Pichon'] },
    { players: ['Fresa Garoby', 'Ignacio Morandini', 'Nacho Acosta'] },
    { players: ['Fela Menendez', 'Nano Alliati', 'Teo Barclay'] },
    { players: ['Martina Zanetti', 'Mora Iwan', 'Fátima Castaño'] },
    { players: ['Ricky Marengo', 'Josemaría Tanco', 'Martín Muller'] },
    { players: ['Martina Morello', 'Rocío Gonzalez', 'Carmela Delvitto'] },
    { players: ['Francisco Macias', 'Delfina Martignone', 'Martina Barzi'] },
    { players: ['Josefina Girini', 'Clara Taiana', 'Maia Tezanos Pinto'] },
    { players: ['Paula Oberst', 'Lucrecia Ureta', 'Delfina Cicerchia'] },
  ];

  const MESAS = 3;
  const ROUNDS = 3;
  const COPAS = [
    { id: 'oro', name: 'Copa Oro', from: 1, color: '#C9A227', mesa: 1 },
    { id: 'plata', name: 'Copa Plata', from: 5, color: '#9AA3AD', mesa: 2 },
    { id: 'bronce', name: 'Copa Bronce', from: 9, color: '#B0703C', mesa: 3 },
  ];
  const CUTS = [4, 8, 12];

  /* ---------- utilidades ---------- */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, R) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

  /* ---------- sorteo ----------
     3 partidos por equipo, sin repetir rival. Cada "Partido" (ronda) junta a los 16 equipos.
     Reglas del sorteo:
     · Género (viene de la base, no se publica): cada equipo juega por lo menos un partido contra
       varones y uno contra mujeres.
     · Grupos de amigos: cada equipo con grupo se cruza exactamente una vez con alguien de su grupo.
     · Los que saben jugar arrancan: en el Partido 1 cada uno juega contra un equipo que no sabe,
       y esos partidos van primero en el orden de juego. */
  const SORTEO = {
    saben: [1, 10, 2, 3, 7, 9, 12, 14],
    fijos: [[1, 4], [3, 5]], // cruces pedidos: Vallve vs Derudder, Iriondo (Bustos) vs Vacas (Miranda)
    prohibidos: [[2, 14], [1, 11]], // no se cruzan: Ahuad (Molina) vs Macias (Barzi), Vallve (Guevara) vs Zanetti (Iwan)
    desde: { 1: 2, 9: 2, 14: 3 }, // primer turno posible de cada uno: Vallve y Garoby (Acosta) desde el 2 (19:15), Macias desde el 3 (19:30)
    mixtos: [14], // equipo mixto: neutro, no cuenta ni como varón ni como mujer
    grupos: { Keke: [1, 10], Gloria: [2, 3, 7, 9], Hockey: [15, 16], NN: [5, 8] },
  };
  const amigos = id => new Set(Object.values(SORTEO.grupos).filter(g => g.includes(id)).flat().filter(x => x !== id));
  /* Orden de juego: 8 turnos de 3 partidos (uno por mesa), primero todo el Partido 1, después el 2 y el 3.
     Ningún equipo juega dos turnos seguidos, así siempre descansa al menos un turno. */
  const sabe = id => SORTEO.saben.includes(id);
  function schedule(rounds, R) {
    const per = rounds[0].length, total = per * rounds.length;
    const items = rounds.map((pairs, r) => pairs.map(([a, b]) => [a, b, r]));
    const used = rounds.map(p => p.map(() => false));
    const seq = [];
    const slotTeams = []; // equipos por turno
    let steps = 0;
    const place = pos => {
      if (pos === total) return true;
      if (++steps > 20000) return false;
      const r = Math.floor(pos / per), t = Math.floor(pos / MESAS);
      const cur = slotTeams[t] || (slotTeams[t] = new Set());
      const prev = slotTeams[t - 1] || new Set();
      for (const i of shuffle(items[r].map((_, i) => i), R)) {
        if (used[r][i]) continue;
        const [a, b] = items[r][i];
        if (r === 0 && !sabe(a) && !sabe(b) && items[0].some(([x, y], j) => !used[0][j] && j !== i && (sabe(x) || sabe(y)))) continue;
        if (cur.has(a) || cur.has(b) || prev.has(a) || prev.has(b)) continue;
        if (t + 1 < (SORTEO.desde[a] || 1) || t + 1 < (SORTEO.desde[b] || 1)) continue;
        used[r][i] = true; cur.add(a); cur.add(b); seq.push(items[r][i]);
        if (place(pos + 1)) return true;
        used[r][i] = false; cur.delete(a); cur.delete(b); seq.pop();
      }
      if (cur.size === 0) delete slotTeams[t];
      return false;
    };
    return place(0) ? seq : null;
  }

  function drawFixture(teams, seed) {
    const R = rng(seed || Date.now());
    const G = new Map(teams.map(t => [t.id, SORTEO.mixtos.includes(t.id) ? 'x' : t.g]));
    const A = new Map(teams.map(t => [t.id, amigos(t.id)]));
    const prohibido = (x, y) => SORTEO.prohibidos.some(([a, b]) => (a === x && b === y) || (a === y && b === x));
    // cruces de grupo armados de antemano: cada equipo con grupo juega una sola vez con uno de sus amigos
    const grupoPares = () => {
      const libres = shuffle(teams.map(t => t.id).filter(id => A.get(id).size), R), pares = [];
      const arma = () => {
        const x = libres.find(id => !pares.flat().includes(id));
        if (x == null) return true;
        for (const y of shuffle([...A.get(x)], R)) {
          if (pares.flat().includes(y)) continue;
          pares.push([x, y]);
          if (arma()) return true;
          pares.pop();
        }
        return false;
      };
      return arma() ? pares : null;
    };
    for (let attempt = 0; attempt < 40000; attempt++) {
      // en el Partido 1 cada uno que sabe agarra a uno que no; los que sobran pueden cruzarse entre ellos
      const sobran = teams.length - 2 * teams.filter(t => sabe(t.id)).length;
      const gp = grupoPares();
      if (!gp) continue;
      const fijos = [...gp, ...SORTEO.fijos];
      // cada cruce armado va a una ronda; en el Partido 1 los de grupo solo si ninguno sabe, y los pedidos si no son dos que saben
      const rondaDe = fijos.map(([x, y], i) => { const op = [0, 1, 2].filter(r => r > 0 || (i < gp.length ? !sabe(x) && !sabe(y) && sobran >= 2 : !(sabe(x) && sabe(y)))); return op[Math.floor(R() * op.length)]; });
      // nadie puede jugar dos de estos cruces en la misma ronda
      if ([0, 1, 2].some(r => { const ids = fijos.filter((_, i) => rondaDe[i] === r).flat(); return new Set(ids).size !== ids.length; })) continue;
      const played = new Set(fijos.map(([x, y]) => key(x, y)));
      const rounds = [];
      // arma una ronda: pares sin repetir rival, sin otro cruce entre amigos y, en el Partido 1, los que saben contra los que no
      const pairUp = (ids, r) => {
        if (!ids.length) return [];
        const [x, ...rest] = ids;
        for (const y of shuffle(rest.slice(), R)) {
          if (played.has(key(x, y)) || A.get(x).has(y) || prohibido(x, y)) continue;
          if (r === 0 && sabe(x) && sabe(y)) continue;
          // el que arranca desde el turno 3 no puede tocarle uno que sabe en el Partido 1 (esos van en los turnos 1 y 2)
          if (r === 0 && ((SORTEO.desde[x] >= 3 && sabe(y)) || (SORTEO.desde[y] >= 3 && sabe(x)))) continue;
          const sub = pairUp(rest.filter(z => z !== y), r);
          if (sub) return [[x, y], ...sub];
        }
        return null;
      };
      let ok = true;
      for (let r = 0; r < ROUNDS && ok; r++) {
        const pre = fijos.filter((_, i) => rondaDe[i] === r);
        const enJuego = new Set(pre.flat());
        // primero los que saben (en el Partido 1 tienen que agarrar a uno que no sabe)
        const ids = shuffle(teams.map(t => t.id).filter(id => !enJuego.has(id)), R).sort((x, y) => (r === 0 ? sabe(y) - sabe(x) : 0));
        const pr = pairUp(ids, r);
        if (!pr) { ok = false; break; }
        pr.forEach(([a, b]) => played.add(key(a, b)));
        rounds.push([...pre, ...pr]);
      }
      if (!ok) continue;
      const rivals = id => rounds.flat().filter(p => p.includes(id)).map(p => (p[0] === id ? p[1] : p[0]));
      const bien = teams.every(t => {
        const rv = rivals(t.id);
        // al menos un rival varón y uno mujer (el mixto no cuenta): si te toca el mixto, los otros dos son uno de cada
        return rv.some(x => G.get(x) === 'v') && rv.some(x => G.get(x) === 'm');
      });
      if (!bien) continue;
      const order = schedule(rounds, R);
      if (!order) continue;
      // turno = tanda de 3 partidos en simultáneo, uno por mesa
      return order.map(([a, b, r], pos) => {
        const swap = R() < 0.5;
        return { id: `p${r + 1}-${pos + 1}`, round: r + 1, turno: Math.floor(pos / MESAS) + 1, mesa: (pos % MESAS) + 1, a: swap ? b : a, b: swap ? a : b, sa: null, sb: null, live: false };
      });
    }
    throw new Error('No se pudo sortear el fixture');
  }

  /* ---------- puntaje y tabla ---------- */
  /* 3 puntos por victoria, 1 por empate (solo fase general). +/−: el ganador suma 1 por vaso en pie
     y el perdedor resta 1 por cada vaso que le quedó en pie al rival; el bonus del 6-0 va aparte. */
  const PTS_WIN = 3, PTS_DRAW = 1;
  const score = rem => ({ w: rem, l: -rem }); // +/− = diferencia de vasos; el bonus del 6-0 va aparte
  const played = m => m && m.sa != null && m.sb != null;
  // empate (fase general): 0-0 sin ganador. msw es de una versión vieja (empate definido por muerte súbita)
  const empate = m => played(m) && m.sa === m.sb && m.msw == null;
  const winner = m => (played(m) ? (m.sa > m.sb ? m.a : m.sa < m.sb ? m.b : m.msw ?? null) : null);
  const loser = m => (played(m) ? (winner(m) === m.a ? m.b : winner(m) === m.b ? m.a : null) : null);
  const rem = m => Math.max(m.sa, m.sb);
  /* estado: final (con resultado), juego (arrancado en la mesa) o prox */
  const status = m => (played(m) ? 'final' : m && m.live ? 'juego' : m && m.next ? 'sig' : 'prox');
  /* horario de referencia (teórico): primer turno 19:00 fijo y un turno cada 20 minutos (el partido dura hasta 15).
     Fase general: turnos 1 a 8 (19:00 a 21:40). Copas, en paralelo en las 3 mesas: semi 1 22:40, semi 2 23:00 y final 23:20 (turnos 12, 13 y 14). */
  const INICIO = 19 * 60, PASO = 20, TURNO_COPAS = 12;
  const turnoDe = m => m.turno || (/-sf1$/.test(m.id) ? TURNO_COPAS : /-sf2$/.test(m.id) ? TURNO_COPAS + 1 : /-f$/.test(m.id) ? TURNO_COPAS + 2 : null);
  const hora = m => { const t = turnoDe(m); if (!t) return ''; const min = INICIO + (t - 1) * PASO; return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`; };
  const mesaDe = (m, c) => m.mesa || (c && c.mesa) || null;

  /* ---------- agenda en vivo ----------
     En juego automático: en cada mesa pasa a "En juego" el partido que le toca cuando sus dos equipos tienen el OK
     del admin. Si a ese le falta un equipo, se adelanta el siguiente de la mesa que esté completo y el resto corre
     un turno (los horarios teóricos de la mesa se mantienen; cambia qué partido va en cada uno).
     Hora estimada: cada mesa arrastra su atraso. Se mide con la hora en que se cargó cada resultado (endedAt). */
  const EVENTO = new Date('2026-12-11T19:00:00-03:00').getTime();
  const MIN = 60000;
  const fmt = ts => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function agenda(state, now = Date.now()) {
    const all = [...state.fixture.map(m => [m, null]), ...(state.copas ? COPAS.flatMap(c => ['sf1', 'sf2', 'f'].map(k => [state.copas[c.id][k], c])) : [])];
    const ends = all.map(([m]) => m.endedAt).filter(Boolean);
    // día de juego: el del primer resultado cargado con hora; si no hay, el del evento
    let base = EVENTO;
    if (ends.length) { const d = new Date(Math.min(...ends)); d.setHours(19, 0, 0, 0); base = d.getTime(); }
    const real = ends.length > 0;
    const okT = id => { const t = state.teams.find(x => x.id === id); return !!(t && t.ok); };
    const sched = m => base + ((turnoDe(m) || 1) - 1) * PASO * MIN;
    const mesas = {};
    const prev = new Set(all.filter(([m]) => m.live).map(([m]) => m.id)); // lo que ya estaba en juego no se corta
    all.forEach(([m]) => { m.live = false; m.next = false; m.est = null; m.wait = false; });
    // cola de cada mesa (orden teórico) y los horarios teóricos de sus turnos libres
    const Q = {};
    for (let mesa = 1; mesa <= MESAS; mesa++) {
      const q = all.filter(([m, c]) => mesaDe(m, c) === mesa).map(([m]) => m)
        .sort((x, y) => (turnoDe(x) || 0) - (turnoDe(y) || 0));
      Q[mesa] = { q, pend: q.filter(m => !played(m) && m.a != null && m.b != null) };
    }
    /* quién está en juego en cada mesa (un equipo no puede estar en dos mesas a la vez):
       1) el que ya estaba en juego; 2) el que le toca, si sus dos equipos tienen OK;
       3) si al que le toca le falta un equipo, se adelanta el primero de la mesa que esté completo */
    const busy = new Set(), live = {};
    const listo = m => okT(m.a) && okT(m.b) && !busy.has(m.a) && !busy.has(m.b);
    const poner = (mesa, m) => { live[mesa] = m; busy.add(m.a); busy.add(m.b); };
    for (let mesa = 1; mesa <= MESAS; mesa++) { const m = Q[mesa].pend.find(x => prev.has(x.id)); if (m && listo(m)) poner(mesa, m); }
    for (let mesa = 1; mesa <= MESAS; mesa++) { const m = Q[mesa].pend[0]; if (!live[mesa] && m && listo(m)) poner(mesa, m); }
    for (let mesa = 1; mesa <= MESAS; mesa++) { if (live[mesa]) continue; const m = Q[mesa].pend.find(listo); if (m) poner(mesa, m); }
    for (let mesa = 1; mesa <= MESAS; mesa++) {
      const { q } = Q[mesa];
      const slots = Q[mesa].pend.map(sched); // los turnos se mantienen; si se adelanta un partido, los demás corren un lugar
      const pend = live[mesa] ? [live[mesa], ...Q[mesa].pend.filter(m => m !== live[mesa])] : Q[mesa].pend;
      const done = q.filter(played);
      const lastEnd = Math.max(0, ...done.map(m => m.endedAt || 0));
      let atraso = 0, cursor = null;
      pend.forEach((m, i) => {
        if (i === 0) {
          const ini = real && lastEnd ? Math.max(slots[0], lastEnd) : slots[0];
          m.est = ini;
          if (real) atraso = Math.max(0, Math.round((Math.max(ini, now - PASO * MIN) - slots[0]) / MIN));
          cursor = real ? Math.max(ini + PASO * MIN, now) : ini + PASO * MIN;
        } else { m.est = Math.max(slots[i], cursor); cursor = m.est + PASO * MIN; }
        m.estReal = real || !!live[mesa] && live[mesa] !== Q[mesa].pend[0];
        if (!(okT(m.a) && okT(m.b))) m.wait = true; // falta el OK de algún equipo
      });
      if (live[mesa]) { live[mesa].live = true; if (pend[1]) pend[1].next = true; } else if (pend[0]) pend[0].next = true;
      mesas[mesa] = { atraso, real, actual: pend[0] || null, siguiente: pend[1] || null, terminada: !pend.length && q.length > 0 };
    }
    // el torneo arrancó con el primer partido en juego o el primer resultado cargado
    const started = real || all.some(([m]) => m.live);
    return { mesas, real, started, now };
  }
  // hora estimada solo cuando ya hay resultados cargados con hora; si no, vale el horario fijo
  const horaEst = m => (m && m.est && m.estReal ? fmt(m.est) : m ? hora(m) : '');

  function standings(state) {
    const rows = new Map(state.teams.map(t => [t.id, { team: t, pj: 0, pg: 0, pe: 0, pp: 0, vasos: 0, favor: 0, bonus: 0, dif: 0, pts: 0, ms: false }]));
    const h2h = new Map();
    state.fixture.filter(m => played(m) && winner(m) != null).forEach(m => {
      const w = rows.get(winner(m)), l = rows.get(loser(m)), s = score(rem(m));
      w.pj++; w.pg++; w.vasos += rem(m); w.favor += rem(m); w.bonus += rem(m) === 6 ? 1 : 0; w.dif += s.w; w.pts += PTS_WIN;
      l.pj++; l.pp++; l.vasos -= rem(m); l.dif += s.l;
      h2h.set(key(m.a, m.b), winner(m));
    });
    state.fixture.filter(empate).forEach(m => [m.a, m.b].forEach(id => { const r = rows.get(id); r.pj++; r.pe++; r.pts += PTS_DRAW; }));
    const list = [...rows.values()];
    /* orden: puntos (3 por victoria, 1 por empate), +/−, vasos a favor, bonus, partido entre ellos; si sigue, muerte súbita */
    const tied = (x, y) => x.pts === y.pts && x.dif === y.dif && x.favor === y.favor && x.bonus === y.bonus;
    list.sort((x, y) => {
      if (y.pts !== x.pts) return y.pts - x.pts;
      if (y.dif !== x.dif) return y.dif - x.dif;
      if (y.favor !== x.favor) return y.favor - x.favor;
      if (y.bonus !== x.bonus) return y.bonus - x.bonus;
      const w = h2h.get(key(x.team.id, y.team.id));
      if (w === x.team.id) return -1;
      if (w === y.team.id) return 1;
      return x.team.id - y.team.id;
    });
    /* muerte súbita: equipos empatados en todo (el partido entre ellos no lo resuelve).
       Solo cuenta si el empate cambia algo: la entrada a una copa o el cruce de semis dentro de la copa.
       Gris mientras falten partidos de la fase general; roja (confirmada) cuando ya se jugaron los 3.
       Una muerte súbita confirmada se juega como partido de desempate: el ganador queda arriba. */
    const allPlayed = state.fixture.length > 0 && state.fixture.every(played);
    const anyPlayed = state.fixture.some(played);
    const role = pos => { const z = zoneOf(pos); if (!z) return 'afuera'; const i = pos - z.from; return z.id + (i === 0 || i === 3 ? '-sf1' : '-sf2'); };
    const groups = [];
    for (let i = 0; i < list.length;) {
      let j = i + 1;
      while (j < list.length && tied(list[i], list[j])) j++;
      const g = list.slice(i, j);
      const solved = g.length === 2 && h2h.has(key(g[0].team.id, g[1].team.id));
      // solo entre equipos que ya jugaron y llevan la misma cantidad de partidos
      if (g.length > 1 && !solved && anyPlayed && g.every(r => r.pj > 0 && r.pj === g[0].pj)) {
        const gkey = g.map(r => r.team.id).sort((x, y) => x - y).join('-');
        const rounds = (allPlayed && state.muerte && state.muerte[gkey]) || [];
        // los ganadores de cada ronda de desempate van quedando arriba
        const placed = [];
        rounds.forEach(rd => { const r = g.find(x => x.team.id === rd.winner && !placed.includes(x)); if (r) placed.push(r); });
        const rest = g.filter(r => !placed.includes(r));
        list.splice(i, g.length, ...placed, ...rest);
        const from = i + 1 + placed.length;
        const roles = new Set(rest.map((r, k) => role(from + k)));
        if (rest.length > 1 && roles.size > 1) {
          rest.forEach(r => (r.ms = allPlayed ? 'roja' : 'gris'));
          groups.push({ key: gkey, teams: rest.map(r => r.team.id), from, to: from + rest.length - 1, confirmed: allPlayed, rounds });
        } else if (rounds.length) groups.push({ key: gkey, teams: [], from: i + 1, to: j, confirmed: true, rounds, done: true });
      }
      i = j;
    }
    list.muerte = groups;
    return list;
  }
  const zoneOf = pos => COPAS.find(c => pos >= c.from && pos < c.from + 4) || null;

  /* ---------- copas ---------- */
  function buildCopas(state) {
    const rk = standings(state);
    const copas = {};
    COPAS.forEach(c => {
      const s = rk.slice(c.from - 1, c.from + 3).map(r => r.team.id);
      copas[c.id] = {
        seeds: s,
        sf1: { id: c.id + '-sf1', a: s[0], b: s[3], sa: null, sb: null, mesa: c.mesa },
        sf2: { id: c.id + '-sf2', a: s[1], b: s[2], sa: null, sb: null, mesa: c.mesa },
        f: { id: c.id + '-f', a: null, b: null, sa: null, sb: null, mesa: c.mesa },
      };
    });
    return copas;
  }
  function resolveCopas(state) {
    if (!state.copas) return;
    COPAS.forEach(c => {
      const k = state.copas[c.id];
      const fa = winner(k.sf1), fb = winner(k.sf2);
      if (k.f.a !== fa || k.f.b !== fb) { k.f.a = fa; k.f.b = fb; if (!played(k.f) || fa == null || fb == null) { k.f.sa = null; k.f.sb = null; } }
    });
  }
  const copaMatches = state => (state.copas ? COPAS.flatMap(c => ['sf1', 'sf2', 'f'].map(s => state.copas[c.id][s])) : []);

  /* ---------- simulación ---------- */
  function randomResult(R) {
    const r = R();
    const cups = r < 0.25 ? 1 : r < 0.48 ? 2 : r < 0.68 ? 3 : r < 0.83 ? 4 : r < 0.94 ? 5 : 6;
    return R() < 0.5 ? [cups, 0] : [0, cups];
  }
  function simulateGeneral(state) {
    const R = rng(Date.now());
    state.fixture.forEach(m => { if (!played(m)) { [m.sa, m.sb] = R() < 0.08 ? [0, 0] : randomResult(R); m.live = false; } });
  }
  function simulateCopas(state) {
    const R = rng(Date.now() + 7);
    if (!state.copas) state.copas = buildCopas(state);
    COPAS.forEach(c => ['sf1', 'sf2'].forEach(s => { const m = state.copas[c.id][s]; if (!played(m)) [m.sa, m.sb] = randomResult(R); }));
    resolveCopas(state);
    COPAS.forEach(c => { const m = state.copas[c.id].f; if (m.a != null && m.b != null && !played(m)) [m.sa, m.sb] = randomResult(R); });
  }

  /* ---------- validación de un resultado ---------- */
  function validResult(sa, sb) {
    if (!Number.isInteger(sa) || !Number.isInteger(sb)) return 'Completá los dos campos.';
    if (sa !== 0 && sb !== 0) return 'El perdedor tiene que tener 0.';
    if (sa === 0 && sb === 0) return 'El ganador tiene que tener entre 1 y 6 vasos en pie.';
    const w = Math.max(sa, sb);
    if (w < 1 || w > 6) return 'El ganador tiene que tener entre 1 y 6 vasos en pie.';
    return null;
  }

  /* ---------- STORE: simulación en el navegador (después: Supabase) ---------- */
  /* ---------- STORE: Supabase ---------- */
  const SB_URL = 'https://fvoycopsewvurlyzniwg.supabase.co';
  const SB_KEY = 'sb_publishable_cyMMYAmDNKS0sLFAXQu6DQ_2Ku678ia'; // clave pública: solo permite leer
  const CACHE_KEY = 'labundes-cache-v1', CLAVE_KEY = 'labundes-clave';
  const POLL_MS = 4000;
  // estado inicial: fixture sorteado con el género que trae la base (generos), sin resultados ni copas
  function initialState(generos) {
    const teams = TEAMS_SEED.map((t, i) => ({ id: i + 1, players: t.players.slice(), g: generos[i + 1], ok: false }));
    const state = { teams, fixture: [], copas: null, muerte: {}, updated: Date.now() };
    state.fixture = drawFixture(teams);
    teams.forEach(t => delete t.g);
    return state;
  }
  const H = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  async function rpc(fn, args) {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(args) });
    const body = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((body && body.message) || `HTTP ${r.status}`); e.server = true; throw e; }
    return body;
  }
  /* Fusión de 3 vías: si dos organizadores guardan a la vez (por ejemplo, uno por mesa),
     se aplica lo que cambió cada uno sobre lo último guardado, partido por partido. */
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const byId = a => Array.isArray(a) && a.every(x => isObj(x) && x.id != null);
  function merge(b, mine, theirs) {
    if (same(mine, b)) return theirs;
    if (same(theirs, b) || same(mine, theirs)) return mine;
    if (isObj(mine) && isObj(theirs)) {
      const o = {}, bb = isObj(b) ? b : {};
      new Set([...Object.keys(mine), ...Object.keys(theirs)]).forEach(k => {
        const v = merge(bb[k], mine[k], theirs[k]);
        if (v !== undefined) o[k] = v;
      });
      return o;
    }
    if (byId(mine) && byId(theirs)) {
      const bm = new Map((byId(b) ? b : []).map(x => [x.id, x])), tm = new Map(theirs.map(x => [x.id, x]));
      return mine.map(x => (tm.has(x.id) ? merge(bm.get(x.id), x, tm.get(x.id)) : x));
    }
    return mine; // los dos cambiaron lo mismo: gana lo último que se cargó en este celular
  }
  const listeners = new Set(), statusFns = new Set();
  let cur = null, base = null, synced = null, pending = null, sending = false, net = 'ok';
  const setNet = v => { if (v !== net) { net = v; statusFns.forEach(f => f(v)); } };
  const emit = () => listeners.forEach(fn => fn(cur));
  const cache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ state: cur, base, synced })); } catch (e) {} };
  const getClave = () => { try { return sessionStorage.getItem(CLAVE_KEY); } catch (e) { return null; } };
  async function pull() {
    if (sending || pending) return;
    try {
      // primero solo la hora del último cambio (liviano); el estado completo solo si cambió
      const t = await fetch(`${SB_URL}/rest/v1/torneo?id=eq.1&select=updated_at`, { headers: H, cache: 'no-store' });
      if (!t.ok) throw new Error(`HTTP ${t.status}`);
      const [tr] = await t.json();
      setNet(net === 'offline' ? 'ok' : net);
      if (!tr || (tr.updated_at === base && cur && synced)) return;
      const r = await fetch(`${SB_URL}/rest/v1/torneo?id=eq.1&select=state,updated_at`, { headers: H, cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const [row] = await r.json();
      if (row && !sending && !pending) { base = row.updated_at; cur = row.state; synced = JSON.parse(JSON.stringify(row.state)); cache(); emit(); }
    } catch (e) { setNet('offline'); }
  }
  async function flush() {
    if (sending || !pending) return;
    sending = true; setNet('saving');
    const s = pending; pending = null;
    try {
      base = await rpc('guardar_estado', { p_clave: getClave(), p_state: s, p_base: base });
      synced = s; sending = false; cache(); setNet('ok');
    } catch (e) {
      sending = false;
      if (e.server && e.message === 'conflicto') {
        // otro guardó antes: traigo lo último, le aplico mis cambios y reintento
        try {
          const r = await fetch(`${SB_URL}/rest/v1/torneo?id=eq.1&select=state,updated_at`, { headers: H, cache: 'no-store' });
          const [row] = await r.json();
          const mine = pending || s;
          const merged = merge(synced, mine, row.state);
          base = row.updated_at; synced = JSON.parse(JSON.stringify(row.state));
          cur = merged; pending = JSON.parse(JSON.stringify(merged)); cache(); emit();
          setTimeout(flush, 200);
        } catch (err) { pending = pending || s; setNet('offline'); setTimeout(flush, 3000); }
        return;
      }
      if (e.server && e.message === 'clave') { setNet('clave'); return; }
      pending = pending || s; setNet('offline'); setTimeout(flush, 3000);
    }
    if (pending) flush();
  }
  const Store = {
    // lo último que vio este dispositivo (para mostrar algo al instante); null si nunca cargó
    load() {
      try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c && c.state) { cur = c.state; base = c.base; synced = c.synced || null; } } catch (e) {}
      return cur;
    },
    save(state) {
      state.updated = Date.now();
      cur = state; pending = JSON.parse(JSON.stringify(state)); cache(); flush();
    },
    subscribe(fn) {
      listeners.add(fn);
      if (!Store._polling) { Store._polling = true; pull(); setInterval(pull, POLL_MS); document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); }); }
    },
    onStatus(fn) { statusFns.add(fn); fn(net); },
    async login(clave) {
      const ok = await rpc('validar_clave', { p_clave: clave });
      if (ok) try { sessionStorage.setItem(CLAVE_KEY, clave); } catch (e) {}
      return !!ok;
    },
    logout() { try { sessionStorage.removeItem(CLAVE_KEY); } catch (e) {} },
    hasClave: () => !!getClave(),
    // género de cada equipo, solo para sortear: {id: 'm' | 'v'}
    generos: () => rpc('generos', { p_clave: getClave() }),
    pendiente: () => sending || !!pending,
    _merge: merge,
  };

  /* ---------- presentación compartida ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const teamById = (state, id) => state.teams.find(t => t.id === id);
  const teamName = (state, id) => (id == null ? 'A definir' : teamById(state, id).players.map(p => p.trim()).filter(Boolean).join(' · '));
  /* apellidos para la tabla: todo lo que va después del primer nombre; si se repite en el equipo, con inicial */
  const apellido = full => { const w = full.trim().split(/\s+/); return w.length > 1 ? w.slice(1).join(' ') : w[0]; };
  function teamShort(state, id) {
    if (id == null) return 'A definir';
    const ps = teamById(state, id).players.map(p => p.trim()).filter(Boolean);
    const ap = ps.map(apellido);
    return ps.map((p, i) => (ap.filter(x => x === ap[i]).length > 1 ? `${p[0]}. ${ap[i]}` : ap[i])).join(' · ');
  }
  /* vista "Ahora": qué se juega en cada mesa y quién sigue */
  function ahoraHTML(state, ag) {
    const sn = id => esc(teamName(state, id)); // en partidos van los nombres completos
    const vs = m => (m ? `${sn(m.a)} <i>vs</i> ${sn(m.b)}` : '—');
    const rows = [1, 2, 3].map(n => {
      const x = ag.mesas[n];
      if (x.terminada) return `<div class="ah-r"><b>M${n}</b><span class="ah-m"><span class="ah-l">Mesa terminada</span></span></div>`;
      const first = x.actual && x.actual.live ? 'Ahora' : `Arranca ${hora(x.actual || {})}`;
      return `<div class="ah-r"><b>M${n}</b><span class="ah-m"><span class="ah-l">${first}</span> ${vs(x.actual)}${x.siguiente ? `<br><span class="ah-l">Sigue ${horaEst(x.siguiente)}</span> ${vs(x.siguiente)}` : ''}</span></div>`;
    }).join('');
    const head = ag.started ? `<span class="hh num">${fmt(ag.now)}</span>` : '<span class="hh">Vie 11/12 · 19:00</span>';
    return `<div class="ahora"><div class="ah-h">${head}<span class="ah-t">${ag.started ? 'En vivo' : 'Arranca el torneo'}</span></div>${rows}</div>`;
  }

  window.Bundes = {
    COPAS, CUTS, MESAS, ROUNDS,
    drawFixture, standings, zoneOf, buildCopas, resolveCopas, copaMatches,
    simulateGeneral, simulateCopas, validResult, score, played, winner, rem,
    Store, esc, teamName, teamShort, ahoraHTML, teamById, initialState, status, empate, hora, mesaDe, agenda, horaEst, fmt, turnoDe,
  };
})();
