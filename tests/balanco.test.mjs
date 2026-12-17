import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const src=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const livro=JSON.parse(src.split('const livro = ')[1].split(';\n  const cor')[0]);
const opcoes=(modo,pessoa='A',rodada='01')=>({modo,pessoa,rodada,id:'v01',capitulo:()=>8,anexo:()=>true,
  variante:modo==='impostor'?'1':'v01',atraso:40,peso:3,personalidade:'guardia'});
function abrir(t,modo){
  const {window:w}=new JSDOM('<body><button>Fim</button></body>',{url:'https://ensaio.invalid',runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>w.close());
  const erros=[];w.addEventListener('error',e=>erros.push(e.message));w.eval(src);
  const m=w.MosaicoCaso;m.iniciar(opcoes(modo));m.abrir();
  const r=w.document.querySelector('#mosaico-caderno').shadowRoot;
  const clicar=(...ids)=>ids.forEach(id=>{const b=r.querySelector('[data-a="'+id+'"]');assert.ok(b&&!b.disabled,id);b.click();assert.deepEqual(erros,[])});
  const bal=()=>w.document.querySelector('#mosaico-balanco')?.shadowRoot;
  const ver=ch=>{bal().querySelector('[data-ver="'+ch+'"]').click();assert.deepEqual(erros,[])};
  const tela=()=>bal().querySelector('main').textContent;
  return {w,r,clicar,ver,bal,tela,m};
}
for(const modo of Object.keys(livro.modos)){
  test(modo+' · a análise explica a confiança e a revisão pela ordem das fontes sem mudar o resultado',t=>{
    const {r,clicar,ver,bal,tela,m}=abrir(t,modo);
    clicar('p0','g1','t1','ata','v0','t1','c1','assinar','balanco');
    assert.match(tela(),/Certeza sem apoio suficiente/);
    assert.doesNotMatch(tela(),/Hipótese confirmada/);
    ver('sair');assert.ok(!bal());assert.ok(r.querySelector('dialog').open);
    clicar('rever','p0','g0','t1','e0','p4','ata','v0','v4','t0','c1','assinar');
    const antes=JSON.stringify(m.resumo());
    clicar('balanco');assert.match(tela(),/Mudança de hipótese/);assert.match(tela(),/Persistência/);
    ver('ver1');const passos=[...bal().querySelectorAll('li small')].map(x=>x.textContent);
    assert.match(passos[0],/Vestígio/);assert.match(passos[1],/Minha hipótese/);assert.match(passos[2],/inconclusiva/);
    assert.match(passos[3],/Citada/);assert.match(passos[4],/Conclusão sustentada/);
    const s=bal().querySelector('select');assert.equal(s.length,2);s.selectedIndex=0;s.dispatchEvent(new r.ownerDocument.defaultView.Event('change',{bubbles:true}));
    assert.match(tela(),/Prova insuficiente/);
    ver('sair');assert.equal(antes,JSON.stringify(m.resumo()));
  });
  test(modo+' · a análise separa rodadas e participantes e mantém textos no aparelho',t=>{
    const {w,clicar,ver,bal,tela,m}=abrir(t,modo);
    clicar('p0','t0','p4','ata','v0','v4','t0','c0','assinar');
    m.fecharPartida();
    const dados=w.localStorage.getItem(w.localStorage.key(0));const voltar=w.document.querySelector('button');voltar.focus();
    m.abrirBalanco([{titulo:'<b>Capítulo 1</b>',texto:'<img src=x> compromisso',reflexao:true}]);
    assert.equal(bal().querySelector('img,b'),null);assert.match(tela(),/Hipótese confirmada/);
    ver('jogo');assert.match(tela(),/compromisso/);assert.equal(bal().querySelector('img,b'),null);
    ver('sair');assert.equal(w.document.activeElement,voltar);
    assert.equal(w.localStorage.getItem(w.localStorage.key(0)),dados);
    m.iniciar(opcoes(modo,'B'));m.abrirBalanco();assert.match(tela(),/Nenhum parecer/);assert.doesNotMatch(tela(),/compromisso/);
    m.iniciar(opcoes(modo,'A','02'));m.abrirBalanco();assert.match(tela(),/Nenhum parecer/);
    bal().querySelector('dialog').dispatchEvent(new w.KeyboardEvent('keydown',{bubbles:true,key:'Escape'}));assert.equal(bal(),undefined);
  });
}
