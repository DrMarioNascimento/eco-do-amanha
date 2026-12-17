import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../o-impostor/'+path, import.meta.url),'utf8');
const banco = new vm.Script(read('dados.js'));
const motor = new vm.Script(read('partida.js'));
const tela = read('mesa.html');
function iniciar() {
  const ctx = vm.createContext({});
  banco.runInContext(ctx);
  motor.runInContext(ctx);
  return ctx.VCPartida;
}
const V = iniciar();
test('As 15 autorias, cada uma com 1 a 12 participantes', () => {
  let lugares=0, falas=0;
  for(let n=1; n<=12; n++) for(const autor of V.TODOS){
    const v=iniciar();
    const p=v.montar('ECO-'+n+'-'+autor,{humanos:n,impostor:autor});
    v.fixarFormas(p);
    const ctx={eu:p.humanos[0],formas:p.formas};
    assert.ok(!p.humanos.includes(autor));
    if(n>1)assert.ok(p.humanos.includes(p.A)&&p.humanos.includes(p.F));
    for(const eu of p.humanos){
      lugares++;
      const esperado = p.elenco.map(c=>v.nomeDe(c,ctx)).sort().join('|');
      for(const q of ['q5-1','q8-2']){
        const op = v.perguntas(p,Number(q[1]),{...ctx,eu}).find(x=>x.id===q).opcoes;
        assert.equal(op.map(x=>x.replace(/^Você \((.*)\)$/,'$1')).sort().join('|'),esperado);
      }
    }
    const atos = k=>v.capitulo(p,k,ctx);
    const ler = k=>atos(k).flatMap(x=>x.linhas?.map(l=>l.txt)||[]).join(' ');
    for(let c=1;c<=7;c++) assert.equal(atos(c).filter(x=>x.k==='peca'&&x.id==='c'+c).length,1);
    assert.equal(atos('8a').filter(x=>x.k==='peca'&&x.id==='c8').length,1);
    assert.ok(!atos('8b').some(x=>x.k==='peca'&&x.id==='c8'));
    assert.doesNotMatch(ler(7),/como conclusão demonstrável|ligava a gravação|não disse o nome|\{[^}]*\}/);
    if(p.elenco.includes('almoxarife')) assert.ok(ler('8a').includes('os '+v.ext(p.peso)+' gramas'));
    assert.ok(v.epilogo(p).join(' ').includes('atrasa '+v.ext(p.atraso)+' segundos'));
    for(const f of v.falas(p).filter(f=>f.classe==='util')){
      falas++;
      assert.equal(new Set(Object.values(f.versoes)).size,1);
    }
    const t=v.D.elenco[p.I].t, j=v.janela(p,p.I);
    assert.equal(j[1]-j[0],194+2*t);
    assert.ok(j[0]>=20*3600+23*60+15);
    assert.equal(v.CONTRA[p.I].length,3);
    assert.equal(new Set(p.livro.map(r=>r.sessao)).size,4);
    assert.equal(new Set(p.livro.map(r=>r.serie)).size,4);
    assert.equal(p.livro.filter(r=>r.acao==='escrita').length,2);
    const provas=Object.fromEntries([3,4,6,7].flatMap(c=>v.registros(p,c,ctx).map(r=>[r.id,r])));
    assert.ok(provas['f3-5'].txt.includes(v.etiqueta(p).serie));
    assert.ok(provas['f7-1'].txt.includes(v.etiqueta(p).serie));
    assert.ok(provas['f7-4'].txt.includes(v.etiqueta(p).sessao));
    for(const prova of Object.values(provas)) assert.doesNotMatch(prova.txt,/\{[^}]*\}/);
    const citadas=Object.fromEntries(['f3-5','f4-1','f7-1','f7-4'].map(k=>[k,true]));
    const ata={citadas,posto:p.I,serie:v.etiqueta(p).serie,sessao:v.etiqueta(p).sessao,duracao:194+2*t,teste:true};
    const finais=Array.from({length:3},()=>({certa:true,confianca:'certeza'}));
    const ok=(a=ata,x=provas,r=finais)=>v.avaliarAta(p,a,x,r).ok;
    assert.ok(ok());
    assert.ok(!ok({...ata,citadas:null}));
    for (const k of Object.keys(citadas)) assert.ok(!ok({...ata,citadas:{...citadas,[k]:false}}));
    assert.ok(!ok({...ata,posto:p.D}));
    assert.ok(!ok({...ata,serie:p.livro.find(x=>x.pessoa!==p.I&&x.acao==='escrita').serie}));
    const saidas=v.exclusoes(p,ctx).filter(e=>e.cap===6 && e.txt.includes('s fora do posto'));
    assert.equal(saidas.length,2);
    assert.ok(saidas.some(e=>e.txt.includes(v.nomeDe(p.I,ctx)) && e.ids.length===0));
    assert.ok(saidas.some(e=>e.txt.includes(v.nomeDe(p.D,ctx)) && e.ids[0]===p.D));
    assert.ok(!ok({...ata,teste:false}));
    assert.ok(!ok({...ata,duracao:ata.duracao+1}));
    assert.ok(!ok(ata,{...provas,'f7-4':null}));
    assert.ok(!ok(ata,provas,[{certa:false},...finais.slice(1)]));
    assert.ok(!ok(ata,provas,[]));
  }
  assert.equal(lugares,1170); assert.ok(falas>=30000);
});
test('Perspectiva do solo preserva a ocorrência e alterna os papéis',()=>{
  const papeis=new Set();
  for(let n=1;n<=15;n++){
    const seed='MOSAICO-'+String(n).padStart(2,'0');
    const p=V.montar(seed),ag=V.montar(seed,{perspectiva:false});
    const focos=Array.from({length:4},(_,volta)=>V.montar(seed,{volta}));
    assert.equal(new Set(focos.map(f=>f.humanos[0])).size,4);
    for (const foco of focos) {
      assert.equal(foco.I,p.I);
      assert.equal(foco.A,p.A);
      assert.equal(foco.F,p.F);
      assert.equal(foco.D,p.D);
      assert.deepEqual(foco.livro,p.livro);
      assert.deepEqual(foco.formas,p.formas);
      assert.notEqual(foco.humanos[0],p.I);
      const minhas=V.falas(foco).filter(f=>f.opcao_do_jogador);
      assert.ok(minhas.length>0 && minhas.every(f=>f.quem===foco.humanos[0]));
    }
    assert.equal(p.I,ag.I);
    assert.deepEqual(p.livro,ag.livro);
    const eu=p.humanos[0];
    papeis.add(['A','F','D'].find(k=>p[k]===eu)||'O');
  }
  assert.ok(papeis.size>=3);
});
test('Placar separa atenção e recusa exclusões repetidas e ata sem decisão',()=>{
  const p=V.montar('MOSAICO-01'),ctx={eu:p.humanos[0],formas:p.formas};
  const trecho = (a,b)=>tela.slice(tela.indexOf(a),tela.indexOf(b,tela.indexOf(a)));
  const codigo = trecho('function pontos(r)','var B32') + trecho('function pistasVistas(cap)','function rotuloDe(');
  const PERGS={}, respostas={}, argumentos={}, EXCL=V.exclusoes(p,ctx);
  const params={FONTES_ATA:['f3-5','f4-1','f7-1','f7-4'],P:p, VP:V, CTX:ctx, EU_PAPEL:ctx.eu, IMP:p.I, FC:p.F, EXCL, argumentos, ESTADO_PECA:{},
    fontesEco:{'f4-4':{cap:4}}, leiturasEco:{}, ataEco:{}, ESTILO:null, falasDitas:0, apostas:{}, respostas, PERGS};
  const resultado=()=>vm.runInNewContext(codigo+';resumoPartida()',params);
  for(let i=1;i<=8;i++){
    PERGS[i]=V.perguntas(p,i,ctx);
    respostas[i]=PERGS[i].map(q=>({...q,certa:true,confianca:'certeza'}));
  }
  assert.equal(resultado().tot,72); assert.equal(resultado().atencao,1);
  for(let n=4;n<=7;n++) argumentos[n]={quem:EXCL[0].ids[0],pista:EXCL[0]};
  assert.equal(resultado().argVal,1);
  delete params.fontesEco['f4-4'];
  assert.equal(resultado().argVal,0);
  respostas[8].forEach(q=>{q.certa=false;q.confianca='naosei';});
  assert.equal(resultado().parecer.ok,false);
  assert.equal(resultado().tot,56);
});

