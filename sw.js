// Service worker: guarda os arquivos do jogo no aparelho (funciona sem internet).
// Ao mudar qualquer arquivo do jogo, aumente VERSAO para os celulares baixarem a versão nova.
// O prefixo "geocondaTD-" é obrigatório: o site é compartilhado com outros jogos e só apagamos os nossos caches.
const PREFIXO = "geocondaTD-";
const VERSAO = PREFIXO + "v1";
const ARQUIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "js/dados.js",
  "js/audio.js",
  "js/jogo.js",
  "icones/apple-touch-icon.png",
  "icones/icon-192.png",
  "icones/icon-512.png",
  "icones/icon-maskable-512.png",
  "assets/abobora.png",
  "assets/arbusto.png",
  "assets/arvore.png",
  "assets/besouro.png",
  "assets/boca.png",
  "assets/bulbo.png",
  "assets/casa.png",
  "assets/casco.png",
  "assets/catapulta.png",
  "assets/cogumelo.png",
  "assets/cristal.png",
  "assets/dupla.png",
  "assets/escudo.png",
  "assets/espinho.png",
  "assets/esporo.png",
  "assets/explosao.png",
  "assets/filhote.png",
  "assets/gelo.png",
  "assets/gema.png",
  "assets/gigante.png",
  "assets/lesma.png",
  "assets/mae.png",
  "assets/muralha.png",
  "assets/pa.png",
  "assets/pantano.png",
  "assets/pedras.png",
  "assets/pimenta.png",
  "assets/rolo.png",
  "assets/saltadora.png",
  "assets/semente.png",
  "assets/tiro.png",
  "assets/tiro_gelo.png",
  "assets/toco.png",
  "assets/tripla.png",
  "assets/veloz.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIXO) && k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Código: busca primeiro na internet (pega atualizações) e usa o guardado se estiver offline. Imagens: guardado primeiro.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const ehCodigo = e.request.mode === "navigate" || /\.(html|js|webmanifest)$|\/$/.test(new URL(e.request.url).pathname);
  const daRede = () => fetch(ehCodigo ? new Request(e.request.url, { cache: "no-cache" }) : e.request).then(resp => {
    if (resp.ok) { const copia = resp.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); }
    return resp;
  });
  const doCache = () => caches.open(VERSAO).then(c => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(ehCodigo ? daRede().catch(() => doCache()) : doCache().then(r => r || daRede()));
});
