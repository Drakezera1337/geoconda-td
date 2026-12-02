// ============================================================
//  Geoconda TD: dados de torres, inimigos, mapas e ondas
// ============================================================
const TILE = 64, COLS = 16, ROWS = 10, MAP_Y = 72;

// Cada torre: níveis 1–3 (melhorias lineares) e, no nível 4, escolha de um de dois ramos.
// onde: "grama" (fora do caminho) ou "caminho" (em cima da trilha)
// alvo: "chao", "ambos" ou "nenhum"; tipo de dano: fisico (sofre armadura), explosao (metade da armadura), puro (ignora armadura e escudo)
const TORRES = {
  semente: {
    nome: "Atiradora", custo: 100, onde: "grama", alvo: "ambos", tipo: "fisico", proj: "tiro", som: "tiro",
    desc: "Dispara sementes num alvo só. Barata, rápida e acerta voadores.",
    niveis: [{ alc: 2.6, dano: 18, cad: 1.2 }, { custo: 90, dano: 26, cad: 1.35, alc: 2.8 }, { custo: 160, dano: 36, cad: 1.5, alc: 3.0 }],
    ramos: [
      { nome: "Metralhadora", custo: 340, desc: "Dispara quase 3x mais rápido.", mods: { cad: 4.2, dano: 32 } },
      { nome: "Perfurante", custo: 320, desc: "Sementes atravessam até 4 inimigos e ignoram metade da armadura.", mods: { dano: 64, cad: 1.4, perfura: 4, penetra: 0.5, alc: 3.4 } },
    ],
  },
  cristal: {
    nome: "Girassol", custo: 75, onde: "grama", alvo: "nenhum",
    desc: "Gera sóis durante as ondas. Quanto antes plantar, mais rende.",
    niveis: [{ sol: 14, intervalo: 8 }, { custo: 90, sol: 21 }, { custo: 140, sol: 30 }],
    ramos: [
      { nome: "Girassol Dourado", custo: 320, desc: "Gera muito mais sóis.", mods: { sol: 58 } },
      { nome: "Aura Solar", custo: 300, desc: "Torres ao redor causam +30% de dano.", mods: { sol: 26, buff: 1.3, alc: 2.0 } },
    ],
  },
  espinho: {
    nome: "Espinheira", custo: 80, onde: "caminho", alvo: "chao", tipo: "fisico", som: null,
    desc: "Fica no caminho e fere quem passa por cima. Não pega voadores.",
    niveis: [{ dano: 14, cad: 2 }, { custo: 70, dano: 22 }, { custo: 110, dano: 32 }],
    ramos: [
      { nome: "Espinhos de Aço", custo: 260, desc: "Dano alto que ignora armadura e escudo.", mods: { dano: 58, tipo: "puro" } },
      { nome: "Espinhos Venenosos", custo: 240, desc: "Envenena quem pisa (veneno ignora armadura).", mods: { dano: 30, veneno: 22, venenoT: 3 } },
    ],
  },
  gelo: {
    nome: "Gelada", custo: 140, onde: "grama", alvo: "ambos", tipo: "fisico", proj: "tiro_gelo", som: "tiroGelo",
    desc: "Tiros de gelo que deixam os inimigos lentos.",
    niveis: [{ alc: 2.4, dano: 8, cad: 1, lento: 0.4, lentoT: 2 }, { custo: 110, dano: 12, lento: 0.5 }, { custo: 170, dano: 16, lento: 0.55, lentoT: 2.5, alc: 2.7 }],
    ramos: [
      { nome: "Nevasca", custo: 380, desc: "Pulsos de frio atingem todos no alcance.", mods: { area: true, cad: 0.8, dano: 16, lento: 0.6 } },
      { nome: "Cristalizar", custo: 360, desc: "20% de chance de congelar; o alvo recebe +30% de dano.", mods: { dano: 30, congela: 0.2, fragil: 1.3 } },
    ],
  },
  muralha: {
    nome: "Muralha", custo: 120, onde: "caminho", alvo: "nenhum",
    desc: "Bloqueia o caminho: as lesmas param para roer. Voadores e saltadoras passam.",
    niveis: [{ hp: 900 }, { custo: 90, hp: 1600 }, { custo: 140, hp: 2600 }],
    ramos: [
      { nome: "Muralha de Pedra", custo: 300, desc: "Muito mais resistente e se regenera.", mods: { hp: 6000, regen: 0.015 } },
      { nome: "Muralha Espinhosa", custo: 280, desc: "Fere quem tenta roer.", mods: { hp: 3200, reflete: 30 } },
    ],
  },
  catapulta: {
    nome: "Catapulta", custo: 220, onde: "grama", alvo: "chao", tipo: "explosao", proj: "abobora", som: "arremesso",
    desc: "Arremessa abóboras que explodem em área. Longo alcance, só no chão.",
    niveis: [{ alc: 3.4, dano: 40, cad: 0.5, splash: 0.9 }, { custo: 160, dano: 60, splash: 1.0 }, { custo: 240, dano: 85, splash: 1.1, alc: 3.7 }],
    ramos: [
      { nome: "Abóbora Gigante", custo: 450, desc: "Explosão enorme e devastadora.", mods: { dano: 270, cad: 0.33, splash: 1.7, projEsc: 1.6 } },
      { nome: "Fragmentação", custo: 420, desc: "A abóbora se parte em 3 explosões extras.", mods: { dano: 95, cad: 0.6, frag: 3 } },
    ],
  },
  cogumelo: {
    nome: "Cogumelo", custo: 180, onde: "grama", alvo: "chao", tipo: "puro", som: "esporo",
    desc: "Solta esporos venenosos em volta. O veneno ignora armadura e escudo.",
    niveis: [{ alc: 1.6, dano: 10, cad: 1, venenoT: 3 }, { custo: 130, dano: 16 }, { custo: 200, dano: 24, alc: 1.9 }],
    ramos: [
      { nome: "Nuvem Tóxica", custo: 400, desc: "Veneno muito mais forte e alcance maior.", mods: { dano: 48, alc: 2.3 } },
      { nome: "Esporos do Sono", custo: 380, desc: "Deixa todos lentos e às vezes faz dormir.", mods: { dano: 26, lento: 0.45, lentoT: 1.2, atordoa: 1, chance: 0.1 } },
    ],
  },
  bulbo: {
    nome: "Bulbo Explosivo", custo: 60, onde: "caminho", alvo: "chao", tipo: "explosao",
    desc: "Mina no caminho: arma em 3 s e explode no primeiro inimigo.",
    niveis: [{ dano: 320, splash: 1.2, armar: 3 }, { custo: 60, dano: 520 }, { custo: 90, dano: 800, splash: 1.4 }],
    ramos: [
      { nome: "Megabomba", custo: 250, desc: "Explosão colossal.", mods: { dano: 1900, splash: 1.9 } },
      { nome: "Rearme", custo: 220, desc: "Não some: rearma 9 s depois de explodir.", mods: { dano: 650, rearma: 9 } },
    ],
  },
  pimenta: {
    nome: "Pimenta", custo: 200, onde: "grama", alvo: "chao", tipo: "puro", som: null,
    desc: "Lança-chamas de curto alcance. Queima e ignora armadura.",
    niveis: [{ alc: 1.7, dano: 12, cad: 4, queima: 10, queimaT: 2 }, { custo: 150, dano: 18, queima: 16 }, { custo: 230, dano: 26, queima: 24, alc: 1.9 }],
    ramos: [
      { nome: "Inferno", custo: 480, desc: "Chamas atingem todos no alcance.", mods: { dano: 30, queima: 34, area: true } },
      { nome: "Brasa Viva", custo: 420, desc: "Mais alcance; quem morre queimando espalha o fogo.", mods: { alc: 2.6, queima: 55, queimaT: 4, espalha: true } },
    ],
  },
  tripla: {
    nome: "Tripla", custo: 260, onde: "grama", alvo: "ambos", tipo: "fisico", proj: "tiro", som: "tiro",
    desc: "Atira em 3 inimigos diferentes ao mesmo tempo.",
    niveis: [{ alc: 2.8, dano: 20, cad: 1.1, alvos: 3 }, { custo: 180, dano: 28 }, { custo: 260, dano: 38, alc: 3.1 }],
    ramos: [
      { nome: "Quíntupla", custo: 450, desc: "Atira em 5 alvos.", mods: { alvos: 5, dano: 44 } },
      { nome: "Antiaérea", custo: 420, desc: "Alcance enorme e dano triplo em voadores.", mods: { bonusAr: 3, alc: 4.2, dano: 46 } },
    ],
  },
  dupla: {
    nome: "Dupla Certeira", custo: 300, onde: "grama", alvo: "ambos", tipo: "fisico", proj: "tiro", som: "tiro", modo: 2,
    desc: "Atiradora de longo alcance: tiro lento e fortíssimo. Mira no mais forte.",
    niveis: [{ alc: 5, dano: 85, cad: 0.45 }, { custo: 200, dano: 125 }, { custo: 300, dano: 175, alc: 5.6 }],
    ramos: [
      { nome: "Tiro Certeiro", custo: 520, desc: "30% de chance de crítico (dano x3).", mods: { dano: 230, crit: 0.3 } },
      { nome: "Atordoante", custo: 480, desc: "Cada tiro atordoa o alvo por 0,8 s.", mods: { dano: 190, cad: 0.55, atordoa: 0.8, chance: 1 } },
    ],
  },
  boca: {
    nome: "Boca", custo: 250, onde: "grama", alvo: "chao", tipo: "puro", som: "engolir",
    desc: "Engole um inimigo inteiro e mastiga. Em chefes, dá uma mordida forte.",
    niveis: [{ alc: 1.4, mastigar: 10, dano: 300 }, { custo: 160, mastigar: 8, dano: 450 }, { custo: 220, mastigar: 6.5, dano: 650 }],
    ramos: [
      { nome: "Boca Voraz", custo: 450, desc: "Mastiga muito mais rápido.", mods: { mastigar: 3.2, dano: 900 } },
      { nome: "Boca Ácida", custo: 400, desc: "Enquanto mastiga, cospe ácido longe.", mods: { acido: 45, alcAcido: 3, mastigar: 5.5 } },
    ],
  },
};
const ORDEM_TORRES = ["semente", "cristal", "espinho", "gelo", "muralha", "catapulta", "cogumelo", "bulbo", "pimenta", "tripla", "dupla", "boca"];
// torres liberadas conforme o número de mapas vencidos
const LIBERA = [["semente", "cristal", "espinho", "gelo"], ["muralha", "catapulta"], ["cogumelo", "bulbo"], ["pimenta", "tripla"], ["dupla", "boca"]];

