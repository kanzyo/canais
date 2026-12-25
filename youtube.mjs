// Pergunta ao YouTube quais canais estão ao vivo. Usado pelo servidor.mjs (casa) e pelo robo.mjs (internet).
const POR_VEZ = 3; // mais que isso o YouTube começa a recusar

const extrai = (texto, regra) => (texto.match(regra) || [])[1];

function limpa(texto) {
  return texto
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function consultaCanal(id) {
  const resposta = await fetch(`https://www.youtube.com/channel/${id}/live`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36",
      "Accept-Language": "pt-BR",
      Cookie: "SOCS=CAI",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  const html = await resposta.text();
  // Sem isto, um bloqueio do YouTube viraria "fora do ar" em todos os canais.
  if (html.includes('"status":"LOGIN_REQUIRED"')) throw new Error("o YouTube pediu login (acesso bloqueado)");
  // O "isLiveNow" da página vem e some; o que não falha é o bloco "videoDetails" do vídeo.
  const inicio = html.indexOf('"videoDetails":{');
  if (inicio < 0) {
    if (/<link rel="canonical" href="https:\/\/www\.youtube\.com\/(channel\/|@)/.test(html)) return { aoVivo: false };
    throw new Error("página diferente do esperado");
  }
  const detalhes = html.slice(inicio, inicio + 8000);
  const video = extrai(detalhes, /"videoId":"([\w-]{11})"/);
  const titulo = limpa(extrai(html, /<meta name="title" content="([^"]*)"/) || "")
    .replace(/^[\s\u200b🔴]*(\[ao vivo\]|ao vivo\s*:)?\s*/iu, ""); // o selo da tela já diz "Ao vivo"
  if (detalhes.includes('"isLive":true')) {
    return html.includes('"playableInEmbed":false') ? { aoVivo: false } : { aoVivo: true, video, titulo };
  }
  const comeca = Number(extrai(html, /"scheduledStartTime":"(\d+)"/)) * 1000;
  return comeca > Date.now() ? { aoVivo: false, titulo, comeca } : { aoVivo: false };
}

// Preenche "situacao" e devolve quantos canais responderam.
export async function consultaTodos(canais, situacao) {
  const fila = [...canais];
  let responderam = 0;
  const trabalhador = async () => {
    for (let canal = fila.shift(); canal; canal = fila.shift()) {
      try {
        situacao[canal.id] = await consultaCanal(canal.id);
        responderam++;
      } catch (erro) {
        // Falhou: mantém o que se sabia antes, para o canal não sumir por um soluço da internet.
        console.log(`Sem resposta de ${canal.nome}: ${erro.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: POR_VEZ }, trabalhador));
  return responderam;
}
