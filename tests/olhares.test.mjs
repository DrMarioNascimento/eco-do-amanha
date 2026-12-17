/* Rotas, reabertura, limites do parecer e isolamento da memória local. */
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';

const app=readFileSync(new URL('../investigar.js',import.meta.url),'utf8');
const livro=JSON.parse(app.split('const livro = ')[1].split(';\n  const cor')[0]);
const base=modo=>({modo,id:'v01',variante:modo==='impostor'?'1':'v01',rodada:'sala1',pessoa:'perfilA',
  capitulo:()=>8,anexo:()=>true,peso:3,atraso:40,personalidade:'guardia'});
function preparar(modo,extra={}){
  const {window:w}=new JSDOM('<body></body>',{url:'https://teste.invalid/',runScripts:'outside-only'});
  const erros=[];w.addEventListener('error',e=>erros.push(e.message));
  w.eval(app);
  const jogo=w.MosaicoCaso;
  jogo.iniciar({...base(modo),...extra});jogo.abrir();
  const r=w.document.querySelector('#mosaico-caderno').shadowRoot;
  const el=id=>r.querySelector('[data-a="'+id+'"]');
  const clicar=(...ids)=>ids.forEach(id=>{
    const b=el(id);assert.ok(b&&!b.disabled,id+' em '+r.querySelector('main').textContent.slice(0,160));
    b.click();assert.deepEqual(erros,[]);
    assert.doesNotMatch(r.querySelector('main').textContent,/undefined|NaN|\{\w+\}/);
  });
  return {w,jogo,el,clicar,r};
}
for(const [modo,{banco}] of Object.entries(livro.modos)){
  test(modo+' · três perspectivas, insuficiência justificada e controles negativos em cada pergunta',()=>{
    const w={};
    // Nenhum comando de teste fica exposto na versão distribuída.
    runInNewContext(app.replace('w.MosaicoCaso=Object.freeze({',`w.MosaicoCaso=Object.freeze({
      nova,exame,dados,redigir,lancar,perspectiva,
      citar:(par)=>{ficha.par=par;ficha.examinar=exame()?.chave},
      limitar:(h,j)=>{ficha.possivel=h;ficha.teste=j;concluirLimite(false)},
      recusar:()=>concluirLimite(true),`),{window:w,clearInterval});
    const m=w.MosaicoCaso;m.iniciar(base(modo));
    for(let i=0;i<15;i++){
      const casos=Object.keys(livro.limites[banco][i+1]).sort();
      const vozes=new Set(),falas=new Set(),acoes=new Set(),verdades=new Set();
      for(let passo=0;passo<3;passo++){
        m.nova(i);
        const p=m.perspectiva();vozes.add(p.nome);falas.add(p.fala);acoes.add(p.acao);
        verdades.add(m.dados().teses[0]);m.lancar(p.via);m.redigir(1);m.recusar();
        assert.equal(m.resumo().pontos,0);
      }
      assert.deepEqual([vozes.size,falas.size,acoes.size,verdades.size],[3,3,3,1]);
      for(const [n,par] of casos.entries()){
        const [a,b]=par.split('').map(Number);
        for(const [h,j,pontos] of [[n,0,2],[1-n,0,0],[n,1,0],[n,2,0]]){
          m.nova(i);m.lancar(b);m.redigir(1);m.lancar(a);m.citar([b,a]);
          const x=m.exame();assert.equal(x.esperada,n);
          assert.equal(new Set(x.testes).size,3);assert.equal(new Set(x.falhas).size,2);
          assert.doesNotMatch(JSON.stringify(x),/undefined|NaN|\{\w+\}/);
          m.limitar(h,j);assert.equal(m.resumo().pontos,pontos);
          assert.equal(m.resumo().estado,pontos?'limite':'pendente');
        }
        // Esconder uma prova já obtida não restitui o mérito da dúvida.
        m.nova(i);m.lancar(a);m.redigir(1);m.lancar(b);m.lancar(a+4);m.citar([a,b]);
        assert.equal(m.exame(),null);m.limitar(n,0);assert.equal(m.resumo().pontos,0);
      }
      for(let via=0;via<4;via++){
        m.nova(i);m.lancar(via);m.redigir(1);m.citar([via]);assert.equal(m.exame(),null);
        m.lancar(via,true);m.citar([via]);m.limitar(0,0);
        assert.equal(m.resumo().pontos,1);assert.equal(m.resumo().origens.length,1);
      }
    }
  });
  test(modo+' · assinar com ressalva e reusar observações e diligências preserva a procedência',()=>{
    const {w,jogo,el,clicar,r}=preparar(modo);
    try{
      const [a,b]=Object.keys(livro.limites[banco][1]).sort()[0].split('').map(Number);
      clicar('f'+a,'p'+a,'t1','outra','f'+b,'p'+b,'ata','v'+a,'v'+b,'duvida');
      assert.ok(el('limitar').disabled);clicar('h0','j0','limitar');
      assert.equal(jogo.resumo().pontos,2);assert.match(r.textContent,/Limite demonstrado/);
      clicar('retomar');
      assert.equal(jogo.resumo().origens.length,2);assert.equal(jogo.resumo().acoes,1);
      assert.match(r.textContent,/ressalva original/);
      clicar('t1','ata','v'+a,'v'+(a+4),'t0','c1','assinar');
      clicar('escolher','q0','f'+b,'p'+b,'t1','trazer','trazer');
      assert.equal(jogo.resumo().acoes,1);assert.equal(jogo.resumo().origens.length,3);
      assert.equal(el('trazer'),null);clicar('ata','v'+a,'v'+(a+4),'t0','c1','assinar');
      assert.equal(jogo.resumo().pontos,3);assert.equal(jogo.resumo().inedito,false);
      assert.match(r.textContent,/Recuperada/);
      jogo.iniciar({...base(modo),pessoa:'perfilB'});jogo.abrir();clicar('arquivo');
      assert.doesNotMatch(r.textContent,/Limite demonstrado|Recuperada/);
    }finally{w.close();}
  });
}
test('Contatos e memória entre perguntas ajudam sem converter uma fala em nova prova',()=>{
  const {w,jogo,el,clicar,r}=preparar('impostor',{personagem:'investigador'});
  try{
    clicar('pedido','t0','amostra');assert.equal(el('e0'),null);
    assert.equal(jogo.resumo().origens.length,1);assert.equal(jogo.resumo().acoes,1);
    clicar('ata','duvida','abster','rever','pedido','g0','t1','conversa');
    assert.equal(jogo.resumo().acoes,2);assert.equal(jogo.resumo().orcamento,4);
    assert.equal(jogo.resumo().origens.length,2);
    clicar('ata','v1','v5','t0','c0','assinar','escolher','q0','pedido','t2','outra','f0','p0');
    assert.match(r.textContent,/conferir o alcance/);
    const proxima={costa:2,banco:1,eco:6}[livro.id];
    clicar('ata','duvida','abster','escolher','q'+proxima,'p0','t1');
    assert.match(r.textContent,/Comparar com a pergunta 1/);
    assert.equal(jogo.resumo().origens.length,1);assert.equal(el('trazer'),null);
  }finally{w.close();}
});
if(livro.id==='costa')test('O Caderno da Noite nunca antecipa o período de ocupação',()=>{
  const {w,clicar,r}=preparar('noite',{id:'base',variante:'base'});
  try{
    clicar('escolher','q4');assert.doesNotMatch(r.textContent,/cinco meses|5 meses/i);
    clicar('p0','t0','p4','ata','v0','v4','t0','c0','assinar');assert.doesNotMatch(r.textContent,/cinco meses|5 meses/i);
  }finally{w.close();}
});
if(livro.id==='banco')test('A origem individual da noite acompanha a tela, cada ata e o arquivo exportado',async()=>{
  const {w,jogo,clicar,r}=preparar('noite',{contextoNoite:'avulsa'});
  try{
    assert.match(r.textContent,/Partida avulsa/);
    clicar('p0','t0','ata','duvida','abster');
    jogo.iniciar({...base('noite'),rodada:'sala2',contextoNoite:'continuacao',anterior:{parecer:'Ata anterior'}});jogo.abrir();
    assert.match(r.textContent,/Continuação da manhã/);assert.match(r.textContent,/Ata anterior/);
    clicar('p0','t0','ata','duvida','abster','arquivo');
    const lista=r.querySelectorAll('summary');
    assert.match(lista[0].textContent,/Continuação/);assert.match(lista[1].textContent,/avulsa/);
    let blob;w.URL.createObjectURL=b=>{blob=b;return 'blob:historico'};w.HTMLAnchorElement.prototype.click=()=>{};
    clicar('baixar');
    const conteudo=await new Promise((ok,erro)=>{const reader=new w.FileReader();reader.onload=()=>ok(reader.result);reader.onerror=erro;reader.readAsText(blob)});
    assert.deepEqual(JSON.parse(conteudo).pareceres.map(x=>x.contextoNoite),['avulsa','continuacao']);
  }finally{w.close();}
});
