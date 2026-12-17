import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';
import * as sdk from 'firebase/firestore';
const {getDoc,doc,setDoc,query,where,or,collection,addDoc,getDocs,updateDoc}=sdk;
// Usa exclusivamente uma base descartável no emulador local.
const host='127.0.0.1',port=Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').at(-1)||8759);
assert.ok(Number.isInteger(port)&&port>0&&port<65536);
const wait=n=>new Promise(r=>setTimeout(r,n));
const env=async(name,rules)=>initializeTestEnvironment({projectId:'demo-'+name,firestore:{host,port,rules:readFileSync(rules,'utf8')}});
const numeros={'01':'um','12':'dois','23':'tres','34':'quatro'};
const servico=['um','dois','quatro'];
const papeis={ana:'um',bia:'dois',caio:'tres',dani:'quatro'};
const mesa={ativa:true,caseId:'caso',criadaEmMs:1234,oi:{partida:'teste',papeis}};
const recado={slot:'01',para:'12',cap:1,txt:'A prova está no armário 🔐',anexo:'Planta secreta',img:'data:image/png;base64,QUJD'};


// Simula o clone estruturado de CryptoKey, inclusive numa recarga.
function armazenamento(dados){
  return {open(){
    const req={result:{close(){},transaction(){
      const tx={objectStore:()=>({
        get(id){
          const r={result:structuredClone(dados.get(id))};
          queueMicrotask(()=>{r.onsuccess();tx.oncomplete()});
          return r;
        },
        add(par,id){assert.ok(!dados.has(id));dados.set(id,structuredClone(par))}
      })};
      return tx;
    }}};
    queueMicrotask(()=>req.onsuccess());
    return req;
  }};
}
async function executar(project){
  const root=fileURLToPath(new URL('../',import.meta.url));
  const ambiente=await env('teste-'+project,root+'/o-impostor/firestore-impostor.rules');
  await ambiente.clearFirestore();
  const codigo='ABC123',base='mosaico/'+codigo;
  const sala={...mesa,mestreUid:'ana',fase:'jogo'};
  const fonte=readFileSync(root+'/firebase-room.js','utf8').replace(/^import .*$/gm,'').split('\ncss();')[0];
  const cts={},encerrar=[];
  try{
    await ambiente.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      await setDoc(doc(db,base),sala);
      for (let nome of Object.keys(papeis))await setDoc(doc(db,base+'/jogadores/'+nome),{nome});
    });
    for(const uid of Object.keys(papeis)){
      const db=ambiente.authenticatedContext(uid).firestore(),window={},local=new Map(),avisos=[],recebidas=[];
      const deps={window,location:{search:''},crypto:webcrypto,indexedDB:armazenamento(local),document:{currentScript:{dataset:{project,case:'caso'}}},
        getApps:()=>[],initializeApp:()=>({}),getAuth:()=>({currentUser:{uid}}),getFirestore:()=>db,codigo,mesa:sala,navigator:{onLine:true}};
      for(const n of ['doc','setDoc','getDoc','updateDoc','collection','onSnapshot','serverTimestamp','addDoc','writeBatch','query','where','or','waitForPendingWrites'])deps[n]=sdk[n];
      new Function(...Object.keys(deps),fonte+'\ncode=codigo;room=mesa;')(...Object.values(deps));
      const api=window.DragonSala;
      cts[uid]={db,api,avisos,recebidas};
      const ativo=await api.protegerMensagens(numeros,servico,msg=>avisos.push(msg));
      assert.ok(ativo,'anunciar chave '+uid+' '+avisos.join(' '));
      encerrar.push(api.ouvirColecao('mensagens',l=>recebidas.push(...l)));
    }
    const {ana:a,bia:b,caio:c,dani:d}=cts;
    const caminhoM=base+'/mensagens',privado=await a.api.adicionar('mensagens',recado);
    assert.ok(privado,'privado');
    let foto=await a.api.adicionar('mensagens',{...recado,para:'serv',img:recado.img.padEnd(700000,'a')});
    assert.ok(foto,'foto');
    assert.ok(await a.api.adicionar('mensagens',{...recado,para:'grupo',txt:'público'}),'grupo');
    for(let k=0;k<200&&(b.recebidas.length<3||d.recebidas.length<2||c.recebidas.length<1||a.recebidas.length<3);k++)await wait(100);
    for(const [uid,cliente] of Object.entries(cts)){
      console.log(project,uid,cliente.recebidas.map(x=>x.para),cliente.avisos);
      assert.equal(cliente.avisos.length,0);assert.equal(cliente.recebidas.filter(x=>x.para==='grupo').length,1);
    }
    assert.equal(b.recebidas.find(x=>x.para==='12').txt,recado.txt);
    assert.equal(d.recebidas.find(x=>x.para==='serv').img.length,700000);
    assert.equal(c.recebidas.length,1);
    assert.ok((await getDoc(doc(b.db,caminhoM+'/'+privado.id))).exists());
    {
      await assertFails(getDoc(doc(c.db,caminhoM+'/'+privado.id)));
      await assertFails(getDocs(collection(c.db,caminhoM)));
      await assertFails(getDoc(doc(c.db,caminhoM+'/'+foto.id+'-2')));
      await assertFails(addDoc(collection(a.db,caminhoM),{de:'ana',ms:Date.now(),...recado}));
      await assertFails(updateDoc(doc(a.db,caminhoM+'/'+privado.id),{cap:4}));
      const fuera=ambiente.authenticatedContext('visita').firestore();
      await assertFails(getDocs(query(collection(fuera,caminhoM),where('para','==','grupo'))));
    }
    console.log('Regras de mensagens aprovadas no emulador',project);
  }finally{encerrar.forEach(f=>f());await ambiente.cleanup()}
}
sdk.setLogLevel('silent');
await executar('vestchip');
