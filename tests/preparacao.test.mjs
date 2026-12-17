/* Verificações do lobby. Firestore e IndexedDB simulados, WebCrypto real. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const fonte=readFileSync(new URL('../firebase-room.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').split('\ncss();')[0];
const pessoas=[{id:'a',nome:'Mestre',pronto:true},{id:'b',nome:'<i>Bia</i>',pronto:false}];
const sala={ativa:true,caseId:'caso',fase:'sala',mestreUid:'a'};
const pausinha=()=>new Promise(r=>setImmediate(r));
async function esperar(fn){
  for(let i=0;i<180;i++){if(fn())return;await new Promise(r=>setTimeout(r,4))}
  assert.fail('O teste não terminou no prazo.');
}
function criar(t,project='impostor',uid='a'){
  const oi=['impostor','carroforte','vestchip'].includes(project);
  const w=new JSDOM('<body><script src="/firebase-room.js"></script></body>',{url:'https://teste.invalid/',runScripts:'outside-only'}).window;
  t.after(()=>w.close());
  const script=w.document.querySelector('script');
  Object.assign(script.dataset,{project,case:'caso',root:project==='noite'?'noite':'mosaico',telao:oi?'':'../telao.html'});
  const g={sala:{...sala},envios:[],leituras:[],alteracoes:[],chaves:new Map()};
  const auth={currentUser:{uid}};
  const deps={getApps:()=>[],initializeApp:()=>({}),getAuth:()=>auth,getFirestore:()=>({}),crypto:webcrypto,
    TextEncoder,TextDecoder,
    doc:(_, ...chaves)=>chaves.join('/'),collection:(_, ...chaves)=>chaves.join('/'),
    query:(ref,filtro)=>({ref,filtro}),where:(_c,_op,valor)=>valor,
    updateDoc:async(ref,patch)=>{g.alteracoes.push(patch)},
    async runTransaction(_,fn){
      if(g.falha)throw Error('Sem conexão');
      await fn({get:async()=>({data:()=>g.sala}),update(_ref,obj){g.alteracoes.push(obj);Object.assign(g.sala,obj)}});
      g.app.abrir(g.sala,pessoas);
    },
    onSnapshot(q,opt,fn){
      if(typeof q==='string'){g.tela=opt;return ()=>{}}
      g.leituras.push(q);
      g.mostrar=(itens,cache=false)=>fn({metadata:{fromCache:cache},docs:itens.map(m=>({data:()=>m,metadata:{hasPendingWrites:m.pendente}}))});
      return ()=>g.cancelado=true;
    },
    async addDoc(ref,dados){g.envios.push({ref,dados})},
    indexedDB:{open(){
      const r={result:{close(){},transaction(){
        const tx={objectStore:()=>({
          put(v,k){g.chaves.set(k,structuredClone(v))},
          get(k){
            const l={result:structuredClone(g.chaves.get(k))};
            queueMicrotask(()=>{l.onsuccess();tx.oncomplete()});
            return l;
          },
          delete(k){g.chaves.delete(k)}
        })};
        return tx;
      }}};
      queueMicrotask(()=>r.onsuccess());
      return r;
    }}
  };
  g.app=w.Function(...Object.keys(deps),fonte+`
    css();code='ABCDEF';role=auth.currentUser.uid==='a'?'master':'guest';
    return {abrir(s,j){room=s;players=j;renderLobby()},pintarPreparo,liberar,estado:()=>preparo};
  `)(...Object.values(deps));
  g.ver=()=>w.document.querySelector('#drPreparo').textContent;
  g.el=s=>w.document.querySelector(s);g.w=w;
  return g;
}
for(const projeto of ['impostor','carroforte','vestchip'])test(projeto+' · checagem distingue inscritos, respostas e compatibilidade sem tocar no placar',async t=>{
  const g=criar(t,projeto);
  g.app.abrir(g.sala,pessoas);
  await esperar(()=>g.envios.length===1);
  const {ref,dados}=g.envios[0];
  assert.equal(ref,'mosaico/ABCDEF/eventos');
  assert.equal(g.chaves.size,0);
  assert.deepEqual(Object.keys(dados).sort(),['cap','de','ms','t','tipo']);
  assert.equal(dados.t,3);assert.equal(dados.cap,0);
  assert.deepEqual(Object.keys(g.alteracoes[0]),['checagemSala']);
  assert.match(g.ver(),/1 de 2 prontos/);
  assert.doesNotMatch(g.ver(),/Telão/);
  assert.match(g.ver(),/Servidor confirmado/);
  const outro={...dados,de:'b',t:1};
  g.mostrar([dados,outro],true);
  assert.match(g.ver(),/0 de 2/);
  g.mostrar([dados,{...outro,pendente:true},{...outro,tipo:'outro'}]);
  assert.match(g.ver(),/1 de 2Aguardando/);
  g.mostrar([dados,outro]);
  assert.match(g.ver(),/PrivadosRever em <i>Bia<\/i>/);
  assert.equal(g.el('#drPreparo i'),null);
  assert.equal(g.w.localStorage.length+g.w.sessionStorage.length,0);
  g.app.estado().quando-=61000;
  g.app.pintarPreparo();assert.match(g.ver(),/Teste vencido/);
  const antigo=g.mostrar;
  g.el('#drVerificar').click();
  await esperar(()=>g.envios.length===2);
  assert.notEqual(dados.tipo,g.envios[1].dados.tipo);
  antigo([dados,outro]);
  assert.match(g.ver(),/0 de 2/);
  g.app.liberar({});assert.equal(g.app.estado(),null);
  assert.equal(g.el('#drPreparo'),null);
  assert.equal(g.cancelado,true);
});
test('Convidado responde uma vez por rodada e não pode solicitar novo teste',async t=>{
  const g=criar(t,'noite','b');
  g.sala.checagemSala='preparo-ABCDEFGHJKLM';
  g.app.abrir(g.sala,pessoas);g.app.abrir(g.sala,pessoas);
  await pausinha();
  assert.equal(g.envios.length,1);
  assert.equal(g.envios[0].ref,'noite/ABCDEF/acoes');
  assert.deepEqual(Object.keys(g.envios[0].dados).sort(),['jogadorId','ms','t','tipo']);
  assert.equal(g.envios[0].dados.jogadorId,'b');
  assert.equal(g.el('#drVerificar'),null);
  assert.equal(g.el('#drStart'),null);
  assert.equal(g.alteracoes.length,0);
  assert.match(g.ver(),/Servidor confirmado/);
});
test('Telão expirado, recusa do servidor e início da partida não dão sinal falso de sucesso',async t=>{
  const g=criar(t,'mesa');g.falha=true;
  g.app.abrir(g.sala,pessoas);await pausinha();
  assert.match(g.ver(),/Sem confirmação/);
  assert.doesNotMatch(g.ver(),/Privados/);
  g.tela({docs:[{data:()=>({vistoEmMs:Date.now()-20000,status:'ready'})}]});
  assert.match(g.ver(),/sem sinal/);
  g.tela({docs:[{data:()=>({vistoEmMs:Date.now(),status:'ready'})}]});
  assert.match(g.ver(),/Som pronto/);
  assert.equal(g.el('#drStart').disabled,false);
  g.sala={...sala,fase:'jogo'};g.falha=false;g.el('#drVerificar').click();
  await pausinha();assert.equal(g.alteracoes.length,0);
  assert.doesNotMatch(g.ver(),/Servidor confirmado/);
});
