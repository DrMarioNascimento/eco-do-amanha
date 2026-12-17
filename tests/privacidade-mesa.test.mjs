import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const ler=nome=>readFileSync(new URL('../o-impostor/'+nome,import.meta.url),'utf8');
const html=ler('mesa.html');
const jogadores=['ana','bia','rui'].map(id=>({id,nome:id}));
// Instrumentação restrita a esta cópia em memória da mesa.
const codigo=html.split('<script>').find(x=>x.includes('function mpIniciar(')).split('</script>')[0]
  .replace('function mpIniciar(',`window.prova={
    get grupo(){return grupo},privadas,SLOT_DE,EU,EU_PAPEL,abrirPriv,irPara,pintarGrupo,alternarMarca,idMsg,
    get envios(){return envios},get marcas(){return marcas},get inv(){return INVENTARIO},
    cap(){capitulo=1;tRot=200},
    salvar: salvar,
    retomar: ()=>restaurarEco(1)
  };
  function mpIniciar(`);

function abrir(t,{oi,codigoSala='AZUL',uid='ana',salvos={},consulta=false,auth=false}={}){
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
  for(const [chave,valor] of Object.entries(salvos))w.sessionStorage.setItem(chave,valor);
  if(oi){
    w.sessionStorage.setItem('vci:mp:'+codigoSala,JSON.stringify({
      ...oi,papel:oi.papeis[uid],hum:Object.values(oi.papeis)
    }));
  }
  w.MosaicoCaso={iniciar(c){w.contexto=c}};
  w.eval(ler('dados.js'));w.eval(ler('partida.js'));
  w.eval(codigo);
  if(oi){
    assert.equal(w.contexto,undefined,'A sessão anterior não autoriza acesso ao histórico');
    w.DragonSala=sala;
    if(auth)sala.auth={currentUser:{uid}};else sala.uid=uid;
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
const tick=()=>new Promise(r=>setImmediate(r));

test('Caderno da pessoa após redistribuir o mesmo caso em outra sala',t=>{
  const oi=sortear(t), a=abrir(t,{oi}).ctx;
  const {ana,bia}=oi.papeis;
  const nova={...oi,papeis:{...oi.papeis,ana:bia,bia:ana}};
  const b=abrir(t,{oi:nova,codigoSala:'ROSA',auth:true}).ctx;
  const c=abrir(t,{oi:nova,codigoSala:'ROSA',uid:'bia'}).ctx;
  assert.equal(a.id,b.id);
  assert.equal(a.pessoa,b.pessoa);
  assert.notEqual(a.rodada,b.rodada);
  assert.notEqual(a.personagem,b.personagem);
  assert.equal(a.personagem,c.personagem);
  assert.notEqual(a.pessoa,c.pessoa);
});

test('Privadas e anexos só aparecem e custam um envio após confirmação',async t=>{
  const oi=sortear(t), {mesa:m,el,sala}=abrir(t,{oi});
  const p=m.SLOT_DE[oi.papeis.bia], outro=m.SLOT_DE[oi.papeis.rui];
  assert.equal(sala.mapa[p],oi.papeis.bia);
  m.cap();m.irPara('privadas');m.abrirPriv(p);
  el('[data-respostas="respPriv"]').click();
  const botao=el('#respPriv .chip'), saldo=m.envios, n=m.privadas[p].msgs.length;
  assert.ok(botao);
  let envios=[],resolver;
  sala.adicionar=(colecao,dados)=>{
    envios.push({colecao,dados});return new Promise(ok=>{resolver=ok});
  };
  botao.click();botao.click();
  assert.equal(envios.length,1);
  assert.equal(envios[0].colecao,'mensagens');
  assert.equal(envios[0].dados.para,p);
  assert.equal(m.envios,saldo);
  assert.equal(m.privadas[p].msgs.length,n);
  resolver(null);await tick();
  assert.equal(m.envios,saldo);
  assert.equal(m.privadas[p].msgs.length,n);
  assert.match(el('body').textContent,/sem confirmação/i);
  assert.equal(el('#respPriv').hidden,false);
  botao.click();
  m.abrirPriv(outro);
  const qtd=m.privadas[outro].msgs.length;
  resolver({id:'ok'});await tick();
  assert.equal(m.envios,saldo-1);
  assert.equal(m.privadas[p].msgs.length,n+1);
  assert.equal(m.privadas[outro].msgs.length,qtd);
  botao.click();await tick();assert.equal(envios.length,2);
  m.inv.push({nome:'Recibo',desc:'Ensaio',ico:'📎',img:'data:image/png;base64,AAAA'});
  el('[data-anexo="priv"]').click();
  const anexo=el('[data-it]');
  anexo.click();await tick();
  assert.equal(envios.at(-1).dados.para,outro);
  assert.equal(envios.at(-1).dados.img,m.inv[0].img);
  resolver(null);await tick();
  assert.equal(m.envios,saldo-1);
  assert.equal(m.privadas[outro].msgs.length,qtd);
  delete sala.protegerMensagens;
  anexo.click();await tick();assert.equal(envios.length,3);
  assert.equal(m.envios,saldo-1);
});

test('Mudança de titular de um número invalida a conversa aberta',async t=>{
  const oi=sortear(t), {mesa:m,sala,el}=abrir(t,{oi});
  const p=m.SLOT_DE[oi.papeis.bia];
  m.cap();m.irPara('privadas');m.abrirPriv(p);
  el('[data-respostas="respPriv"]').click();
  const botao=el('#respPriv .chip'), saldo=m.envios;
  let enviados=0;
  sala.adicionar=()=>{enviados++;return Promise.resolve({id:'ok'})};
  [oi.papeis.bia,oi.papeis.rui]=[oi.papeis.rui,oi.papeis.bia];
  sala.mudar(sala.sala,jogadores);
  botao.click();await tick();
  assert.equal(enviados,0);
  assert.equal(m.envios,saldo);
  assert.equal(el('#convPriv').hidden,true);
  assert.match(el('#mpFaixa').textContent,/papéis/);
});

for(const modo of ['solo','grupo'])test('Retomada em '+modo+' mantém só as marcas públicas identificadas',t=>{
  const oi=modo==='grupo'?sortear(t):undefined;
  const {w,mesa:m,sala,ctx}=abrir(t,{oi});
  assert.equal(ctx.personagem,m.EU_PAPEL);
  m.cap();
  const p=oi?m.SLOT_DE[oi.papeis.bia]:Object.values(m.SLOT_DE).find(x=>x!==m.EU);
  m.abrirPriv(p);
  if(oi){
    const msg={de:'bia',slot:p,para:m.EU,txt:'segredo-recebido',ms:Date.now()};
    sala.receber([{...msg,de:'rui',txt:'autor-trocado'},msg]);
    assert.equal(m.privadas[p].msgs.at(-1).txt,msg.txt);
    assert.ok(!m.privadas[p].msgs.some(x=>x.txt==='autor-trocado'));
  }else m.privadas[p].msgs.push({de:p,txt:'segredo-recebido'});
  m.alternarMarca(m.idMsg(m.privadas[p].msgs.at(-1)));
  const fala={de:p,txt:'fala-pública'},narracao={sis:'cena-pública'};
  m.grupo.push(fala,narracao);
  for(const item of [fala,narracao])m.alternarMarca(m.idMsg(item));
  assert.equal(m.marcas.length,3);
  m.salvar();
  const chave=Object.keys(w.sessionStorage).find(k=>k.startsWith('vci:retomada:2:'));
  assert.ok(chave);
  const bruto=w.sessionStorage.getItem(chave);
  assert.doesNotMatch(bruto,/segredo-recebido/);
  const registro=JSON.parse(bruto);
  assert.equal(registro.marcas.length,2);
  registro.marcas.push({id:4,cap:1,quem:'Você',txt:'segredo-antigo'},
    {id:5,cap:1,quem:'Você',txt:'segredo-marcado',canal:'privada'});
  const {mesa:v}=abrir(t,{oi,salvos:{[chave]:JSON.stringify(registro)}});
  v.retomar();
  assert.equal(v.marcas.length,2);
  assert.ok(v.marcas.some(x=>x.txt==='fala-pública'));
  assert.ok(v.marcas.some(x=>x.txt==='cena-pública'));
  assert.doesNotMatch(JSON.stringify([v.grupo,v.marcas]),/segredo-/);
  assert.ok(v.grupo.some(x=>x.de===p && x.txt==='fala-pública' && !x.sis));
  assert.ok(v.grupo.some(x=>x.sis==='cena-pública'));
});
