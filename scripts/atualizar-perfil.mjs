// Atualiza o perfil: lê perfil.json + API do GitHub e gera README e SVGs.
// Sem dependências. Se a API falhar, para antes de alterar README e terminal.
// Uso: node scripts/atualizar-perfil.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const caminho = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const escapar = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function baixar(url, token) {
  const headers = { "User-Agent": "profile-readme" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return r.text();
}

const slug = (nome) =>
  nome.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Baixa o badge uma única vez; depois ele é servido pelo próprio repositório.
async function badge([nome, icone]) {
  const relativo = `assets/badges/${slug(nome)}.svg`;
  if (!existsSync(caminho(relativo))) {
    const texto = encodeURIComponent(nome.replace(/-/g, "--").replace(/_/g, "__").replace(/ /g, "_"));
    const svg = await baixar(`https://img.shields.io/badge/${texto}-16324F?style=flat-square&logo=${icone}&logoColor=9AD0EC`);
    if (!svg.includes("<svg")) throw new Error(`Badge inválido: ${nome}`);
    mkdirSync(caminho("assets/badges"), { recursive: true });
    writeFileSync(caminho(relativo), svg);
  }
  return `<img src="${relativo}" alt="${escapar(nome)}"/>`;
}

const dataBrasilia = (d) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

function tempoDesde(anoMes) {
  const [ano, mes] = anoMes.split("-").map(Number);
  const [, mesHoje, anoHoje] = dataBrasilia(new Date()).split("/").map(Number);
  const total = Math.max(0, (anoHoje - ano) * 12 + mesHoje - mes);
  const anos = Math.floor(total / 12);
  const meses = total % 12;
  const partes = [];
  if (anos) partes.push(`${anos} ano${anos > 1 ? "s" : ""}`);
  if (meses || !anos) partes.push(`${meses} ${meses === 1 ? "mês" : "meses"}`);
  return partes.join(" e ");
}