const INIMIGOS = {
  lesma:     { nome: "Lesma",            hp: 70,   vel: 0.85, ouro: 5,   vidas: 1,  custo: 10, tam: 50, desc: "Lenta e teimosa." },
  veloz:     { nome: "Lesma Veloz",      hp: 46,   vel: 1.8,  ouro: 5,   vidas: 1,  custo: 9,  tam: 46, desc: "Corre o dobro, mas é frágil." },
  casco:     { nome: "Caracol Blindado", hp: 170,  vel: 0.65, ouro: 10,  vidas: 1,  custo: 22, tam: 54, armadura: 0.5, desc: "Armadura: reduz 50% do dano físico. Use fogo, veneno e explosões." },
  besouro:   { nome: "Besouro",          hp: 90,   vel: 1.15, ouro: 9,   vidas: 1,  custo: 16, tam: 50, voa: true, desc: "Voa: passa por cima de muralhas e armadilhas. Só torres com alvo aéreo acertam." },
  escudo:    { nome: "Lesma Escudeira",  hp: 140,  vel: 0.75, ouro: 12,  vidas: 1,  custo: 26, tam: 54, escudo: 200, desc: "Escudo absorve dano até quebrar. Fogo, veneno e espinhos de aço passam direto." },
  saltadora: { nome: "Saltadora",        hp: 120,  vel: 1.0,  ouro: 10,  vidas: 1,  custo: 18, tam: 50, pula: true, desc: "Salta por cima da primeira muralha e dá pulos para a frente." },
  mae:       { nome: "Mãe Lesma",        hp: 480,  vel: 0.55, ouro: 20,  vidas: 3,  custo: 45, tam: 70, filhos: 4, desc: "Ao morrer, solta 4 filhotes." },
  filhote:   { nome: "Filhote",          hp: 35,   vel: 1.35, ouro: 1,   vidas: 1,  custo: 3,  tam: 30, desc: "Pequeno e rápido." },
  gigante:   { nome: "Lesma Gigante",    hp: 2000, vel: 0.4,  ouro: 120, vidas: 10, custo: 300, tam: 104, armadura: 0.3, chefe: true, desc: "Chefe: muito resistente, com armadura. Imune a ser engolida e a congelar." },
};
// onda em que cada inimigo começa a aparecer em cada mapa
const ESTREIA = { lesma: 1, veloz: 3, casco: 5, besouro: 7, escudo: 9, saltadora: 11, mae: 13, filhote: 99, gigante: 99 };

