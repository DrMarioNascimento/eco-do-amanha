/* Compartilhado pelos jogos Mosaico. Firestore REST permite projetar somente os IDs,
   createTime e updateTime, inclusive nas salas anteriores à instalação da rotina.
   A autenticação é a do jogador atual. Não há conta de serviço ou agendador. */
export const HORA = 3600000;
const MESA = ['mosaico','noite'];
const RAIZES = {
  'mosaico-sala': ['rooms'], 'mosaico-game': MESA, 'mosaico-noite': MESA,
  'oimpostor-c30e0': ['mosaico'], 'o-impostor-carro-forte': ['mosaico'], vestchip: ['mosaico']
};
const FILHOS = ['jogadores','telao','eventos','acGrupos','publicas','tarefas','nucleos',
  'votos','votosCooperacao','acoes','ofertas','negociacoes','deducoes','placar'];
const ID = '__name__';
const ENCERRADA = 'limpezaPorInatividade';
const SINAL = 'sinais/atividade';
const TAMANHO = 25;
const codValido = (raiz, cod) => (raiz === 'rooms' ? /^\d{6}$/ : /^[A-Z0-9]{6}$/).test(cod);
const antigo = (tempo, agora) => Date.parse(tempo) > 0 && agora - Date.parse(tempo) > HORA;
const campo = fieldPath => ({ fieldPath });
const aviso = () => console.warn('Uma sala não pôde ser verificada. A limpeza será retomada no próximo acesso.');

function cliente(projeto, usuario) {
  if (!Object.hasOwn(RAIZES, projeto)) throw Error('Projeto desconhecido');
  const base = 'projects/' + projeto + '/databases/(default)/documents';
  async function post(caminho, corpo) {
    const token = await usuario.getIdToken();
    const res = await fetch('https://firestore.googleapis.com/v1/' + caminho, {
      method:'POST', redirect:'error', headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json'},
      body:JSON.stringify(corpo), signal:AbortSignal.timeout(18000)
    });
    if (!res.ok) throw Error('Firestore ' + res.status);
    return res.json();
  }
  // Limite pequeno e cursor estável. Nenhum texto, nome de aluno, foto ou resposta é solicitado.
  async function* consultar(pai, colecao, dono) {
    const campos = dono ? [ID, dono, ENCERRADA, 'status'] : [ID];
    let cursor;
    for (;;) {
      const pesquisa = {from:[{collectionId:colecao}], select:{fields:campos.map(campo)},
        orderBy:[{field:campo(ID),direction:'ASCENDING'}],limit:TAMANHO};
      if (dono) pesquisa.where = {fieldFilter:{field:campo(dono),op:'EQUAL',value:{stringValue:usuario.uid}}};
      if (cursor) pesquisa.startAt = {values:[{referenceValue:cursor}],before:false};
      const pagina = await post(pai+':runQuery', {structuredQuery:pesquisa});
      let total = 0;
      for (const linha of pagina) {
        if (linha.error) throw Error('Falha de consulta');
        if (!linha.document) continue;
        const d = linha.document;
        const prefixo = pai+'/'+colecao+'/';
        const id = d.name.slice(prefixo.length);
        if (!d.name.startsWith(prefixo) || !id || id.includes('/') || d.name===cursor || !d.updateTime)
          throw Error('Resposta incompleta');
        total++;
        cursor = d.name;
        yield {...d,id,agora:Date.parse(linha.readTime)};
      }
      if (total < TAMANHO) return;
    }
  }
  return { base, consultar, gravar:writes => post(base+':commit',{writes}) };
}

// Cada aparelho informa presença em um documento pequeno, fora do estado do jogo.
// Um sinal não dispara a redistribuição do tabuleiro para todos os outros celulares.
export function manterPresenca(projeto, usuario, raiz, codigo) {
  if (typeof usuario?.getIdToken!=='function' || !RAIZES[projeto]?.includes(raiz) || !codValido(raiz,codigo)) return ()=>{};
  const {base,gravar} = cliente(projeto,usuario);
  let parou = false, timer;
  const parar = () => { parou = true; clearTimeout(timer); };
  async function enviar() {
    if (parou) return;
    try {
      await gravar([{transform:{document:base+'/'+raiz+'/'+codigo+'/'+SINAL,
        fieldTransforms:[{fieldPath:'recebido',setToServerValue:'REQUEST_TIME'}]}}]);
    } catch (e) {
      if (e.message==='Firestore 403') return parar();
    }
    if (!parou) timer = setTimeout(enviar, (4+Math.random())*60000);
  }
  enviar();
  return parar;
}