import {JSDOM} from 'jsdom';

function carregar(ant,mp,opcoes="") {
  const url = 'http://localhost/o-impostor/mesa.html?teste=1&partida=MOSAICO-01&sem3d=1'+(mp?'&sala=ABCD&mp=1':'')+opcoes;
  const w = new JSDOM(tela,{url,runScripts:'outside-only',pretendToBeVisual:true}).window;
  w.matchMedia=()=>({matches:true});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLMediaElement.prototype.play=()=>Promise.resolve();
  w.HTMLMediaElement.prototype.pause=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>null;
  if(ant) {
    ant.dispatchEvent(new ant.Event('pagehide'));
    for(let i=0;i<ant.sessionStorage.length;i++){
      const k=ant.sessionStorage.key(i);
      w.sessionStorage.setItem(k,ant.sessionStorage.getItem(k));
    }
    ant.close();
  }
  if(mp) {
    w.sessionStorage.setItem('vci:mp:ABCD',JSON.stringify(mp));
    w.DragonSala=mp.sala;
  }
  w.eval(read('dados.js')); w.eval(read('partida.js'));
  const trecho=tela.split('<script>').find(x=>x.includes('function montarRot(')).split('</script>')[0];
  w.eval(trecho);
  return w;
}
const esperar=async(cond,ms=4000)=>{
  const fim=Date.now()+ms;
  while(!cond()&&Date.now()<fim) await new Promise(r=>setTimeout(r,35));
  assert.ok(cond(),'Tempo excedido ao esperar etapa do jogo');
};

