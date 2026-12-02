"use strict";
// ============================================================
//  Geoconda TD: motor, desenho e interface
// ============================================================
const $ = id => document.getElementById(id);
const cv = $("c"), ctx = cv.getContext("2d"), wrap = $("wrap");
const W = 1024, H = 720;
const ehToque = matchMedia("(pointer: coarse)").matches;
const FONTE = "Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif";
let k = 1, dpr = 1, ultimoTam = "";

// ---------- encaixe na tela (sempre ocupa o máximo, mantendo 16:9) ----------
function fit() {
  ultimoTam = innerWidth + "x" + innerHeight;
  k = Math.min(innerWidth / 1280, innerHeight / 720);
  wrap.style.transform = `translate(${(innerWidth - 1280 * k) / 2}px, ${(innerHeight - 720 * k) / 2}px) scale(${k})`;
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr);
  bgCache = null;
}
addEventListener("resize", fit);
addEventListener("orientationchange", () => [100, 300, 700].forEach(t => setTimeout(fit, t)));
if (window.visualViewport) visualViewport.addEventListener("resize", fit);

// ---------- imagens ----------
const IMG = {};
[...ORDEM_TORRES, ...Object.keys(INIMIGOS), "gema", "tiro", "tiro_gelo", "abobora", "explosao", "esporo", "rolo", "pa",
 "casa", "pantano", "arvore", "arbusto", "pedras", "toco"].forEach(n => { const i = new Image(); i.src = `assets/${n}.png`; IMG[n] = i; });
const pronta = i => i && i.complete && i.naturalWidth > 0;
const tintCache = {};
function tinto(nome, cor) { // sprite com uma cor por cima (congelado, queimando, piscando)
  const ch = nome + cor;
  if (tintCache[ch]) return tintCache[ch];
  const im = IMG[nome]; if (!pronta(im)) return im;
  const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "source-atop"; g.fillStyle = cor; g.fillRect(0, 0, c.width, c.height);
  return (tintCache[ch] = c);
}
function spr(im, x, y, w, flip, alpha) { // desenha centrado na base (x, y)
  if (!im || (im instanceof Image && !pronta(im))) return;
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, h = w * ih / iw;
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); if (alpha != null) ctx.globalAlpha *= alpha;
  ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
}

// ---------- progresso salvo ----------
const SAVE = "geocondaTD";
let save = (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })();
save.mapas = save.mapas || {};
const salvar = () => localStorage.setItem(SAVE, JSON.stringify(save));
const infoMapa = id => (save.mapas[id] = save.mapas[id] || { est: [false, false, false], inf: 0 });
const venceu = id => infoMapa(id).est.some(Boolean);
function vencidos() { let n = 0; for (const M of MAPAS) { if (venceu(M.id)) n++; else break; } return n; }
const torresLiberadas = () => LIBERA.slice(0, 1 + vencidos()).flat();
const mapaLiberado = i => i === 0 || venceu(MAPAS[i - 1].id);

// ---------- som com limite de repetição ----------
const ultSom = {};
function som(n, ...a) { const t = performance.now(); if (ultSom[n] && t - ultSom[n] < 70) return; ultSom[n] = t; Som.play(n, ...a); }

// ============================================================
//  Mapa: grade, rotas e cenário
// ============================================================
const cx = c => c * TILE + TILE / 2, cy = r => MAP_Y + r * TILE + TILE / 2;
const dentro = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;

function montarMapa(idx) {
  const M = MAPAS[idx], R = rnd(idx * 31 + 7);
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0)); // 0 grama, 1 caminho, 2 bloqueado, 3 caminho bloqueado
  const rotas = M.rotas.map(wp => {
    const tiles = [];
    for (let i = 0; i < wp.length - 1; i++) {
      let [c, r] = wp[i]; const [c2, r2] = wp[i + 1];
      const dc = Math.sign(c2 - c), dr = Math.sign(r2 - r);
      while (c !== c2 || r !== r2) { tiles.push([c, r]); c += dc; r += dr; }
    }
    tiles.push(wp[wp.length - 1]);
    const pts = wp.map(([c, r]) => ({ x: cx(c), y: cy(r) }));
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const dentroT = tiles.filter(([c, r]) => dentro(c, r));
    return { pts, acc, len: acc[acc.length - 1], tiles, ini: dentroT[0], fim: dentroT[dentroT.length - 1] };
  });
  rotas.forEach(ro => ro.tiles.forEach(([c, r]) => { if (dentro(c, r)) grid[r][c] = 1; }));
  (M.agua || []).forEach(([c, r]) => { grid[r][c] = 2; });
  const casa = rotas[0].fim, pantanos = [];
  grid[casa[1]][casa[0]] = 3;
  rotas.forEach(ro => { const [c, r] = ro.ini; grid[r][c] = 3; if (!pantanos.some(p => p[0] === c && p[1] === r)) pantanos.push([c, r]); });
  // enfeites que ocupam a casa (árvores, pedras...)
  const decor = [], tipos = ["arvore", "arvore", "arbusto", "pedras", "toco", "arbusto"];
  let tent = 0;
  while (decor.length < 11 && tent++ < 400) {
    const c = Math.floor(R() * COLS), r = Math.floor(R() * ROWS);
    if (grid[r][c] !== 0) continue;
    // não encostar demais no caminho para sobrar espaço útil
    let viz = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dentro(c + dc, r + dr) && grid[r + dr][c + dc] === 1) viz++;
    if (viz > 1 && R() < 0.8) continue;
    grid[r][c] = 2; decor.push({ c, r, img: tipos[Math.floor(R() * tipos.length)], s: 0.85 + R() * 0.25 });
  }
  return { idx, M, grid, rotas, decor, casa, pantanos };
}

function posEm(ro, d) {
  const { pts, acc } = ro;
  if (d <= 0) return { x: pts[0].x, y: pts[0].y, dx: Math.sign(pts[1].x - pts[0].x), dy: Math.sign(pts[1].y - pts[0].y) };
  for (let i = 1; i < pts.length; i++) if (d <= acc[i]) {
    const a = pts[i - 1], b = pts[i], f = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) };
  }
  const p = pts[pts.length - 1]; return { x: p.x, y: p.y, dx: 0, dy: 0 };
}

// desenha o cenário (grama, água, trilha, enfeites) num canvas à parte; escala = pixels por unidade
function desenharCenario(mp, escala) {
  const c = document.createElement("canvas");
  c.width = Math.round(W * escala); c.height = Math.round((ROWS * TILE) * escala);
  const g = c.getContext("2d"), R = rnd(mp.idx * 97 + 1), M = mp.M;
  g.scale(escala, escala); g.translate(0, -MAP_Y);
  // grama
  g.fillStyle = M.cor[0]; g.fillRect(0, MAP_Y, W, ROWS * TILE);
  for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) if ((r + col) % 2) { g.fillStyle = M.cor[1] + "66"; g.fillRect(col * TILE, MAP_Y + r * TILE, TILE, TILE); }
  for (let i = 0; i < 70; i++) {
    const x = R() * W, y = MAP_Y + R() * ROWS * TILE, rad = 20 + R() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, R() < 0.5 ? "#ffffff14" : "#0000001a"); gr.addColorStop(1, "#0000");
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.strokeStyle = "#2e6a1e88"; g.lineWidth = 1.6; g.lineCap = "round";
  for (let i = 0; i < 520; i++) {
    const x = R() * W, y = MAP_Y + R() * ROWS * TILE;
    g.beginPath(); g.moveTo(x - 3, y - 6); g.lineTo(x, y); g.lineTo(x + 3, y - 7); g.stroke();
  }
  // água
  (M.agua || []).forEach(([col, r]) => {
    const x = col * TILE, y = MAP_Y + r * TILE;
    g.fillStyle = "#2f6f86"; g.beginPath(); g.roundRect(x - 3, y - 3, TILE + 6, TILE + 6, 18); g.fill();
  });
  (M.agua || []).forEach(([col, r]) => {
    const x = col * TILE, y = MAP_Y + r * TILE;
    g.fillStyle = "#4aa3c2"; g.beginPath(); g.roundRect(x + 3, y + 3, TILE - 6, TILE - 6, 14); g.fill();
    g.strokeStyle = "#ffffff70"; g.lineWidth = 2;
    for (let j = 0; j < 2; j++) { const wx = x + 12 + R() * 30, wy = y + 16 + R() * 30; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 6, wy - 4, wx + 12, wy); g.stroke(); }
  });
  // trilha
  g.lineJoin = "round"; g.lineCap = "round";
  const linha = ro => { g.beginPath(); ro.pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); };
  g.strokeStyle = "#5e3f1e"; g.lineWidth = 60; mp.rotas.forEach(linha);
  g.strokeStyle = M.terra; g.lineWidth = 50; mp.rotas.forEach(linha);
  g.strokeStyle = "#ffffff1c"; g.lineWidth = 22; mp.rotas.forEach(linha);
  mp.rotas.forEach(ro => {
    for (let d = 0; d < ro.len; d += 9) {
      const p = posEm(ro, d), ox = (R() - 0.5) * 40, oy = (R() - 0.5) * 40;
      g.fillStyle = R() < 0.5 ? "#00000022" : "#ffffff26";
      g.beginPath(); g.ellipse(p.x + ox, p.y + oy, 1.5 + R() * 3, 1 + R() * 2, R() * 3, 0, 7); g.fill();
    }
  });
  // florzinhas soltas
  for (let i = 0; i < 90; i++) {
    const col = Math.floor(R() * COLS), r = Math.floor(R() * ROWS);
    if (mp.grid[r][col] !== 0) continue;
    const x = col * TILE + 8 + R() * 48, y = MAP_Y + r * TILE + 8 + R() * 48;
    g.fillStyle = ["#fff", "#ffe25a", "#ff8fc8", "#b89bff"][Math.floor(R() * 4)];
    for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.26) * 2.6, y + Math.sin(p * 1.26) * 2.6, 2, 0, 7); g.fill(); }
    g.fillStyle = "#f6b21a"; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
  }
  // pântanos (de onde saem as lesmas) e enfeites
  const base = (im, x, y, w) => { if (!pronta(IMG[im])) return; const i = IMG[im], h = w * i.naturalHeight / i.naturalWidth; g.drawImage(i, x - w / 2, y - h, w, h); };
  mp.pantanos.forEach(([col, r]) => base("pantano", cx(col), cy(r) + 26, 96));
  [...mp.decor].sort((a, b) => a.r - b.r).forEach(d => {
    const w = (d.img === "arvore" ? 84 : d.img === "pedras" ? 66 : 64) * d.s;
    g.fillStyle = "#0000002e"; g.beginPath(); g.ellipse(cx(d.c), cy(d.r) + 22, w * 0.38, 9, 0, 0, 7); g.fill();
    base(d.img, cx(d.c), cy(d.r) + 26, w);
  });
  return c;
}
let bgCache = null;