async function verificar(api, raiz, sala, uid, dono, colecoes) {
  if (sala.fields?.[dono]?.stringValue!==uid || !codValido(raiz,sala.id)) return false;
  const fechada = raiz==='rooms' && sala.fields?.status?.stringValue==='closed';
  const retomar = sala.fields?.[ENCERRADA]?.timestampValue;
  if (!retomar && !fechada && !antigo(sala.updateTime,sala.agora)) return false;
  const apagar = [];
  async function incluir(pai, col, examinar) {
    for await (const d of api.consultar(pai,col)) {
      if (examinar && !antigo(d.updateTime,d.agora)) return false;
      if (col==='acGrupos') {
        for (const sub of ['eventos','presenca']) if (!await incluir(d.name,sub,examinar)) return false;
      }
      // O índice e a mensagem são gravados juntos. A remoção por ID não lê a caixa privada.
      if (col==='indiceRecados') apagar.push({delete:sala.name+'/mensagens/'+d.id});
      apagar.push({delete:d.name,currentDocument:{updateTime:d.updateTime}});
    }
    return true;
  }
  const examinar = !retomar && !fechada;
  if (!await incluir(sala.name,'sinais',examinar)) return false;
  for (let i=0;i<colecoes.length;i+=4) {
    const filhos = await Promise.all(colecoes.slice(i,i+4).map(col=>incluir(sala.name,col,examinar)));
    if (filhos.includes(false)) return false;
  }
  // Trava otimista: uma mudança concorrente da sala invalida a operação. As regras
  // conferem também o pulso mais recente. Se já travada, retomar filhos restantes.
  let versao = sala.updateTime;
  if (!retomar) {
    const fields = raiz==='rooms' ? {status:{stringValue:'closed'},entradaAberta:{booleanValue:false}} : {ativa:{booleanValue:false}};
    const resposta = await api.gravar([{update:{name:sala.name,fields},updateMask:{fieldPaths:Object.keys(fields)},
      updateTransforms:[{fieldPath:ENCERRADA,setToServerValue:'REQUEST_TIME'}], currentDocument:{updateTime:versao}}]);
    versao = resposta.writeResults?.[0]?.updateTime;
    if (!versao) throw Error('Trava não confirmada');
  }
  // Revalidar o documento pai a cada lote protege inclusive contra reuso do código.
  const guarda = () => ({transform:{document:sala.name,fieldTransforms:[{fieldPath:ENCERRADA,setToServerValue:'REQUEST_TIME'}]},
    currentDocument:{updateTime:versao}});
  while (apagar.length>150) {
    const resposta = await api.gravar([guarda(),...apagar.splice(0,150)]);
    versao = resposta.writeResults?.[0]?.updateTime;
    if (!versao) throw Error('Lote não confirmado');
  }
  await api.gravar([...apagar,{delete:sala.name,currentDocument:{updateTime:versao}}]);
  return true;
}

export async function limparSalas(projeto, usuario) {
  const removidas = [];
  if (typeof usuario?.getIdToken!=='function' || !usuario.uid || usuario.isAnonymous || !usuario.email || !Object.hasOwn(RAIZES,projeto)) return removidas;
  const api = cliente(projeto,usuario);
  const impostor = RAIZES[projeto].length===1 && projeto!=='mosaico-sala';
  const colecoes = projeto==='mosaico-sala' ? ['members','envios','pacotes'] :
    impostor ? ['jogadores','eventos','telao','indiceRecados'] :
    projeto==='mosaico-noite' ? FILHOS.filter(nome=>nome!=='acGrupos') : FILHOS;
  for (const raiz of RAIZES[projeto]) {
    const dono = raiz==='rooms' ? 'owner' : 'mestreUid';
    try {
      for await (const sala of api.consultar(api.base,raiz,dono)) {
        try { if (await verificar(api,raiz,sala,usuario.uid,dono,colecoes)) removidas.push(raiz+'/'+sala.id); }
        catch { aviso(); }
      }
    } catch { aviso(); }
  }
  return removidas;
}
