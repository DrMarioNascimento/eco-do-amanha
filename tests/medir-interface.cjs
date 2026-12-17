// Cria uma cópia temporária isolada. Não carrega o jogo em produção.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const fonte=fs.readFileSync(path.join(__dirname,'../investigar.js'),'utf8');
const livro=JSON.parse(fonte.split('const livro = ')[1].split(';\n  const cor')[0]);
const modo=process.argv[2]||'impostor', rodada=Number(process.argv[3]||3);
if(!Object.hasOwn(livro.modos,modo)||![1,2,3].includes(rodada))throw Error('Confira a modalidade e a rodada.');
const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'mosaico-c2-'));
fs.writeFileSync(path.join(pasta,'investigar.js'),fonte);
const html=path.join(pasta,'ensaio.html');
fs.writeFileSync(html,String.raw`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Ensaio local C2</title>
<style>body{margin:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><body>
<pre id="saida">Ensaio em curso…</pre>
<script src="investigar.js" id="motor"></script><script>
const game=document.getElementById('motor'),modo='${modo}',RODADA=${rodada};
const ctx={modo,id:'v01',variante:modo==='impostor'?'1':'v01',pessoa:'piloto',rodada:'1',capitulo:()=>8,atraso:40,peso:3,personalidade:'guardia'};
const m=window.MosaicoCaso;m.iniciar(ctx);m.abrir();
const saida=document.getElementById('saida');
(async()=>{
const resultados=[],idExec=Date.now().toString(36);
async function conferir(rodada,perfil){
 const funcao=Math.floor(perfil/10), p=perfil%10, v=(p+funcao+rodada)%4;
 const falhas=Array.from({length:10},()=>[]), provas=Array(10).fill(0);
 const ok=(idx,cond,onde)=>{provas[idx-1]++;if(!cond)falhas[idx-1].push(onde)};
 const base={...ctx,anexo:()=>true,pessoa:idExec+'-exec-'+rodada+'-'+perfil};
 let obj=window.MosaicoCaso,raiz;
 const atual=()=>document.querySelector('#mosaico-balanco')?.shadowRoot||raiz;
 const ui=()=>atual().querySelector("main");
 function verificar(etapa){
  const a=atual(),el=ui(),dia=a.querySelector('dialog');
  ok(2,el.scrollWidth<=el.clientWidth+1&&dia.scrollWidth<=dia.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth,etapa);
  const alvos=[...a.querySelectorAll('button,select,summary')].filter(el=>el.offsetWidth&&!el.disabled);
  ok(3,alvos.length>0&&alvos.every(el=>el.getBoundingClientRect().width>=43.98&&el.getBoundingClientRect().height>=43.98),etapa);
  ok(7,!/undefined|\bNaN\b/.test(el.textContent)&&getComputedStyle(el).visibility==='visible'&&dia.open,etapa);
 }
 function tocar(...ids){
  for(const id of ids){
   const el=atual().querySelector(id[0]===':'?'[data-ver="'+id.slice(1)+'"]':'[data-a="'+id+'"]');
   if(!el||el.disabled)throw Error('faltou '+id+' em '+ui().textContent.slice(0,90));
   const area=el.closest('details');if(area)area.open=true;
   el.scrollIntoView({block:'center',behavior:'instant'});
   const b=el.getBoundingClientRect(),hit=atual().elementFromPoint(b.x+b.width/2,b.y+b.height/2);
   ok(1,!!hit&&(hit===el||el.contains(hit)),id);
   ok(3,b.height>=43.98&&b.width>=43.98,id);
   el.click();
  }
 }
 function iniciar(){obj.iniciar(base);obj.abrir();raiz=document.querySelector('#mosaico-caderno').shadowRoot;}
 async function recarregar(){
   obj.fechar();document.querySelector('#mosaico-caderno').remove();
   const script=document.createElement('script');script.src=game.src;
   await new Promise((ok,erro)=>{script.onload=ok;script.onerror=erro;document.head.appendChild(script)});
   script.remove();obj=window.MosaicoCaso;iniciar();
 }
 iniciar();verificar('abertura');ok(10,obj.resumo().origens.length===0&&obj.resumo().partida===1,'início');
 const q=(p+funcao*3+rodada*4)%15;
 tocar('escolher','q'+q,'r'+funcao,'f'+v,'p'+v);verificar('hipótese');
 tocar('g'+(p%2),'t'+((p+rodada)%3));if(p%3===0)tocar('e'+v);
 const certa=p%5!==4;
 if(p%5!==3)tocar('p'+(v+4));
 verificar('fontes');
 tocar('ata','v'+v);if(p%5!==3)tocar('v'+(v+4));
 tocar('t'+(certa?'0':'1'),'c'+(p%2));verificar('minuta');
 const antes=obj.resumo();
 ok(5,antes.estado==='aberto'&&!antes.pontos&&!antes.parecer,'minuta');ok(4,!!ui().querySelector('[data-a=assinar]')&&!ui().querySelector('[data-a=assinar]').disabled,'aguarda assinatura');
 await recarregar();
 const depois=obj.resumo();
 ok(6,['partida','estado','acoes','origens','par','hipotese','confianca','perfil'].every(k=>JSON.stringify(antes[k])===JSON.stringify(depois[k])),'restauração');
 tocar('ata');
 ok(5,obj.resumo().estado==='aberto','revisar');
 const bt=raiz.querySelector('[data-a=assinar]');
 tocar('assinar');bt.click();verificar('assinatura');
 const fim=obj.resumo(), alvo=p%5===3?'hipotese':certa?'sustentado':'rever';
 ok(4,fim.estado===alvo&&!!fim.parecer&&!ui().querySelector('[data-a=assinar]'),'parecer');
 ok(7,ui().textContent.includes(fim.parecer)&&ui().textContent.includes(fim.efeito),'resultado');
 ok(10,fim.pontos===(alvo==='sustentado'?3:0)&&fim.acoes<=fim.orcamento,'saldo');
 if(alvo!=='sustentado'&&raiz.querySelector('[data-a=dica]'))tocar('dica');
 tocar('arquivo');ok(8,ui().querySelectorAll('details').length===1&&fim.partida===q+1,'um registro');
 tocar('balanco');verificar('análise');tocar(':linha');verificar('trajeto');
 ok(9,ui().textContent.includes(fim.hipotese)&&ui().textContent.includes(fim.parecer)&&ui().querySelectorAll('select option').length===1,'histórico');
 tocar(':sair');obj.fecharPartida();await recarregar();
 ok(6,obj.resumo().estado===alvo,'após concluir');tocar('balanco',':linha');ok(9,ui().textContent.includes(fim.parecer),'reabrir');tocar(':sair');
 obj.iniciar({...base,pessoa:base.pessoa+'-outra'});obj.abrir();
 ok(10,!obj.resumo().origens.length&&!obj.resumo().pontos,'outro participante');obj.fechar();
 resultados.push({funcao,p,via:v,questao:q+1,provas,falhas:falhas.map(x=>x.length),detalhe:falhas.flat().slice(0,3)});
}
m.fechar();
for(let perfil=0;perfil<50;perfil++){
 await conferir(RODADA,perfil);
 if(perfil%10===9)await new Promise(ok=>setTimeout(ok,20));
}

for(const r of resultados)r.nota=r.provas.reduce((s,n,j)=>s+1-r.falhas[j]/n,0);
saida.textContent=JSON.stringify({modo,RODADA,tela:[innerWidth,innerHeight],resultados},null,2);
})().catch(e=>saida.textContent='Interrompido. '+e.message);
</script></body></html>`);
console.log('Abra esta cópia em um navegador de teste com armazenamento local, na largura desejada.',html);