// ============================================================
//  Estado da partida
// ============================================================
let S = null, estado = "menu", pausado = false;

function novaPartida(mapaIdx, dif, infinito) {
  const mp = montarMapa(mapaIdx);
  S = {
    mp, mapaIdx, dif, infinito, D: DIFICULDADES[dif],
    sois: mp.M.sois, vidas: DIFICULDADES[dif].vidas, onda: 0, total: infinito ? Infinity : mp.M.ondas,
    t: 0, fila: [], inimigos: [], torres: [], projs: [], fx: [], parts: [], textos: [], voando: [], especiais: [],
    vel: 1, selLoja: null, selTorre: null, mirando: null, hover: null, recarga: { meteoro: 0, geada: 0, rolo: 0 },
    abates: 0, dano: 0, bonusPendente: 0, ondasLimpas: 0, tremor: 0, flashCasa: 0, uid: 0,
  };
  bgCache = null; pausado = false; estado = "jogo";
  montarLoja(); montarPoderes(); mostrarInfo(); fecharTela();
  Som.musica("calmo");
  banner(mp.M.nome, 2);
  atualizarHud(true);
}

// ---------- torres ----------
function statsDe(t) {
  const T = TORRES[t.id], s = { tipo: T.tipo, alvo: T.alvo, proj: T.proj };
  for (let i = 0; i < t.nivel; i++) Object.assign(s, T.niveis[i]);
  if (t.ramo >= 0) Object.assign(s, T.ramos[t.ramo].mods);
  delete s.custo; return s;
}
const torreEm = (c, r) => S.torres.find(t => t.c === c && t.r === r);
function podeColocar(id, c, r) {
  if (!dentro(c, r) || torreEm(c, r)) return false;
  const g = S.mp.grid[r][c];
  return TORRES[id].onde === "caminho" ? g === 1 : g === 0;
}
function colocar(id, c, r) {
  const T = TORRES[id];
  if (!torresLiberadas().includes(id)) return;
  if (S.sois < T.custo) { toast("Sóis insuficientes!"); som("erro"); return; }
  if (!podeColocar(id, c, r)) { toast(T.onde === "caminho" ? "Essa planta vai em cima do caminho" : "Não dá para plantar aí"); som("erro"); return; }
  const t = { id, c, r, x: cx(c), y: cy(r), nivel: 1, ramo: -1, cd: 0.3, modo: T.modo || 0, investido: T.custo, total: 0, anim: 0, face: 1, buff: 1, uid: ++S.uid };
  t.st = statsDe(t);
  if (id === "muralha") t.hp = t.st.hp;
  if (id === "bulbo") t.armar = t.st.armar;
  if (id === "cristal") t.cd = t.st.intervalo * 0.6;
  S.sois -= T.custo; S.torres.push(t);
  som("plantar"); poeira(t.x, t.y + 20);
  recalcBuffs();
  if (!ehToque || S.sois < T.custo) S.selLoja = S.sois >= T.custo && !ehToque ? id : null;
  if (!S.selLoja) atualizarLoja();
  atualizarHud(true);
}
function custoMelhoria(t) { const T = TORRES[t.id]; return t.nivel < 3 ? T.niveis[t.nivel].custo : null; }
function melhorar(t, ramo) {
  const T = TORRES[t.id];
  let custo;
  if (ramo == null) { custo = custoMelhoria(t); if (custo == null) return; }
  else { if (t.nivel < 3 || t.ramo >= 0) return; custo = T.ramos[ramo].custo; }
  if (S.sois < custo) { toast("Sóis insuficientes!"); som("erro"); return; }
  S.sois -= custo; t.investido += custo;
  const hpAntes = t.st.hp;
  if (ramo == null) t.nivel++; else t.ramo = ramo;
  t.st = statsDe(t);
  if (t.id === "muralha") t.hp += t.st.hp - hpAntes;
  t.anim = 0.4; som(ramo == null ? "escolher" : "desbloqueio"); brilho(t.x, t.y);
  recalcBuffs(); mostrarInfo(); atualizarHud(true);
}
function vender(t) {
  const v = Math.floor(t.investido * 0.7);
  S.sois += v; S.torres = S.torres.filter(o => o !== t);
  if (S.selTorre === t) S.selTorre = null;
  texto(t.x, t.y - 30, "+" + v, "#ffd34a"); som("pa"); poeira(t.x, t.y + 20);
  recalcBuffs(); mostrarInfo(); atualizarHud(true);
}
function recalcBuffs() {
  const auras = S.torres.filter(t => t.st.buff);
  S.torres.forEach(t => { t.buff = 1; auras.forEach(a => { if (a !== t && Math.hypot(a.x - t.x, a.y - t.y) <= a.st.alc * TILE + 1) t.buff = Math.max(t.buff, a.st.buff); }); });
}

// ---------- inimigos ----------
function criarInimigo(tipo, rota, d = 0, elite = false) {
  const E = INIMIGOS[tipo], hp = E.hp * escalaHp(Math.max(1, S.onda), S.mapaIdx, S.dif) * (elite ? 1.7 : 1);
  const ro = S.mp.rotas[rota], p = posEm(ro, d);
  const e = { tipo, E, rota, ro, d, hp, max: hp, escudo: (E.escudo || 0) * escalaHp(Math.max(1, S.onda), S.mapaIdx, S.dif), escudoMax: 0,
    x: p.x, y: p.y, face: p.dx > 0 ? -1 : 1, elite, lento: 0, lentoT: 0, cong: 0, atord: 0, veneno: 0, venenoT: 0, queima: 0, queimaT: 0, espalha: false,
    fragil: 1, fragilT: 0, pisca: 0, pulou: false, salto: 0, saltoCd: 3 + Math.random() * 2, morto: false, anim: Math.random() * 6, uid: ++S.uid };
  e.escudoMax = e.escudo;
  S.inimigos.push(e); return e;
}

function aplicarDano(e, dano, tipo, torre, op = {}) {
  if (e.morto || dano <= 0) return;
  if (e.fragilT > 0) dano *= e.fragil;
  if (tipo !== "puro" && e.escudo > 0) {
    e.escudo -= dano;
    if (e.escudo <= 0) { dano = -e.escudo; e.escudo = 0; som("escudoQuebra"); } else { dano = 0; som("escudo"); }
  }
  const arm = (e.E.armadura || 0) * (tipo === "fisico" ? 1 - (op.penetra || 0) : tipo === "explosao" ? 0.5 : 0);
  dano *= 1 - arm;
  if (dano <= 0) { e.pisca = 0.06; return; }
  e.hp -= dano; e.pisca = 0.08;
  if (torre) torre.total += dano;
  S.dano += dano;
  if (e.hp <= 0) morrer(e);
}

function morrer(e, engolido) {
  if (e.morto) return;
  e.morto = true; S.abates++;
  const ouro = Math.round(e.E.ouro * S.D.ouro * (1 + S.onda * 0.012) * (e.elite ? 2 : 1));
  S.sois += ouro; texto(e.x, e.y - e.E.tam * 0.6, "+" + ouro, "#ffd34a");
  if (!engolido) { som("lesmaMorre"); splat(e.x, e.y - 10, e.E.chefe ? 30 : 10, e.tipo === "besouro" ? "#5a4a8a" : "#7ec850"); }
  if (e.E.chefe) { S.tremor = 0.5; som("explosao"); }
  if (e.E.filhos) {
    som("filhotes");
    for (let i = 0; i < e.E.filhos; i++) { const f = criarInimigo("filhote", e.rota, Math.max(0, e.d - i * 14 + 20)); f.salto = 0.4; }
  }
  if (e.queimaT > 0 && e.espalha) S.inimigos.forEach(o => { if (!o.morto && !o.E.voa && Math.hypot(o.x - e.x, o.y - e.y) < TILE * 1.1) { o.queima = Math.max(o.queima, e.queima); o.queimaT = 3; o.espalha = true; } });
}

// ---------- ondas ----------
function chamarOnda() {
  if (estado !== "jogo" || S.onda >= S.total) return;
  const ativo = S.fila.length || S.inimigos.length;
  if (ativo) { const b = 8 + S.onda * 2; S.sois += b; texto(512, 140, `Chamada antecipada +${b} ☀`, "#ffd34a"); }
  S.onda++;
  const o = gerarOnda(S.mapaIdx, S.onda, S.infinito);
  const base = S.t + 0.5;
  o.eventos.forEach(ev => S.fila.push({ ...ev, t: base + ev.t, onda: S.onda }));
  S.fila.sort((a, b) => a.t - b.t);
  S.bonusPendente += 15 + S.onda * 4;
  som("corneta", o.chefe || o.horda);
  banner(o.chefe ? "⚠ CHEFE! Onda " + S.onda : o.horda ? "HORDA! Onda " + S.onda : "Onda " + S.onda, 1.6);
  Som.musica(o.chefe || o.horda ? "horda" : "batalha");
  atualizarHud(true);
}

function proximaOndaInfo() {
  if (S.onda >= S.total) return null;
  const o = gerarOnda(S.mapaIdx, S.onda + 1, S.infinito), cont = {};
  o.eventos.forEach(ev => cont[ev.tipo] = (cont[ev.tipo] || 0) + 1);
  return { cont, chefe: o.chefe, horda: o.horda };
}

