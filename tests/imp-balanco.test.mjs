import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const ler=nome=>readFileSync(new URL('../o-impostor/'+nome,import.meta.url),'utf8');
const html=ler('mesa.html');
const jogadores=['ana','bia','rui'].map(id=>({id,nome:id}));

// A mesa e o Caderno rodam de verdade. Apenas o transporte e os aparelhos são simulados.
const caderno=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const codigo=html.split('<script>').find(x=>x.includes('function mpIniciar(')).split('</script>')[0]
  .replace('function mpIniciar(',`window.prova={EU,EU_PAPEL,placar(){
    capitulo=8;
    const certo=IMP, outro=PRESENTES.find(k=>k!==certo);
    apostas[1]={personagem:outro,confianca:'certeza'};
    apostas[2]={personagem:certo,confianca:'sem'};
    apostas[3]={personagem:null,confianca:'naosei'};
    respostas[1]=[{tipo:'principal',confianca:'certeza',certa:false,opcao:1,peso:1}];
    respostas[8]=[{tipo:'impostor',confianca:'certeza',certa:true,opcao:0,peso:3}];
    fontesEco['f3-5']={cap:3};ataEco.citadas={'f3-5':true};ataEco.firmada=true;
    notas.sigilosa='nota-reservada';
    marcas.push({canal:'privada',txt:'trecho-reservado'});
    mostrarPlacar();
  }};
  function mpIniciar(`);
function abrir(t,{oi,codigoSala='AZUL',uid='ana',consulta=false}={}){
  const url='http://localhost/o-impostor/mesa.html?teste=1&sem3d=1'+
    (oi?'&mp=1&sala='+codigoSala:consulta?'&grupo=1':'&partida=retorno');
  const w=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true}).window;
  t.after(()=>w.close());
  w.console.log=()=>{};
  w.matchMedia=()=>({matches:true});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLMediaElement.prototype.play=()=>Promise.resolve();
  w.HTMLMediaElement.prototype.pause=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>null;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const el=s=>w.document.querySelector(s);
  const sala={codigo:codigoSala,sala:{oi,ativa:true},papel:'guest',jogadores,
    protegerMensagens(mapa,equipe){this.mapa=mapa;this.equipe=equipe},
    ouvirColecao(nome,fn){if(nome==='mensagens')this.receber=fn},
    aoMudar(fn){this.mudar=fn},acao(){},adicionar(){return Promise.resolve(null)}};
  if(oi){
    w.sessionStorage.setItem('vci:mp:'+codigoSala,JSON.stringify({
      ...oi,papel:oi.papeis[uid],hum:Object.values(oi.papeis)
    }));
  }
  w.eval(caderno);
  const real=w.MosaicoCaso;
  w.MosaicoCaso={...real,iniciar(c){w.contexto=c;return real.iniciar(c)},
    abrirBalanco(itens){w.enviou=itens;return real.abrirBalanco(itens)}};
  w.remotos=[];
  sala.atualizarEu=d=>w.remotos.push(d);
  w.eval(ler('dados.js'));w.eval(ler('partida.js'));
  w.eval(codigo);
  if(oi){
    assert.equal(w.contexto,undefined,'A sessão anterior não autoriza acesso ao histórico');
    w.DragonSala=sala;
    sala.uid=uid;
    const detail={room:sala.sala,players:jogadores,code:codigoSala,role:'guest'};
    w.dispatchEvent(new w.CustomEvent('mosaico-room-ready',{detail}));
    assert.equal(sala.mapa[w.prova.EU],oi.papeis[uid]);
  }
  return {w,sala,el,mesa:w.prova,ctx:w.contexto};
}
function sortear(t){
  const {w}=abrir(t,{consulta:true});
  return JSON.parse(JSON.stringify(w.DragonSalaAntesDeIniciar({code:'AZUL',players:jogadores}).oi));
}

for(const modo of ['solo','grupo'])test('Minha investigação · '+modo+' · capítulos, confiança e autoria sem envio à sala',t=>{
  const oi=modo==='grupo'?sortear(t):undefined;
  const {w,mesa,ctx,el}=abrir(t,{oi});
  assert.equal(ctx.modo,'impostor');
  assert.equal(ctx.personagem,mesa.EU_PAPEL);
  assert.equal(el('#balancoImpostor'),null);
  mesa.placar();
  const botao=el('#balancoImpostor');
  assert.equal(botao.textContent,'Minha investigação');
  assert.ok(el('#fecho').open);
  const antes=w.remotos.length;
  botao.focus();botao.click();
  assert.equal(w.remotos.length,antes);
  assert.ok(w.enviou[0].titulo==='Capítulo 1');
  assert.match(w.enviou[0].texto,/Primeira suspeita/);
  assert.match(w.enviou[0].texto,/com certeza estava errada/);
  assert.match(w.enviou[1].texto,/mudou de suspeita/);
  assert.match(w.enviou[2].texto,/em aberto/);
  const dados=JSON.stringify(w.enviou);
  assert.doesNotMatch(dados,/trecho-reservado|nota-reservada|undefined|NaN|<[^>]+>/);
  assert.match(dados,/Inspeção do cartucho/);
  assert.match(dados,/Registros recebidos/);
  const reflexao=w.enviou.find(e=>e.reflexao);
  assert.match(reflexao.texto,/primeira vez no capítulo 2/);
  assert.match(reflexao.texto,/0 de 1/);
  assert.doesNotMatch(JSON.stringify(w.remotos),/Primeira suspeita|trecho-reservado|nota-reservada|suspeitas/);
  const painel=el('#mosaico-balanco').shadowRoot;
  assert.ok(painel.querySelector('dialog').open);
  assert.match(painel.querySelector('main').textContent,/capítulo 2/);
  painel.querySelector('[data-ver=jogo]').click();
  const etapas=painel.querySelectorAll('main li');
  assert.equal(etapas.length,w.enviou.length);
  assert.ok(etapas[0].textContent.includes(w.enviou[0].texto));
  assert.doesNotMatch(painel.querySelector('main').textContent,/trecho-reservado|nota-reservada|undefined|NaN/);
  painel.querySelector('[data-ver=sair]').click();
  assert.equal(el('#mosaico-balanco'),null);
  assert.ok(el('#fecho').open);
  assert.equal(w.document.activeElement,botao);
  assert.equal(w.remotos.length,antes);
});
