import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HORA, limparSalas } from '../salas-inativas.mjs';

// Firestore simulado. A idade usa exclusivamente o relógio devolvido pelo servidor.
const agora = Date.UTC(2026,11,28,13);
const iso = t => new Date(t).toISOString();
const dono = { uid:'a', email:'a@example.invalid', getIdToken:async ()=>'simulado' };
function ambiente(t, opcoes={}) {
  const chamadas = [], escritas = [];
  const sala = (id, idade, uid='a') => ({id, idade, campos:{mestreUid:{stringValue:uid},owner:{stringValue:uid}}});
  const salas = [sala('111111',HORA),sala('222222',HORA+1),sala('333333',2*HORA,'b'),
    sala('444444',2*HORA),sala('555555',2*HORA)];
  t.mock.method(globalThis,'fetch',async (url,op) => {
    const {structuredQuery:q,writes} = JSON.parse(op.body);
    if (writes) {
      escritas.push(writes);
      if (opcoes.conflito) return new Response('',{status:409});
      return Response.json({writeResults:[{updateTime:iso(agora)}]});
    }
    const col = q.from[0].collectionId;
    const pai = url.slice('https://firestore.googleapis.com/v1/'.length,-':runQuery'.length);
    chamadas.push({col,q,pai});
    let docs=[];
    if (q.where && col!=='noite') docs=salas;
    if (col==='sinais' && pai.endsWith('/444444')) docs=[{id:'atividade',idade:6000}];
    if (['eventos','envios'].includes(col) && pai.endsWith('/555555')) docs=[{id:'a',idade:12}];
    if (col==='indiceRecados' && pai.endsWith('/222222')) docs=[{id:'r',idade:2*HORA}];
    if (col==='jogadores' && pai.endsWith('/222222') && !q.startAt)
      docs=Array.from({length:25},(_,n)=>({id:'p'+n,idade:2*HORA}));
    return Response.json(docs.map(d=>({readTime:iso(agora),document:{
      name:pai+'/'+col+'/'+d.id,fields:d.campos,updateTime:iso(agora-d.idade)}})));
  });
  return {chamadas,escritas};
}

for (const projeto of ['mosaico-game','mosaico-noite','mosaico-sala','vestchip','oimpostor-c30e0','o-impostor-carro-forte']) {
  test(projeto+' preserva o limite exato, sinais, ações e salas alheias', async t=>{
    const {chamadas,escritas}=ambiente(t);
    const raiz=projeto==='mosaico-sala'?'rooms':'mosaico';
    assert.deepEqual(await limparSalas(projeto,dono),[raiz+'/222222']);
    assert.equal(escritas.length,2);
    assert.equal(escritas[0][0].currentDocument.updateTime,iso(agora-HORA-1));
    assert.equal(escritas[1].at(-1).currentDocument.updateTime,iso(agora));
    assert(escritas[1].at(-1).delete.endsWith('/222222'));
    for(const {q,col} of chamadas){
      assert.equal(q.limit,25);
      assert.notEqual(col,'mensagens');
      if(q.where)assert.equal(q.where.fieldFilter.value.stringValue,dono.uid);
      else assert.deepEqual(q.select.fields,[{fieldPath:'__name__'}]);
    }
    if (raiz==='mosaico') assert(chamadas.some(({q})=>q.startAt?.values[0].referenceValue.endsWith('jogadores/p24')));
    if(chamadas.some(x=>x.col==='indiceRecados')){
      assert(escritas[1].some(x=>x.delete.endsWith('/mensagens/r')));
      assert(escritas[1].some(x=>x.delete.endsWith('/indiceRecados/r')));
    }
  });
}
test('nega conta anônima e não exclui após uma alteração concorrente',async t=>{
  const {chamadas,escritas}=ambiente(t,{conflito:true});
  assert.deepEqual(await limparSalas('mosaico-game',{...dono,isAnonymous:true}),[]);
  assert.equal(chamadas.length,0);
  assert.deepEqual(await limparSalas('mosaico-game',dono),[]);
  assert.equal(escritas.length,1);
  assert(!escritas[0].some(w=>w.delete));
});