// ============================================================
//  Atualização
// ============================================================
function atualizar(dt) {
  S.t += dt;
  for (const k2 in S.recarga) S.recarga[k2] = Math.max(0, S.recarga[k2] - dt);
  // nascimento
  while (S.fila.length && S.fila[0].t <= S.t) { const ev = S.fila.shift(); criarInimigo(ev.tipo, ev.rota, 0, ev.elite); }
  atualizarInimigos(dt);
  atualizarTorres(dt);
  atualizarProjs(dt);
  atualizarEspeciais(dt);
  atualizarFx(dt);
  S.inimigos = S.inimigos.filter(e => !e.morto);
  // fim da onda
  if (!S.fila.length && !S.inimigos.length && S.bonusPendente > 0) {
    const b = Math.round(S.bonusPendente * S.D.ouro);
    S.sois += b; S.bonusPendente = 0;
    texto(512, 150, `Onda vencida! +${b} ☀`, "#ffd34a");
    Som.musica("calmo"); som("gemaPega");
    if (S.onda >= S.total) return fimDeJogo(true);
    if (S.infinito) { const inf = infoMapa(S.mp.M.id); if (S.onda > inf.inf) { inf.inf = S.onda; salvar(); } }
    atualizarHud(true);
  }
}

function atualizarInimigos(dt) {
  for (const e of S.inimigos) {
    if (e.morto) continue;
    e.anim += dt; e.pisca = Math.max(0, e.pisca - dt);
    // efeitos que causam dano ao longo do tempo (ignoram armadura e escudo)
    if (e.venenoT > 0) { e.venenoT -= dt; aplicarDano(e, e.veneno * dt, "puro", e.venenoDe); if (Math.random() < dt * 6) S.parts.push(part(e.x, e.y - 20, "#8ae04a", 0, -30)); }
    if (e.queimaT > 0) { e.queimaT -= dt; aplicarDano(e, e.queima * dt, "puro", e.queimaDe); if (Math.random() < dt * 10) S.parts.push(part(e.x + (Math.random() - 0.5) * 20, e.y - 20, "#ff8a1a", 0, -50)); }
    if (e.morto) continue;
    e.lentoT -= dt; e.fragilT -= dt; e.cong -= dt; e.atord -= dt;
    let v = e.E.vel * TILE * (e.lentoT > 0 ? 1 - e.lento : 1);
    if (e.cong > 0 || e.atord > 0) v = 0;
    // saltos
    if (e.salto > 0) { e.salto -= dt; v *= 2.6; }
    else if (e.E.pula && v > 0) { e.saltoCd -= dt; if (e.saltoCd <= 0) { e.saltoCd = 4 + Math.random() * 2; e.salto = 0.45; som("pulo"); } }
    // muralha no caminho
    e.roendo = null;
    if (!e.E.voa && e.salto <= 0) {
      const pf = posEm(e.ro, e.d + TILE * 0.5), c = Math.floor(pf.x / TILE), r = Math.floor((pf.y - MAP_Y) / TILE);
      const mu = dentro(c, r) && S.torres.find(t => t.id === "muralha" && t.c === c && t.r === r);
      if (mu) {
        if (e.E.pula && !e.pulou) { e.pulou = true; e.salto = 0.6; e.d += TILE * 0.4; som("pulo"); }
        else {
          v = 0; e.roendo = mu;
          if (!(e.cong > 0 || e.atord > 0)) {
            mu.hp -= (18 + e.E.hp * 0.05) * (e.elite ? 1.5 : 1) * dt;
            if (Math.random() < dt * 3) som("mordida");
            if (mu.st.reflete) aplicarDano(e, mu.st.reflete * dt, "puro", mu);
            if (mu.hp <= 0) { S.torres = S.torres.filter(t => t !== mu); som("plantaMorre"); poeira(mu.x, mu.y + 20); if (S.selTorre === mu) { S.selTorre = null; mostrarInfo(); } recalcBuffs(); }
          }
        }
      }
    }
    e.d += v * dt;
    const p = posEm(e.ro, e.d);
    e.x = p.x; e.y = p.y;
    if (p.dx > 0) e.face = -1; else if (p.dx < 0) e.face = 1;
    if (e.d >= e.ro.len) { // chegou na casa
      e.morto = true; S.vidas -= e.E.vidas; S.flashCasa = 0.5; S.tremor = Math.max(S.tremor, 0.25);
      som("mordida"); atualizarHud(true);
      if (S.vidas <= 0) { S.vidas = 0; return fimDeJogo(false); }
    }
  }
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function alvosNoAlcance(t, alc, alvo) {
  const r = alc * TILE;
  return S.inimigos.filter(e => !e.morto && e.d > 4 && (alvo === "ambos" || !e.E.voa) && dist(e, t) <= r);
}
const MODOS = ["Primeiro", "Último", "Mais forte", "Mais perto"];
function ordenar(t, lista) {
  const m = t.modo;
  return lista.sort((a, b) =>
    m === 0 ? (b.d / b.ro.len) - (a.d / a.ro.len) :
    m === 1 ? (a.d / a.ro.len) - (b.d / b.ro.len) :
    m === 2 ? b.hp + b.escudo - (a.hp + a.escudo) : dist(a, t) - dist(b, t));
}

function atualizarTorres(dt) {
  const emOnda = S.fila.length > 0 || S.inimigos.length > 0;
  for (const t of [...S.torres]) {
    const s = t.st;
    t.anim = Math.max(0, t.anim - dt);
    t.cd -= dt;
    switch (t.id) {
      case "cristal":
        if (emOnda && t.cd <= 0) { t.cd = s.intervalo; t.anim = 0.35; solar(t.x, t.y - 40, s.sol); }
        break;
      case "muralha":
        if (s.regen) t.hp = Math.min(s.hp, t.hp + s.hp * s.regen * dt);
        break;
      case "espinho":
        if (t.cd <= 0) {
          t.cd = 1 / s.cad;
          let hit = false;
          S.inimigos.forEach(e => { if (!e.morto && !e.E.voa && e.salto <= 0 && dist(e, t) < TILE * 0.6) {
            hit = true; aplicarDano(e, s.dano * t.buff, s.tipo, t);
            if (s.veneno) { e.veneno = Math.max(e.veneno, s.veneno * t.buff); e.venenoT = s.venenoT; e.venenoDe = t; }
          } });
          if (hit) t.anim = 0.15;
        }
        break;
      case "bulbo":
        if (t.armar > 0) { t.armar -= dt; if (t.armar <= 0) som("armado"); break; }
        if (S.inimigos.some(e => !e.morto && !e.E.voa && dist(e, t) < TILE * 0.5)) {
          explodir(t.x, t.y, s.splash * TILE, s.dano * t.buff, "explosao", t, false);
          if (s.rearma) t.armar = s.rearma;
          else { S.torres = S.torres.filter(o => o !== t); if (S.selTorre === t) { S.selTorre = null; mostrarInfo(); } }
        }
        break;
      case "boca":
        if (t.mast > 0) {
          t.mast -= dt;
          if (s.acido && t.cd <= 0) {
            const a = ordenar(t, alvosNoAlcance(t, s.alcAcido, "chao"))[0];
            if (a) { t.cd = 1; t.face = a.x < t.x ? -1 : 1; tiro(t, a, { dano: s.acido * t.buff, tipo: "puro", img: "esporo", esc: 22, cor: "#9be04a" }); }
          }
          break;
        }
        if (t.cd <= 0) {
          const a = ordenar(t, alvosNoAlcance(t, s.alc, "chao"))[0];
          if (a) {
            t.face = a.x < t.x ? -1 : 1; t.anim = 0.4;
            if (a.E.chefe) { aplicarDano(a, s.dano * t.buff, "puro", t); t.cd = s.mastigar * 0.4; som("mordida"); }
            else { t.total += a.hp; morrer(a, true); t.mast = s.mastigar; t.cd = 0; som("engolir"); splat(a.x, a.y - 10, 6, "#7ec850"); }
          }
        }
        break;
      case "gelo":
        if (s.area) {
          if (t.cd <= 0) {
            const lista = alvosNoAlcance(t, s.alc, s.alvo);
            if (lista.length) {
              t.cd = 1 / s.cad; t.anim = 0.25; som("splatGelo");
              S.fx.push({ tipo: "anel", x: t.x, y: t.y, r: s.alc * TILE, t: 0, max: 0.5, cor: "#bfefff" });
              lista.forEach(e => { aplicarDano(e, s.dano * t.buff, s.tipo, t); gelar(e, s); });
            }
          }
          break;
        }
        atirador(t, s); break;
      case "cogumelo":
        if (t.cd <= 0) {
          const lista = alvosNoAlcance(t, s.alc, "chao");
          if (lista.length) {
            t.cd = 1 / s.cad; t.anim = 0.3; som("esporo");
            for (let i = 0; i < 6; i++) { const a = Math.random() * 7, rr = Math.random() * s.alc * TILE; S.parts.push(part(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr * 0.8, "#b99be0", 0, -12, 0.9, 7)); }
            lista.forEach(e => {
              e.veneno = Math.max(e.veneno, s.dano * t.buff); e.venenoT = s.venenoT; e.venenoDe = t;
              if (s.lento) { e.lento = Math.max(e.lento, s.lento); e.lentoT = s.lentoT; }
              if (s.atordoa && !e.E.chefe && Math.random() < s.chance) e.atord = s.atordoa;
            });
          }
        }
        break;
      case "pimenta":
        if (t.cd <= 0) {
          let lista = ordenar(t, alvosNoAlcance(t, s.alc, "chao"));
          if (lista.length) {
            t.cd = 1 / s.cad; t.anim = 0.1;
            if (!s.area) lista = [lista[0]];
            t.face = lista[0].x < t.x ? -1 : 1;
            lista.forEach(e => {
              aplicarDano(e, s.dano * t.buff, "puro", t);
              e.queima = Math.max(e.queima, s.queima * t.buff); e.queimaT = s.queimaT; e.queimaDe = t; if (s.espalha) e.espalha = true;
              for (let i = 0; i < 2; i++) { const f = Math.random(); S.parts.push(part(t.x + (e.x - t.x) * f, t.y - 24 + (e.y - 14 - t.y + 24) * f, Math.random() < 0.5 ? "#ff6a1a" : "#ffd23a", (Math.random() - 0.5) * 40, -30, 0.35, 6)); }
            });
            if (Math.random() < 0.15) som("pavio");
          }
        }
        break;
      default: atirador(t, s);
    }
  }
}

function gelar(e, s) {
  if (s.lento) { e.lento = Math.max(e.lento, s.lento); e.lentoT = Math.max(e.lentoT, s.lentoT); }
  if (s.congela && !e.E.chefe && Math.random() < s.congela) e.cong = 1.2;
  if (s.fragil) { e.fragil = s.fragil; e.fragilT = 3; }
}

// torres que disparam projéteis
function atirador(t, s) {
  if (t.cd > 0) return;
  const lista = ordenar(t, alvosNoAlcance(t, s.alc, s.alvo));
  if (!lista.length) return;
  t.cd = 1 / s.cad; t.anim = 0.15;
  const n = s.alvos || 1;
  t.face = lista[0].x < t.x ? -1 : 1;
  for (let i = 0; i < Math.min(n, lista.length); i++) {
    const a = lista[i];
    let dano = s.dano * t.buff, crit = false;
    if (s.bonusAr && a.E.voa) dano *= s.bonusAr;
    if (s.crit && Math.random() < s.crit) { dano *= 3; crit = true; }
    if (t.id === "catapulta") arremesso(t, a, s, dano);
    else tiro(t, a, { dano, tipo: s.tipo, img: s.proj, esc: t.id === "dupla" ? 26 : 20, perfura: s.perfura, penetra: s.penetra, gelo: t.id === "gelo" ? s : null, crit, atordoa: s.atordoa });
  }
  if (TORRES[t.id].som) som(TORRES[t.id].som);
}

function tiro(t, alvo, o) {
  const ang = Math.atan2(alvo.y - 16 - (t.y - 30), alvo.x - t.x);
  S.projs.push({ x: t.x + t.face * 16, y: t.y - 30, alvo, tx: alvo.x, ty: alvo.y - 16, vx: Math.cos(ang), vy: Math.sin(ang), vel: o.perfura ? 640 : 520, torre: t, vida: 1.4, hits: new Set(), ...o });
}
function arremesso(t, alvo, s, dano) {
  const dur = 0.5 + dist(t, alvo) / 900;
  // mira à frente do alvo, onde ele estará quando a abóbora cair
  const vel = (alvo.cong > 0 || alvo.atord > 0 || alvo.roendo) ? 0 : alvo.E.vel * TILE * (alvo.lentoT > 0 ? 1 - alvo.lento : 1);
  const p = posEm(alvo.ro, alvo.d + vel * dur);
  S.projs.push({ arco: true, x0: t.x, y0: t.y - 40, tx: p.x, ty: p.y, t: 0, dur, dano, s, torre: t, img: "abobora", esc: 30 * (s.projEsc || 1) });
}

function explodir(x, y, raio, dano, tipo, torre, aereo) {
  S.fx.push({ tipo: "explosao", x, y, r: raio, t: 0, max: 0.45 });
  som(raio > TILE * 1.4 ? "explosao" : "splat");
  if (raio > TILE * 1.4) S.tremor = Math.max(S.tremor, 0.2);
  S.inimigos.forEach(e => { if (!e.morto && (aereo || !e.E.voa) && Math.hypot(e.x - x, e.y - y) <= raio + e.E.tam * 0.3) aplicarDano(e, dano, tipo, torre); });
}

function atualizarProjs(dt) {
  for (const p of S.projs) {
    if (p.arco) {
      p.t += dt;
      if (p.t >= p.dur) {
        p.fim = true;
        explodir(p.tx, p.ty, p.s.splash * TILE, p.dano, "explosao", p.torre, false);
        if (p.s.frag) for (let i = 0; i < p.s.frag; i++) {
          const a = i / p.s.frag * Math.PI * 2 + Math.random();
          const fx = p.tx + Math.cos(a) * TILE * 0.9, fy = p.ty + Math.sin(a) * TILE * 0.7;
          setTimeout(() => S && explodir(fx, fy, p.s.splash * TILE * 0.7, p.dano * 0.5, "explosao", p.torre, false), 120 + i * 60);
        }
      }
      continue;
    }
    p.vida -= dt;
    if (p.perfura) { // segue reto e atravessa
      p.x += p.vx * p.vel * dt; p.y += p.vy * p.vel * dt;
      for (const e of S.inimigos) if (!e.morto && !p.hits.has(e) && Math.hypot(e.x - p.x, e.y - 16 - p.y) < e.E.tam * 0.45) {
        p.hits.add(e); aplicarDano(e, p.dano, p.tipo, p.torre, { penetra: p.penetra }); splat(p.x, p.y, 3, "#9be04a");
        if (p.hits.size >= p.perfura) { p.fim = true; break; }
      }
      if (p.vida <= 0 || p.x < -20 || p.x > W + 20 || p.y < MAP_Y - 20 || p.y > H + 20) p.fim = true;
      continue;
    }
    if (!p.alvo.morto) { p.tx = p.alvo.x; p.ty = p.alvo.y - (p.alvo.E.voa ? 34 : 16); }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), passo = p.vel * dt;
    if (d <= passo + 4) {
      p.fim = true;
      if (!p.alvo.morto) {
        aplicarDano(p.alvo, p.dano, p.tipo, p.torre);
        if (p.gelo) { gelar(p.alvo, p.gelo); som("splatGelo"); }
        if (p.atordoa && !p.alvo.E.chefe) p.alvo.atord = p.atordoa;
        if (p.crit) texto(p.tx, p.ty - 20, "CRÍTICO!", "#ff5a3a");
      }
      splat(p.tx, p.ty, 3, p.gelo ? "#bfefff" : p.cor || "#9be04a");
    } else { p.x += dx / d * passo; p.y += dy / d * passo; }
    if (p.vida <= 0) p.fim = true;
  }
  S.projs = S.projs.filter(p => !p.fim);
}

