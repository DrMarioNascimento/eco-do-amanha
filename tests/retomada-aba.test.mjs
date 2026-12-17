import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const ler=nome=>readFileSync(new URL('../o-impostor/'+nome,import.meta.url),'utf8');
const html=ler('mesa.html');
const players=['ana','bia','rui'].map(id=>({id,nome:id}));
const fonte=html.split('<script>').find(x=>x.includes('function mpIniciar(')).split('</script>')[0]
 .replaceAll('location.replace(', 'window.destino(')
 .replace('function mpIniciar(',`window.ensaio={
   preparar(){
     capitulo=2; tRot=20; resta=45;
     notas[EU]='anotação individual'; respostas[1]=[{certa:true}];
     marcas.push({canal:'grupo',cap:1,quem:'Narrador',txt:'fala pública',de:null});
     marcas.push({canal:'privada',cap:1,quem:'Outro',txt:'conteúdo privado'});
     INVENTARIO.push({nome:'Mapa',desc:'Corredor',img:'data:image/png;base64,AAAA'});
   },
   salvar:salvar,
   restaurar(){mpCapAplicado=2;mpRetomar(2)},
   resultado(){return {nota:notas[EU],resposta:respostas[1]?.[0]?.certa,aviso:retomadaOI?.aviso(),tempo:resta}},
   mudar(texto){notas[EU]=texto}
 };
 function mpIniciar(`);
