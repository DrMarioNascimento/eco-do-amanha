/* Ensaios locais de progresso e de devolutivas do Caderno. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {JSDOM} from 'jsdom';

const fonte=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const livro=JSON.parse(fonte.split('const livro = ')[1].split(';\n  const cor')[0]);
const contexto=modo=>({modo,id:'v01',variante:modo==='impostor'?'1':'v01',rodada:'mesa',
  pessoa:'p',capitulo:()=>8,anexo:()=>true,peso:3,atraso:40,personalidade:'guardia'});
function ambiente(modo){
  const {window:w}=new JSDOM('<body></body>',{url:'https://teste.invalid/',runScripts:'outside-only'});
  const erros=[];
  w.addEventListener('error',e=>erros.push(e.message));w.eval(fonte);
  const m=w.MosaicoCaso;m.iniciar(contexto(modo));m.abrir();
  const raiz=w.document.querySelector('#mosaico-caderno').shadowRoot;
  const el=id=>raiz.querySelector('[data-a="'+id+'"]');
  const tela=()=>raiz.querySelector('main').textContent;
  const clicar=(...ids)=>ids.forEach(id=>{
    const b=el(id);
    assert.ok(b&&!b.disabled,id+' em '+tela().slice(0,200));
    b.click();assert.deepEqual(erros,[]);
  });
  return {w,m,clicar,el,tela};
}

for(const [modo,{banco}] of Object.entries(livro.modos)){
  test(modo+' · quatro entradas e um só par testemunhal contam como uma via comprovada',()=>{
    const {w,m,clicar,el,tela}=ambiente(modo);
    try{
      for(let inicio=0;inicio<4;inicio++){
        clicar('f'+inicio,'p'+inicio,'t1');
        if(inicio!==1)clicar('outra','f1','p1');
        clicar('p5','ata','t0','c0','v5','v1','assinar');
        const r=m.resumo();
        assert.equal(r.pontos,3);assert.equal(r.viaSustentada,'Testemunhal');
        assert.equal(r.inedito,inicio===0);
        assert.equal(r.viasExploradas.length,inicio===1?1:2);
        clicar('rever');
      }
      assert.match(tela(),/4\/4 exploradas · 1\/4 comprovadas · 0\//);
      assert.doesNotMatch(tela(),/concluiu pelas quatro/);
      clicar('p0','t1','outra','f1','p1','ata','t0','c0','v1','v0','assinar');
      assert.equal(m.resumo().viaSustentada,'Mista · Material + Testemunhal');
      assert.equal(m.resumo().inedito,true);
      clicar('rever','p0','t1','outra','f1','p1','ata','t0','c0','v0','v1','assinar');
      assert.equal(m.resumo().inedito,false);
      clicar('escolher');assert.match(el('q0').textContent,/1\/4 comprovadas · 1\//);
      assert.doesNotMatch(el('q1').textContent,/comprovadas/);
      clicar('q0');
      for(const i of [0,2,3])clicar('f'+i,'p'+i,'t0','p'+(i+4),'ata','t0','v'+i,'v'+(i+4),'c0','assinar','rever');
      assert.match(tela(),/concluiu pelas quatro vias/);
    }finally{w.close()}
  });
  test(modo+' · a hipótese sem par recebe avaliação neutra e a pista opcional não revela a resposta',()=>{
    const {w,m,clicar,tela,el}=ambiente(modo);
    try{
      const correta=livro.bancos[banco][0][2];
      const efeitos=[];
      for(const t of ['t1','t0','t2']){
        clicar('p0',t,'ata',t,'v0','c0','assinar');
        const x=m.resumo();
        assert.equal(x.estado,'hipotese');assert.equal(x.pontos,0);
        assert.equal(x.viaSustentada,'');efeitos.push(x.efeito);
        if(t!=='t0')assert.ok(!tela().includes(correta));
        assert.doesNotMatch(tela(),/é compatível com o caso/);
        clicar('rever');
      }
      assert.equal(new Set(efeitos).size,1);
      clicar('p0','t1','p4','ata','t1','v0','v4','c0','assinar');
      assert.equal(m.resumo().estado,'rever');
      for(let nivel=0;nivel<=2;nivel++){
        assert.ok(!tela().includes(correta));
        assert.equal(m.resumo().dicasRecebidas,nivel);
        if(nivel<2)clicar('dica');
      }
      assert.equal(el('dica'),null);
      clicar('arquivo');assert.match(tela(),/Dicas solicitadas · 2/);
      assert.equal(m.resumo().pontos,0);
    }finally{w.close()}
  });
  test(modo+' · migração, pares mistos e rotação dos 90 pareceres preservam a contribuição real',()=>{
    const memoria=new Map();
    const abrir=()=>{
      const w={localStorage:{setItem:(k,v)=>memoria.set(k,v),getItem:k=>memoria.get(k)}};
      runInNewContext(fonte.replace('w.MosaicoCaso=Object.freeze({',
        'w.MosaicoCaso=Object.freeze({nova,lancar,redigir,progressoVias,assinarPar:(a,b)=>{ficha.par=[a,b];ficha.confianca="Com segurança";redigir(0);assinar()},'),{window:w,clearInterval});
      const m=w.MosaicoCaso;m.iniciar(contexto(modo));return m;
    };
    const m=abrir();
    m.lancar(2);m.redigir(1);m.lancar(0);m.lancar(4);m.assinarPar(0,4);
    m.nova(0);m.lancar(1);m.redigir(1);m.lancar(0);m.assinarPar(1,0);
    const [k]=memoria.keys(),legado=JSON.parse(memoria.get(k));
    delete legado.exploradas;delete legado.validas;delete legado.pares;
    legado.historico.forEach(h=>{delete h.viaSustentada;delete h.viasExploradas});
    memoria.set(k,JSON.stringify(legado));
    const antigo=abrir();
    for(let j=0;j<91;j++){
      antigo.nova(1);antigo.lancar(1);antigo.redigir(1);antigo.lancar(5);antigo.assinarPar(1,5);
    }
    const novo=abrir(),p=novo.progressoVias(0);
    assert.equal(JSON.parse(memoria.get(k)).historico.length,90);
    assert.deepEqual([...p.exploradas],['Material','Testemunhal','Lógica']);
    assert.deepEqual([...p.sustentadas],['Material']);
    assert.deepEqual([...p.mistas],['Material + Testemunhal']);
    novo.nova(0);novo.lancar(0);novo.redigir(1);novo.lancar(4);novo.assinarPar(4,0);
    assert.equal(novo.resumo().inedito,false);
  });
}