// ---------- poderes ----------
function usarPoder(id, x, y) {
  if (S.recarga[id] > 0) return;
  const mult = 1 + S.onda * 0.06;
  if (id === "meteoro") {
    if (x == null) { S.mirando = S.mirando === "meteoro" ? null : "meteoro"; S.selLoja = null; atualizarLoja(); montarPoderes(); if (S.mirando) toast("Toque no mapa para lançar a abóbora"); return; }
    S.especiais.push({ tipo: "meteoro", x, y, t: 0, dano: 450 * mult });
    S.mirando = null; som("arremesso");
  } else if (id === "geada") {
    S.inimigos.forEach(e => { if (e.E.chefe) { e.lento = 0.6; e.lentoT = 3; } else e.cong = 3; });
    S.fx.push({ tipo: "geada", t: 0, max: 1 }); som("splatGelo"); som("tiroGelo");
  } else if (id === "rolo") {
    S.mp.rotas.forEach(ro => S.especiais.push({ tipo: "rolo", ro, d: ro.len, hits: new Set(), dano: 260 * mult }));
    som("rolo");
  }
  S.recarga[id] = PODERES[id].recarga;
  montarPoderes();
}
function atualizarEspeciais(dt) {
  for (const sp of S.especiais) {
    if (sp.tipo === "meteoro") {
      sp.t += dt;
      if (sp.t >= 0.7) { sp.fim = true; explodir(sp.x, sp.y, TILE * 1.6, sp.dano, "explosao", null, true); S.tremor = 0.35; }
    } else if (sp.tipo === "rolo") {
      sp.d -= TILE * 7 * dt;
      const p = posEm(sp.ro, sp.d); sp.x = p.x; sp.y = p.y; sp.face = p.dx > 0 ? 1 : -1;
      S.inimigos.forEach(e => { if (!e.morto && !e.E.voa && !sp.hits.has(e) && Math.hypot(e.x - sp.x, e.y - sp.y) < TILE * 0.6) { sp.hits.add(e); aplicarDano(e, sp.dano, "explosao", null); splat(e.x, e.y - 10, 8, "#7ec850"); } });
      if (sp.d <= 0) sp.fim = true;
    }
  }
  S.especiais = S.especiais.filter(s => !s.fim);
}

// ---------- efeitos visuais ----------
function part(x, y, cor, vx, vy, vida = 0.6, tam = 4) { return { x, y, vx, vy, cor, t: vida, max: vida, tam }; }
function splat(x, y, n, cor) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 40 + Math.random() * 120; S.parts.push(part(x, y, cor, Math.cos(a) * v, Math.sin(a) * v - 40, 0.5, 3 + Math.random() * 3)); } }
function poeira(x, y) { for (let i = 0; i < 10; i++) { const a = Math.random() * 7; S.parts.push(part(x, y, "#c9a26a", Math.cos(a) * 60, Math.sin(a) * 20 - 20, 0.5, 5)); } }
function brilho(x, y) { for (let i = 0; i < 16; i++) { const a = i / 16 * 7; S.parts.push(part(x, y - 30, "#fff3a0", Math.cos(a) * 110, Math.sin(a) * 110, 0.6, 4)); } }
function texto(x, y, txt, cor) { S.textos.push({ x, y, txt, cor, t: 1.1 }); }
function solar(x, y, val) { S.voando.push({ x, y, x0: x, y0: y, t: 0, val }); som("gema"); }
function atualizarFx(dt) {
  S.parts.forEach(p => { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; });
  S.parts = S.parts.filter(p => p.t > 0);
  if (S.parts.length > 600) S.parts.splice(0, S.parts.length - 600);
  S.textos.forEach(t => { t.t -= dt; t.y -= 30 * dt; });
  S.textos = S.textos.filter(t => t.t > 0);
  S.fx.forEach(f => f.t += dt); S.fx = S.fx.filter(f => f.t < f.max);
  for (const v of S.voando) { // sóis voam até o contador
    v.t += dt;
    const f = Math.min(1, Math.max(0, (v.t - 0.5) / 0.6)), e = f * f;
    v.x = v.x0 + (40 - v.x0) * e; v.y = v.y0 - Math.sin(Math.min(1, v.t / 0.5) * Math.PI / 2) * 20 + (60 - v.y0 + 20) * e;
    if (f >= 1) { v.fim = true; S.sois += v.val; som("gemaPega"); atualizarHud(true); }
  }
  S.voando = S.voando.filter(v => !v.fim);
  S.tremor = Math.max(0, S.tremor - dt); S.flashCasa = Math.max(0, S.flashCasa - dt);
}

