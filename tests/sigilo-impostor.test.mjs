/* node --test tests/sigilo-impostor.test.mjs
   WebCrypto real. Dublês locais de Firestore e IndexedDB, sem acesso à rede. */
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const fonte=readFileSync(new URL('../firebase-room.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').split('\ncss();')[0];
const numeros={'01':'um','12':'dois','23':'tres','34':'quatro'};
const servico=['um','dois','quatro'];
const papeis={ana:'um',bia:'dois',caio:'tres',dani:'quatro'};
const mesa={ativa:true,caseId:'caso',criadaEmMs:1234,oi:{partida:'teste',papeis}};
const recado={slot:'01',para:'12',cap:1,txt:'A prova está no armário 🔐',anexo:'Planta secreta',img:'data:image/png;base64,QUJD'};
const campo=new Set(['de','ms','slot','para','txt','anexo','img','cap']);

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
function sala(project='impostor'){
  const registros=new Map();
  let gerado=0;
  const doc=(_,id='msg'+String(++gerado).padStart(17,'0'))=>({id});
  const snap=([id,m])=>({id,data:()=>structuredClone(m),exists:()=>m!==undefined});
  function entrar(uid,op={}){
    const auth={currentUser:{uid}},window={},avisos=[],local=op.local||new Map();
    const entregues=[],buscas=[];
    let ouvinte;
    const rede={onLine:true};
    function gravar(lote){
      if(op.recusar)throw new Error('Gravação recusada');
      for(const [{id},m] of lote){
        // Condições relevantes da coleção mensagens.
        assert.equal(m.de,uid);
        assert.equal(registros.has(id),false);
        assert.ok(Object.keys(m).every(c=>campo.has(c)));
        assert.ok(!m.txt||m.txt.length<=600);
        assert.ok(!m.anexo||m.anexo.length<=120);
        assert.ok(!m.img||m.img.length<=700000);
      }
      for(const [{id},m] of lote)registros.set(id,structuredClone(m));
    }
    const ctx=vm.createContext({
      window,navigator:rede,crypto:op.semCrypto?{}:webcrypto,indexedDB:op.semBanco?undefined:armazenamento(local),
      URLSearchParams,location:{search:''},document:{currentScript:{dataset:{project,case:'caso'}}},
      getApps:()=>[],initializeApp:()=>({}),getAuth:()=>auth,getFirestore:()=>({}),
      TextEncoder,TextDecoder,atob,btoa,collection:()=>({}),doc,
      waitForPendingWrites:async()=>{buscas.push('lote-confirmado')},
      getDocFromServer:async ref=>{buscas.push(ref.id);return snap([ref.id,registros.get(ref.id)])},
      getDoc:async ref=>{buscas.push(ref.id);return snap([ref.id,registros.get(ref.id)])},
      where:(campo,op,valor)=>{assert.equal(op,'==');return m=>m[campo]===valor},
      or:(...filtros)=>m=>filtros.some(aceita=>aceita(m)),
      query:(col,filtro)=>({col,filtro}),
      setDoc:async(ref,m)=>gravar([[ref,m]]),
      addDoc:async(col,m)=>{const ref=doc(col);gravar([[ref,m]]);return ref},
      writeBatch(){const escritas=[];return {set:(...args)=>escritas.push(args),commit:async()=>gravar(escritas)}},
      onSnapshot:(consulta,opcoes,cb)=>{
        assert.equal(opcoes.includeMetadataChanges,true);
        assert.equal(typeof consulta.filtro,'function','A consulta exige filtro no servidor');
        ouvinte=(itens,ignorarFiltro)=>{
          const visiveis=itens.filter(([,m])=>ignorarFiltro||consulta.filtro(m));
          entregues.push(...visiveis.filter(([id])=>id!=='fim').map(([id])=>id));
          const docs=visiveis.map(item=>({...snap(item),ref:doc(consulta.col,item[0]),
            metadata:{fromCache:false,hasPendingWrites:!!op.pendente&&item[1].de===uid}}));
          cb({docs,metadata:{fromCache:false,hasPendingWrites:docs.some(d=>d.metadata.hasPendingWrites)},
            docChanges:()=>docs.map(doc=>({type:'added',doc}))});
        };
        return ()=>{ouvinte=null};
      },
      mesa:structuredClone(op.mesa||mesa),codigo:op.codigo||'ABC123'
    });
    vm.runInContext(fonte+'\ncode=codigo;room=mesa;',ctx);
    const api=window.DragonSala;
    function receber(itens=[...registros],ignorarFiltro=false){
      return new Promise((resolve,reject)=>{
        const limite=setTimeout(()=>reject(new Error('O ouvinte não entregou o grupo.')),3000);
        const parar=api.ouvirColecao('mensagens',lista=>{
          clearTimeout(limite);parar();
          if(!lista.some(m=>m.id==='fim'))return reject(new Error('Lote incompleto.'));
          resolve(structuredClone(lista.filter(m=>m.id!=='fim')));
        });
        // Uma fala de grupo no mesmo lote marca o fim do processamento assíncrono.
        const fim=['fim',{de:'caio',ms:321,slot:'23',para:'grupo',cap:0,txt:'fim'}];
        ouvinte([...itens,fim],ignorarFiltro);
      });
    }
    return {api,local,auth,rede,avisos,receber,entregues,buscas,
      iniciar:()=>api.protegerMensagens(numeros,servico,msg=>avisos.push(msg)),
      enviar:d=>api.adicionar('mensagens',d)};
  }
  return {registros,entrar};
}

for(const projeto of ['impostor','carroforte','vestchip']){
  test(projeto+' · só a dupla abre o texto e o anexo, mesmo após recarregar',async()=>{
    const {registros,entrar}=sala(projeto);
    const a=entrar('ana'),b=entrar('bia'),c=entrar('caio');
    for(const cliente of [a,b,c]){
      assert.equal(await cliente.iniciar(),true);
      const [{privateKey}]=cliente.local.values();
      assert.equal(privateKey.extractable,false);
      await assert.rejects(webcrypto.subtle.exportKey('jwk',privateKey));
    }
    assert.equal(registros.size,3);
    for(const m of registros.values()){
      assert.equal(m.para,'oi-chave-1');
      assert.equal(atob(m.txt).length,65);
    }
    const x=await a.enviar(recado),y=await a.enviar(recado);
    assert.ok(x&&y);
    const m=registros.get(x.id),n=registros.get(y.id);
    assert.equal(m.para,'oi-privada-1-bia');
    assert.notEqual(m.img,n.img);
    assert.notEqual(JSON.parse(m.txt)[2],JSON.parse(n.txt)[2]);
    const bruto=JSON.stringify([...registros]);
    for(const segredo of [recado.txt,recado.anexo,recado.img])assert.ok(!bruto.includes(segredo));
    const b2=entrar('bia',{local:b.local});
    assert.equal(await b2.iniciar(),true);
    assert.equal(registros.size,5);
    for(const cliente of [a,b,b2]){
      const lista=await cliente.receber();
      assert.equal(lista.length,2);
      assert.deepEqual(lista[0],{id:x.id,de:'ana',ms:m.ms,...recado});
    }
    assert.ok(a.entregues.includes(x.id)&&b.entregues.includes(x.id));
    const buscasAntes=c.buscas.length;
    assert.deepEqual(await c.receber(),[]);
    assert.ok(c.entregues.every(id=>registros.get(id).de==='caio'));
    assert.equal(c.buscas.length,buscasAntes);
    assert.deepEqual(await c.receber([...registros],true),[]); // mesmo com a consulta burlada
    assert.equal(c.avisos.length,0);
    assert.ok(await a.enviar({slot:'01',para:'grupo',cap:2,txt:'Todos podem ver'}));
    assert.deepEqual((await c.receber()).map(m=>m.txt),['Todos podem ver']);
  });
}

test('serviço · uma cópia por colega, uma só exibição e foto máxima sem truncar',async()=>{
  const {registros,entrar}=sala();
  const [a,b,c,d]=Object.keys(papeis).map(uid=>entrar(uid));
  for(const cliente of [a,b,c])await cliente.iniciar();
  const foto={...recado,para:'serv',img:recado.img.padEnd(700000,'a')};
  assert.equal(await a.enviar(foto),null); // Dani ainda não tem chave.
  assert.equal(registros.size,3);
  await d.iniciar();
  assert.equal(await c.enviar({...foto,slot:'23'}),null);
  assert.ok(await a.enviar(foto));
  assert.equal(registros.size,8);
  for(const cliente of [a,b,d]){
    const lista=await cliente.receber();
    assert.equal(lista.length,1);
    assert.equal(lista[0].para,'serv');
    assert.equal(lista[0].img===foto.img,true);
  }
  assert.deepEqual(await c.receber(),[]);
  const [parte]=[...registros].find(([,m])=>m.para==='oi-parte-1-bia');
  assert.ok(b.buscas.includes(parte)&&!b.entregues.includes(parte));
  assert.ok(!c.buscas.includes(parte)&&!c.entregues.includes(parte));
  assert.ok(!d.buscas.includes(parte)&&!d.entregues.includes(parte));
  registros.get(parte).para='oi-parte-1-caio';
  assert.deepEqual(await b.receber(),[]);
  registros.delete(parte);
  assert.deepEqual(await b.receber(),[]);
});

test('bloqueia antigos privados em claro, troca de sala, destinatário, autor, conteúdo e metadados',async()=>{
  const {registros,entrar}=sala();
  const a=entrar('ana'),b=entrar('bia'),c=entrar('caio');
  for(const cliente of [a,b,c])await cliente.iniciar();
  const {id}=await a.enviar(recado);
  const m=registros.get(id);
  const adulterada=(m.img[0]==='A'?'B':'A')+m.img.slice(1);
  const mudarDestino=(destino)=>JSON.stringify([destino,destino,...JSON.parse(m.txt).slice(2)]);
  const ataques=[
    [id,{...recado,de:'ana',ms:1}],['repetida',m],[id,{...m,img:adulterada}],
    [id,{...m,ms:m.ms+1}],[id,{...m,cap:2}],[id,{...m,slot:'23'}],
    [id,{...m,de:'caio',slot:'23'}],[id,{...m,txt:mudarDestino('23')}],
    [id,{...m,txt:'[1]'}],[id,{...m,para:'oi-privada-2'}],
    [id,{...m,para:'oi-privada-1'}],[id,{...m,para:'oi-privada-1-caio'}],
    [id,{...m,para:'oi-privada-1-caio',txt:mudarDestino('23')}]
  ];
  assert.deepEqual(await b.receber(ataques),[]);
  assert.deepEqual(await c.receber(ataques),[]);
  assert.ok(b.avisos.length>0);
  assert.deepEqual(await b.receber(ataques,true),[]);
  assert.deepEqual(await c.receber(ataques,true),[]);
  // Mesmo par de chaves em outro contexto, para testar o vínculo com o código.
  const outroBanco=new Map();
  const outraSala=entrar('bia',{codigo:'OUTRA1',local:outroBanco});
  const chave=[...b.local.keys()][0].replace('ABC123','OUTRA1');
  outroBanco.set(chave,b.local.values().next().value);
  const bancoAna=new Map([[chave.replace('bia"]','ana"]'),a.local.values().next().value]]);
  assert.equal(await entrar('ana',{codigo:'OUTRA1',local:bancoAna}).iniciar(),true);
  assert.equal(await outraSala.iniciar(),true);
  assert.deepEqual(await outraSala.receber(),[]);
  assert.equal((await b.receber())[0].txt,recado.txt);
});

test('sem chave, autorização ou conexão, nunca grava a mensagem privada',async()=>{
  const {registros,entrar}=sala();
  const a=entrar('ana');
  assert.equal(await a.enviar(recado),null);
  assert.equal(await a.iniciar(),true);
  assert.equal(await a.enviar(recado),null);
  assert.equal(await a.enviar({...recado,para:'99'}),null);
  for(const op of [{semCrypto:true},{semBanco:true},{recusar:true}]){
    const b=entrar('bia',op);
    assert.equal(await b.iniciar(),false);
    assert.ok(b.avisos.length);
    assert.equal(await b.enviar({...recado,slot:'12',para:'01'}),null);
  }
  assert.equal(registros.size,1);
  const b=entrar('bia');
  await b.iniciar();
  const semChaveOriginal=entrar('bia');
  assert.equal(await semChaveOriginal.iniciar(),false);
  const idChave=[...registros].find(([,m])=>m.de==='bia')[0];
  const anuncio=registros.get(idChave);
  registros.set(idChave,{...anuncio,de:'caio'});
  assert.equal(await a.enviar(recado),null);
  registros.set(idChave,anuncio);
  assert.equal(await a.enviar({...recado,slot:'12'}),null);
  a.rede.onLine=false;
  assert.equal(await a.enviar(recado),null);
  a.rede.onLine=true;
  a.auth.currentUser={uid:'bia'};
  assert.equal(await a.enviar(recado),null);
  const recusada=entrar('ana',{recusar:true,local:a.local});
  assert.equal(await recusada.iniciar(),true);
  assert.equal(await recusada.enviar(recado),null);
  assert.equal(registros.size,2);
});

test('outra partida na mesma sala pode sortear outros números e papéis',async()=>{
  const {registros,entrar}=sala();
  const a=entrar('ana'),b=entrar('bia');
  await a.iniciar();await b.iniciar();
  assert.ok(await a.enviar(recado));
  const nova={...mesa,iniciadaEmMs:5678,oi:{...mesa.oi,partida:'reaberta',papeis:{...papeis,ana:'dois',bia:'um'}}};
  const a2=entrar('ana',{mesa:nova,local:a.local}),b2=entrar('bia',{mesa:nova,local:b.local});
  assert.equal(await a2.iniciar(),true);
  assert.equal(await b2.iniciar(),true);
  const chaves=[...registros].filter(([,m])=>m.para==='oi-chave-1');
  assert.equal(chaves.length,4);
  for(const [id,m] of chaves){
    const dono=createHash('sha256').update(m.de).digest('hex');
    assert.match(id,new RegExp('^oi-chave-1-'+dono+'-[a-f0-9]{64}$'));
  }
  assert.equal(new Set(chaves.map(([,m])=>m.txt)).size,4);
  assert.equal(a.local.size,2);
  assert.ok(await a2.enviar({slot:'12',para:'01',cap:1,txt:'Novo segredo'}));
  assert.deepEqual((await b2.receber()).map(m=>m.txt),['Novo segredo']);
  assert.deepEqual((await b.receber()).map(m=>m.txt),[recado.txt]);
});


test('O autor espera a confirmação do lote antes de buscar o restante da foto',async()=>{
  const {entrar}=sala();
  const autor=entrar('ana',{pendente:true}),outra=entrar('bia');
  await autor.iniciar();await outra.iniciar();
  const ref=await autor.enviar({...recado,img:recado.img.padEnd(640000,'a')});
  assert.ok(ref);
  for(const cliente of [autor,outra]){
    const [resultado]=await cliente.receber();
    assert.equal(resultado.img.length,640000);
    assert.deepEqual(cliente.avisos,[]);
  }
  const confirmacao=autor.buscas.indexOf('lote-confirmado');
  assert.ok(confirmacao>=0&&autor.buscas.indexOf(ref.id+'-2')>confirmacao);
  assert.ok(!outra.buscas.includes('lote-confirmado'));
});
