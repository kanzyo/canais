// Central de Canais: entrega a página na rede de casa e diz quais canais estão no ar.
// Sem instalação de nada: só o Node. Rodar com "node servidor.mjs".
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { consultaTodos } from "./youtube.mjs";

const PASTA = dirname(fileURLToPath(import.meta.url));
const PORTA = Number(process.env.PORTA) || 8090;
const VALIDADE = 5 * 60 * 1000; // consulta o YouTube no máximo a cada 5 minutos

// Só estes arquivos saem do computador.
const ARQUIVOS = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/canais.json": ["canais.json", "application/json; charset=utf-8"],
};

const situacao = {}; // id do canal -> { aoVivo, video, titulo, comeca }
let ultimaConsulta = 0;
let consultando = null;

async function consulta() {
  const { canais } = JSON.parse(await readFile(join(PASTA, "canais.json"), "utf8"));
  await consultaTodos(canais, situacao);
  ultimaConsulta = Date.now();
}

function atualiza() {
  if (!consultando && Date.now() - ultimaConsulta > VALIDADE) {
    consultando = consulta()
      .catch((erro) => console.log(`Não consegui atualizar os canais: ${erro.message}`))
      .finally(() => { consultando = null; });
  }
}

function enderecoNaRede() {
  const ips = Object.values(networkInterfaces()).flat()
    .filter((r) => r.family === "IPv4" && !r.internal).map((r) => r.address);
  const ip = ips.find((i) => i.startsWith("192.168.")) || ips.find((i) => i.startsWith("10."));
  return ip ? `http://${ip}:${PORTA}` : null;
}

const servidor = createServer(async (pedido, resposta) => {
  const caminho = pedido.url.split("?")[0];
  if (pedido.method !== "GET") return resposta.writeHead(405).end();
  if (caminho === "/api/agora") {
    atualiza();
    resposta.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return resposta.end(JSON.stringify({ situacao, consultando: Boolean(consultando), endereco: enderecoNaRede() }));
  }
  const arquivo = ARQUIVOS[caminho] || (/^\/logos\/\d+\.jpg$/.test(caminho) && [caminho.slice(1), "image/jpeg"]);
  if (!arquivo) return resposta.writeHead(404).end("Não encontrado");
  try {
    const conteudo = await readFile(join(PASTA, arquivo[0]));
    resposta.writeHead(200, { "Content-Type": arquivo[1], "Cache-Control": "no-cache" });
    resposta.end(conteudo);
  } catch {
    resposta.writeHead(500).end("Erro ao abrir o arquivo");
  }
});

servidor.on("error", (erro) => {
  console.log(erro.code === "EADDRINUSE" ? "A central já está aberta." : erro.message);
  process.exit(erro.code === "EADDRINUSE" ? 0 : 1);
});

servidor.listen(PORTA, "0.0.0.0", () => {
  console.log("Central de Canais no ar. Deixe esta janela aberta (pode minimizar).");
  console.log(`Neste computador: http://localhost:${PORTA}`);
  console.log(`Na TV:            ${enderecoNaRede() || "sem rede no momento"}`);
  atualiza();
});
