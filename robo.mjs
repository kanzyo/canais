// Grava em agora.json quem está ao vivo, para a versão publicada na internet.
// Rodar no notebook: no GitHub o YouTube bloqueia e pede login.
import { readFile, writeFile } from "node:fs/promises";
import { consultaTodos } from "./youtube.mjs";

const { canais } = JSON.parse(await readFile("canais.json", "utf8"));
const situacao = {};
const responderam = await consultaTodos(canais, situacao);
console.log(`${responderam} de ${canais.length} canais responderam; ${Object.values(situacao).filter((s) => s.aoVivo).length} ao vivo.`);
if (responderam <= canais.length / 2) throw new Error("Poucos canais responderam: agora.json não foi alterado.");
await writeFile("agora.json", JSON.stringify({ situacao, atualizado: Date.now() }));
