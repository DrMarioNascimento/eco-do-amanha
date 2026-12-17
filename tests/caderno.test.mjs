/* Ensaio técnico com gabarito conhecido, sem login e sem rede. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const app=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const livro=JSON.parse(app.slice(app.indexOf('const livro = ')+14,app.indexOf(';\n  const cor')));
function ambiente(modo){
 const d=new JSDOM('<body><button>Controle</button></body>',{runScripts:'outside-only',url:'https://teste.invalid/'});
 const w=d.window, erros=[];
 w.addEventListener('error',e=>erros.push(e.message));
 const init=(rodada='cod',id='v01',capitulo=8)=>{
   w.eval(app);const m=w.MosaicoCaso;
   m.iniciar({modo,id,rodada,variante:modo==='impostor'?'1':id,pessoa:'P',capitulo:()=>capitulo,atraso:40,peso:3,personalidade:'guardia'});
   m.abrir();const el=w.document.querySelectorAll('#mosaico-caderno');const r=el[el.length-1].shadowRoot;
   function click(...list){
     for(const a of list){
       const b=r.querySelector('[data-a="'+a+'"]');
       assert.ok(b&&!b.disabled,'ação '+a+' em '+r.querySelector('main').textContent.slice(0,160));
       b.click();assert.deepEqual(erros,[]);
       assert.doesNotMatch(r.querySelector('main').textContent,/undefined|\{\w+\}|NaN/);
     }
   }
   return {m,r,click};
 };
 return {w,init};
}
for(const modo of Object.keys(livro.modos))test(modo+' · 15 pareceres da mesma pessoa, cópia, recuperação e retomada',()=>{
 const {w,init}=ambiente(modo);
 try{
  let {m,r,click}=init();const perguntas=new Set();
  for(let j=0;j<15;j++){
   assert.equal(m.resumo().partida,j+1);perguntas.add(m.resumo().pergunta);
   const i=j%4,k=(i+1)%4;
   assert.equal(r.querySelector('[data-a=t0]'),null);
   click('r'+j%5,'f'+i,'plano','p'+i,'t1','e'+i);
   assert.equal(m.resumo().origens.length,1);assert.equal(m.resumo().desvios,1);
   click('outra','f'+k,'p'+k,'ata','t0','c1','v'+i,'v'+k,'assinar');
   const x=m.resumo();
   assert.equal(x.pontos,3);assert.equal(x.estado,'sustentado');assert.equal(x.revisao,true);
   assert.equal(x.origens.length,2);assert.equal(x.acoes,3);
   assert.ok(r.querySelector('main').textContent.includes('sustentada'));
   if(j!==14)click('mais','iniciar');
  }
  assert.equal(perguntas.size,15);click('arquivo');
  assert.equal(r.querySelectorAll('details').length,15);
  const dados=m.fecharPartida();assert.equal(dados.partida,15);
  const retomada=init();assert.equal(retomada.m.resumo().partida,15);assert.equal(retomada.m.resumo().estado,'sustentado');
  retomada.m.fechar();
  const ret=init('proxima');assert.equal(ret.m.resumo().partida,1);ret.click('arquivo');assert.equal(ret.r.querySelectorAll('details').length,15);
  ret.m.fechar();
 }finally{w.close();}
});
test('Uma cópia não prova a acusação. Reabrir preserva o valor da hipótese.',()=>{
 const {w,init}=ambiente('impostor');
 try{
  const {m,click}=init();
  click('p0','t0','e0','ata','t0','v0','c1','assinar');
  assert.equal(m.resumo().estado,'hipotese');assert.equal(m.resumo().pontos,0);m.fechar();
  const outra=init();assert.deepEqual({...outra.m.resumo(),origens:null,par:null},{...m.resumo(),origens:null,par:null});
  outra.click('mais','iniciar','p0','t0','outra','p1','ata','t1','v0','v1','c0','assinar');assert.equal(outra.m.resumo().estado,'rever');assert.equal(outra.m.resumo().pontos,0);
  outra.m.fechar();
 }finally{w.close();}
});
test('Os capítulos ainda indisponíveis não liberam as observações',()=>{
 const {w,init}=ambiente('impostor');
 try{const {r,m}=init('r','v01',0);assert.equal(r.querySelector('[data-a=t0]'),null);assert.equal(m.resumo().origens.length,0);m.fechar();}finally{w.close();}
});

for(const [modo,modoDados] of Object.entries(livro.modos))test(modo+' · quatro caminhos com desvio, correção e fontes escolhidas à mão',()=>{
 for(let rota=0;rota<4;rota++){
   const {w,init}=ambiente(modo);
   try {
    const {r,m,click}=init();
    click('f'+rota,'p'+rota,'t2','e'+rota);
    assert.equal(m.resumo().origens.length,1);
    click('p'+(4+rota),'ata','t0','c0');
    assert.equal(r.querySelector('[data-a=assinar]').disabled,true);
    click('v'+rota,'v'+(4+rota),'assinar');
    const x=m.resumo();
    assert.equal(x.estado,'sustentado');assert.equal(x.revisao,true);
    assert.equal(x.desvios,1);assert.equal(x.acoes,3);assert.equal(x.par.length,2);
    assert.notEqual(x.par[0],x.par[1]);
    click('arquivo');assert.ok(r.querySelector('details').textContent.includes(livro.diligencias[modoDados.banco][1][rota][0]));
   }finally{w.close();}
 }
});
test('Cada variante tem três alternativas distintas e todos os parâmetros disponíveis',()=>{
 const variacoes=Object.values(livro.variantes);
 for(const modo of Object.values(livro.modos))for(const [ix,campos] of livro.bancos[modo.banco].entries()){
  const v=modo.banco==='imp'||!variacoes.length ? [{}] : variacoes;
  for(const caso of v)for(const bio of Object.values(livro.bio||{padrao:{}})){
   const dados={...caso,...bio,peso:3,atraso:40,margem:20};
   const preencher=str=>str.replace(/\{(\w+)\}/g,(_,k)=>{assert.ok(k in dados,k);return dados[k]});
   assert.equal(new Set([campos[2],campos[3],campos[8]].map(preencher)).size,3);
   campos.forEach(preencher);
   const ramo=livro.diligencias[modo.banco][ix+1];
   if(ramo){assert.equal(ramo.length,4);ramo.flat().forEach(preencher);}
  }
 }
});
test('O tempo divulgado no prólogo não escolhe uma das três respostas',()=>{
 const [pergunta,contexto,correta,outra,,,,,ultima]=livro.bancos.eco[0];
 assert.match(contexto,/97 segundos/);
 assert.match(pergunta,/luz de controle/);
 const segundos=t=>{const [,h,m,s]=t.match(/(\d+)h(\d+)min(\d+)s/);return +h*3600 + +m*60 + +s};
 const [inicio,fim]=contexto.match(/\d+h\d+min\d+s/g).map(segundos);
 assert.equal(fim-inicio,97);
 for(const opcao of [correta,outra,ultima])assert.ok(segundos(opcao)>inicio && segundos(opcao)<fim);
 assert.equal(segundos(correta),inicio+59);assert.equal(segundos(correta),fim-38);
});
