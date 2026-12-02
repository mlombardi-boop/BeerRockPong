/* La Bundes · lógica del torneo y almacenamiento.
   Hoy los datos viven en el navegador (localStorage) como simulación.
   Cuando se conecte Supabase, solo cambia el bloque STORE: el resto queda igual. */
(function () {
  'use strict';

  /* ---------- equipos (planilla "Bundesbirra · Inscriptos 1ª edición") ----------
     g: género interno, solo para el sorteo. No se muestra en ningún lado. */
  const TEAMS_SEED = [
    { players: ['Joaquín Vallve', 'Chona Guevara', 'Guty Bacigaluppi'], g: 'v' },
    { players: ['Juan Ahuad', 'Santiago Molina', 'Juampi Alva'], g: 'v' },
    { players: ['Marcos de Iriondo', 'Kikín Balparda', 'Santiago Bustos Fernandez'], g: 'v' },
    { players: ['Sofía Derudder', 'Juana Subirá', 'Violeta Sarkany'], g: 'm' },
    { players: ['Francisco Vacas', 'Luigi Miranda', 'Balta Allende'], g: 'v' },
    { players: ['Valentina Elías Ongania', 'Valeria Citro', 'Lourdes De Roia'], g: 'm' },
    { players: ['Francisco Arning', 'Joaquín Raffinetti', 'Martín Viggiano'], g: 'v' },
    { players: ['Felipe Gahan', 'Juan Mazzuca', 'Francisco Pichon'], g: 'v' },
    { players: ['Fresa Garoby', 'Ignacio Morandini', 'Nacho Acosta'], g: 'v' },
    { players: ['Fela Menendez', 'Nano Alliati', 'Teo Barclay'], g: 'v' },
    { players: ['Martina Zanetti', 'Mora Iwan', 'Fátima Castaño'], g: 'm' },
    { players: ['Francisca Estrella', 'Julieta Marina', 'Lucía Bertone'], g: 'm' },
    { players: ['Madeleine Fanton', 'Ariana Balbo', 'Paz Bavio'], g: 'm' },
    { players: ['Bauti Peña', 'Matías Peña', 'Fede Gavaldá'], g: 'v' },
    { players: ['Josefina Girini', 'Clara Taiana', 'Maia Tezanos Pinto'], g: 'm' },
    { players: ['Paula Oberst', 'Lucrecia Ureta', 'Delfina Cicerchia'], g: 'm' },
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
     3 partidos por equipo, sin repetir rival. Cada "Partido" (ronda) junta a los 16 equipos:
     7 cruces mujeres-varones y 1 entre varones → 21 mixtos y 3 entre varones en total.
     Ningún equipo de varones juega más de un partido entre varones. */
  /* Orden de juego: 8 turnos de 3 partidos (uno por mesa), primero todo el Partido 1, después el 2 y el 3.
     Ningún equipo juega dos turnos seguidos, así siempre descansa al menos un turno. */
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
        if (cur.has(a) || cur.has(b) || prev.has(a) || prev.has(b)) continue;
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
    const W = teams.filter(t => t.g === 'm').map(t => t.id);
    const V = teams.filter(t => t.g === 'v').map(t => t.id);
    for (let attempt = 0; attempt < 5000; attempt++) {
      const played = new Set();
      const usedVV = new Set();
      const rounds = [];
      let ok = true;
      for (let r = 0; r < ROUNDS && ok; r++) {
        const pairs = [];
        const used = new Set();
        // 1) varones contra varones con los que sobran (9 - 7 = 2 por ronda)
        const extra = V.length - W.length;
        const vPool = shuffle(V.filter(v => !usedVV.has(v)), R);
        const vv = [];
        for (let k = 0; k < extra / 2; k++) {
          let found = false;
          for (let i = 0; i < vPool.length && !found; i++) {
            for (let j = i + 1; j < vPool.length && !found; j++) {
              const a = vPool[i], b = vPool[j];
              if (used.has(a) || used.has(b) || played.has(key(a, b))) continue;
              vv.push([a, b]); used.add(a); used.add(b); found = true;
            }
          }
          if (!found) ok = false;
        }
        if (!ok) break;
        // 2) mujeres contra los varones restantes, sin repetir rival (matching con backtracking)
        const vLeft = shuffle(V.filter(v => !used.has(v)), R);
        const wOrder = shuffle(W.slice(), R);
        const match = new Map();
        const tryAssign = (wi) => {
          if (wi === wOrder.length) return true;
          const w = wOrder[wi];
          for (const v of vLeft) {
            if ([...match.values()].includes(v)) continue;
            if (played.has(key(w, v))) continue;
            match.set(w, v);
            if (tryAssign(wi + 1)) return true;
            match.delete(w);
          }
          return false;
        };
        if (!tryAssign(0)) { ok = false; break; }
        match.forEach((v, w) => pairs.push([w, v]));
        vv.forEach(p => { pairs.push(p); usedVV.add(p[0]); usedVV.add(p[1]); });
        pairs.forEach(([a, b]) => played.add(key(a, b)));
        rounds.push(shuffle(pairs, R));
      }
      if (!ok) continue;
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
  /* 3 puntos por victoria. +/−: el ganador suma 1 por vaso en pie (+1 de bonus si gana 6-0)
     y el perdedor resta 1 por cada vaso que le quedó en pie al rival. Pts = 3 × PG; el +/− solo desempata. */
  const PTS_WIN = 3;
  const score = rem => ({ w: rem + (rem === 6 ? 1 : 0), l: -rem });
  const played = m => m && m.sa != null && m.sb != null;
  const winner = m => (played(m) ? (m.sa > m.sb ? m.a : m.b) : null);
  const loser = m => (played(m) ? (m.sa > m.sb ? m.b : m.a) : null);
  const rem = m => Math.max(m.sa, m.sb);
  /* estado: final (con resultado), juego (arrancado en la mesa) o prox */
  const status = m => (played(m) ? 'final' : m && m.live ? 'juego' : 'prox');

  function standings(state) {
    const rows = new Map(state.teams.map(t => [t.id, { team: t, pj: 0, pg: 0, pp: 0, vasos: 0, favor: 0, bonus: 0, dif: 0, pts: 0, ms: false }]));
    const h2h = new Map();
    state.fixture.filter(played).forEach(m => {
      const w = rows.get(winner(m)), l = rows.get(loser(m)), s = score(rem(m));
      w.pj++; w.pg++; w.vasos += rem(m); w.favor += rem(m); w.bonus += rem(m) === 6 ? 1 : 0; w.dif += s.w; w.pts += PTS_WIN;
      l.pj++; l.pp++; l.vasos -= rem(m); l.dif += s.l;
      h2h.set(key(m.a, m.b), winner(m));
    });
    const list = [...rows.values()];
    /* orden: puntos (3 por victoria), +/−, vasos a favor, bonus, partido entre ellos; si sigue, muerte súbita */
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
      if (g.length > 1 && !solved && anyPlayed) {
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
        sf1: { id: c.id + '-sf1', a: s[0], b: s[3], sa: null, sb: null },
        sf2: { id: c.id + '-sf2', a: s[1], b: s[2], sa: null, sb: null },
        f: { id: c.id + '-f', a: null, b: null, sa: null, sb: null },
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
    state.fixture.forEach(m => { if (!played(m)) { [m.sa, m.sb] = randomResult(R); m.live = false; } });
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
  const LS_KEY = 'labundes-torneo-v6';
  function initialState() {
    const teams = TEAMS_SEED.map((t, i) => ({ id: i + 1, players: t.players.slice(), g: t.g, ok: false }));
    const state = { teams, fixture: [], copas: null, updated: Date.now() };
    state.fixture = drawFixture(teams, 20261211);
    // estado de ejemplo: los 3 partidos jugados y las copas armadas sin resultados
    const R = rng(3);
    state.fixture.forEach(m => { [m.sa, m.sb] = randomResult(R); });
    state.copas = buildCopas(state); // copas armadas con la tabla final, sin jugar
    teams.forEach(t => (t.ok = true));
    return state;
  }
  const listeners = new Set();
  const Store = {
    load() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* sin acceso a almacenamiento: se usa el estado inicial */ }
      const s = initialState();
      this.save(s, true);
      return s;
    },
    save(state, silent) {
      state.updated = Date.now();
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* modo sin almacenamiento */ }
      if (!silent) listeners.forEach(fn => fn(state));
    },
    reset() { try { localStorage.removeItem(LS_KEY); } catch (e) {} return this.load(); },
    subscribe(fn) {
      listeners.add(fn);
      window.addEventListener('storage', e => { if (e.key === LS_KEY && e.newValue) fn(JSON.parse(e.newValue)); });
    },
  };

  /* ---------- presentación compartida ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const teamById = (state, id) => state.teams.find(t => t.id === id);
  const teamName = (state, id) => (id == null ? 'A definir' : teamById(state, id).players.map(p => p.trim()).filter(Boolean).join(' · '));

  window.Bundes = {
    COPAS, CUTS, MESAS, ROUNDS,
    drawFixture, standings, zoneOf, buildCopas, resolveCopas, copaMatches,
    simulateGeneral, simulateCopas, validResult, score, played, winner, rem,
    Store, esc, teamName, teamById, initialState, status,
  };
})();