// mapas: grade 16x10; rotas são listas de pontos (coluna, linha) e podem começar/terminar fora da grade
const MAPAS = [
  { id: "horta", nome: "Horta da Vovó", ondas: 15, sois: 300, pool: ["lesma", "veloz", "casco", "besouro"],
    cor: ["#6fbf45", "#5aa83a"], terra: "#c9a26a",
    rotas: [[[-1, 2], [4, 2], [4, 7], [10, 7], [10, 3], [16, 3]]] },
  { id: "riacho", nome: "Trilha do Riacho", ondas: 20, sois: 320, pool: ["lesma", "veloz", "casco", "besouro", "escudo"],
    cor: ["#69b84a", "#55a13c"], terra: "#c4996a", agua: [[11, 0], [12, 0], [13, 0], [14, 0], [15, 0], [15, 1], [0, 9], [1, 9]],
    rotas: [[[-1, 7], [3, 7], [3, 1], [8, 1], [8, 8], [13, 8], [13, 4], [16, 4]]] },
  { id: "bosque", nome: "Bosque Úmido", ondas: 20, sois: 360, pool: ["lesma", "veloz", "casco", "besouro", "escudo", "saltadora"],
    cor: ["#5fae4a", "#4c963c"], terra: "#b98f62",
    rotas: [[[-1, 1], [6, 1], [6, 5], [12, 5], [12, 8], [16, 8]], [[-1, 8], [3, 8], [3, 5], [12, 5], [12, 8], [16, 8]]] },
  { id: "ponte", nome: "Espiral do Lago", ondas: 25, sois: 380, pool: ["lesma", "veloz", "casco", "besouro", "escudo", "saltadora", "mae"],
    cor: ["#74b948", "#5fa33a"], terra: "#cda46c", agua: [[7, 3], [8, 3], [9, 3], [7, 4], [9, 4]],
    rotas: [[[-1, 5], [2, 5], [2, 1], [13, 1], [13, 8], [5, 8], [5, 5], [10, 5]]] },
  { id: "encruzilhada", nome: "Encruzilhada", ondas: 25, sois: 420, pool: ["lesma", "veloz", "casco", "besouro", "escudo", "saltadora", "mae"],
    cor: ["#7cbf50", "#66a942"], terra: "#c8a06e",
    rotas: [[[2, -1], [2, 5], [7, 5], [7, 8], [16, 8]], [[13, -1], [13, 3], [7, 3], [7, 8], [16, 8]]] },
  { id: "toca", nome: "Toca da Mãe Lesma", ondas: 30, sois: 460, pool: ["lesma", "veloz", "casco", "besouro", "escudo", "saltadora", "mae"],
    cor: ["#5a9e46", "#478a38"], terra: "#a98458", agua: [[15, 2], [15, 3], [0, 6]],
    rotas: [[[-1, 1], [14, 1], [14, 4], [2, 4], [2, 7], [16, 7]], [[8, 10], [8, 7], [16, 7]]] },
];