// ============================================================
//  Desenho
// ============================================================
function desenhar() {
  ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
  ctx.fillStyle = "#16261a"; ctx.fillRect(0, 0, W, H);
  if (!S) return;
  const mp = S.mp, tempo = S.t;
  if (!bgCache || bgCache.esc !== k * dpr) { bgCache = desenharCenario(mp, k * dpr); bgCache.esc = k * dpr; }
  ctx.save();
  if (S.tremor > 0) ctx.translate((Math.random() - 0.5) * 10 * S.tremor, (Math.random() - 0.5) * 10 * S.tremor);
  ctx.drawImage(bgCache, 0, MAP_Y, W, ROWS * TILE);

  // casas válidas ao escolher uma planta
  const sel = S.selLoja;
  if (sel) {
    const caminho = TORRES[sel].onde === "caminho";
    ctx.fillStyle = caminho ? "#ffe9a033" : "#ffffff22";
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (podeColocar(sel, c, r)) { ctx.beginPath(); ctx.roundRect(c * TILE + 4, MAP_Y + r * TILE + 4, TILE - 8, TILE - 8, 8); ctx.fill(); }
  }
  // alcance da torre selecionada
  if (S.selTorre) { const t = S.selTorre; anelAlcance(t.x, t.y, t.st.alc || 0.5, "#ffffff"); if (t.st.alcAcido) anelAlcance(t.x, t.y, t.st.alcAcido, "#9be04a"); }

  // plantas no caminho ficam por baixo
  S.torres.filter(t => TORRES[t.id].onde === "caminho" && t.id !== "muralha").forEach(t => desenharTorre(t, tempo));
  // resto, ordenado por altura para dar profundidade
  const objs = [...S.torres.filter(t => TORRES[t.id].onde !== "caminho" || t.id === "muralha").map(t => ({ y: t.y, f: () => desenharTorre(t, tempo) })),
    ...S.inimigos.filter(e => !e.E.voa).map(e => ({ y: e.y, f: () => desenharInimigo(e) })),
    ...S.mp.decor.length ? [] : []];
  S.especiais.filter(s => s.tipo === "rolo").forEach(s => objs.push({ y: s.y, f: () => spr(IMG.rolo, s.x, s.y + 22, 70, s.face < 0) }));
  objs.sort((a, b) => a.y - b.y).forEach(o => o.f());
  // casa por cima (as lesmas entram nela)
  const [hc, hr] = mp.casa;
  ctx.save();
  if (S.flashCasa > 0) { ctx.shadowColor = "#f00"; ctx.shadowBlur = 30 * S.flashCasa * 2; }
  spr(IMG.casa, cx(hc), cy(hr) + 30, 92);
  ctx.restore();
  // voadores
  S.inimigos.filter(e => e.E.voa).forEach(desenharInimigo);
  // projéteis
  for (const p of S.projs) {
    if (p.arco) {
      const f = p.t / p.dur, x = p.x0 + (p.tx - p.x0) * f, y = p.y0 + (p.ty - p.y0) * f - Math.sin(f * Math.PI) * (80 + p.dur * 60);
      ctx.fillStyle = "#0003"; ctx.beginPath(); ctx.ellipse(p.x0 + (p.tx - p.x0) * f, p.y0 + 40 + (p.ty - p.y0) * f, 10, 4, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(x, y); ctx.rotate(f * 8); spr(IMG.abobora, 0, p.esc / 2, p.esc); ctx.restore();
    } else if (pronta(IMG[p.img])) { ctx.save(); ctx.translate(p.x, p.y); spr(IMG[p.img], 0, p.esc / 2, p.esc); ctx.restore(); }
    else { ctx.fillStyle = "#7c3"; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fill(); }
  }
  // meteoro caindo
  S.especiais.filter(s => s.tipo === "meteoro").forEach(s => {
    const f = s.t / 0.7;
    ctx.strokeStyle = "#ff5a3a"; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.ellipse(s.x, s.y, TILE * 1.6, TILE * 1.1, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    spr(IMG.abobora, s.x + (1 - f) * 200, s.y - (1 - f) * 600, 70 + f * 20);
  });
  // efeitos
  for (const f of S.fx) {
    const a = 1 - f.t / f.max;
    if (f.tipo === "explosao") spr(IMG.explosao, f.x, f.y + f.r * 0.9, f.r * 2.2 * (0.6 + 0.5 * f.t / f.max), false, a);
    else if (f.tipo === "anel") { ctx.strokeStyle = f.cor; ctx.globalAlpha = a; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (f.t / f.max), f.r * 0.8 * (f.t / f.max), 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    else if (f.tipo === "geada") { ctx.fillStyle = `rgba(190,235,255,${0.45 * a})`; ctx.fillRect(0, MAP_Y, W, ROWS * TILE); }
  }
  for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.t / p.max); ctx.fillStyle = p.cor; ctx.beginPath(); ctx.arc(p.x, p.y, p.tam, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // prévia de onde vai plantar
  if (S.hover && (sel || S.mirando)) {
    const { c, r, x, y } = S.hover;
    if (S.mirando) {
      ctx.strokeStyle = "#ff5a3a"; ctx.fillStyle = "#ff5a3a22"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y, TILE * 1.6, TILE * 1.1, 0, 0, 7); ctx.fill(); ctx.stroke();
    } else if (dentro(c, r)) {
      const ok = podeColocar(sel, c, r) && S.sois >= TORRES[sel].custo;
      ctx.fillStyle = ok ? "#7f7a" : "#f449";
      ctx.beginPath(); ctx.roundRect(c * TILE + 2, MAP_Y + r * TILE + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      const st = statsDe({ id: sel, nivel: 1, ramo: -1 });
      if (st.alc) anelAlcance(cx(c), cy(r), st.alc, ok ? "#ffffff" : "#ff6a6a");
      ctx.globalAlpha = 0.65; desenharSprTorre(sel, cx(c), cy(r), 0, 1); ctx.globalAlpha = 1;
    }
  }
  // sóis voando para o contador
  S.voando.forEach(v => { ctx.save(); ctx.shadowColor = "#fd4"; ctx.shadowBlur = 16; spr(IMG.gema, v.x, v.y + 16, 34); ctx.restore(); });
  // textos
  ctx.textAlign = "center"; ctx.font = `bold 18px ${FONTE}`;
  for (const t of S.textos) { ctx.globalAlpha = Math.min(1, t.t * 2); ctx.lineWidth = 4; ctx.strokeStyle = "#000a"; ctx.strokeText(t.txt, t.x, t.y); ctx.fillStyle = t.cor; ctx.fillText(t.txt, t.x, t.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (pausado && estado === "jogo" && $("tela").classList.contains("hide")) {
    ctx.fillStyle = "#0008"; ctx.fillRect(0, MAP_Y, W, H - MAP_Y);
    ctx.fillStyle = "#fff"; ctx.font = `bold 44px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText("PAUSADO", W / 2, H / 2);
  }
}

function anelAlcance(x, y, alc, cor) {
  ctx.fillStyle = cor + "18"; ctx.strokeStyle = cor + "aa"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, alc * TILE, 0, 7); ctx.fill(); ctx.stroke();
}

function desenharSprTorre(id, x, y, tempo, face, t) {
  const tam = { muralha: 60, espinho: 56, bulbo: 42, cristal: 54, boca: 62, catapulta: 60, dupla: 58, tripla: 60 }[id] || 56;
  let sx = 1, sy = 1;
  if (t) {
    const resp = Math.sin(tempo * 3 + t.x * 0.05) * 0.03; sx -= resp; sy += resp;
    if (t.anim > 0) { sx *= 1.1; sy *= 0.9; }
    if (t.id === "boca" && t.mast > 0) { const m = Math.sin(tempo * 12) * 0.08; sx *= 1.1 + m; sy *= 0.85 - m; }
  }
  let im = IMG[id];
  if (t && t.id === "bulbo" && t.armar > 0) im = tinto("bulbo", "#00000066");
  ctx.save(); ctx.translate(x, y + 24); ctx.scale(sx * (face < 0 ? -1 : 1), sy);
  if (t && id === "cristal" && t.cd < 1.5) { ctx.shadowColor = "#ffd84a"; ctx.shadowBlur = 18; }
  if (t && id === "bulbo" && !(t.armar > 0)) { ctx.shadowColor = "#f42"; ctx.shadowBlur = 10 + Math.sin(tempo * 9) * 8; }
  const base = IMG[id], prop = pronta(base) ? Math.min(1, base.naturalWidth / base.naturalHeight) : 1; // cabe numa caixa tam x tam
  spr(im, 0, 0, tam * prop);
  ctx.restore();
}

function desenharTorre(t, tempo) {
  const caminho = TORRES[t.id].onde === "caminho";
  if (!caminho) {
    ctx.fillStyle = "#00000038"; ctx.beginPath(); ctx.ellipse(t.x, t.y + 22, 24, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#8a7a62"; ctx.beginPath(); ctx.ellipse(t.x, t.y + 19, 22, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#a99878"; ctx.beginPath(); ctx.ellipse(t.x, t.y + 17, 19, 6, 0, 0, 7); ctx.fill();
  }
  if (t.buff > 1) { ctx.fillStyle = "#ffd84a33"; ctx.beginPath(); ctx.ellipse(t.x, t.y + 18, 28, 11, 0, 0, 7); ctx.fill(); }
  if (S.selTorre === t) { ctx.strokeStyle = "#ffd700"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(t.x, t.y + 18, 28, 11, 0, 0, 7); ctx.stroke(); }
  desenharSprTorre(t.id, t.x, t.y, tempo, t.face, t);
  // nível e ramo
  if (t.nivel > 1 || t.ramo >= 0) {
    ctx.font = `bold 11px ${FONTE}`; ctx.textAlign = "center";
    const txt = t.ramo >= 0 ? (t.ramo === 0 ? "A" : "B") : "★".repeat(t.nivel - 1);
    ctx.fillStyle = "#000a"; ctx.beginPath(); ctx.roundRect(t.x - 14, t.y + 22, 28, 13, 6); ctx.fill();
    ctx.fillStyle = t.ramo >= 0 ? "#ff9a3a" : "#ffd700"; ctx.fillText(txt, t.x, t.y + 32);
  }
  if (t.id === "muralha" && t.hp < t.st.hp) barra(t.x, t.y - 38, 40, t.hp / t.st.hp, "#e0c040");
  if (t.id === "boca" && t.mast > 0) barra(t.x, t.y - 40, 36, 1 - t.mast / t.st.mastigar, "#c070ff");
}

function barra(x, y, w, f, cor) {
  ctx.fillStyle = "#000a"; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
  ctx.fillStyle = cor; ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 4);
}

function desenharInimigo(e) {
  const E = e.E, tam = E.tam * (e.elite ? 1.15 : 1);
  const voo = E.voa ? 30 + Math.sin(e.anim * 4) * 4 : 0;
  const pulo = e.salto > 0 ? Math.sin(Math.min(1, e.salto / 0.6) * Math.PI) * 26 : 0;
  ctx.fillStyle = "#0000003a"; ctx.beginPath(); ctx.ellipse(e.x, e.y + 16, tam * 0.36, tam * 0.12, 0, 0, 7); ctx.fill();
  if (e.elite) { ctx.fillStyle = "#ffd70044"; ctx.beginPath(); ctx.ellipse(e.x, e.y + 14, tam * 0.5, tam * 0.18, 0, 0, 7); ctx.fill(); }
  let im = IMG[e.tipo];
  if (e.pisca > 0) im = tinto(e.tipo, "#ffffff99");
  else if (e.cong > 0) im = tinto(e.tipo, "#9fe4ffaa");
  else if (e.atord > 0) im = tinto(e.tipo, "#c8a0ff88");
  else if (e.queimaT > 0) im = tinto(e.tipo, "#ff6a1a55");
  else if (e.lentoT > 0) im = tinto(e.tipo, "#7fd0ff66");
  else if (e.venenoT > 0) im = tinto(e.tipo, "#7ee04a55");
  else if (e.elite) im = tinto(e.tipo, "#ffd70033");
  const anda = e.cong > 0 || e.atord > 0 ? 0 : Math.sin(e.anim * 7) * 0.05;
  ctx.save(); ctx.translate(e.x, e.y + 18 - voo - pulo); ctx.scale(1 + anda, 1 - anda); spr(im, 0, 0, tam, e.face < 0); ctx.restore();
  // vida e escudo
  const by = e.y + 18 - voo - pulo - tam * 0.95 - 4, bw = Math.max(26, tam * 0.6);
  if (e.hp < e.max || e.escudo > 0 || E.chefe) {
    barra(e.x, by, bw, e.hp / e.max, E.chefe ? "#ff4a3a" : e.hp / e.max > 0.5 ? "#5fe04a" : "#f0b030");
    if (e.escudo > 0) barra(e.x, by - 6, bw, e.escudo / e.escudoMax, "#b0c4d8");
  }
  if (e.atord > 0) { ctx.fillStyle = "#ffe95a"; ctx.font = `bold 14px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText("✦ ✦", e.x, by - 8); }
  if (e.elite) { ctx.fillStyle = "#ffd700"; ctx.font = `bold 13px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText("♛", e.x, by - (e.escudo > 0 ? 9 : 3)); }
}

// ============================================================
//  Entrada (mouse, toque e teclado)
// ============================================================
function ptMapa(ev) {
  const r = cv.getBoundingClientRect();
  const x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H;
  return { x, y, c: Math.floor(x / TILE), r: Math.floor((y - MAP_Y) / TILE) };
}
cv.addEventListener("pointermove", ev => { if (S) S.hover = ptMapa(ev); });
cv.addEventListener("pointerleave", () => { if (S && !ehToque) S.hover = null; });
cv.addEventListener("contextmenu", ev => { ev.preventDefault(); cancelar(); });
cv.addEventListener("pointerdown", ev => {
  Som.init();
  if (!S || estado !== "jogo") return;
  if (pausado) { alternarPausa(); return; }
  const p = ptMapa(ev); S.hover = p;
  if (p.y < MAP_Y) return;
  if (S.mirando) { usarPoder(S.mirando, p.x, p.y); return; }
  if (S.selLoja) { colocar(S.selLoja, p.c, p.r); return; }
  const t = dentro(p.c, p.r) && torreEm(p.c, p.r);
  S.selTorre = t || null;
  if (t) som("clique");
  mostrarInfo();
});
function cancelar() { if (!S) return; S.selLoja = null; S.selTorre = null; S.mirando = null; atualizarLoja(); montarPoderes(); mostrarInfo(); }

addEventListener("keydown", ev => {
  Som.init();
  const key = ev.key.toLowerCase();
  if (key === "f") return telaCheia();
  if (key === "m") { Som.alternarMusica(); return; }
  if (!S || estado !== "jogo") return;
  if (key === "escape") { if (S.selLoja || S.selTorre || S.mirando) cancelar(); else alternarPausa(); return; }
  if (key === "p") return alternarPausa();
  if (pausado) return;
  if (key === " ") { ev.preventDefault(); return chamarOnda(); }
  if (key === "v") return trocarVel();
  if (key === "q") return usarPoder("meteoro");
  if (key === "w" && poderLiberado("geada")) return usarPoder("geada");
  if (key === "e" && poderLiberado("rolo")) return usarPoder("rolo");
  const n = "1234567890-=".indexOf(key);
  if (n >= 0 && ORDEM_TORRES[n]) return escolherLoja(ORDEM_TORRES[n]);
  if (S.selTorre) {
    if (key === "u") melhorar(S.selTorre);
    if (key === "delete" || key === "backspace") vender(S.selTorre);
    if (key === "t") { S.selTorre.modo = (S.selTorre.modo + 1) % 4; mostrarInfo(); }
  }
});

// ============================================================
//  Interface (HTML)
// ============================================================
const fmt = n => Math.floor(n).toLocaleString("pt-BR");
const sol = n => `<img src="assets/gema.png" style="height:1.1em;vertical-align:-3px">${fmt(n)}`;
const imgT = (id, cls = "") => `<img src="assets/${id}.png" class="${cls}" alt="">`;
let toastT = 0, bannerT = 0;
function toast(msg) { const el = $("toast"); el.textContent = msg; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => el.style.opacity = 0, 1600); }
function banner(msg, s) { const el = $("banner"); el.textContent = msg; el.style.opacity = 1; clearTimeout(bannerT); bannerT = setTimeout(() => el.style.opacity = 0, s * 1000); }

function montarLoja() {
  const lib = torresLiberadas();
  $("loja").innerHTML = ORDEM_TORRES.map((id, i) => {
    const T = TORRES[id], ok = lib.includes(id);
    return `<div class="carta ${ok ? "" : "trancada"}" data-id="${id}" data-custo="${T.custo}">${ehToque ? "" : `<span class="tecla">${"1234567890-="[i]}</span>`}
      ${imgT(id)}<b>${ok ? T.nome : "???"}</b><span>☀${T.custo}</span></div>`;
  }).join("");
  $("loja").querySelectorAll(".carta").forEach(el => el.onclick = () => { Som.init(); escolherLoja(el.dataset.id); });
  atualizarLoja();
}
function escolherLoja(id) {
  if (!torresLiberadas().includes(id)) { toast("Vença mais mapas para liberar"); som("erro"); return; }
  S.selLoja = S.selLoja === id ? null : id; S.selTorre = null; S.mirando = null;
  som("clique"); atualizarLoja(); montarPoderes(); mostrarInfo();
}
function atualizarLoja() {
  if (!S) return;
  $("loja").querySelectorAll(".carta").forEach(el => {
    el.classList.toggle("sel", el.dataset.id === S.selLoja);
    el.classList.toggle("caro", +el.dataset.custo > S.sois);
  });
}

const poderLiberado = id => PODERES[id].libera <= vencidos();
function montarPoderes() {
  const icone = { meteoro: "abobora", geada: "tiro_gelo", rolo: "rolo" };
  $("poderes").innerHTML = Object.keys(PODERES).map(id => {
    const P = PODERES[id], ok = poderLiberado(id);
    return `<button class="poder ${S && S.mirando === id ? "mirando" : ""}" data-p="${id}" ${ok ? "" : "disabled"} title="${P.nome}: ${P.desc}">
      ${imgT(icone[id])}${ok ? P.nome : "🔒"}<div class="cd"></div><div class="cdt"></div></button>`;
  }).join("");
  $("poderes").querySelectorAll(".poder").forEach(el => el.onclick = () => { Som.init(); if (S && !pausado) usarPoder(el.dataset.p); });
  atualizarPoderes();
}
function atualizarPoderes() {
  if (!S) return;
  $("poderes").querySelectorAll(".poder").forEach(el => {
    const id = el.dataset.p, r = S.recarga[id], P = PODERES[id];
    el.querySelector(".cd").style.height = (r / P.recarga * 100) + "%";
    el.querySelector(".cdt").textContent = r > 0 ? Math.ceil(r) : "";
  });
}

function linhaStats(s, prox) {
  const itens = [];
  const add = (rot, chave, f = v => +v.toFixed(1)) => { if (s[chave] == null && (!prox || prox[chave] == null)) return;
    const v = s[chave], pv = prox && prox[chave] != null && prox[chave] !== v ? prox[chave] : null;
    itens.push(`<div>${rot}<b>${v != null ? f(v) : "–"}${pv != null ? ` <span class="up">→${f(pv)}</span>` : ""}</b></div>`); };
  add("Dano", "dano", v => Math.round(v)); add("Por seg.", "cad"); add("Alcance", "alc"); add("Área", "splash");
  add("Alvos", "alvos"); add("Lentidão", "lento", v => Math.round(v * 100) + "%"); add("Queima/s", "queima", v => Math.round(v));
  add("Veneno/s", "veneno", v => Math.round(v)); add("Sóis", "sol"); add("A cada", "intervalo", v => v + "s"); add("Vida", "hp", v => fmt(v));
  add("Mastigar", "mastigar", v => v + "s"); add("Armar", "armar", v => v + "s"); add("Ácido", "acido");
  return `<div class="stats">${itens.join("")}</div>`;
}

function mostrarInfo() {
  const el = $("info");
  if (!S) { el.innerHTML = ""; return; }
  const t = S.selTorre;
  if (t) {
    const T = TORRES[t.id], s = t.st, cm = custoMelhoria(t);
    const prox = cm != null ? statsDe({ ...t, nivel: t.nivel + 1 }) : null;
    let botoes = "";
    if (cm != null) botoes += `<button data-a="up" data-custo="${cm}">⬆ Melhorar para nível ${t.nivel + 1} — ☀${cm}</button>`;
    else if (t.ramo < 0) botoes += T.ramos.map((rm, i) => `<button class="ouro" data-a="ramo${i}" data-custo="${rm.custo}">${rm.nome} — ☀${rm.custo}<small>${rm.desc}</small></button>`).join("");
    else botoes += `<p class="up">✔ Especialização: <b>${T.ramos[t.ramo].nome}</b></p>`;
    const mira = T.alvo !== "nenhum" && T.onde !== "caminho" ? `<button class="cinza" data-a="modo">🎯 Mira: ${MODOS[t.modo]}</button>` : "";
    el.innerHTML = `<div class="tit">${imgT(t.id)}<div><b>${T.nome}</b><small>Nível ${t.nivel}${t.ramo >= 0 ? " · " + T.ramos[t.ramo].nome : ""}</small>
        <div class="pips">${"★".repeat(t.nivel)}${"☆".repeat(3 - t.nivel)}${t.ramo >= 0 ? " ✦" : ""}</div></div></div>
      ${linhaStats(s, prox)}
      ${t.id === "muralha" ? `<p>Vida atual: <b>${fmt(t.hp)}</b></p>` : ""}
      ${t.buff > 1 ? `<p class="up">☀ Aura Solar: +${Math.round((t.buff - 1) * 100)}% de dano</p>` : ""}
      ${T.alvo !== "nenhum" ? `<p>Dano causado: <b>${fmt(t.total)}</b></p>` : ""}
      ${botoes}${mira}
      <button class="vermelho" data-a="vender">💰 Vender — ☀${fmt(t.investido * 0.7)}</button>`;
    el.querySelectorAll("button").forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === "up") melhorar(t);
      else if (a && a.startsWith("ramo")) melhorar(t, +a.slice(4));
      else if (a === "modo") { t.modo = (t.modo + 1) % 4; som("clique"); mostrarInfo(); }
      else if (a === "vender") vender(t);
    });
  } else if (S.selLoja) {
    const T = TORRES[S.selLoja];
    el.innerHTML = `<div class="tit">${imgT(S.selLoja)}<div><b>${T.nome}</b><small>☀${T.custo} · ${T.onde === "caminho" ? "vai no caminho" : "vai na grama"}${T.alvo === "ambos" ? " · acerta voadores" : ""}</small></div></div>
      <p>${T.desc}</p>${linhaStats(statsDe({ id: S.selLoja, nivel: 1, ramo: -1 }))}
      <p style="color:#cdb">${ehToque ? "Toque numa casa livre do mapa para plantar." : "Clique no mapa para plantar · botão direito ou Esc cancela."}</p>`;
  } else {
    const prox = proximaOndaInfo();
    el.innerHTML = `<p><b style="color:#ffe9b0">${S.mp.M.nome}</b> · ${S.D.nome}${S.infinito ? " · Infinito" : ""}</p>
      <p>Escolha uma planta acima e toque no mapa para plantar. Toque numa planta já plantada para melhorar, especializar ou vender.</p>
      ${prox ? `<p><b>Próxima onda:</b>${prox.chefe ? " ⚠ chefe" : ""}${prox.horda ? " · horda" : ""}</p><p>${Object.entries(prox.cont).map(([tp, n]) => `${n}× ${INIMIGOS[tp].nome}`).join("<br>")}</p>` : ""}
      ${ehToque ? "" : `<p style="color:#9b9;font-size:12px">Espaço: onda · V: velocidade · P: pausa · Q/W/E: poderes · U: melhorar · T: mira · Del: vender</p>`}`;
  }
  atualizarBotoes();
}
function atualizarBotoes() {
  if (!S) return;
  $("info").querySelectorAll("button[data-custo]").forEach(b => b.disabled = +b.dataset.custo > S.sois);
}

let hudAntes = "";
function atualizarHud(forcar) {
  if (!S) return;
  const prox = proximaOndaInfo();
  const ativo = S.fila.length || S.inimigos.length;
  const chave = [Math.floor(S.sois), S.vidas, S.onda, ativo ? 1 : 0, S.vel, pausado].join();
  if (!forcar && chave === hudAntes) return;
  hudAntes = chave;
  $("sois").textContent = fmt(S.sois);
  $("vidas").textContent = S.vidas;
  $("onda").firstChild.textContent = S.infinito ? `Onda ${S.onda} (recorde ${infoMapa(S.mp.M.id).inf})` : `Onda ${S.onda}/${S.total}`;
  $("mapaNome").textContent = S.mp.M.nome + " · " + S.D.nome;
  $("proxima").innerHTML = prox ? `<span>Próxima:</span>` + Object.keys(prox.cont).map(tp => `<img src="assets/${tp}.png" title="${prox.cont[tp]}× ${INIMIGOS[tp].nome}">`).join("") : "<span>Última onda!</span>";
  const b = $("btnOnda");
  b.disabled = !prox;
  b.textContent = !prox ? "Fim" : ativo ? `⏩ Chamar já (+☀${8 + S.onda * 2})` : S.onda === 0 ? "▶ Começar" : `▶ Onda ${S.onda + 1}`;
  b.className = ativo ? "cinza" : "";
  $("btnVel").textContent = S.vel + "x";
  $("btnPausa").textContent = pausado ? "▶" : "⏸";
  atualizarLoja(); atualizarBotoes();
}
$("btnOnda").onclick = () => { Som.init(); if (S && !pausado) chamarOnda(); };
$("btnVel").onclick = () => trocarVel();
$("btnPausa").onclick = () => alternarPausa();
function trocarVel() { if (!S) return; S.vel = S.vel === 1 ? 2 : S.vel === 2 ? 3 : 1; som("clique"); atualizarHud(true); }
function alternarPausa() {
  if (!S || estado !== "jogo") return;
  pausado = !pausado;
  if (pausado) telaPausa(); else fecharTela();
  Som.abafar(pausado); atualizarHud(true);
}

// ---------- telas ----------
function abrirTela(html) { const el = $("tela"); el.innerHTML = html; el.classList.remove("hide"); el.scrollTop = 0; return el; }
function fecharTela() { $("tela").classList.add("hide"); }
function ligar(el, mapa) { for (const [sel, fn] of Object.entries(mapa)) el.querySelectorAll(sel).forEach(b => b.onclick = ev => { Som.init(); som("clique"); fn(ev, b); }); }
const btnSom = () => `<button class="cinza" id="bMus">${Som.musicaOn ? "♪ Música: sim" : "♪ Música: não"}</button><button class="cinza" id="bEfe">${Som.efeitosOn ? "🔊 Efeitos: sim" : "🔈 Efeitos: não"}</button>`;
function ligarSom(el, refazer) { ligar(el, { "#bMus": () => { Som.alternarMusica(); refazer(); }, "#bEfe": () => { Som.alternarEfeitos(); refazer(); } }); }

function telaMenu() {
  estado = "menu"; S = null; pausado = false; Som.musica("menu");
  const total = MAPAS.reduce((a, M) => a + infoMapa(M.id).est.filter(Boolean).length, 0);
  const el = abrirTela(`
    <div class="logo">${imgT("cristal")}<div><h1>Geoconda TD</h1><p style="margin:0;font-size:20px;color:#ffe9b0">Defesa das Torres</p></div>${imgT("gigante", "flip")}</div>
    <p>As Lesmas do Pântano marcham pelas trilhas rumo à sua casa. Plante torres pelo caminho, melhore, especialize e use poderes para resistir a todas as ondas!</p>
    <p style="color:#ffd700">★ ${total} / ${MAPAS.length * 3} estrelas</p>
    <div><button class="ouro" id="bJogar" style="font-size:26px;padding:12px 40px">▶ Jogar</button></div>
    <div><button class="cinza" id="bAlm">📖 Almanaque</button><button class="cinza" id="bAjuda">❓ Como jogar</button><button class="cinza" id="bFs">⛶ Tela cheia</button></div>
    <div>${btnSom()}</div>`);
  ligar(el, { "#bJogar": () => telaMapas(), "#bAlm": () => telaAlmanaque(0), "#bAjuda": () => telaAjuda(), "#bFs": () => telaCheia() });
  ligarSom(el, telaMenu);
  $("hud").style.visibility = "hidden"; $("painel").style.visibility = "hidden";
}

let mapaEscolhido = 0;
function telaMapas() {
  estado = "mapas"; S = null;
  const el = abrirTela(`<h2>Escolha o mapa</h2>
    <div class="mapas">${MAPAS.map((M, i) => {
      const inf = infoMapa(M.id), lib = mapaLiberado(i);
      return `<div class="mapa ${lib ? "" : "trancado"} ${i === mapaEscolhido ? "sel" : ""}" data-i="${i}"><canvas width="528" height="330"></canvas>
        <b>${i + 1}. ${lib ? M.nome : "🔒 Bloqueado"}</b><small>${M.ondas} ondas · ${M.rotas.length > 1 ? M.rotas.length + " entradas" : "1 entrada"}${inf.inf ? " · infinito: onda " + inf.inf : ""}</small>
        <span class="est">${inf.est.map(e => e ? "★" : "☆").join("")}</span></div>`;
    }).join("")}</div>
    <div class="difs" id="difs"></div>
    <div><button class="cinza" id="bVoltar">← Voltar</button></div>`);
  el.querySelectorAll(".mapa canvas").forEach((c, i) => {
    const mp = montarMapa(i), g = c.getContext("2d");
    const pintar = () => { g.clearRect(0, 0, 528, 330); g.drawImage(desenharCenario(mp, 528 / W), 0, 0);
      const [hc, hr] = mp.casa; const im = IMG.casa; if (pronta(im)) { const s = 528 / W, w = 92 * s, h = w * im.naturalHeight / im.naturalWidth; g.drawImage(im, cx(hc) * s - w / 2, (cy(hr) + 30 - MAP_Y) * s - h, w, h); } };
    pintar(); setTimeout(pintar, 600);
  });
  const difs = () => {
    const M = MAPAS[mapaEscolhido], inf = infoMapa(M.id);
    $("difs").innerHTML = `<p><b style="color:#ffe9b0">${M.nome}</b> — ${M.ondas} ondas, começa com ☀${M.sois}. Inimigos: ${M.pool.map(p => INIMIGOS[p].nome).join(", ")}.</p>` +
      DIFICULDADES.map((D, i) => `<button class="${i === 2 ? "vermelho" : i === 0 ? "" : "ouro"}" data-d="${i}">${inf.est[i] ? "★ " : ""}${D.nome} (${D.vidas} ❤)</button>`).join("") +
      (venceu(M.id) ? `<button class="cinza" data-inf="1">∞ Infinito</button>` : `<button class="cinza" disabled title="Vença o mapa para liberar">∞ Infinito 🔒</button>`);
    ligar($("difs"), { "[data-d]": (ev, b) => novaPartida(mapaEscolhido, +b.dataset.d, false), "[data-inf]": () => novaPartida(mapaEscolhido, 1, true) });
  };
  el.querySelectorAll(".mapa").forEach(m => m.onclick = () => {
    const i = +m.dataset.i; if (!mapaLiberado(i)) { som("erro"); return; }
    mapaEscolhido = i; som("clique"); el.querySelectorAll(".mapa").forEach(o => o.classList.toggle("sel", o === m)); difs();
  });
  ligar(el, { "#bVoltar": () => telaMenu() });
  if (!mapaLiberado(mapaEscolhido)) mapaEscolhido = 0;
  difs();
}

function telaPausa() {
  const el = abrirTela(`<h2>Pausado</h2><p>${S.mp.M.nome} · ${S.D.nome} · onda ${S.onda}</p>
    <div><button class="ouro" id="bCont">▶ Continuar</button></div>
    <div><button class="cinza" id="bReini">↻ Recomeçar</button><button class="cinza" id="bSair">⌂ Sair do mapa</button></div>
    <div>${btnSom()}<button class="cinza" id="bFs">⛶ Tela cheia</button></div>`);
  ligar(el, { "#bCont": () => alternarPausa(), "#bReini": () => novaPartida(S.mapaIdx, S.dif, S.infinito), "#bSair": () => { telaMapas(); }, "#bFs": () => telaCheia() });
  ligarSom(el, telaPausa);
}

function fimDeJogo(vitoria) {
  if (estado !== "jogo") return;
  estado = "fim"; Som.musica("parado");
  const M = S.mp.M, inf = infoMapa(M.id);
  let extra = "";
  if (vitoria) {
    som("vitoria");
    const antes = torresLiberadas(), poderesAntes = Object.keys(PODERES).filter(poderLiberado);
    inf.est[S.dif] = true; salvar();
    const novas = torresLiberadas().filter(id => !antes.includes(id));
    const novosP = Object.keys(PODERES).filter(p => poderLiberado(p) && !poderesAntes.includes(p));
    if (novas.length) extra += `<p style="color:#b8f58a;font-weight:800">NOVAS PLANTAS LIBERADAS!</p><div class="logo">${novas.map(id => imgT(id)).join("")}</div><p>${novas.map(id => TORRES[id].nome).join(" e ")}</p>`;
    if (novosP.length) extra += `<p style="color:#9fd8ff;font-weight:800">Novo poder: ${novosP.map(p => PODERES[p].nome).join(", ")}</p>`;
    const prox = MAPAS[S.mapaIdx + 1];
    if (prox && novas.length) extra += `<p>Novo mapa liberado: <b>${prox.nome}</b></p>`;
  } else {
    som("derrota");
    if (S.infinito && S.onda - 1 > inf.inf) { inf.inf = S.onda - 1; salvar(); }
  }
  const el = abrirTela(`<h2>${vitoria ? "🌻 Jardim salvo!" : "🐌 As lesmas invadiram a casa!"}</h2>
    <p>${M.nome} · ${S.D.nome}${S.infinito ? " · Infinito" : ""} — chegou à onda ${S.onda}${vitoria ? ` com ${S.vidas} ❤ sobrando` : ""}.</p>
    <p>Lesmas derrotadas: <b>${fmt(S.abates)}</b> · dano total: <b>${fmt(S.dano)}</b></p>
    ${vitoria ? `<p style="font-size:34px;color:#ffd700">${inf.est.map(e => e ? "★" : "☆").join(" ")}</p>` : ""}
    ${extra}
    <div><button class="ouro" id="bDe">${vitoria ? "Continuar" : "↻ Tentar de novo"}</button><button class="cinza" id="bMapas">⌂ Mapas</button></div>`);
  ligar(el, { "#bDe": () => vitoria ? telaMapas() : novaPartida(S.mapaIdx, S.dif, S.infinito), "#bMapas": () => telaMapas() });
}

function telaAlmanaque(aba) {
  const lib = torresLiberadas();
  const itens = aba === 0 ? ORDEM_TORRES.map(id => ({ id, ok: lib.includes(id), nome: TORRES[id].nome })) :
    Object.keys(INIMIGOS).map(id => ({ id, ok: true, nome: INIMIGOS[id].nome }));
  const el = abrirTela(`<h2>📖 Almanaque</h2>
    <div class="abas"><button class="${aba === 0 ? "ouro" : "cinza"}" id="a0">Plantas</button><button class="${aba === 1 ? "ouro" : "cinza"}" id="a1">Inimigos</button></div>
    <div class="almanaque">${itens.map(it => `<div class="alm ${it.ok ? "" : "trancado"}" data-id="${it.id}">${imgT(it.id)}${it.ok ? it.nome : "???"}</div>`).join("")}</div>
    <div id="almInfo">Toque em um item para ver os detalhes.</div>
    <div><button class="cinza" id="bVoltar">← Voltar</button></div>`);
  ligar(el, { "#a0": () => telaAlmanaque(0), "#a1": () => telaAlmanaque(1), "#bVoltar": () => telaMenu() });
  el.querySelectorAll(".alm").forEach(a => a.onclick = () => {
    const id = a.dataset.id; som("clique");
    if (aba === 0) {
      const T = TORRES[id];
      if (!lib.includes(id)) { $("almInfo").innerHTML = "Vença mais mapas para descobrir esta planta."; return; }
      $("almInfo").innerHTML = `<b>${T.nome}</b> — ☀${T.custo} · ${T.onde === "caminho" ? "no caminho" : "na grama"} · ${T.alvo === "ambos" ? "chão e ar" : T.alvo === "chao" ? "só chão" : "suporte"}<br>${T.desc}<br>
        Melhorias: ☀${T.niveis[1].custo} e ☀${T.niveis[2].custo}. Especializações: <b>${T.ramos[0].nome}</b> (${T.ramos[0].desc}) ou <b>${T.ramos[1].nome}</b> (${T.ramos[1].desc})`;
    } else {
      const E = INIMIGOS[id];
      $("almInfo").innerHTML = `<b>${E.nome}</b> — vida ${E.hp}${E.escudo ? " + escudo " + E.escudo : ""} · velocidade ${E.vel} · tira ${E.vidas} ❤ · recompensa ☀${E.ouro}<br>${E.desc}`;
    }
  });
}

function telaAjuda() {
  const el = abrirTela(`<h2>❓ Como jogar</h2>
    <p>As lesmas saem do pântano e seguem a trilha até a casa. Cada uma que chega tira ❤. Se as ❤ acabarem, você perde.</p>
    <p><b>Plantar:</b> escolha uma planta no painel e toque numa casa livre. A maioria vai na grama; <b>Espinheira, Muralha e Bulbo</b> vão em cima do caminho.</p>
    <p><b>Sóis ☀:</b> ganhe derrotando lesmas, vencendo ondas e com <b>Girassóis</b>. Chamar a próxima onda antes da hora dá bônus.</p>
    <p><b>Melhorar:</b> toque numa planta para subir até o nível 3 e depois escolher uma de duas <b>especializações</b>. Também dá para trocar a mira (primeiro, último, mais forte, mais perto) e vender por 70%.</p>
    <p><b>Inimigos especiais:</b> 🛡 armadura reduz dano físico (use fogo, veneno, explosões); escudos absorvem dano; besouros voam e só são atingidos por plantas que acertam o ar; saltadoras pulam muralhas; a Mãe Lesma solta filhotes; inimigos ♛ elite valem o dobro.</p>
    <p><b>Poderes:</b> Abóbora Meteoro, Geada e Cortador recarregam com o tempo.</p>
    <p>Cada mapa tem 3 estrelas: uma por dificuldade vencida. Vencer mapas libera novas plantas, poderes e o modo Infinito.</p>
    <div><button class="cinza" id="bVoltar">← Voltar</button></div>`);
  ligar(el, { "#bVoltar": () => telaMenu() });
}

// ---------- tela cheia ----------
function telaCheia() {
  const d = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  const req = d.requestFullscreen || d.webkitRequestFullscreen;
  if (req) Promise.resolve(req.call(d)).then(() => { try { screen.orientation.lock("landscape").catch(() => {}); } catch {} }).catch(() => toast("Use \"Adicionar à tela inicial\" para tela cheia"));
  else toast("Use \"Adicionar à tela inicial\" para tela cheia");
}

// ============================================================
//  Laço principal
// ============================================================
let ultimo = performance.now(), uiT = 0;
function loop(agora) {
  const dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora;
  if (innerWidth + "x" + innerHeight !== ultimoTam) fit();
  if (S && estado === "jogo" && !pausado) {
    let resto = dt * S.vel;
    while (resto > 0 && estado === "jogo") { const h = Math.min(resto, 1 / 60); atualizar(h); resto -= h; }
  }
  if (S && estado !== "mapas" && estado !== "menu") desenhar();
  else { ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0); ctx.fillStyle = "#16261a"; ctx.fillRect(0, 0, W, H); }
  uiT += dt;
  if (S && uiT > 0.12) { uiT = 0; atualizarHud(); atualizarPoderes(); }
  if (S && estado === "jogo") { $("hud").style.visibility = ""; $("painel").style.visibility = ""; }
  requestAnimationFrame(loop);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (S && estado === "jogo" && !pausado) alternarPausa(); Som.suspender(); }
  else Som.retomar();
});

// app instalável e offline
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (tinha && estado !== "jogo") location.reload(); });
}

fit();
telaMenu();
requestAnimationFrame(loop);
window.TD = { get S() { return S; }, novaPartida, chamarOnda, colocar, melhorar };
