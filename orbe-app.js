/* Orbe do Jarvis — pacote de produção.
   Gerado por empacotar-orbe.py a partir de orbe-vivo/: orb-chat.js, maos.js, tela.js, voz-interrupcao.js.
   Não edite à mão: mexa nos originais e rode o script de novo. */

/* ---- orb-chat.js ---- */
// Conversa com o Jarvis dentro do orbe.
// Fala com o servidor local (servidor.py), que acorda o agente e devolve o texto.
(function () {
  var campo = document.getElementById("busca");
  if (!campo) return;

  var busca = campo.closest(".cmd");
  var botaoFoto = document.createElement("button");
  botaoFoto.type = "button";
  botaoFoto.className = "foto";
  botaoFoto.id = "foto";
  botaoFoto.title = "Mandar uma foto para o Jarvis ver";
  botaoFoto.textContent = "foto";
  var entradaFoto = document.createElement("input");
  entradaFoto.type = "file";
  entradaFoto.accept = "image/*";
  entradaFoto.setAttribute("capture", "environment");
  // escondido mas renderizado: no iPhone um input com display:none não abre
  // a câmera nem a galeria quando o botão chama click()
  entradaFoto.style.position = "fixed";
  entradaFoto.style.left = "-9999px";
  entradaFoto.style.top = "0";
  entradaFoto.style.width = "1px";
  entradaFoto.style.height = "1px";
  entradaFoto.style.opacity = "0";
  entradaFoto.style.pointerEvents = "none";
  if (busca) {
    busca.insertBefore(botaoFoto, campo);
    busca.appendChild(entradaFoto);
  }
  var fotoBase64 = null;

  var balao = document.createElement("section");
  balao.className = "conversa";
  balao.hidden = true;
  balao.innerHTML =
    '<button class="conversa-x" type="button" aria-label="Fechar conversa">×</button>' +
    '<p class="conversa-eyebrow">jarvis · ao vivo</p>' +
    '<p class="conversa-pergunta"></p>' +
    '<p class="conversa-resposta"></p>';
  document.body.appendChild(balao);

  var elPergunta = balao.querySelector(".conversa-pergunta");
  var elResposta = balao.querySelector(".conversa-resposta");
  var botaoFechar = balao.querySelector(".conversa-x");
  botaoFechar.addEventListener("click", function () { balao.hidden = true; });

  // com a gaveta aberta o balão é uma faixa de uma linha: clicar abre inteiro
  balao.addEventListener("click", function (ev) {
    if (ev.target.closest(".conversa-x")) return;
    balao.classList.toggle("expandida");
  });

  var ocupado = false;
  var ultimoPedido = null;
  var ultimoParcial = "";

  function orbe(acao, arg) {
    var api = window.orbeJarvis;
    if (api && typeof api[acao] === "function") api[acao](arg);
  }

  var vozesBoas = null;
  function carregarVozes() {
    if (!("speechSynthesis" in window)) return;
    var lista = window.speechSynthesis.getVoices() || [];
    if (!lista.length) return;
    var preferidas = /natural|neural|online|google|francisca|antonio|antônio|luciana|maria|thiago/i;
    var pt = lista.filter(function (v) { return /^pt/i.test(v.lang); });
    pt.sort(function (a, b) {
      var pa = preferidas.test(a.name) ? 0 : 1;
      var pb = preferidas.test(b.name) ? 0 : 1;
      return pa - pb;
    });
    vozesBoas = pt.length ? pt : lista;
  }
  if ("speechSynthesis" in window) {
    carregarVozes();
    window.speechSynthesis.onvoiceschanged = carregarVozes;
  }

  function velocidade() {
    var v = 1.0;
    try { v = parseFloat(localStorage.getItem("orbe-voz-velocidade") || "1") || 1; } catch (e) {}
    return Math.min(1.6, Math.max(0.7, v));
  }

  // motor da voz: "local" (piper, instantâneo), "nuvem" (edge-tts) ou "navegador"
  function motorVoz() {
    var m = "local";
    try { m = localStorage.getItem("orbe-voz-motor") || "local"; } catch (e) {}
    return (m === "nuvem" || m === "navegador") ? m : "local";
  }

  // personalidade da fala: muda ritmo, respiro e tamanho da frase falada.
  // não muda fato nem conteúdo: o texto é o mesmo, a cadência é outra.
  var ESTILOS = {
    jarvis:      { nome: "jarvis",      taxa: 0.97, frase: 26, pausa: 1.0 },
    butler:      { nome: "butler",      taxa: 0.92, frase: 22, pausa: 1.25 },
    executivo:   { nome: "executivo",   taxa: 1.05, frase: 32, pausa: 0.8 },
    companheiro: { nome: "companheiro", taxa: 1.0,  frase: 24, pausa: 1.0 },
    neutro:      { nome: "neutro",      taxa: 1.0,  frase: 32, pausa: 0.9 }
  };
  function estiloVoz() {
    var e = "jarvis";
    try { e = localStorage.getItem("orbe-voz-estilo") || "jarvis"; } catch (err) {}
    return ESTILOS[e] ? e : "jarvis";
  }
  // frase longa cansa o ouvido e soa robótica: parte no ponto natural mais próximo
  function respirar(t) {
    var est = ESTILOS[estiloVoz()] || ESTILOS.jarvis;
    var limite = est.frase;
    return String(t || "").replace(/([.!?])\s+/g, "$1\u0001").split("\u0001").map(function (frase) {
      var palavras = frase.split(/\s+/);
      if (palavras.length <= limite) return frase;
      var meio = Math.floor(palavras.length / 2);
      var melhor = -1, dist = 99;
      for (var i = Math.max(4, meio - 8); i < Math.min(palavras.length - 4, meio + 8); i++) {
        if (/,$/.test(palavras[i])) { if (Math.abs(i - meio) < dist) { dist = Math.abs(i - meio); melhor = i; } }
      }
      if (melhor < 0) return frase;
      palavras[melhor] = palavras[melhor].replace(/,$/, ".");
      return palavras.slice(0, melhor + 1).join(" ") + " " + palavras.slice(melhor + 1).join(" ");
    }).join(" ");
  }
  function taxaFala() {
    var est = ESTILOS[estiloVoz()] || ESTILOS.jarvis;
    return Math.min(1.6, Math.max(0.6, velocidade() * est.taxa));
  }

  function vozEscolhida() {
    var v = "faber";
    try { v = localStorage.getItem("orbe-voz-nome") || "faber"; } catch (e) {}
    return v;
  }

  /* ---- regência de voz: uma voz por vez ----

     O defeito que isto corrige: a narração das etapas (voz do navegador) e a
     resposta (voz local ou da nuvem) disputavam o mesmo alto-falante. A narração
     ficava na fila do navegador e a resposta começava por cima dela, atropelando.
     Agora existe uma época: quando a resposta toma a vez, toda narração pendente
     morre, e nenhuma linha atrasada entra depois. */

  var audioAtual = null;
  var vozEpoca = 0;          // muda a cada corte: fala antiga perde a validade
  var vozDaResposta = false; // a resposta tomou a vez; narração fica quieta
  var narraPendente = null;  // no máximo uma frase esperando
  var narracaoFechada = false; // a resposta já foi pedida: nada novo entra
  var falaEsperando = null;    // resposta esperando a etapa terminar
  var ultimaNarrada = "";

  function cortarVoz() {
    vozEpoca++;
    vozDaResposta = false;
    narracaoFechada = false;
    falaEsperando = null;
    narraPendente = null;
    ultimaNarrada = "";
    window.orbeFalando = false;
    try { if (audioAtual) { audioAtual.pause(); audioAtual.currentTime = 0; } } catch (e) {}
    try { if (audioEtapa) { audioEtapa.pause(); audioEtapa.currentTime = 0; } } catch (e) {}
    audioAtual = null;
    audioEtapa = null;
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    pararFluxo();
    pararParcial();
    reiniciarParcial();
  }

  // nome antigo, usado pela interrupção por voz e pelos ajustes
  var pararFala = cortarVoz;
  window.orbePararFala = cortarVoz;
  window.orbeFalar = function (texto) { falar(texto); };
  window.orbePedidoAtual = function () { return ultimoPedido; };

  /* ---- fala em partes: o som começa no primeiro bloco, não no fim ---- */

  var ctxAudio = null;
  var fluxoAudio = null;   // { ctx, fontes[], proximo, ativo, fechado, blocos }

  function ctxSom() {
    if (!window.AudioContext && !window.webkitAudioContext) return null;
    if (!ctxAudio) {
      try { ctxAudio = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { return null; }
    }
    if (ctxAudio.state === "suspended") { try { ctxAudio.resume(); } catch (e) {} }
    return ctxAudio;
  }

  function pararFluxo() {
    if (!fluxoAudio) return;
    fluxoAudio.ativo = false;
    var f = fluxoAudio.fontes;
    for (var i = 0; i < f.length; i++) { try { f[i].stop(); } catch (e) {} }
    fluxoAudio = null;
  }

  /* ---- fala do parcial: fala enquanto o Jarvis ainda escreve ----
     O parcial chega como texto que cresce. Falamos só o trecho novo, cortado
     em fim de frase, e o que já foi dito não se repete: a resposta final fala
     apenas a sobra. Assim o som começa cedo sem dizer nada duas vezes. */
  var parcialFalado = "";
  var parcialFila = [];
  var parcialTocando = false;
  var parcialProximo = 0;      // instante (relógio do ctx) do próximo bloco
  var parcialFontes = [];
  var parcialAgenda = null;

  function falarParcialLigado() {
    if (motorVoz() === "navegador") return false;       // o navegador não faz fluxo
    if (!narrarAtivo()) return false;
    var ctx = ctxSom();
    if (!ctx || ctx.state !== "running") return false;  // sem gesto não há som
    return true;
  }

  function reiniciarParcial() {
    parcialFalado = "";
    parcialFila.length = 0;
    parcialTocando = false;
    parcialProximo = 0;
  }

  function pararParcial() {
    parcialFila.length = 0;
    parcialTocando = false;
    parcialProximo = 0;
    if (parcialAgenda) { clearTimeout(parcialAgenda); parcialAgenda = null; }
    for (var i = 0; i < parcialFontes.length; i++) {
      try { parcialFontes[i].stop(); } catch (e) {}
    }
    parcialFontes = [];
  }

  // recorta do parcial só o que ainda não foi falado
  function recorteParcial(parcial, definitivo) {
    var p = String(parcial || "");
    if (!p) return "";
    if (p.indexOf(parcialFalado) !== 0) {   // o agente reescreveu o começo
      parcialFalado = "";
      parcialFila.length = 0;
      pararParcial();
    }
    var novo = p.slice(parcialFalado.length);
    if (!novo.trim()) return "";
    var corte = novo.length;
    if (!definitivo) {
      var frase = novo.match(/[\s\S]*[.!?…][\s"')\]»]*\s/);   // até a última frase fechada
      if (frase) {
        corte = frase[0].length;
      } else {
        // sem ponto ainda: só vale a pena falar depois de uma vírgula e de
        // texto suficiente, senão sai palavra cortada
        var virgula = novo.lastIndexOf(", ");
        if (novo.length < 70 || virgula < 20) return "";
        corte = virgula + 2;
      }
    }
    var pedaco = novo.slice(0, corte).trim();
    parcialFalado = p.slice(0, parcialFalado.length + corte);
    return pedaco;
  }

  function ditadoParcial(parcial) {
    if (!falarParcialLigado()) { return; }
    var pedaco = recorteParcial(parcial, false);
    if (!pedaco) return;
    var limpo = respirar(paraFalaTexto(pedaco));
    if (!limpo || limpo.split(/\s+/).length < 2) return;
    parcialFila.push(limpo.slice(0, 400));
    bombearParcial();
  }

  function bombearParcial() {
    if (parcialTocando || !parcialFila.length) return;
    var ctx = ctxSom();
    if (!ctx || ctx.state !== "running") { parcialFila.length = 0; return; }
    // no máximo 3 s de som agendado à frente: se a resposta chegar, a espera é curta
    if (parcialProximo > ctx.currentTime + 3) {
      if (parcialAgenda) return;
      parcialAgenda = setTimeout(function () { parcialAgenda = null; bombearParcial(); }, 600);
      return;
    }
    if (!(window.fetch && window.TextDecoder && window.ReadableStream)) { parcialFila.length = 0; return; }
    parcialTocando = true;
    var trecho = parcialFila.shift();
    var epoca = vozEpoca;
    var url = "/api/falar-fluxo?texto=" + encodeURIComponent(trecho) + "&voz=" + vozEscolhida();
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error("sem fluxo");
      var leitor = r.body && r.body.getReader ? r.body.getReader() : null;
      if (!leitor) throw new Error("sem fluxo");
      var dec = new TextDecoder();
      var resto = "";
      function passo() {
        return leitor.read().then(function (x) {
          if (x.done || epoca !== vozEpoca) return;
          resto += dec.decode(x.value, { stream: true });
          var linhas = resto.split("\n");
          resto = linhas.pop();
          for (var i = 0; i < linhas.length; i++) {
            if (!linhas[i].trim()) continue;
            var obj;
            try { obj = JSON.parse(linhas[i]); } catch (e) { continue; }
            if (obj.fim || obj.erro || !obj.pcm) continue;
            var buf = pcmParaBuffer(ctx, obj.pcm, obj.taxa || 22050);
            var fonte = ctx.createBufferSource();
            fonte.buffer = buf;
            fonte.connect(ctx.destination);
            var inicio = Math.max(ctx.currentTime + 0.06, parcialProximo);
            fonte.start(inicio);
            parcialProximo = inicio + buf.duration;
            parcialFontes.push(fonte);
          }
          return passo();
        });
      }
      return passo();
    }).catch(function () {
      // sem áudio do parcial: o texto continua chegando na tela
    }).then(function () {
      parcialTocando = false;
      bombearParcial();
    });
  }

  // tira do texto final o que o parcial já falou
  function sobraNaoFalada(bruto) {
    if (!parcialFalado) return String(bruto || "");
    var a = parcialFalado.replace(/\s+/g, " ").trim();
    var b = String(bruto || "").replace(/\s+/g, " ").trim();
    var i = 0, limite = Math.min(a.length, b.length);
    while (i < limite && a.charAt(i) === b.charAt(i)) i++;
    while (i > 0 && i < b.length && b.charAt(i) !== " ") i--;   // não corta palavra
    return b.slice(i).trim();
  }

  // PCM 16 bits mono little-endian em base64 vira buffer de som
  function pcmParaBuffer(ctx, b64, taxa) {
    var bruto = atob(b64);
    var n = bruto.length >> 1;
    var buf = ctx.createBuffer(1, n, taxa);
    var canal = buf.getChannelData(0);
    for (var i = 0; i < n; i++) {
      var v = (bruto.charCodeAt(2 * i + 1) << 8) | bruto.charCodeAt(2 * i);
      if (v >= 0x8000) v -= 0x10000;
      canal[i] = v / 32768;
    }
    return buf;
  }

  function falarFluxo(texto, taxa, epoca) {
    var ctx = ctxSom();
    var leitorOk = window.fetch && window.TextDecoder && window.ReadableStream;
    if (!ctx || !leitorOk) { falarArquivoInteiro(texto, taxa, epoca); return; }
    // O som só toca com o contexto de áudio acordado. Sem gesto do usuário ele
    // dorme e nada soaria nunca: nesse caso volta ao caminho antigo em vez de
    // ficar mudo.
    if (ctx.state !== "running") {
      var decidido = false;
      var decidir = function (pode) {
        if (decidido) return;
        decidido = true;
        if (!pode) { pararFluxo(); falarArquivoInteiro(texto, taxa, epoca); return; }
        iniciar();
      };
      try {
        ctx.resume().then(function () { decidir(ctx.state === "running"); },
                          function () { decidir(false); });
      } catch (e) { decidir(false); }
      setTimeout(function () { decidir(ctx.state === "running"); }, 700);
    } else {
      iniciar();
    }

    function iniciar() {
    var estado = { ctx: ctx, fontes: [], proximo: 0, ativo: true, fechado: false, blocos: 0 };
    fluxoAudio = estado;
    var url = "/api/falar-fluxo?texto=" + encodeURIComponent(texto.slice(0, 1200)) +
              "&voz=" + vozEscolhida();
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error("sem fluxo");
      var leitor = r.body && r.body.getReader ? r.body.getReader() : null;
      if (!leitor) throw new Error("sem fluxo");
      var dec = new TextDecoder();
      var resto = "";

      function tocar(linha) {
        var obj = JSON.parse(linha);
        if (obj.fim) { estado.fechado = true; fecharSeVazio(); return; }
        if (obj.erro) throw new Error(obj.erro);
        var buf = pcmParaBuffer(ctx, obj.pcm, obj.taxa || 22050);
        var fonte = ctx.createBufferSource();
        fonte.buffer = buf;
        fonte.playbackRate.value = taxa || 1;
        fonte.connect(ctx.destination);
        var inicio = Math.max(ctx.currentTime + 0.05, estado.proximo);
        fonte.start(inicio);
        estado.proximo = inicio + buf.duration / (taxa || 1);
        estado.blocos++;
        estado.fontes.push(fonte);
        fonte.onended = function () {
          if (!estado.ativo || epoca !== vozEpoca) return;
          if (estado.fechado && fonte === estado.fontes[estado.fontes.length - 1]) {
            terminarResposta(epoca);
          }
        };
      }

      function fecharSeVazio() {
        if (!estado.blocos && estado.ativo) terminarResposta(epoca);
      }

      function passo() {
        return leitor.read().then(function (r) {
          if (!estado.ativo || epoca !== vozEpoca) return;
          if (r.done) { estado.fechado = true; fecharSeVazio(); return; }
          resto += dec.decode(r.value, { stream: true });
          var partes = resto.split("\n");
          resto = partes.pop();
          for (var i = 0; i < partes.length; i++) {
            if (partes[i].trim()) tocar(partes[i]);
          }
          return passo();
        });
      }
      return passo();
    }).catch(function () {
      if (epoca !== vozEpoca) return;
      pararFluxo();
      falarArquivoInteiro(texto, taxa, epoca);   // fluxo falhou: cai na fala inteira
    });
    }
  }

  function falarNoNavegador(texto, epoca, taxa) {
    if (!("speechSynthesis" in window) || !texto) { terminarResposta(epoca); return; }
    try {
      if (!vozesBoas) carregarVozes();
      var fala = new SpeechSynthesisUtterance(texto.slice(0, 900));
      fala.lang = "pt-BR";
      fala.rate = taxa || taxaFala();
      fala.pitch = estiloVoz() === "butler" ? 0.92 : 0.98;
      if (vozesBoas && vozesBoas.length) fala.voice = vozesBoas[0];
      fala.onend = fala.onerror = function () { terminarResposta(epoca); };
      window.speechSynthesis.speak(fala);
    } catch (e) { terminarResposta(epoca); }
  }

  function terminarResposta(epoca) {
    if (epoca !== vozEpoca) return;   // já houve outro pedido: não mexe no estado novo
    window.orbeFalando = false;
    vozDaResposta = false;
    ultimaNarrada = "";
  }

  function falar(texto) {
    if (!texto) return;
    // o que o parcial já falou não se repete: a resposta fala só a sobra
    texto = respirar(paraFalaTexto(sobraNaoFalada(texto)));
    if (!texto) {                       // já foi tudo dito durante o trabalho
      pararParcial();
      window.orbeFalando = false;
      vozDaResposta = false;
      return;
    }
    var taxa = taxaFala();
    // a narração em curso termina primeiro: a resposta não atropela a etapa
    var etapaTocando = !!(audioEtapa && !audioEtapa.paused && !audioEtapa.ended);
    var navegadorTocando = !!(window.speechSynthesis && window.speechSynthesis.speaking && !audioEtapa);
    narracaoFechada = true;
    narraPendente = null;
    if (etapaTocando || navegadorTocando) {
      falaEsperando = { texto: texto, taxa: taxa };
      var soltar = function () {
        var p = falaEsperando;
        falaEsperando = null;
        if (p) falarAgora(p.texto, p.taxa);
      };
      if (etapaTocando) {
        audioEtapa.addEventListener("ended", soltar, { once: true });
        // rede de segurança: se o evento não vier, solta no fim da duração
        var ms = Math.max(1200, (audioEtapa.duration || 4) * 1000 + 600);
        setTimeout(function () { if (falaEsperando) soltar(); }, ms);
      } else {
        setTimeout(soltar, 900);
      }
      return;
    }
    falarAgora(texto, taxa);
  }

  function falarAgora(texto, taxa) {
    // o som do parcial que já está na fila do áudio toca até o fim antes da
    // resposta: espera no máximo aqueles 3 s agendados, nunca um minuto
    var ctx = ctxSom();
    var espera = ctx ? Math.max(0, parcialProximo - ctx.currentTime) : 0;
    parcialFila.length = 0;
    if (espera > 0.15) {
      setTimeout(function () { falarAgoraDeFato(texto, taxa); }, Math.min(3000, espera * 1000) + 80);
      return;
    }
    falarAgoraDeFato(texto, taxa);
  }

  function falarAgoraDeFato(texto, taxa) {
    cortarVoz();
    narracaoFechada = true;
    vozEpoca++;
    var epoca = vozEpoca;
    // a vez é da resposta desde já: a narração para aqui, não espera o áudio chegar
    vozDaResposta = true;
    window.orbeFalando = true;
    var motor = motorVoz();
    if (motor === "navegador") { falarNoNavegador(texto, epoca, taxa); return; }
    // voz local: fala em partes, o som começa no primeiro bloco
    if (motor !== "nuvem") { falarFluxo(texto, taxa, epoca); return; }
    falarArquivoInteiro(texto, taxa, epoca);
  }

  // caminho antigo e rede de segurança: a fala inteira num arquivo só
  function falarArquivoInteiro(texto, taxa, epoca) {
    var motor = motorVoz();
    var url = "/api/falar?texto=" + encodeURIComponent(texto.slice(0, 1200)) +
              "&motor=" + motor + "&v=" + (taxa || velocidade()) + "&voz=" + vozEscolhida();
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error("sem voz");
      return r.blob();
    }).then(function (blob) {
      if (epoca !== vozEpoca) return;
      var a = new Audio(URL.createObjectURL(blob));
      a.playbackRate = taxa || velocidade();
      audioAtual = a;
      a.addEventListener("ended", function () { terminarResposta(epoca); });
      a.addEventListener("error", function () { falarNoNavegador(texto, epoca, taxa); });
      a.play().catch(function () { falarNoNavegador(texto, epoca, taxa); });
    }).catch(function () { falarNoNavegador(texto, epoca, taxa); });
  }

  /* ---- progresso ao vivo: o agente escreve, a página lê e narra ---- */

  var progressoLido = 0;

  function narrarAtivo() {
    try { return localStorage.getItem("orbe-narra") !== "0"; } catch (e) { return true; }
  }

  // texto escrito vira fala: símbolo, moeda, número com milhar e pontuação
  // tinham leitura errada no sintetizador
  function paraFalaTexto(t) {
    return String(t || "")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^[-*]\s+/gm, "")
      .replace(/US\$\s*/g, "dólares ")
      .replace(/R\$\s*/g, "reais ")
      .replace(/€\s*/g, "euros ")
      .replace(/(\d)\s?%/g, "$1 por cento")
      .replace(/(\d)\.(\d{3})/g, "$1$2")
      .replace(/\s*[·•|]\s*/g, ", ")
      .replace(/\s*[—–]\s*/g, ", ")
      .replace(/→/g, " para ")
      .replace(/\s*\/\s*/g, " ou ")
      .replace(/\b(\d+)\s?d\b/g, "$1 dias")
      .replace(/\b(\d+)\s?h\b/g, "$1 horas")
      .replace(/\b(\d+)\s?min\b/g, "$1 minutos")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_`~^#]/g, "")
      .replace(/^\s*>\s*/gm, "")
      .replace(/([^\d])[;:]\s*/g, "$1, ")
      .replace(/\s*([,])\s*/g, "$1 ")
      .replace(/(\d), (\d)/g, "$1,$2")   // 184,73 é decimal, não pausa
      .replace(/\s+/g, " ")
      .trim();
  }

  // a etapa é escrita para ler, não para falar: tira caminho, hash, nome de
  // arquivo, métrica entre parênteses e o separador "·" que virava pausa
  function paraFala(texto) {
    var t = String(texto || "")
      .replace(/\([^()]*\)/g, " ")
      .replace(/[·•|]+/g, ", ")
      .replace(/_+/g, " ")
      .replace(/(?:[a-zA-Z]:)?[\\/][^\s,]+/g, " ")
      .replace(/\b[\w-]+\.(?:jsonl|ndjson|json|py|js|html?|mp4|mp3|wav|png|jpe?g|pdf|csv|txt|md)\b/gi, " ")
      .replace(/\b[0-9a-f]{8,}\b/gi, " ")
      .replace(/\b\d+\s?ms\b/gi, " ")
      .replace(/\breflex\b/gi, "reflexo")
      .replace(/\s*([,;])\s*/g, "$1 ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,;:.]+|[\s,;:.]+$/g, "")
      .trim();
    t = paraFalaTexto(t);
    if (!t || t.split(/\s+/).length < 2) return "";
    if (t.length > 150) t = t.slice(0, 150).replace(/\s+\S*$/, "") + ".";
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // uma faixa própria para a etapa falada, no mesmo motor e timbre da resposta
  var audioEtapa = null;
  function falarEtapa(frase) {
    if (motorVoz() === "navegador") { dizerNarracao(frase); return; }
    var epoca = vozEpoca;
    var url = "/api/falar?texto=" + encodeURIComponent(frase.slice(0, 300)) +
              "&motor=" + motorVoz() + "&v=" + taxaFala() + "&voz=" + vozEscolhida();
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error("sem voz");
      return r.blob();
    }).then(function (blob) {
      if (epoca !== vozEpoca || vozDaResposta || narracaoFechada) return;
      var a = new Audio(URL.createObjectURL(blob));
      a.playbackRate = taxaFala();
      audioEtapa = a;
      a.addEventListener("ended", function () {
        var epocaAtual = vozEpoca;
        if (epocaAtual !== epoca || vozDaResposta) { narraPendente = null; return; }
        audioEtapa = null;
        if (narraPendente) { var p = narraPendente; narraPendente = null; dizerNarracao(p); }
      });
      a.play().catch(function () { dizerNarracao(frase); });
    }).catch(function () { dizerNarracao(frase); });
  }

  function narrarLinha(texto) {
    if (!narrarAtivo() || vozDaResposta || narracaoFechada || window.orbeFalando) return;
    // só há etapas para narrar enquanto o pedido está em curso: leitura feita
    // depois que a resposta chegou era a etapa velha falando fora de hora
    if (!document.querySelector(".conversa.pensando")) return;
    if (!("speechSynthesis" in window)) return;
    var frase = paraFala(respirar(paraFalaTexto(texto)));
    if (!frase || frase === ultimaNarrada) return;
    ultimaNarrada = frase;
    // falando agora: guarda só a mais nova. Fila comprida virava atraso e
    // a narração de etapas velhas continuava depois do trabalho pronto
    if (audioEtapa || (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending))) {
      narraPendente = frase;
      return;
    }
    falarEtapa(frase);
  }

  function dizerNarracao(frase) {
    var epoca = vozEpoca;
    try {
      var fala = new SpeechSynthesisUtterance(frase);
      fala.lang = "pt-BR";
      fala.rate = velocidade();
      fala.pitch = 0.98;
      fala.volume = 0.85;
      if (vozesBoas && vozesBoas.length) fala.voice = vozesBoas[0];
      fala.onend = fala.onerror = function () {
        if (epoca !== vozEpoca || vozDaResposta) { narraPendente = null; return; }
        if (narraPendente) { var p = narraPendente; narraPendente = null; dizerNarracao(p); }
      };
      window.speechSynthesis.speak(fala);
    } catch (e) {}
  }

  function lerProgresso(id) {
    fetch("/api/progresso?id=" + encodeURIComponent(id))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var linhas = (d && d.linhas) || [];
        if (linhas.length <= progressoLido) return;
        for (var i = progressoLido; i < linhas.length; i++) {
          var texto = String(linhas[i]).trim();
          if (!texto) continue;
          if (window.orbeEtapa) { try { window.orbeEtapa(texto); } catch (e) {} }
          narrarLinha(texto);
        }
        progressoLido = linhas.length;
      })
      .catch(function () {});
  }

  window.orbeLerProgresso = lerProgresso;

  function esperar(id, tentativas) {
    if (!tentativas) {
      progressoLido = 0;
      ultimoParcial = "";
      reiniciarParcial();          // pedido novo: a fala do parcial recomeça
      var relogioProgresso = setInterval(function () {
        if (!document.querySelector(".conversa.pensando")) {
          clearInterval(relogioProgresso);
          return;
        }
        lerProgresso(id);
      }, 1000);
    }
    // o servidor já grava um parcial na hora: a primeira leitura é cedo,
    // e depois entra no ritmo de 1,5 s
    var atraso = tentativas === 0 ? 350 : 900;   // parcial mais frequente: a fala acompanha o texto
    setTimeout(function () {
      fetch("/api/resposta?id=" + encodeURIComponent(id))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.cancelado) {
            ocupado = false;
            balao.className = "conversa pronta";
            elResposta.textContent = "interrompido a seu pedido.";
            // a faixa de etapas ficava com a bolinha girando para sempre: nenhum
            // passo terminava, então ela nunca recolhia
            if (window.orbeEtapas) {
              try { window.orbeEtapas([{ t: "interrompido", e: "feito" }], "jarvis · etapas"); } catch (e) {}
            }
            return;
          }
          // resposta em construção: o agente grava o que já sabe antes do fim
          if (d && !d.resposta && d.parcial) {
            var parcial = String(d.parcial);
            if (parcial !== ultimoParcial) {
              ultimoParcial = parcial;
              elResposta.textContent = parcial;
              ditadoParcial(parcial);   // fala enquanto o texto ainda cresce
              if (window.orbeParcial) { try { window.orbeParcial(parcial); } catch (e) {} }
            }
            esperar(id, tentativas + 1);
            return;
          }
          if (d && d.resposta) {
            ocupado = false;
            elResposta.textContent = d.resposta;
            balao.className = "conversa pronta";
            // a resposta chegou: nada de narração atrasada falando por cima dela
            if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
            narraPendente = null;
            if (window.orbeResultado) {
              try {
                window.orbeResultado({
                  pergunta: elPergunta.textContent,
                  resposta: d.resposta,
                  titulo: d.titulo || "",
                  dominios: d.dominios || [],
                  nos: d.nos || [],
                  midia: d.midia || "",
                  ferramentas: d.ferramentas || [],
                  etapas: d.etapas || []
                });
              } catch (e) {}
            }
            // os domínios citados acendem, sem tomar a cena: quem abre um nó é
            // clique do operador. Antes, o primeiro acendia e chamava selecionar(),
            // que voava a câmera para o nó e tirava o artefato do centro da tela
            if (d.dominios && d.dominios.length) {
              d.dominios.slice(0, 3).forEach(function (nome, i) {
                setTimeout(function () {
                  var indice = window.orbeJarvis && window.orbeJarvis.indiceDoDominio
                    ? window.orbeJarvis.indiceDoDominio(nome) : -1;
                  if (indice < 0) return;
                  orbe("acender", indice);
                }, 400 + i * 500);
              });
            }
            falar(d.resposta);
            return;
          }
          if (tentativas > 480) {          // 12 min: um turno real já levou 4m24
            ocupado = false;
            balao.className = "conversa erro";
            elResposta.textContent =
              "O Jarvis não respondeu em 12 minutos. Confira se a rotina orbe-responde está ativa.";
            if (window.orbeEtapas) {
              try { window.orbeEtapas([{ t: "sem resposta", e: "feito" }], "jarvis · etapas"); } catch (e) {}
            }
            return;
          }
          esperar(id, tentativas + 1);
        })
        .catch(function () {
          ocupado = false;
          balao.className = "conversa erro";
          elResposta.textContent =
            "Sem resposta do servidor local. Abra a página por http://127.0.0.1:8765/.";
          if (window.orbeEtapas) {
            try { window.orbeEtapas([{ t: "servidor local fora do ar", e: "feito" }], "jarvis · etapas"); } catch (e) {}
          }
        });
    }, atraso);
  }

  function reduzirFoto(arquivo, retorno) {
    var leitor = new FileReader();
    leitor.onload = function () {
      var img = new Image();
      img.onload = function () {
        var escala = Math.min(1, 1024 / Math.max(img.width, img.height));
        var tela = document.createElement("canvas");
        tela.width = Math.round(img.width * escala);
        tela.height = Math.round(img.height * escala);
        tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
        retorno(tela.toDataURL("image/jpeg", 0.82));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  }

  botaoFoto.addEventListener("click", function (ev) {
    ev.stopPropagation();
    entradaFoto.click();
  });

  entradaFoto.addEventListener("change", function () {
    var arquivo = entradaFoto.files && entradaFoto.files[0];
    if (!arquivo) return;
    reduzirFoto(arquivo, function (dados) {
      fotoBase64 = dados;
      botaoFoto.textContent = "foto ✓";
      botaoFoto.classList.add("com-foto");
      balao.hidden = false;
      balao.className = "conversa";
      elPergunta.textContent = "Foto anexada. Escreva ou fale o que devo fazer com ela.";
      elResposta.textContent = "";
    });
  });

  // a tela compartilhada tem prioridade sobre a foto da câmera: é o que a pessoa está vendo
  function telaLigada() {
    return !!(window.telaJarvis && window.telaJarvis.ligada);
  }

  function imagemPedido() {
    if (telaLigada() && window.telaJarvis.capturar) {
      try {
        var quadro = window.telaJarvis.capturar();
        if (quadro) return quadro;
      } catch (e) {}
    }
    return fotoBase64;
  }

  function perguntar(texto) {
    if (ocupado || !texto.trim()) return;    ocupado = true;
    // o campo também filtra o orbe: limpar o texto sem avisar deixava dez domínios apagados
    if (campo.value) { campo.value = ""; campo.dispatchEvent(new Event("input")); }
    cortarVoz();
    vozEpoca++;
    narraPendente = null;
    balao.hidden = false;
    balao.className = "conversa pensando";
    balao.classList.remove("expandida");
    elPergunta.textContent = texto;
    elResposta.textContent = "consultando os conhecimentos…";
    // a nova pergunta não herda a superfície da anterior: o painel do domínio
    // ficava aberto com outro assunto enquanto a resposta chegava
    if (window.orbeJarvis && window.orbeJarvis.voltar) {
      // pergunta nova: a superfície da anterior sai de cena de verdade
      try { window.orbeJarvis.voltar(true); } catch (e) {}
    }
    orbe("processar");
    if (window.orbeEtapas) {
      try {
        window.orbeEtapas([
          { t: "pergunta recebida", e: "feito" },
          { t: "reflexo · decidindo a rota", e: "ativo" },
          { t: "consultando os domínios", e: "espera" }
        ], "jarvis · etapas");
      } catch (e) {}
    }
    if (window.orbeBusca) {
      try { window.orbeBusca(texto); } catch (e) {}
    }

    fetch("/api/perguntar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto: texto, imagem: imagemPedido(), tela: telaLigada() })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.erro) {
          ocupado = false;
          balao.className = "conversa erro";
          elResposta.textContent = d.erro;
          return;
        }
        ultimoPedido = d.id;
        // o reflexo já decidiu a rota antes do turno: mostra o que ele entendeu
        if (d.linha && window.orbeEtapa) { try { window.orbeEtapa(d.linha); } catch (e) {} }
        if (window.orbeEtapa) { try { window.orbeEtapa("na fila do Jarvis"); } catch (e) {} }
        if (fotoBase64) {
          fotoBase64 = null;
          botaoFoto.textContent = "foto";
          botaoFoto.classList.remove("com-foto");
        }
        esperar(d.id, 0);
      })
      .catch(function () {
        ocupado = false;
        balao.className = "conversa erro";
        // no site publicado não existe o servidor local: a cena é a mesma, a conversa não
        var local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
        elResposta.textContent = local
          ? "Esta página precisa do servidor local. Rode servidor.py e abra http://127.0.0.1:8765/."
          : "Esta é a demonstração visual do orbe: a conversa roda no Jarvis da sua máquina, em 127.0.0.1:8765. Aqui a cena, os nós e o painel são os mesmos.";
      });
  }

  campo.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      var texto = campo.value;
      if (texto.trim()) perguntar(texto);
    }
  }, true);

  /* ---------------- ajustes: modelo do Jarvis e voz ---------------- */

  var ajustes = document.createElement("section");
  ajustes.className = "ajustes";
  ajustes.hidden = true;
  ajustes.innerHTML =
    '<button class="ajustes-x" type="button" aria-label="Fechar ajustes">×</button>' +
    '<p class="conversa-eyebrow">ajustes do jarvis</p>' +
    '<p class="ajustes-atual">modelo em uso: <b>—</b></p>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">voz</span>' +
    '  <button type="button" data-voz="1">normal</button>' +
    '  <button type="button" data-voz="1.25">rápida</button>' +
    '</div>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">motor</span>' +
    '  <button type="button" data-motor="local">local</button>' +
    '  <button type="button" data-motor="nuvem">nuvem</button>' +
    '  <button type="button" data-motor="navegador">navegador</button>' +
    '</div>' +
    '<div class="ajustes-voz ajustes-estilo">' +
    '  <span class="ajustes-rotulo">personalidade</span>' +
    '  <button type="button" data-estilo="jarvis">jarvis</button>' +
    '  <button type="button" data-estilo="butler">butler</button>' +
    '  <button type="button" data-estilo="executivo">executivo</button>' +
    '  <button type="button" data-estilo="companheiro">companheiro</button>' +
    '  <button type="button" data-estilo="neutro">neutro</button>' +
    '</div>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">timbre</span>' +
    '  <button type="button" data-timbre="faber" data-para="local">faber</button>' +
    '  <button type="button" data-timbre="cadu" data-para="local">cadu</button>' +
    '  <button type="button" data-timbre="thalita" data-para="nuvem">thalita</button>' +
    '  <button type="button" data-timbre="antonio" data-para="nuvem">antonio</button>' +
    '</div>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">comparar</span>' +
    '  <button type="button" data-comparar="1">local × nuvem</button>' +
    '</div>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">narrar</span>' +
    '  <button type="button" data-narra="1">o que ele faz</button>' +
    '  <button type="button" data-narra="0">quieta</button>' +
    '</div>' +
    '<div class="ajustes-voz">' +
    '  <span class="ajustes-rotulo">amostra</span>' +
    '  <button type="button" data-amostra="1">ouvir</button>' +
    '</div>' +
    '<p class="ajustes-rotulo">trocar de modelo — o Jarvis aplica na próxima resposta</p>' +
    '<div class="ajustes-lista"></div>';
  document.body.appendChild(ajustes);

  var listaAjustes = ajustes.querySelector(".ajustes-lista");
  var atualAjustes = ajustes.querySelector(".ajustes-atual b");
  var ligado = null;

  function marcarVoz() {
    var v = velocidade();
    ajustes.querySelectorAll("[data-voz]").forEach(function (b) {
      b.classList.toggle("on", Math.abs(parseFloat(b.getAttribute("data-voz")) - v) < 0.01);
    });
    var m = motorVoz();
    ajustes.querySelectorAll("[data-motor]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-motor") === m);
    });
    var timbre = vozEscolhida();
    ajustes.querySelectorAll("[data-timbre]").forEach(function (b) {
      var alvo = b.getAttribute("data-para");
      b.hidden = (m === "navegador") || (alvo !== m);
      b.classList.toggle("on", b.getAttribute("data-timbre") === timbre);
    });
    ajustes.querySelectorAll("[data-narra]").forEach(function (b) {
      b.classList.toggle("on", (b.getAttribute("data-narra") === "1") === narrarAtivo());
    });
    var est = estiloVoz();
    ajustes.querySelectorAll("[data-estilo]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-estilo") === est);
    });
  }

  ajustes.querySelectorAll("[data-narra]").forEach(function (b) {
    b.addEventListener("click", function () {
      try { localStorage.setItem("orbe-narra", b.getAttribute("data-narra")); } catch (e) {}
      if (b.getAttribute("data-narra") === "0") {
        narraPendente = null;
        ultimaNarrada = "";
        if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
      }
      marcarVoz();
    });
  });

  ajustes.querySelectorAll("[data-motor]").forEach(function (b) {
    b.addEventListener("click", function () {
      var m = b.getAttribute("data-motor");
      try { localStorage.setItem("orbe-voz-motor", m); } catch (e) {}
      var donoDoTimbre = { faber: "local", cadu: "local", edresson: "local",
                           thalita: "nuvem", antonio: "nuvem", francisca: "nuvem" };
      if (donoDoTimbre[vozEscolhida()] !== m) {
        try { localStorage.setItem("orbe-voz-nome", m === "local" ? "faber" : "thalita"); } catch (e) {}
      }
      marcarVoz();
    });
  });

  ajustes.querySelectorAll("[data-estilo]").forEach(function (b) {
    b.addEventListener("click", function () {
      try { localStorage.setItem("orbe-voz-estilo", b.getAttribute("data-estilo")); } catch (e) {}
      marcarVoz();
    });
  });

  ajustes.querySelectorAll("[data-timbre]").forEach(function (b) {
    b.addEventListener("click", function () {
      try { localStorage.setItem("orbe-voz-nome", b.getAttribute("data-timbre")); } catch (e) {}
      marcarVoz();
    });
  });

  ajustes.querySelectorAll("[data-amostra]").forEach(function (b) {
    b.addEventListener("click", function () {
      var frases = {
        jarvis: "Boa noite, meu patrão. A voz do Jarvis está assim agora.",
        butler: "Boa noite, senhor. Às suas ordens, como sempre.",
        executivo: "Pronto. A voz do Jarvis está assim, direta ao ponto.",
        companheiro: "Boa noite. É assim que eu soo por aqui, do seu lado.",
        neutro: "A voz do Jarvis está configurada assim."
      };
      falar(frases[estiloVoz()] || frases.jarvis);
    });
  });

  // toca a mesma frase na voz local e na da nuvem, em sequência, para comparar
  var FRASE_COMPARACAO = "Abri o domínio de rotinas e encontrei três tarefas atrasadas. " +
                         "O resto do dia está sob controle.";

  function tocarFrase(motor, timbre, taxa) {
    return new Promise(function (resolve) {
      var url = "/api/falar?texto=" + encodeURIComponent(respirar(FRASE_COMPARACAO)) +
                "&motor=" + motor + "&v=" + taxa + "&voz=" + timbre;
      fetch(url).then(function (r) {
        if (!r.ok) throw new Error("sem voz");
        return r.blob();
      }).then(function (blob) {
        var a = new Audio(URL.createObjectURL(blob));
        a.playbackRate = taxa;
        audioAtual = a;
        a.onended = function () { setTimeout(resolve, 350); };
        a.onerror = function () { resolve(); };
        a.play().catch(function () { resolve(); });
      }).catch(function () { resolve(); });
    });
  }

  ajustes.querySelectorAll("[data-comparar]").forEach(function (b) {
    b.addEventListener("click", function () {
      pararFala();
      var taxa = velocidade();
      b.textContent = "local…";
      tocarFrase("local", "faber", taxa).then(function () {
        b.textContent = "nuvem…";
        return tocarFrase("nuvem", "thalita", taxa);
      }).then(function () {
        b.textContent = "local × nuvem";
      });
    });
  });

  ajustes.querySelectorAll("[data-voz]").forEach(function (b) {
    b.addEventListener("click", function () {
      try { localStorage.setItem("orbe-voz-velocidade", b.getAttribute("data-voz")); } catch (e) {}
      marcarVoz();
    });
  });

  function pedirModelo(m) {
    ajustes.hidden = true;
    perguntar("Troque o seu modelo para " + m.id + " no provedor " + m.provider +
              " e confirme em uma linha o modelo em uso.");
  }

  function pintarConfig(dados) {
    ligado = dados.atual || {};
    atualAjustes.textContent = (ligado.model || "?") + " · " + (ligado.provider || "?");
    listaAjustes.textContent = "";
    (dados.modelos || []).forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ajustes-modelo" + (m.id === ligado.model ? " on" : "");
      b.innerHTML = '<b></b><span></span>';
      b.querySelector("b").textContent = m.nome;
      b.querySelector("span").textContent = m.provider + " · " + m.nota;
      b.addEventListener("click", function () { pedirModelo(m); });
      listaAjustes.appendChild(b);
    });
    marcarVoz();
  }

  function abrirAjustes() {
    ajustes.hidden = false;
    fetch("/api/config").then(function (r) { return r.json(); }).then(pintarConfig)
      .catch(function () {
        atualAjustes.textContent = "sem servidor local";
      });
  }

  ajustes.querySelector(".ajustes-x").addEventListener("click", function () { ajustes.hidden = true; });

  var botaoAjustes = document.createElement("button");
  botaoAjustes.type = "button";
  botaoAjustes.className = "ajustes-abrir";
  botaoAjustes.textContent = "ajustes";
  botaoAjustes.title = "Modelo do Jarvis e velocidade da voz";
  botaoAjustes.addEventListener("click", function (ev) {
    ev.stopPropagation();
    if (ajustes.hidden) abrirAjustes(); else ajustes.hidden = true;
  });
  var barraTemas = document.querySelector(".temas");
  if (barraTemas && barraTemas.parentNode) barraTemas.parentNode.insertBefore(botaoAjustes, barraTemas);

  // o botão de voz escuta pelo servidor (transcrição local) e manda a pergunta
  var botaoVoz = document.getElementById("voz");
  var Escuta = window.SpeechRecognition || window.webkitSpeechRecognition;
  var gravacao = null;

  if (botaoVoz && !window.isSecureContext) {
    botaoVoz.title = "O microfone exige https ou localhost.";
  }

  function ouvirPeloNavegador() {
    if (!Escuta) {
      botaoVoz.textContent = "voz";
      botaoVoz.title = "Este navegador não grava áudio aqui.";
      return;
    }
    var rec = new Escuta();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    botaoVoz.textContent = "ouvindo";
    rec.onresult = function (e) {
      var texto = e.results[0][0].transcript;
      botaoVoz.textContent = "voz on";
      perguntar(texto);
    };
    rec.onerror = function (e) {
      botaoVoz.textContent = "voz";
      if (e && e.error === "not-allowed") {
        avisarMicrofone("microfone negado. Libere o microfone para este site nas permissões do navegador.");
      }
    };
    rec.onend = function () { if (botaoVoz.textContent === "ouvindo") botaoVoz.textContent = "voz"; };
    try { rec.start(); } catch (e) { botaoVoz.textContent = "voz"; }
  }

  function transcreverAudio(blob) {
    var leitor = new FileReader();
    leitor.onload = function () {
      fetch("/api/ouvir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: leitor.result })
      }).then(function (r) { return r.json(); }).then(function (d) {
        botaoVoz.textContent = "voz";
        if (d && d.texto) { perguntar(d.texto); }
        else if (d && d.erro) { avisarMicrofone(d.erro); }
        else { avisarMicrofone("não entendi o áudio. Tente falar mais perto do microfone."); }
      }).catch(function () {
        botaoVoz.textContent = "voz";
        avisarMicrofone("não consegui transcrever no servidor.");
      });
    };
    leitor.readAsDataURL(blob);
  }

  var vivo = null;

  // transcrição em tempo real: o texto aparece no campo enquanto a pessoa fala.
  // o servidor local continua sendo o caminho quando o navegador não reconhece.
  function ouvirAoVivo() {
    if (vivo) { try { vivo.stop(); } catch (e) {} return; }
    var rec = new Escuta();
    rec.lang = "pt-BR";
    rec.interimResults = true;
    rec.continuous = false;
    var fechado = "";
    var teveResultado = false;

    vivo = rec;
    botaoVoz.textContent = "ouvindo";
    botaoVoz.setAttribute("aria-pressed", "true");
    if (window.orbeOuvindo) { try { window.orbeOuvindo(true); } catch (e) {} }

    rec.onresult = function (e) {
      var parcial = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var t = e.results[i][0].transcript;
        if (e.results[i].isFinal) { fechado += " " + t; teveResultado = true; }
        else parcial += t;
      }
      var mostrado = (fechado + " " + parcial).replace(/\s+/g, " ").trim();
      if (mostrado) campo.value = mostrado;
    };

    rec.onerror = function () {
      vivo = null;
      botaoVoz.textContent = "voz";
      botaoVoz.setAttribute("aria-pressed", "false");
      if (window.orbeOuvindo) { try { window.orbeOuvindo(false); } catch (e) {} }
      if (!teveResultado) ouvirPeloServidor();
    };

    rec.onend = function () {
      vivo = null;
      botaoVoz.textContent = "voz";
      botaoVoz.setAttribute("aria-pressed", "false");
      if (window.orbeOuvindo) { try { window.orbeOuvindo(false); } catch (e) {} }
      var texto = (fechado || campo.value || "").trim();
      if (!texto) return;
      campo.value = "";
      perguntar(texto);
    };

    try { rec.start(); } catch (e) { vivo = null; botaoVoz.textContent = "voz"; ouvirPeloServidor(); }
  }

  // o celular nega microfone calado; sem esta linha a pessoa acha que o botão morreu
  function avisarMicrofone(texto) {
    var linha = document.getElementById("nucleo-estado");
    if (linha) {
      linha.textContent = texto;
      linha.dataset.estado = "erro";
    }
    if (botaoVoz) botaoVoz.title = texto;
  }

  function ouvirPeloServidor() {
    if (gravacao) {
      try { gravacao.stop(); } catch (e) {}
      return;
    }
    if (!navigator.mediaDevices || !window.MediaRecorder) { ouvirPeloNavegador(); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (fluxo) {
        var pedacos = [];
        var opcoes = {};
        if (window.MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          opcoes.mimeType = "audio/webm;codecs=opus";
        }
        var rec = new MediaRecorder(fluxo, opcoes);
        var ctx = new (window.AudioContext || window.webkitAudioContext)();
        var analisador = ctx.createAnalyser();
        analisador.fftSize = 1024;
        ctx.createMediaStreamSource(fluxo).connect(analisador);
        var amostras = new Uint8Array(analisador.fftSize);
        var inicio = Date.now();
        var falou = false;
        var silencioDesde = Date.now();

        rec.ondataavailable = function (e) { if (e.data && e.data.size) pedacos.push(e.data); };
        rec.onstop = function () {
          try { fluxo.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
          try { ctx.close(); } catch (e) {}
          gravacao = null;
          var tipo = (pedacos[0] && pedacos[0].type) || "audio/webm";
          var blob = new Blob(pedacos, { type: tipo });
          if (!falou || blob.size < 1500) { botaoVoz.textContent = "voz"; return; }
          botaoVoz.textContent = "ouvindo…";
          transcreverAudio(blob);
        };

        rec.start(250);
        gravacao = rec;
        botaoVoz.textContent = "gravando";

        function laco() {
          if (!gravacao) return;
          analisador.getByteTimeDomainData(amostras);
          var soma = 0;
          for (var i = 0; i < amostras.length; i++) {
            var d = (amostras[i] - 128) / 128;
            soma += d * d;
          }
          var rms = Math.sqrt(soma / amostras.length);
          var agora = Date.now();
          if (rms > 0.02) { falou = true; silencioDesde = agora; }
          if ((falou && agora - silencioDesde > 1100) || agora - inicio > 20000) {
            try { rec.stop(); } catch (e) {}
            return;
          }
          requestAnimationFrame(laco);
        }
        requestAnimationFrame(laco);
      })
      .catch(function (err) {
        botaoVoz.textContent = "voz";
        var motivo = err && err.name === "NotAllowedError"
          ? "microfone negado. Libere o microfone para este site nas permissões do navegador."
          : "não consegui abrir o microfone neste aparelho.";
        avisarMicrofone(motivo);
      });
  }

  if (botaoVoz) {
    botaoVoz.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (vivo) { try { vivo.stop(); } catch (e) {} return; }
      if (Escuta && window.isSecureContext) { ouvirAoVivo(); return; }
      ouvirPeloServidor();
    }, true);
  }
})();

/* ---- maos.js ---- */
/* Mãos livres no orbe — MediaPipe HandLandmarker rodando na própria máquina.
   Nada sai daqui: o modelo e o wasm são arquivos locais (assets/maos/), sem CDN.

   Gestos:
     pinça            agarra e clica (abre o domínio, como o mouse)
     pinça dupla      abre e fecha o detalhe (equivale a clicar no mesmo nó)
     duas mãos        afastar/aproximar aproxima; girar o pulso gira
     paz ✌ mantida    volta ao orbe inteiro
     palma            só realça o que está embaixo da mão

   O mouse continua valendo em tudo. Sem câmera, `?maos=sim` roda mãos sintéticas
   para provar o caminho inteiro sem depender de permissão. */
(function () {
  var cena = document.getElementById("cena");
  if (!cena) return;

  var PINCH_IN = 0.09;       // entra na pinça (proporção ponta do polegar / ponta do índice)
  var PINCH_OUT = 0.13;      // solta (histerese: quase-pinça é ignorada)
  var PINCH_DWELL = 70;      // ms de pinça antes de virar clique
  var AMP = 1.55;            // o centro do quadro vira a tela inteira
  var GESTO_PAZ = 420;       // ms de paz para voltar
  var SUAVIZAR = 0.32;

  var estado = {
    ativo: false,
    carregando: false,
    simulando: false,
    landmarker: null,
    stream: null,
    video: null,
    ultimoTempo: -1,
    cursor: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    alvo: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    pinca: false,
    pincaDesde: 0,
    pressionado: false,
    duasMaos: null,
    pazDesde: 0,
    gesto: "",
    maos: 0,
    aviso: "",
    avisoAte: 0
  };

  /* ---------- botão no canto da cena ---------- */

  var barra = document.createElement("div");
  barra.className = "ferramentas";
  var botaoMaos = document.createElement("button");
  botaoMaos.type = "button";
  botaoMaos.className = "ferramenta";
  botaoMaos.id = "maos";
  botaoMaos.setAttribute("aria-pressed", "false");
  botaoMaos.title = "Mãos livres: pinça para abrir, duas mãos para aproximar, paz para voltar";
  botaoMaos.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V11m0-.6V4.5a1.5 1.5 0 0 1 3 0V11m0-1.4V6a1.5 1.5 0 0 1 3 0v7.5c0 3.6-2.4 6.5-6 6.5s-6-2.9-6-6.5V10a1.5 1.5 0 0 1 3 0v2"/></svg>' +
    '<span>mãos</span>';
  barra.appendChild(botaoMaos);
  document.body.appendChild(barra);

  /* ---------- camada de desenho ---------- */

  var tela = document.createElement("canvas");
  tela.className = "maos-tela";
  tela.setAttribute("aria-hidden", "true");
  document.body.appendChild(tela);
  var ctx = tela.getContext("2d");

  var video = document.createElement("video");
  video.className = "maos-camera";
  video.playsInline = true;
  video.muted = true;
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);
  estado.video = video;

  function medirTela() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    tela.width = Math.round(window.innerWidth * dpr);
    tela.height = Math.round(window.innerHeight * dpr);
    tela.style.width = window.innerWidth + "px";
    tela.style.height = window.innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  medirTela();
  window.addEventListener("resize", medirTela);

  var LIGACOES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],
                  [10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],
                  [18,19],[19,20],[0,17]];

  /* ---------- avisos curtos ---------- */

  function avisar(texto, ms) {
    estado.aviso = texto;
    estado.avisoAte = performance.now() + (ms || 2200);
  }

  /* ---------- geometria da mão ---------- */

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function esticado(pts, ponta, meio, punho) {
    // ponta está mais longe do punho do que a articulação do meio
    return dist(pts[ponta], pts[punho]) > dist(pts[meio], pts[punho]) * 1.12;
  }

  function classificar(pts) {
    var escala = Math.max(0.0001, dist(pts[0], pts[9]));
    var pinca = dist(pts[4], pts[8]) / escala;
    var ind = esticado(pts, 8, 6, 0);
    var med = esticado(pts, 12, 10, 0);
    var ane = esticado(pts, 16, 14, 0);
    var min = esticado(pts, 20, 18, 0);
    var nome = "";
    if (pinca < PINCH_OUT) nome = "pinca";
    else if (ind && med && !ane && !min) nome = "paz";
    else if (ind && med && ane && min) nome = "palma";
    else if (!ind && !med && !ane && !min) nome = "punho";
    else nome = "solto";
    return { pinca: pinca, nome: nome };
  }

  /* ---------- ponteiro virtual ---------- */

  function pontoDaMao(pts) {
    // ponta do indicador em 0..1 do quadro; espelhado para parecer um espelho
    var p = pts[8];
    var x = 1 - p.x;
    var y = p.y;
    x = Math.min(1, Math.max(0, 0.5 + (x - 0.5) * AMP));
    y = Math.min(1, Math.max(0, 0.5 + (y - 0.5) * AMP));
    return { x: x * window.innerWidth, y: y * window.innerHeight };
  }

  function suavizar(para) {
    estado.cursor.x += (para.x - estado.cursor.x) * SUAVIZAR;
    estado.cursor.y += (para.y - estado.cursor.y) * SUAVIZAR;
  }

  function despachar(tipo, x, y, botoes) {
    var ev;
    try {
      ev = new PointerEvent(tipo, {
        clientX: x, clientY: y, pointerId: 77, pointerType: "pen",
        isPrimary: true, bubbles: true, cancelable: true,
        buttons: botoes === undefined ? (tipo === "pointerdown" ? 1 : 0) : botoes,
        button: tipo === "pointerup" ? 0 : 0
      });
    } catch (e) { return; }
    cena.dispatchEvent(ev);
  }

  function apertar() {
    if (estado.pressionado) return;
    estado.pressionado = true;
    despachar("pointerdown", estado.cursor.x, estado.cursor.y, 1);
  }

  function soltar() {
    if (!estado.pressionado) return;
    estado.pressionado = false;
    despachar("pointerup", estado.cursor.x, estado.cursor.y, 0);
  }

  function mover() {
    despachar("pointermove", estado.cursor.x, estado.cursor.y, estado.pressionado ? 1 : 0);
  }

  /* ---------- ciclo ---------- */

  function desenhar(resultado) {
    var agora = performance.now();
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // desenho da câmera pequena, espelhada, no canto inferior esquerdo
    if (video.readyState >= 2) {
      var l = 132, a = 99, m = 16;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(window.innerWidth - l - m, m + 44);
      ctx.scale(-1, 1);
      ctx.drawImage(video, -l, 0, l, a);
      ctx.restore();
    }

    var maos = (resultado && resultado.landmarks) || [];
    maos.forEach(function (pts, indice) {
      // esqueleto
      ctx.strokeStyle = indice === 0 ? "rgba(150, 200, 255, 0.30)" : "rgba(180, 160, 255, 0.22)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      LIGACOES.forEach(function (par) {
        var a = pts[par[0]], b = pts[par[1]];
        ctx.moveTo((1 - a.x) * window.innerWidth, a.y * window.innerHeight);
        ctx.lineTo((1 - b.x) * window.innerWidth, b.y * window.innerHeight);
      });
      ctx.stroke();
      ctx.fillStyle = "rgba(210, 230, 255, 0.45)";
      pts.forEach(function (p) {
        ctx.beginPath();
        ctx.arc((1 - p.x) * window.innerWidth, p.y * window.innerHeight, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    // cursor
    var r = estado.pressionado ? 15 : 20;
    var cor = estado.pressionado ? "#8ef0b8" : "#9ec5ff";
    ctx.save();
    ctx.shadowColor = cor;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = cor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(estado.cursor.x, estado.cursor.y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (estado.pressionado) {
      ctx.beginPath();
      ctx.arc(estado.cursor.x, estado.cursor.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = cor;
      ctx.fill();
    }
    ctx.restore();

    // legenda do gesto, perto do cursor
    var dica = estado.pressionado ? "agarrando" : (estado.gesto === "paz" ? "paz · voltar" :
      estado.gesto === "palma" ? "palma" : "pinça para abrir · paz para voltar");
    ctx.font = "500 12px ui-monospace, monospace";
    ctx.fillStyle = "rgba(190, 215, 255, 0.85)";
    ctx.fillText(dica, estado.cursor.x + 26, estado.cursor.y + 4);

    if (estado.simulando) {
      ctx.fillStyle = "rgba(140, 240, 180, 0.9)";
      ctx.fillText("mãos sintéticas · simulação", 16, window.innerHeight - 18);
    }

    if (estado.aviso && agora < estado.avisoAte) {
      ctx.font = "500 13px ui-monospace, monospace";
      ctx.fillStyle = "rgba(160, 240, 190, 0.95)";
      ctx.fillText(estado.aviso, estado.cursor.x + 26, estado.cursor.y + 44);
    }
  }

  function passo(dados) {
    var resultado = dados.resultado;
    var maos = (resultado && resultado.landmarks) || [];
    estado.maos = maos.length;

    var orbe = window.orbeJarvis || {};

    if (maos.length) {
      var cls = classificar(maos[0]);
      estado.gesto = cls.nome;
      var ponto = pontoDaMao(maos[0]);
      suavizar(ponto);

      if (cls.pinca < PINCH_IN) {
        if (!estado.pinca) { estado.pinca = true; estado.pincaDesde = performance.now(); }
        else if (!estado.pressionado && performance.now() - estado.pincaDesde > PINCH_DWELL) {
          apertar();
        }
      } else if (cls.pinca > PINCH_OUT) {
        estado.pinca = false;
        soltar();
      }

      // paz mantida: volta ao orbe
      var agora = performance.now();
      if (cls.nome === "paz") {
        if (!estado.pazDesde) estado.pazDesde = agora;
        if (agora - estado.pazDesde > GESTO_PAZ && (orbe.voltarGesto || orbe.voltar)) {
          // o gesto devolve a cena ao orbe, mas não apaga o resultado na tela:
          // uma mão passando por perto não pode fechar o artefato que a pessoa lê
          (orbe.voltarGesto || orbe.voltar)();
          avisar("de volta ao orbe", 1600);
          estado.pazDesde = Infinity;
        }
      } else if (estado.pazDesde !== Infinity) {
        estado.pazDesde = 0;
      }
      if (cls.nome !== "paz") estado.pazDesde = 0;
    } else {
      estado.gesto = "";
      if (estado.pinca) { estado.pinca = false; soltar(); }
    }

    // duas mãos com pinça: aproximar e girar
    if (maos.length >= 2 && window.orbeJarvis) {
      var a = pontoDaMao(maos[0]), b = pontoDaMao(maos[1]);
      var d = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (estado.duasMaos) {
        var razao = d / estado.duasMaos.d;
        if (razao > 1.05 && window.orbeJarvis.zoom) window.orbeJarvis.zoom(0.985);
        else if (razao < 0.95 && window.orbeJarvis.zoom) window.orbeJarvis.zoom(1.015);
        var dAng = ang - estado.duasMaos.ang;
        if (Math.abs(dAng) > 0.004 && window.orbeJarvis.girar) window.orbeJarvis.girar(-dAng * 0.6);
        estado.duasMaos = { d: d, ang: ang };
      } else {
        estado.duasMaos = { d: d, ang: ang };
      }
    } else {
      estado.duasMaos = null;
    }

    // o ponteiro segue a mão mesmo sem pinça, para realçar o nó
    if (maos.length && !estado.pressionado) mover();

    desenhar(resultado);
  }

  /* ---------- mãos sintéticas (teste sem câmera) ---------- */

  // Monta 21 pontos plausíveis: o punho e a base do dedo médio dão a escala,
  // e a ponta do índice fica perto do polegar quando o modo é "pinca".
  function maoSintetica(cx, cy, modo) {
    var pts = [];
    for (var i = 0; i < 21; i++) pts.push({ x: cx, y: cy, z: 0 });
    pts[0] = { x: cx, y: cy + 0.16, z: 0 };          // punho
    pts[9] = { x: cx, y: cy + 0.05, z: 0 };          // base do dedo médio (escala)

    var fechados = (modo === "pinca");
    var paz = (modo === "paz");

    // dedo: [mcp, pip, dip, tip] em x/y relativos ao centro da mão
    var dedos = [
      [0.035, 0.02, 0.035, -0.02, 0.03, -0.05, 0.02, -0.075],   // indicador
      [0.0, 0.0, 0.0, -0.045, 0.0, -0.08, 0.0, -0.11],          // médio
      [-0.035, 0.02, -0.035, -0.02, -0.035, -0.05, -0.04, -0.075], // anelar
      [-0.065, 0.05, -0.07, 0.02, -0.075, -0.005, -0.08, -0.03]  // mínimo
    ];
    var abertos = [true, true, !paz, !paz];
    if (modo === "pinca") abertos = [false, false, false, false];

    dedos.forEach(function (d, f) {
      var base = 5 + f * 4;
      for (var k = 0; k < 4; k++) {
        var x = cx + d[k * 2];
        var y = cy + d[k * 2 + 1];
        if (!abertos[f] && k >= 1) {
          // dedo dobrado: as falanges voltam para dentro da palma
          x = cx + d[0] * 0.9 + (k * 0.008) * (f % 2 ? 1 : -1);
          y = cy + d[1] + 0.02 + k * 0.012;
        }
        pts[base + k] = { x: x, y: y, z: 0 };
      }
    });

    // polegar
    pts[1] = { x: cx - 0.04, y: cy + 0.12, z: 0 };
    pts[2] = { x: cx - 0.075, y: cy + 0.09, z: 0 };
    pts[3] = { x: cx - 0.085, y: cy + 0.05, z: 0 };
    pts[4] = { x: cx - 0.09, y: cy + 0.02, z: 0 };

    if (modo === "pinca") {
      // a ponta do índice encosta na do polegar: proporção bem abaixo do limiar
      pts[8] = { x: cx - 0.086, y: cy + 0.028, z: 0 };
      pts[7] = { x: cx - 0.07, y: cy - 0.01, z: 0 };
      pts[6] = { x: cx - 0.05, y: cy + 0.01, z: 0 };
      pts[5] = { x: cx + 0.02, y: cy + 0.05, z: 0 };
    }
    return pts;
  }

  function lacoSim(agora) {
    // o laço é único e morre com a simulação: sem esta guarda, desligar e ligar
    // as mãos iniciava um segundo laço e cada pinça virava dois cliques
    if (!estado.ativo || !estado.simulando) return;
    // de 9 em 9 s: percorre, segura a pinça parada (vira clique) e dá paz
    var ciclo = (agora % 9000) / 9000;
    var modo = "aberta";
    var cx = 0.5 + Math.sin(agora * 0.0006) * 0.10;
    var cy = 0.55 + Math.cos(agora * 0.0008) * 0.08;
    if (ciclo > 0.55 && ciclo < 0.68) {
      modo = "pinca";
      cx = 0.5 + Math.sin(agora * 0.0006) * 0.0;   // parada: clique, não arrasto
    } else if (ciclo > 0.80 && ciclo < 0.90) {
      modo = "paz";
    }
    passo({ resultado: { landmarks: [maoSintetica(cx, cy, modo)] } });
    requestAnimationFrame(lacoSim);
  }

  /* ---------- laço com câmera ---------- */

  var rodando = false;
  function lacoReal() {
    if (!estado.ativo) return;
    if (video.readyState >= 2 && estado.landmarker) {
      var agora = performance.now();
      if (agora - estado.ultimoTempo > 45) {
        estado.ultimoTempo = agora;
        var r = null;
        try {
          r = estado.landmarker.detectForVideo(video, agora);
        } catch (e) { r = null; }
        passo({ resultado: r });
      }
    }
    requestAnimationFrame(lacoReal);
  }

  /* ---------- ligar e desligar ---------- */

  function marcar(ligado) {
    estado.ativo = ligado;
    botaoMaos.setAttribute("aria-pressed", ligado ? "true" : "false");
    botaoMaos.classList.toggle("on", ligado);
    botaoMaos.querySelector("span").textContent = ligado ? "mãos on" : "mãos";
    document.body.classList.toggle("maos-ligadas", ligado);
    if (!ligado) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      tela.style.display = "none";
      if (estado.pressionado) soltar();
    } else {
      tela.style.display = "block";
    }
  }

  function desligar() {
    marcar(false);
    if (estado.simulando) { estado.simulando = false; if (estado.pinca) { estado.pinca = false; soltar(); } }
    if (estado.stream) {
      estado.stream.getTracks().forEach(function (t) { t.stop(); });
      estado.stream = null;
    }
    try { video.srcObject = null; } catch (e) {}
  }

  async function prepararModelo() {
    if (estado.landmarker) return estado.landmarker;
    estado.carregando = true;
    avisar("carregando o modelo de mãos…", 6000);
    var pacote = await import("./assets/maos/vision_bundle.js");
    var arquivos = await pacote.FilesetResolver.forVisionTasks("./assets/maos/wasm");
    var opcoes = {
      baseOptions: { modelAssetPath: "./assets/maos/hand_landmarker.bin", delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5
    };
    try {
      estado.landmarker = await pacote.HandLandmarker.createFromOptions(arquivos, opcoes);
    } catch (e) {
      opcoes.baseOptions.delegate = "CPU";
      estado.landmarker = await pacote.HandLandmarker.createFromOptions(arquivos, opcoes);
    }
    estado.carregando = false;
    return estado.landmarker;
  }

  async function ligar() {
    if (estado.ativo) { desligar(); return; }
    marcar(true);
    try {
      await prepararModelo();
    } catch (e) {
      avisar("o modelo de mãos não carregou", 4000);
      marcar(false);
      return;
    }
    if (!estado.simulando) {
      try {
        estado.stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" }, audio: false
        });
        video.srcObject = estado.stream;
        await video.play();
      } catch (e) {
        avisar("sem câmera: usando mãos sintéticas", 4000);
        estado.simulando = true;
      }
    }
    if (estado.simulando) { requestAnimationFrame(lacoSim); return; }
    if (!rodando) { rodando = true; requestAnimationFrame(lacoReal); }
    avisar("mãos ligadas", 1800);
  }

  botaoMaos.addEventListener("click", ligar);

  // ?maos=1 liga já; ?maos=sim prova o caminho sem câmera
  var pedido = new URLSearchParams(location.search).get("maos");
  if (pedido) {
    estado.simulando = (pedido === "sim");
    ligar();
  }

  window.maos = {
    ligar: ligar,
    desligar: desligar,
    simular: function (v) { estado.simulando = !!v; },
    estado: estado
  };
})();

/* ---- tela.js ---- */
/* Tela compartilhada com o Jarvis.

   O navegador pede a permissão; enquanto ela durar, o Jarvis enxerga o quadro.
   Parar de compartilhar tira a visão na hora — a permissão é do tamanho da janela.

   Quando a resposta traz um alvo marcar ({"alvo": {"x": 0..1, "y": 0..1}}), a
   gaveta desenha a seta em cima do quadro congelado. Sem alvo, nenhuma seta:
   a página não inventa coordenada. */
(function () {
  var video = document.createElement("video");
  video.className = "tela-video";
  video.playsInline = true;
  video.muted = true;
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);

  var caixa = document.createElement("div");
  caixa.className = "tela-pip";
  caixa.hidden = true;
  var quadro = document.createElement("canvas");
  quadro.width = 160;
  quadro.height = 100;
  caixa.appendChild(quadro);
  var marca = document.createElement("span");
  marca.className = "tela-marca";
  marca.textContent = "sua tela";
  caixa.appendChild(marca);
  document.body.appendChild(caixa);
  var ctx = quadro.getContext("2d");

  var barra = document.querySelector(".ferramentas");
  if (!barra) {
    barra = document.createElement("div");
    barra.className = "ferramentas";
    document.body.appendChild(barra);
  }

  var botao = document.createElement("button");
  botao.type = "button";
  botao.className = "ferramenta";
  botao.id = "tela";
  botao.setAttribute("aria-pressed", "false");
  botao.title = "Compartilhar a tela: ele vê o quadro e aponta onde clicar";
  botao.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="2.5" y="4" width="19" height="13" rx="2"/>' +
    '<path d="M8.5 21h7M12 17v4"/></svg><span>tela</span>';
  barra.insertBefore(botao, barra.firstChild);

  var estado = { ligada: false, stream: null, ultimoQuadro: null, ultimaCaptura: 0 };

  function pintarPip() {
    if (video.readyState < 2) return;
    var r = video.videoWidth / Math.max(1, video.videoHeight);
    var l = quadro.width, a = Math.round(l / (r || 1.7));
    quadro.height = Math.min(100, a);
    ctx.drawImage(video, 0, 0, quadro.width, quadro.height);
    requestAnimationFrame(pintarPip);
  }

  async function ligar() {
    if (estado.ligada) { desligar(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      botao.title = "Este navegador não compartilha tela.";
      return;
    }
    try {
      estado.stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 3 }, audio: false
      });
    } catch (e) {
      return;   // a pessoa recusou: nada acontece
    }
    video.srcObject = estado.stream;
    await video.play().catch(function () {});
    estado.ligada = true;
    botao.classList.add("on");
    botao.setAttribute("aria-pressed", "true");
    botao.querySelector("span").textContent = "tela on";
    caixa.hidden = false;
    document.body.classList.add("tela-ligada");
    estado.stream.getVideoTracks()[0].addEventListener("ended", desligar);
    requestAnimationFrame(pintarPip);
  }

  function desligar() {
    estado.ligada = false;
    botao.classList.remove("on");
    botao.setAttribute("aria-pressed", "false");
    botao.querySelector("span").textContent = "tela";
    caixa.hidden = true;
    document.body.classList.remove("tela-ligada");
    if (estado.stream) {
      estado.stream.getTracks().forEach(function (t) { t.stop(); });
      estado.stream = null;
    }
    try { video.srcObject = null; } catch (e) {}
  }

  /** Congela o quadro atual e devolve como data URL (ou null). */
  function capturar() {
    if (!estado.ligada || video.readyState < 2) return null;
    var largura = Math.min(1280, video.videoWidth || 1280);
    var altura = Math.round(largura * (video.videoHeight || 720) / Math.max(1, video.videoWidth || 1280));
    var c = document.createElement("canvas");
    c.width = largura;
    c.height = altura;
    c.getContext("2d").drawImage(video, 0, 0, largura, altura);
    var url = c.toDataURL("image/jpeg", 0.78);
    estado.ultimoQuadro = url;
    estado.ultimaCaptura = Date.now();
    return url;
  }

  botao.addEventListener("click", ligar);

  window.telaJarvis = {
    ligar: ligar,
    desligar: desligar,
    capturar: capturar,
    _estado: estado,
    get ligada() { return estado.ligada; },
    get ultimoQuadro() { return estado.ultimoQuadro; }
  };

  /* ---- seta do alvo, usada pela gaveta ---- */

  /** Desenha o quadro congelado com a seta apontando o alvo declarado. */
  window.telaComSeta = function (endereco, alvo) {
    var figura = document.createElement("figure");
    figura.className = "gaveta-midia gaveta-alvo";
    var img = document.createElement("img");
    img.alt = "quadro da tela com a seta do Jarvis";
    img.src = endereco;
    figura.appendChild(img);
    if (alvo && typeof alvo.x === "number" && typeof alvo.y === "number") {
      var seta = document.createElement("div");
      seta.className = "alvo-seta";
      seta.style.left = Math.round(alvo.x * 100) + "%";
      seta.style.top = Math.round(alvo.y * 100) + "%";
      seta.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<path d="M6 4 L54 30 L32 34 L24 56 Z"/></svg>' +
        '<i></i>';
      figura.appendChild(seta);
    }
    var legenda = document.createElement("figcaption");
    legenda.textContent = alvo
      ? "sua tela · alvo em " + Math.round(alvo.x * 100) + "% / " + Math.round(alvo.y * 100) + "%"
      : "sua tela · sem alvo declarado";
    figura.appendChild(legenda);
    return figura;
  };
})();

/* ---- voz-interrupcao.js ---- */
/* Interrupção por voz.

   Enquanto o Jarvis fala, dizer "para" corta a fala no meio.
   Enquanto ele trabalha (sem fala), "para" encerra a espera na página.

   O microfone só é aberto quando existe algo para interromper: falando ou
   pensando. Fora disso, nenhuma escuta. */
(function () {
  var Escuta = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Escuta) return;

  var rec = null;
  var ligado = false;
  var ultimoCorte = 0;
  var PARA = /\b(para|pare|parar|stop|cancela|cancelar|sil[eê]ncio|cala|chega|basta)\b/i;

  function precisaEscutar() {
    return !!(window.orbeFalando || document.querySelector(".conversa.pensando"));
  }

  function avisar(msg) {
    var b = document.querySelector(".conversa");
    if (!b || b.hidden) return;
    b.classList.add("interrompido");
    var linha = b.querySelector(".conversa-aviso");
    if (!linha) {
      linha = document.createElement("p");
      linha.className = "conversa-aviso";
      b.appendChild(linha);
    }
    linha.textContent = msg;
    clearTimeout(avisar._t);
    avisar._t = setTimeout(function () {
      b.classList.remove("interrompido");
      if (linha) linha.textContent = "";
    }, 4000);
  }

  function cortar() {
    var agora = Date.now();
    if (agora - ultimoCorte < 1200) return;
    ultimoCorte = agora;

    var falando = !!window.orbeFalando;
    if (window.orbePararFala) window.orbePararFala();

    var pendente = document.querySelector(".conversa.pensando");
    var id = window.orbePedidoAtual ? window.orbePedidoAtual() : null;
    if (pendente && id) {
      fetch("/api/cancelar?id=" + encodeURIComponent(id)).catch(function () {});
      avisar("interrompido. já parei de esperar.");
      return;
    }
    if (falando) avisar("interrompido.");
  }

  function abrir() {
    if (ligado) return;
    rec = new Escuta();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = function (e) {
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var t = e.results[i][0].transcript || "";
        if (PARA.test(t)) { cortar(); break; }
      }
    };
    rec.onerror = function () { ligado = false; };
    rec.onend = function () {
      ligado = false;
      if (precisaEscutar()) setTimeout(abrir, 500);
    };
    try { rec.start(); ligado = true; } catch (e) { ligado = false; }
  }

  function fechar() {
    if (!ligado || !rec) return;
    try { rec.stop(); } catch (e) {}
    ligado = false;
  }

  setInterval(function () {
    if (precisaEscutar() && !ligado) abrir();
    else if (!precisaEscutar() && ligado) fechar();
  }, 700);

  window.orbeInterrupcao = { cortar: cortar };
})();