const DIFICULDADES = [
  { nome: "Fácil",   hp: 0.75, vidas: 30, ouro: 1.1 },
  { nome: "Normal",  hp: 1.0, vidas: 20, ouro: 1.0 },
  { nome: "Difícil", hp: 1.2, vidas: 10, ouro: 0.9 },
];

const PODERES = {
  meteoro: { nome: "Abóbora Meteoro", recarga: 40, desc: "Toque no mapa: 450 de dano em área.", libera: 0 },
  geada:   { nome: "Geada",           recarga: 60, desc: "Congela todos os inimigos por 3 s.", libera: 1 },
  rolo:    { nome: "Cortador",        recarga: 80, desc: "Um cortador percorre os caminhos de trás pra frente esmagando lesmas.", libera: 2 },
};

// ---------- geração das ondas ----------
// semente fixa por mapa e onda: as ondas são sempre as mesmas (dá para aprender e planejar)
function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function gerarOnda(mapaIdx, n, infinito) {
  const M = MAPAS[mapaIdx], R = rnd(mapaIdx * 1000 + n * 7 + 3);
  const total = M.ondas, chefe = !infinito ? (n === total || n % 10 === 0) : n % 10 === 0;
  const horda = n % 5 === 0;
  let budget = (26 + n * 13 + n * n * 0.85) * (1 + mapaIdx * 0.12 * Math.min(1, n / 12)) * (horda ? 1.35 : 1);
  const pool = (infinito ? ["lesma", "veloz", "casco", "besouro", "escudo", "saltadora", "mae"] : M.pool)
    .filter(t => infinito || ESTREIA[t] <= n);
  const ev = [];
  let t = 0;
  const nRotas = M.rotas.length;
  if (chefe) {
    const qtd = 1 + Math.floor(n / 25);
    for (let i = 0; i < qtd; i++) { ev.push({ t: t + i * 4, tipo: "gigante", rota: i % nRotas }); budget -= 300; }
    t += 3;
  }
  // grupos: cada grupo é de um tipo, com espaçamento próprio
  const grupos = 1 + Math.min(3, Math.floor(n / 4));
  for (let g = 0; g < grupos && budget > 8; g++) {
    // o tipo mais novo aparece com mais frequência na sua onda de estreia
    let tipo = pool[Math.floor(R() * pool.length)];
    const novo = pool.find(p => ESTREIA[p] === n);
    if (novo && g === 0) tipo = novo;
    const E = INIMIGOS[tipo];
    const parte = g === grupos - 1 ? budget : budget * (0.35 + R() * 0.3);
    const qtd = Math.max(1, Math.floor(parte / E.custo));
    const esp = Math.max(0.35, (E.vel > 1.4 ? 0.45 : 0.9) - n * 0.012) * (horda ? 0.7 : 1);
    const rota = Math.floor(R() * nRotas);
    for (let i = 0; i < qtd; i++) {
      ev.push({ t: t + i * esp, tipo, rota: nRotas > 1 && R() < 0.35 ? (rota + 1) % nRotas : rota, elite: n >= 12 && R() < Math.min(0.25, (n - 10) * 0.012) });
    }
    budget -= qtd * E.custo;
    t += qtd * esp * (0.55 + R() * 0.3) + 1.5;
  }
  ev.sort((a, b) => a.t - b.t);
  return { eventos: ev, chefe, horda };
}

// vida dos inimigos cresce com a onda
function escalaHp(n, mapaIdx, dif) {
  const k = n - 1;
  return (1 + 0.08 * k + 0.0035 * k * k) * (1 + mapaIdx * 0.08 * Math.min(1, n / 12)) * DIFICULDADES[dif].hp;
}
