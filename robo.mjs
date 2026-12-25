// Roda no GitHub a cada poucos minutos: monta a pasta "publicar" com a página e quem está ao vivo.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { consultaTodos } from "./youtube.mjs";

const { canais } = JSON.parse(await readFile("canais.json", "utf8"));
let anterior = {};
try {
  const resposta = await fetch(`${process.env.SITE}/agora.json?${Date.now()}`, { signal: AbortSignal.timeout(10000) });
  if (resposta.ok) anterior = await resposta.json();
} catch { /* primeira vez, ou site fora: começa do zero */ }

const situacao = anterior.situacao || {};
const responderam = await consultaTodos(canais, situacao);
const aoVivo = Object.values(situacao).filter((s) => s.aoVivo).length;
console.log(`${responderam} de ${canais.length} canais responderam; ${aoVivo} ao vivo.`);
// Só avança a hora se a maioria respondeu; com hora velha, a página deixa de confiar na lista.
const atualizado = responderam > canais.length / 2 ? Date.now() : anterior.atualizado || 0;

await mkdir("publicar", { recursive: true });
for (const item of ["index.html", "canais.json", "logos"]) await cp(item, `publicar/${item}`, { recursive: true });
await writeFile("publicar/agora.json", JSON.stringify({ situacao, atualizado }));
