/*
 * C1 adaptada, Manual MOSAICO §13.3–4. Não é um teste cego.
 * Dez estratégias automatizadas por papel, preservadas em quinze decisões.
 * A verificação estrutural conhece as alternativas e o gabarito.
 */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../investigar.js'),'utf8');
const livro=JSON.parse(src.split('const livro = ')[1].split(';\n  const cor')[0]);
const w={},doc=src.replace('w.MosaicoCaso=Object.freeze({',`w.MosaicoCaso=Object.freeze({
  passos:()=>ficha,abrirDossie:(i,p)=>{nova(i);ficha.papel=p;},
  dados,serve,lancar,redigir,especial,funcoes,
  decidir:(a,b,escolha)=>{ficha.par=[a,b];ficha.confianca='Com ressalva';redigir(escolha);assinar()},
  fim:()=>arquivo.historico.at(-1),`);
vm.runInNewContext(doc,{window:w,clearInterval});
const m=w.MosaicoCaso,resultado=[];
for(const [modo,conf] of Object.entries(livro.modos))for(let papel=0;papel<5;papel++){
 const series=[];
 let total=0,componentes=[0,0,0,0,0],indices=[0,0,0,0],pior=5,pares=0;
 for(let p=0;p<10;p++){
  const nome=modo+'-'+papel+'-'+p;
  m.iniciar({modo,id:'v01',rodada:nome,variante:modo==='impostor'?'1':'v01',pessoa:nome,capitulo:()=>8,anexo:()=>true,atraso:40,peso:3,personalidade:'guardia'});
  const vistas=new Set();let pontos=0;
  for(let j=0;j<15;j++){
   m.abrirDossie(j,papel);
   const d=m.dados(),n=j+1,config=livro.pares[conf.banco][n],limites=livro.limites[conf.banco][n];
   // 4 vias puras, 2 com desvio, 2 mistas, 1 par fraco e 1 contestação equivocada.
   const acao=(p+j)%10,fraco=acao===8,erro=acao===9,viaMista=acao>=6&&acao<=8;
   const caminho=fraco?Object.keys(limites)[p%Object.keys(limites).length]:config[p%config.length];
   let a=viaMista?+caminho[0]:(p+2*j)%4,b=viaMista?+caminho[1]:a+4;
   m.lancar(a);m.redigir((j+p)%3);
   if(acao===4||acao===5)m.lancar(a,true);
   if(papel===1&&!viaMista)m.especial((p+j+1)%3);
   else if(papel!==1)m.especial();
   if(!m.resumo().origens.includes((m.resumo().partida)+'·'+['M','T','L','E'][b%4]+(b>=4?'2':'')))m.lancar(b);
   m.decidir(a,b,erro?1:0);
   const x=m.fim();assert.equal(x.partida,n);assert.equal(x.pontos,fraco||erro?0:3);
   const registro=Number(!!x.hora&&!!x.parecer);
   const alternativa=Number([0,1,2,3].some(i=>i!==a&&i!==b&&m.serve(a,b)!==m.serve(a,i))||
     [0,1,2,3].some(i=>i!==a&&i!==b&&m.serve(a,b)!==m.serve(i,b)));
   const principal=Number(!!x.rota&&new Set(d.obs).size===4);
   const variedade=(Number(x.acoes>0)+Number(x.origens.length>=2)+Number(x.acoes>=3)+registro)/4;
   const retorno=Number(!!x.efeito&&x.par.length===2&&(x.pontos===3||x.estado==='rever'||!!x.limite));
   const linha=[registro,alternativa,principal,variedade,retorno];
   componentes=componentes.map((v,i)=>v+linha[i]);pontos+=linha.reduce((s,v)=>s+v,0);total++;
   const inicio=Number(!!x.entrada),agir=Number(x.acoes>0),limite=Number(x.acoes<=x.orcamento),par=Number(m.serve(a,b)),rec=Number(!x.desvios||par),nova=Number(!vistas.has(d.q));vistas.add(d.q);
   pares+=par;
   const notas=[agir+principal+limite+par+rec,inicio+agir+limite+rec+par,nova+agir+Number(x.origens.length>=2)+rec+nova*par,inicio+agir+nova+par+rec];
   indices=indices.map((v,i)=>v+notas[i]);
  }
  series.push(pontos/15);pior=Math.min(pior,pontos/15);assert.equal(vistas.size,15);
 }
 resultado.push({modo,papel:m.funcoes[papel],total,pares,componentes:componentes.map(x=>x/total),c1:componentes.reduce((s,x)=>s+x)/total,pior,series,indices:indices.map(x=>x/total)});
}
console.log(JSON.stringify(resultado,null,2));