test('Retomada, cartão da cortiça, decisão com contraprova e epílogo no esquema 2D',async()=>{
  let w=carregar();
  const el=s=>w.document.querySelector(s);
  const click=s=>el(s).click();
  const ok=()=>{for(let n=0;n<4&&!el('#janela').hidden;n++)click('#janelaOk');};
  const marcar=(s,v)=>{const e=el(s);e.value=v;e.oninput?.();e.onchange?.();};
  try {
    for(const k of [3,4,6,7]){
      w.VCMesa.cap(k);ok();w.VCMesa.tempo(610);
      await esperar(()=>w.VCMesa.estado().iRot===w.VCMesa.estado().nRot);
    }
    click('[data-aba=suspeitos]');
    assert.equal(w.document.querySelectorAll('[data-lido]').length,25);
    w=carregar(w);click('#abPular');ok();
    assert.equal(w.VCMesa.estado().cap,7);
    w.VCMesa.cap(8);ok();w.VCMesa.tempo(36);
    await esperar(()=>w.VCMesa.pecas().c8);
    w.VCMesa.abrirPeca('c8');
    for(const k of ['autoria','mecanismo','intencao'])w.VCMesa.examinar('c8',k);
    click('#pcAcao button');
    await esperar(()=>el('[data-det=isolar]'));
    for(const k of ['isolar','revogar'])w.VCMesa.examinar('c8',k);
    assert.equal(w.VCMesa.pecas().c8.feito,true);
    el('#telaRA').hidden=true;
    await esperar(()=>!el('#janela').hidden);ok();
    w.VCMesa.tempo(1000);
    await esperar(()=>!el('#janela').hidden);ok();
    click('#irDebateFinal');
    const autor=w.VCMesa.partida.I;
    const etiqueta=w.VCPartida.etiqueta(w.VCMesa.partida);
    assert.equal(w.document.querySelectorAll('#ecoSerie option').length,5);
    assert.match(el('#estadoConferenciaEco').textContent,/0 de 4/);
    const fontes=['f3-5','f4-1','f7-1','f7-4'];
    const citar=k=>click('#fecho button[data-citar="'+k+'"]');
    citar(fontes[0]);
    assert.match(el('#estadoConferenciaEco').textContent,/0 de 4/);
    for(const k of fontes) {
      el('#fecho details[data-lido="'+k+'"]').open=true;
      if(k!=='f7-4') citar(k);
    }
    assert.match(el('#estadoConferenciaEco').textContent,/3 de 4/);
    assert.match(el('#ecoAssinar').textContent,/hipótese/);
    marcar('#ecoSerie',etiqueta.serie);
    marcar('#ecoPosto',autor);
    marcar('#ecoSessao',w.VCPartida.etiqueta(w.VCMesa.partida).sessao);
    marcar('#ecoDuracao',String(194+2*w.VCPartida.D.elenco[autor].t));
    click('[data-verifica=a]');click('#ecoAssinar');click('#debateFim');
    function responder(){
      for(let n=0;n<3;n++){
        const correta=w.VCMesa.pq().opcoes[0];
        const escolha=[...w.document.querySelectorAll('#fecho [data-op]')].find(b=>b.querySelector('span').textContent===correta);
        escolha.click();click('[data-conf=certeza]');click('#pqResp');
      }
    }
    responder();assert.ok(!w.VCMesa.resumo().parecer.ok);
    assert.match(w.VCMesa.resumo().parecer.texto,/conferir e citar/);
    click('#ecoRever');w=carregar(w);click('#abPular');ok();
    assert.match(el('#estadoConferenciaEco').textContent,/3 de 4/);
    el('#fecho details[data-lido="f7-4"]').open=true;
    citar('f7-4');assert.match(el('#estadoConferenciaEco').textContent,/4 de 4/);
    citar('f7-4');assert.match(el('#estadoConferenciaEco').textContent,/3 de 4/);
    citar('f7-4');assert.match(el('#estadoConferenciaEco').textContent,/4 de 4/);
    marcar('#ecoSerie',etiqueta.serie);
    click('#ecoAssinar');responder();
    assert.ok(!el('#ecoRever'));assert.ok(w.VCMesa.resumo().parecer.ok);
    click('#ouvirMesa');w.VCMesa.tempo(5);
    w=carregar(w);click('#abPular');ok();
    assert.equal(w.VCMesa.estado().fase,3);
    w.VCMesa.tempo(610);
    await esperar(()=>el('#irPlacar'));click('#irPlacar');
    assert.ok(w.VCMesa.placar().parecer.ok);
    click('#irEpilogo');click('#fimJogo');assert.ok(el('#reabrirEco'));assert.ok(el('#outraVistaEco'));
  }finally{w.close();}
});