function abrir(t,{oi,uid='ana',codigo='AZUL01',dados={},sessao={},qr=false,criada=1,semLocal=false,semAba=false}={}){
 const url='https://example.org/o-impostor/mesa.html?teste=1&sem3d=1'+(oi?'&sala='+codigo+(qr?'':'&mp=1'):'&grupo=1');
 const w=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true}).window;
 t.after(()=>w.close());
 w.console.log=()=>{};
 w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLMediaElement.prototype.play=()=>Promise.resolve();
 w.HTMLMediaElement.prototype.pause=()=>{};
 w.HTMLCanvasElement.prototype.getContext=()=>null;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.matchMedia=()=>({matches:true});
 w.MosaicoCaso={iniciar(){},fechar(){}};
 w.destino=destino=>{w.proximo=destino};
 for(const [k,v] of Object.entries(dados))w.localStorage.setItem(k,v);
 for(const [k,v] of Object.entries(sessao))w.sessionStorage.setItem(k,v);
 if(oi&&!qr&&!Object.hasOwn(sessao,'vci:mp:'+codigo)){
   w.sessionStorage.setItem('vci:mp:'+codigo,JSON.stringify({...oi,papel:oi.papeis[uid],hum:Object.values(oi.papeis)}));
 }
 w.eval(ler('dados.js'));w.eval(ler('partida.js'));
 const original=w.setInterval.bind(w);
 w.setInterval=(fn,ms,...args)=>ms===15000?(w.automatico=fn,0):original(fn,ms,...args);
 w.eval(fonte);
 if(!oi)return JSON.parse(JSON.stringify(w.DragonSalaAntesDeIniciar({code:codigo,players}).oi));
 const sala={uid,codigo,sala:{oi,cap:{n:2},ativa:true,criadaEmMs:criada,iniciadaEmMs:3},papel:'guest',jogadores:players,
   protegerMensagens(){},ouvirColecao(){},aoMudar(fn){this.mudar=fn},acao(){},atualizarEu(){}};
 w.DragonSala=sala;
 assert.equal(w.ensaio.resultado().nota,undefined);
 const detail={room:sala.sala,players,code:codigo,role:'guest'};
 w.dispatchEvent(new w.CustomEvent('mosaico-room-ready',{detail}));
 if(semLocal||semAba){
   const gravar=w.Storage.prototype.setItem;
   w.Storage.prototype.setItem=function(k,v){
     if((semLocal&&this===w.localStorage)||(semAba&&this===w.sessionStorage))throw Error('Sem espaço');
     return gravar.call(this,k,v);
   };
 }
 return w;
}
const copias=w=>Object.keys(w.localStorage).filter(k=>k.startsWith('oi:retomar:1:')&&!k.endsWith('soAba'));
function guardar(t){
 const oi=abrir(t), w=abrir(t,{oi});
 w.ensaio.preparar();
 w.dispatchEvent(new w.Event('pagehide'));
 const [k]=copias(w);
 assert.ok(k);
 const bruto=w.localStorage.getItem(k);
 assert.match(bruto,/anotação individual/);
 assert.doesNotMatch(bruto,/fala pública|conteúdo privado|data:image|anexo/);
 return {oi,dados:{[k]:bruto},sessao:{...w.sessionStorage},k};
}
test('Do QR à nova aba, a mesma identidade recupera notas e respostas sem conversas ou imagens',t=>{
 const {oi,dados,k}=guardar(t);
 const qr=abrir(t,{oi,dados,qr:true});
 assert.match(qr.proximo,/mp=1/);
 const w=abrir(t,{oi,dados,sessao:{...qr.sessionStorage}});
 w.ensaio.restaurar();
 const r=w.ensaio.resultado();
 assert.equal(r.nota,'anotação individual');assert.equal(r.resposta,true);assert.equal(r.tempo,45);
 assert.match(r.aviso,/capítulo 2 neste aparelho/);
 w.ensaio.mudar('anotação após voltar');w.automatico();
 assert.match(w.localStorage.getItem(k),/anotação após voltar/);
 w.DragonSala.sala.ativa=false;w.DragonSala.mudar(w.DragonSala.sala,players);
 w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(w.localStorage.getItem(k),null);
 assert.doesNotMatch(JSON.stringify(w.sessionStorage),/anotação após voltar/);
});
test('Troca de pessoa, papel, sala, ocorrência ou geração não transfere a investigação',t=>{
 const {oi,dados}=guardar(t);
 const {ana,bia,rui}=oi.papeis;
 for(const c of [
   {uid:'leo',oi:{...oi,papeis:{leo:ana,bia,rui}}},
   {oi:{...oi,papeis:{ana:bia,bia:ana,rui}}},
   {codigo:'ROSA01'}, {oi:{...oi,partida:'outra-partida'}}, {criada:2}
 ]){
   const w=abrir(t,{oi,dados,...c});
   w.ensaio.restaurar();
   assert.equal(w.ensaio.resultado().nota,undefined);
   assert.match(w.ensaio.resultado().aviso,/Não encontramos/);
 }
});
test('Cópias antigas e inválidas são descartadas. Uma aba atual continua funcionando.',t=>{
 const {oi,dados,k,sessao}=guardar(t);
 const w=abrir(t,{oi,dados,sessao});
 w.ensaio.restaurar();
 assert.match(w.ensaio.resultado().aviso,/nesta aba/);
 const d=JSON.parse(dados[k]);d.salvoOI-=3*60*60*1000;
 for(const bruto of ['{inválido',JSON.stringify(d)]){
   const v=abrir(t,{oi,dados:{[k]:bruto}});
   assert.equal(v.localStorage.getItem(k),null);
   v.ensaio.restaurar();
   assert.equal(v.ensaio.resultado().nota,undefined);
 }
});
test('Em aparelho compartilhado a opção só nesta aba apaga a cópia entre abas',t=>{
 const {oi,dados,k,sessao}=guardar(t);
 const w=abrir(t,{oi,dados,sessao});w.ensaio.restaurar();
 const campo=w.document.querySelector('#soAbaOI');campo.click();
 w.ensaio.salvar();
 assert.equal(w.localStorage.getItem(k),null);
 assert.match(JSON.stringify(w.sessionStorage),/anotação individual/);
 const v=abrir(t,{oi,dados:{...w.localStorage}});
 assert.equal(v.document.querySelector('#soAbaOI').checked,true);
 v.ensaio.restaurar();
 assert.equal(v.ensaio.resultado().nota,undefined);
});
test('Se o armazenamento falha, o aviso informa o que foi ou não foi salvo',t=>{
 const oi=abrir(t);
 for(const semAba of [false,true]){
  const w=abrir(t,{oi,semLocal:true,semAba});
  w.ensaio.preparar();w.ensaio.salvar();
  const estado=w.document.querySelector('#estadoCopiaOI').textContent;
  assert.match(estado,semAba?/Não conseguimos salvar/:/só nesta aba/);
 }
});