// Logos: "pasta/arquivo" do Devicon ou "simple:nome:cor" do Simple Icons. Baixadas uma única vez.
async function logo([nome, fonte]) {
  const relativo = `assets/logos/${slug(nome)}.svg`;
  if (!existsSync(caminho(relativo))) {
    const [tipo, id, cor] = fonte.split(":");
    const url = tipo === "simple"
      ? `https://cdn.simpleicons.org/${id}/${cor}`
      : `https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/${fonte}.svg`;
    let svg = await baixar(url);
    if (!svg.includes("<svg")) throw new Error(`Logo inválida: ${nome}`);
    svg = svg.replace(/#252f3e/gi, "#FFFFFF"); // texto da AWS some no fundo escuro
    mkdirSync(caminho("assets/logos"), { recursive: true });
    writeFileSync(caminho(relativo), svg);
  }
  return `data:image/svg+xml;base64,${readFileSync(caminho(relativo)).toString("base64")}`;
}

const moldura = (largura, altura, titulo, estilo, corpo) => `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="${escapar(titulo)}">
<style>
text{font-family:-apple-system,"Segoe UI",Ubuntu,Helvetica,Arial,sans-serif}
@keyframes surgir{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
${estilo}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
${corpo}
</svg>
`;

// Stack: logos entram em sequência e uma onda de luz percorre os blocos.
async function painelStack(grupos) {
  let n = 0;
  const partes = [];
  for (const [g, grupo] of grupos.entries()) {
    const y = 34 + g * 148;
    partes.push(`<text x="24" y="${y}" fill="#9AD0EC" font-size="16" font-weight="600">${escapar(grupo.area)}</text><text x="696" y="${y}" text-anchor="end" fill="#8B949E" font-size="14">${escapar(grupo.nivel)}</text>`);
    for (const [i, item] of grupo.itens.entries()) {
      const x = 24 + i * 114;
      partes.push(`<g class="e" style="animation-delay:${(n * 0.07).toFixed(2)}s"><rect class="o" style="animation-delay:${(1.5 + n * 0.18).toFixed(2)}s" x="${x}" y="${y + 14}" width="102" height="98" rx="10" fill="#111B27" stroke="#1F3A52"/><image x="${x + 29}" y="${y + 26}" width="44" height="44" href="${await logo(item)}"/><text x="${x + 51}" y="${y + 95}" text-anchor="middle" fill="#E6EDF3" font-size="14">${escapar(item[0])}</text></g>`);
      n++;
    }
  }
  const altura = grupos.length * 148 + 12;
  return moldura(720, altura, "Stack: " + grupos.flatMap((g) => g.itens.map((i) => i[0])).join(", "),
    ".e{animation:surgir .45s ease-out both}.o{animation:onda 6s ease-in-out infinite}@keyframes onda{0%,16%,100%{stroke:#1F3A52;fill:#111B27}8%{stroke:#9AD0EC;fill:#16324F}}",
    `<rect x=".5" y=".5" width="719" height="${altura - 1}" rx="10" fill="#0D1117" stroke="#2B5C85"/>` + partes.join("\n"));
}

// Aprendendo: trilha em estilo pipeline, com um ponto que percorre as etapas.
async function trilha(etapas) {
  const fim = 48 + (etapas.length - 1) * 82;
  const partes = [`<path d="M40 48V${fim}" stroke="#2B5C85" stroke-width="3"/><circle class="p" cx="40" cy="48" r="5" fill="#9AD0EC"/>`];
  for (const [i, e] of etapas.entries()) {
    const y = 48 + i * 82;
    partes.push(`<circle cx="40" cy="${y}" r="12" fill="#0D1117" stroke="#5FA3CF" stroke-width="3"/><circle class="n" style="animation-delay:${(i * 6 / etapas.length).toFixed(2)}s" cx="40" cy="${y}" r="6" fill="#9AD0EC"/><g class="e" style="animation-delay:${(i * 0.25).toFixed(2)}s"><text x="74" y="${y - 3}" fill="#E6EDF3" font-size="18" font-weight="600">${escapar(e.area)}</text><text x="74" y="${y + 20}" fill="#8B949E" font-size="15">${escapar(e.topicos)}</text>`);
    for (const [j, item] of e.itens.entries())
      partes.push(`<image x="${660 - (e.itens.length - 1 - j) * 48}" y="${y - 18}" width="34" height="34" href="${await logo(item)}"/>`);
    partes.push("</g>");
  }
  const altura = fim + 48;
  return moldura(720, altura, "Aprendendo agora: " + etapas.map((e) => `${e.area} (${e.topicos})`).join("; "),
    `.e{animation:surgir .5s ease-out both}.p{animation:descer 6s linear infinite}@keyframes descer{to{transform:translateY(${fim - 48}px)}}.n{animation:pulso 6s ease-out infinite}@keyframes pulso{0%{opacity:1}30%,100%{opacity:.25}}`,
    `<rect x=".5" y=".5" width="719" height="${altura - 1}" rx="10" fill="#0D1117" stroke="#2B5C85"/>` + partes.join("\n"));
}

const BRILHO = '<clipPath id="c"><rect width="350" height="100%" rx="10"/></clipPath><linearGradient id="g"><stop stop-color="#9AD0EC" stop-opacity="0"/><stop offset=".5" stop-color="#9AD0EC" stop-opacity=".22"/><stop offset="1" stop-color="#9AD0EC" stop-opacity="0"/></linearGradient>';

function cartaoCertificado(c, i) {
  const feito = c.estado === "concluido";
  const selo = {
    concluido: '<circle cx="38" cy="37" r="17" fill="#238636"/><path d="M30 37l6 6 11-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    andamento: '<circle cx="38" cy="37" r="15" fill="none" stroke="#3B3419" stroke-width="4"/><path class="g" d="M38 22a15 15 0 0 1 15 15" fill="none" stroke="#E3B341" stroke-width="4" stroke-linecap="round"/>',
    objetivo: '<circle cx="38" cy="37" r="15" fill="none" stroke="#8B949E" stroke-width="2"/><circle cx="38" cy="37" r="8" fill="none" stroke="#8B949E" stroke-width="2"/><circle cx="38" cy="37" r="2.5" fill="#8B949E"/>',
  }[c.estado];
  if (!selo) throw new Error(`Estado inválido em ${c.nome}: ${c.estado}`);
  return moldura(350, 74, `${c.nome} — ${c.detalhe}`,
    `.b{animation:brilho 7s ${(i * 0.5).toFixed(1)}s ease-in-out infinite both}@keyframes brilho{0%{transform:translateX(-120px)}25%,100%{transform:translateX(360px)}}.g{transform-origin:38px 37px;animation:girar 1.6s linear infinite}@keyframes girar{to{transform:rotate(360deg)}}`,
    `<defs>${BRILHO}</defs><rect x="1" y="1" width="348" height="72" rx="10" fill="${feito ? "#16324F" : "#0D1117"}" stroke="${feito ? "#5FA3CF" : "#30475C"}" ${c.estado === "objetivo" ? 'stroke-dasharray="5 4"' : ""}/>${feito ? '<g clip-path="url(#c)"><rect class="b" width="110" height="74" fill="url(#g)"/></g>' : ""}${selo}<text x="70" y="33" fill="#FFFFFF" font-size="16" font-weight="600">${escapar(c.nome)}</text><text x="70" y="54" fill="#9AD0EC" font-size="13">${escapar(c.detalhe)}</text>`);
}

function quebrar(texto, max) {
  const linhas = [""];
  for (const p of texto.split(" ")) {
    if ((linhas.at(-1) + " " + p).trim().length > max) linhas.push(p);
    else linhas[linhas.length - 1] = (linhas.at(-1) + " " + p).trim();
  }
  return linhas;
}

function cartaoProjeto(p) {
  const linhas = quebrar(p.descricao, 42);
  return moldura(350, 134, `${p.nome}: ${p.descricao}. ${p.tecnologias}`,
    ".f{animation:fluir 3s linear infinite}@keyframes fluir{to{stroke-dashoffset:-48}}",
    `<rect x="1" y="1" width="348" height="132" rx="10" fill="#0D1117" stroke="#2B5C85"/><path class="f" d="M20 14H330" stroke="#5FA3CF" stroke-width="2" stroke-dasharray="36 12"/><text x="20" y="44" fill="#9AD0EC" font-size="17" font-weight="600">${escapar(p.nome)}</text>${linhas.map((l, i) => `<text x="20" y="${68 + i * 19}" fill="#C9D1D9" font-size="14">${escapar(l)}</text>`).join("")}<text x="20" y="118" fill="#8B949E" font-size="13">${escapar(p.tecnologias)}</text>`);
}

function salvar(relativo, svg) {
  mkdirSync(caminho(relativo.slice(0, relativo.lastIndexOf("/"))), { recursive: true });
  writeFileSync(caminho(relativo), svg);
}

function imagemComLink(src, largura, alt, link) {
  const img = `<img src="${src}" width="${largura}" alt="${escapar(alt)}"/>`;
  return link ? `<a href="${link}">${img}</a>` : img;
}

const centralizar = (linhas) => `<div align="center">\n\n${linhas.join("\n")}\n\n</div>`;

// Terminal animado: cada linha aparece em sequência e permanece na tela.
function terminal(perfil, ultimo) {
  const blocos = [
    ["whoami", "Vinicius Werner"],
    ["cat cargo.txt", `${perfil.cargo} · há ${tempoDesde(perfil.cargo_desde)}`],
    ["cat foco.txt", perfil.foco],
    ["cat formacao.txt", perfil.formacao],
    ["git log -1", ultimo ? `${ultimo.name} · ${dataBrasilia(new Date(ultimo.pushed_at))}` : "—"],
  ];
  const corpo = blocos.map(([comando, saida], i) => {
    const y = 78 + i * 60;
    return `<text class="l" style="animation-delay:${(0.3 + i).toFixed(1)}s" x="28" y="${y}"><tspan fill="#5FA3CF">$</tspan> <tspan fill="#8B949E">${escapar(comando)}</tspan></text>
<text class="l" style="animation-delay:${(0.8 + i).toFixed(1)}s" x="28" y="${y + 25}" fill="#E6EDF3">${escapar(saida)}</text>`;
  }).join("\n");
  const fim = 78 + blocos.length * 60;
  const altura = fim + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${altura}" viewBox="0 0 720 ${altura}" role="img" aria-label="Terminal de apresentação de Vinicius Werner">
<style>
text{font:16px ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace}
.l{animation:surgir .35s ease-out both}
.c{animation:piscar 1.1s steps(1) infinite}
@keyframes surgir{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
@keyframes piscar{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.l,.c{animation:none}}
</style>
<rect x=".5" y=".5" width="719" height="${altura - 1}" rx="10" fill="#0D1117" stroke="#2B5C85"/>
<path d="M.5 40V10.5a10 10 0 0 1 10-10h699a10 10 0 0 1 10 10V40z" fill="#16324F"/>
<circle cx="24" cy="20" r="6" fill="#FF5F57"/><circle cx="44" cy="20" r="6" fill="#FEBC2E"/><circle cx="64" cy="20" r="6" fill="#28C840"/>
<text x="360" y="25" text-anchor="middle" fill="#9AD0EC">vinicius@joinville: ~</text>
${corpo}
<text x="28" y="${fim - 8}" fill="#5FA3CF">$ <tspan class="c" fill="#9AD0EC">▋</tspan></text>
</svg>
`;
}

function substituir(texto, nome, conteudo) {
  const partes = texto.split(new RegExp(`<!-- ${nome}:(?:inicio|fim) -->`));
  if (partes.length !== 3) throw new Error(`Marcadores de '${nome}' ausentes ou repetidos no README`);
  return `${partes[0]}<!-- ${nome}:inicio -->\n\n${conteudo}\n\n<!-- ${nome}:fim -->${partes[2]}`;
}

const perfil = JSON.parse(readFileSync(caminho("perfil.json"), "utf8"));
const repos = JSON.parse(await baixar(`https://api.github.com/users/${perfil.usuario}/repos?sort=pushed&per_page=30`, process.env.GITHUB_TOKEN));
const recentes = repos.filter((r) => !r.fork && r.name !== perfil.usuario).slice(0, 5);

await Promise.all(perfil.contatos.map(badge));
// Gera tudo em memória antes de gravar, para uma falha não deixar o perfil pela metade.
const arquivos = [
  ["assets/terminal.svg", terminal(perfil, recentes[0])],
  ["assets/stack.svg", await painelStack(perfil.stack)],
  ["assets/aprendendo.svg", await trilha(perfil.aprendendo)],
];
const certificados = perfil.certificados.map((c, i) => {
  const src = `assets/certificados/${slug(c.nome)}.svg`;
  arquivos.push([src, cartaoCertificado(c, i)]);
  return imagemComLink(src, 350, `${c.nome} — ${c.detalhe}`, c.link);
});
const projetos = perfil.projetos.map((p) => {
  const src = `assets/projetos/${p.repo}.svg`;
  arquivos.push([src, cartaoProjeto(p)]);
  return imagemComLink(src, 350, `${p.nome} — ${p.descricao}`, `https://github.com/${perfil.usuario}/${p.repo}`);
});

let readme = readFileSync(caminho("README.md"), "utf8").replace(/\r\n/g, "\n");
readme = substituir(readme, "projetos", centralizar(projetos));
readme = substituir(readme, "certificados", centralizar(certificados));
readme = substituir(readme, "recentes", recentes.map((r) =>
  `- [**${r.name}**](${r.html_url}) · ${r.language ?? "—"} · ${dataBrasilia(new Date(r.pushed_at))}`).join("\n"));

for (const [relativo, svg] of arquivos) salvar(relativo, svg);
writeFileSync(caminho("README.md"), readme);