test('Sala simulada preserva papéis, filtra destinatário e avisa antes de interromper', async()=>{
  const p=V.montar('ensaio',{humanos:3});
  const jogadores=p.humanos.map((c,i)=>({id:'p'+i,nome:'P'+i,etapa:i===0?4:3}));
  const oi={papeis:Object.fromEntries(jogadores.map((j,i)=>[j.id,p.humanos[i]]))};
  const room={oi,ativa:true,cap:{n:4,t0Ms:1}};
  let acao,mensagens,alteracoes=0;
  const sala={uid:'p0',papel:'master',sala:room,jogadores,
    ouvirColecao:(_nome,fn)=>{mensagens=fn;},aoMudar:()=>{},acao:a=>{acao=a;},atualizarSala:()=>{alteracoes++;}};
  const w=carregar(null,{partida:'ensaio',humanos:3,papel:p.humanos[0],hum:p.humanos,mestre:true,sala});
  try{
    w.DragonSala=sala;
    w.dispatchEvent(new w.CustomEvent('mosaico-room-ready',{detail:{code:'ABCD',room,players:jogadores}}));
    await esperar(()=>w.VCMesa.estado().cap===4);
    assert.equal(w.VCMesa.papel,p.humanos[0]);
    assert.ok(!w.VCMesa.humanos.includes(w.VCMesa.impostor));
    assert.match(acao.texto,/1 de 3/);
    w.confirm=()=>false; acao.aoTocar();assert.equal(alteracoes,0);
    const r=V.gerador('ensaio|numeros'),slots={},ordem=V.misturar(p.elenco,r);
    V.misturar(Array.from({length:15}),r);
    for(const c of ordem) {
      let slot;
      do {slot=String(Math.floor(r()*100)).padStart(2,'0');} while(Object.values(slots).includes(slot));
      slots[c]=slot;
    }
    assert.equal(slots[p.humanos[0]],w.VCMesa.numero);
    const sms={de:'p1',slot:slots[p.humanos[1]],txt:'Uma conversa privada',ms:Date.now()};
    const n=w.VCMesa.estado().grupo;
    mensagens([{...sms,para:slots[p.humanos[2]]}]);
    assert.equal(w.VCMesa.estado().grupo,n);
    mensagens([{...sms,para:'grupo',txt:'Uma mensagem para todos'}]);
    assert.equal(w.VCMesa.estado().grupo,n+1);
    assert.ok(!w.VCMesa.grupoTexto().join(' ').includes(sms.txt));
    assert.ok(w.VCMesa.grupoTexto().join(' ').includes('Uma mensagem para todos'));
    w.confirm=()=>true;acao.aoTocar();assert.equal(alteracoes,1);
  }finally{w.close();}
});

test('Nova sala com o mesmo caso preserva os postos e evita trocas de elenco',()=>{
  const w=carregar(null,null,'&grupo=1&reabrir=1');
  try{
    const partida='S-MESA-48', p=V.montar(partida,{humanos:4,perspectiva:false});
    const players=p.humanos.map((_,i)=>({id:'u'+i}));
    w.sessionStorage.setItem('vci:grupoAnterior',JSON.stringify({partida,humanos:4,formas:p.formas}));
    const {oi}=w.DragonSalaAntesDeIniciar({players,code:'NOVO'});
    assert.equal(oi.partida,partida);
    assert.equal(Object.values(oi.papeis).sort().join(),p.humanos.slice().sort().join());
    assert.ok(!Object.values(oi.papeis).includes(p.I));
    assert.equal(JSON.stringify(oi.formas),JSON.stringify(p.formas));
    w.alert=()=>{};
    assert.throws(()=>w.DragonSalaAntesDeIniciar({players:players.slice(1),code:'MENOS'}),/4 participantes/);
  }finally{w.close()}
});
