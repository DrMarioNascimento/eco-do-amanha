/* Caderno e oficinas. O teste conhece a chave. Nenhuma sessão externa. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {runInNewContext} from 'node:vm';
const app=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const livro=JSON.parse(app.split('const livro = ')[1].split(';\n  const cor')[0]);
const dados=(modo,extra={})=>({modo,id:'v01',rodada:'r1',variante:modo==='impostor'?'1':'v01',pessoa:'P',capitulo:()=>8,atraso:40,peso:3,personalidade:'guardia',...extra});
function bancada(modo,extra={}){
  const erros=[];
  const {window:w}=new JSDOM('<body></body>',{url:'https://teste.invalid',runScripts:'outside-only',pretendToBeVisual:true});
  w.addEventListener('error',e=>erros.push(e.message));
  w.eval(app);
  const m=w.MosaicoCaso;
  m.iniciar(dados(modo,extra));m.abrir();
  const r=w.document.querySelector('#mosaico-caderno').shadowRoot;
  const el=a=>r.querySelector('[data-a="'+a+'"]');
  const click=(...ids)=>ids.forEach(id=>{
    const b=el(id);
    assert.ok(b&&!b.disabled,id+' em '+r.querySelector('main').textContent.slice(0,100));
    b.click(); assert.deepEqual(erros,[]);
    assert.doesNotMatch(r.querySelector('main').textContent,/undefined|NaN|\{\w+\}/);
  });
  return {m,w,r,el,click,erros};
}
// Expor operações apenas na cópia em memória evita uma interface de depuração no jogo.
function motor(modo){
  const memoria=new Map(),w={localStorage:{setItem:(k,v)=>memoria.set(k,v),getItem:k=>memoria.get(k)}};
  runInNewContext(app.replace('w.MosaicoCaso=Object.freeze({',`w.MosaicoCaso=Object.freeze({
    iniciarPergunta:(ix,p)=>{nova(ix);ficha.papel=p},lancar,redigir,serve,dados,especial,
    decidir:(a,b,t=0)=>{ficha.par=[a,b];ficha.confianca='Com segurança';redigir(t);assinar()},
    disponivel:pontosLivres, `),{window:w,clearInterval,setTimeout});
  const jogo=w.MosaicoCaso;jogo.iniciar(dados(modo));return jogo;
}
for(const [modo,conf] of Object.entries(livro.modos)){
  test(modo+' · 60 percursos diretos, 60 desvios recuperáveis e 90 pares mistos',()=>{
    const m=motor(modo),b=conf.banco;
    for(let j=0;j<15;j++){
      m.iniciarPergunta(j,0);const d=m.dados();
      assert.equal(d.ramos.length,4);
      for(const k of [0,1,2,3])assert.equal(new Set(d.ramos.map(r=>r[k])).size,4,'pergunta '+(j+1)+' campo '+k);
      assert.doesNotMatch(JSON.stringify(d),/\{\w+\}|undefined|NaN/);
      for(let via=0;via<4;via++)for(const desvio of [false,true]){
        m.iniciarPergunta(j,0);m.lancar(via);m.redigir(1);
        if(desvio){m.lancar(via,true);assert.equal(m.resumo().origens.length,1);}
        m.lancar(via+4);m.decidir(via,via+4);
        const f=m.resumo();assert.equal(f.pontos,3);assert.ok(f.revisao&&f.efeito);
        assert.equal(f.acoes,desvio?3:2);assert.equal(f.desvios,Number(desvio));
        assert.equal(f.par.length,2);assert.ok(f.acoes<=f.orcamento);
      }
      const fracos=livro.limites[b][j+1];
      assert.ok(Object.keys(fracos).length&&livro.pares[b][j+1].length);
      for(const par of ['01','02','03','12','13','23']){
        const [a,c]=par.split('').map(Number);
        m.iniciarPergunta(j,0);m.lancar(a);m.redigir(0);m.lancar(c);m.decidir(c,a);
        const x=m.resumo();
        assert.equal(x.pontos,fracos[par]?0:3);assert.equal(x.limite,fracos[par]||'');
        if(fracos[par]){
          m.iniciarPergunta(j,0);m.lancar(a);m.redigir(1);m.lancar(a,true);m.lancar(c);
          assert.ok(m.disponivel()>0);m.lancar(c+4);m.decidir(c,c+4);
          assert.equal(m.resumo().pontos,3);assert.ok(m.resumo().orcamento>=4);
        }
      }
    }
  });
  test(modo+' · 5 papéis, reabertura, anotações e reuso sem duplicar pontos',()=>{
    const {w,m,r,click,el}=bancada(modo);
    try{
      for(let p=0;p<5;p++){
        if(p)click('escolher','q0');
        click('r'+p,'p0','g1','t1','e0');
        click(p===1?'b2':'papel');
        assert.ok(m.resumo().fez);
        if(p!==1)click('p4');
        click('ata','v0','v4','t0','c1');
        const nota=r.querySelector('[data-nota=motivo]');
        nota.value='Conferi duas origens <b>independentes</b>';nota.dispatchEvent(new w.Event('input',{bubbles:true}));
        const b=el('assinar');click('assinar');b.click();
        const x=m.resumo();assert.ok(x.revisao&&x.efeito&&x.certezaInicial);
        assert.equal(x.pontos,3);assert.equal(x.inedito,p===0);
        assert.equal(JSON.parse(w.localStorage.getItem(w.localStorage.key(0))).historico.length,p+1);
      }
      click('escolher','q0','f1','p1','t2','trazer');
      assert.equal(m.resumo().acoes,1);assert.equal(m.resumo().origens.length,2);
      click('arquivo');assert.match(r.textContent,/duas origens <b>independentes/);
      m.iniciar(dados(modo,{pessoa:'Outra'}));m.abrir();assert.equal(m.resumo().acoes,0);
      click('arquivo');assert.doesNotMatch(r.textContent,/duas origens <b>independentes/);
    }finally{w.close()}
  });
}
test('A oficina preserva a mesma observação em planta, volume e câmera simulada',async()=>{
  const tipo=livro.id;
  const {m,w,r,click,erros}=bancada('impostor');
  let ativas=0;
  try{
    const el=id=>r.querySelector('[data-of="'+id+'"]');
    const op=(...ids)=>ids.forEach(id=>{const b=el(id);assert.ok(b&&!b.disabled,id);b.click()});
    const zero=id=>{el(id).value=0;el(id).dispatchEvent(new w.Event('input',{bubbles:true}))};
    const pausa=()=>new Promise(r=>setTimeout(r,0));
    w.HTMLMediaElement.prototype.play=async()=>{};
    w.navigator.mediaDevices={getUserMedia:async o=>{
      assert.equal(o.audio,false);const tr=new w.EventTarget();ativas++;tr.stop=()=>{ativas--};
      return {getTracks:()=>[tr],getVideoTracks:()=>[tr]};
    }};
    click('escolher','q'+({costa:0,banco:1,eco:4}[tipo]),'p0');
    const resultados=new Set();
    for(const modo of ['2D','3D','RA']){
      click('oficina');assert.ok(el('guardar').disabled);
      op(modo==='2D'?'m2':modo==='3D'?'m3':'mar');await pausa();
      if(modo==='RA')assert.equal(ativas,1);
      if(tipo==='costa'){zero('posto');op('cl2','cl3','troca')}
      if(tipo==='banco'){zero('giro');zero('registro');op('alternar')}
      if(tipo==='eco')op('capaA','capaB','girar','lupa');
      op('guardar');const x=m.resumo();
      assert.equal(x.oficina.modo,modo);resultados.add(x.oficina.observacao);
      assert.equal(x.origens.length,1);assert.equal(ativas,0);
    }
    assert.equal(resultados.size,1);
    click('oficina');op('mar','voltar');await pausa();assert.equal(ativas,0);
    w.navigator.mediaDevices.getUserMedia=async()=>{throw Error('Sem permissão')};
    click('oficina');op('mar');await pausa();assert.equal(el('m3').getAttribute('aria-pressed'),'true');
    op('voltar');assert.equal(m.resumo().acoes,1);assert.deepEqual(erros,[]);
  }finally{w.close()}
});
test('Uma ata anterior sobrevive à edição sem reutilizar provas de outro texto',()=>{
  const {w,m,r,click}=bancada('impostor');
  try{
    click('p0','t1','p4','ata','v0','v4','t0','c0','assinar');m.fechar();
    const k=w.localStorage.key(0),old=JSON.parse(w.localStorage.getItem(k));
    delete old.edicao;old.historico[0].pergunta='Ensaio anterior';w.localStorage.setItem(k,JSON.stringify(old));
    m.iniciar(dados('impostor',{pessoa:'B'}));m.iniciar(dados('impostor'));m.abrir();
    assert.equal(m.resumo().acoes,0);click('arquivo');assert.match(r.textContent,/Ensaio anterior/);
  }finally{w.close()}
});
if(livro.id==='banco')test('O anexo da tarde só aparece depois da confirmação da regional',()=>{
  let liberado=false;
  const {m,w,r,el,click}=bancada('mesa',{anexo:()=>liberado});
  try{
    click('escolher');assert.ok(el('q8').disabled);assert.match(r.textContent,/termo da tarde/);
    liberado=true;click('campo','escolher','q8','p0');
    assert.match(r.querySelector('main').textContent,/420[. ]?000|maços|420 mil/i);
    assert.equal(m.resumo().partida,9);
  }finally{w.close()}
});
