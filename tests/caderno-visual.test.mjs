// Navegação e consultas complementares do Caderno, sem autenticação ou servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const app = readFileSync(new URL('../investigar.js', import.meta.url), 'utf8');
const livro = JSON.parse(app.split('const livro = ')[1].split(';\n  const cor')[0]);

for (const modo of Object.keys(livro.modos)) {
  test(modo + ' · consultas preservam contexto, anotações e ações', t => {
    const dom = new JSDOM('<body></body>', {url:'https://teste.invalid/', runScripts:'outside-only'});
    t.after(() => dom.window.close());
    const w = dom.window;
    w.eval(app);
    const jogo = w.MosaicoCaso;
    jogo.iniciar({modo, id:'v01', variante:modo==='impostor'?'1':'v01',
      rodada:'visual', pessoa:'A', capitulo:()=>8, anexo:()=>true, atraso:40, peso:3, personalidade:'guardia'});
    jogo.abrir();
    const root = w.document.querySelector('#mosaico-caderno').shadowRoot;
    const el = sel => root.querySelector(sel);
    const abrir = nome => el('details[data-consulta="' + nome + '"] > summary').click();
    const tocar = (...ids) => {
      for (const id of ids) {
        const b = el('button[data-a="' + id + '"]');
        assert.ok(b && !b.disabled, id);
        b.click();
      }
    };
    assert.ok(el('header nav [data-a=ata]').disabled);
    const fato = el('.contexto .paper').textContent;
    abrir('contato');
    tocar('plano');
    assert.ok(el('.voz').open);
    tocar('p0');
    abrir('relato');
    tocar('g1');
    assert.ok(el('details[data-consulta=relato]').open);
    assert.equal(el('.leitura .paper').textContent, fato);
    assert.equal(jogo.resumo().acoes, 1);
    tocar('t1', 'e0', 'p4');
    abrir('todas');
    assert.equal(root.querySelectorAll('[data-consulta=todas] .nota').length, 3);
    tocar('ata');
    abrir('fontes');
    abrir('motivo');
    const motivo = el('textarea[data-nota=motivo]');
    motivo.value = 'Conferi a origem dos registros.';
    motivo.dispatchEvent(new w.Event('input', {bubbles:true}));
    tocar('v0', 'v4', 't0', 'c1');
    assert.equal(el('textarea[data-nota=motivo]').value, motivo.value);
    assert.equal(root.querySelectorAll('main details[open]').length, 2);
    assert.equal(jogo.resumo().estado, 'aberto');
    tocar('assinar');
    assert.equal(jogo.resumo().estado, 'sustentado');
    assert.equal(root.querySelectorAll('main details[open]').length, 0);
    assert.ok(el('main').textContent.includes(jogo.resumo().efeito));
    tocar('arquivo');
    assert.ok(el('main').textContent.includes(motivo.value));
    tocar('ata','rever');
    assert.equal(el('main').dataset.tela, 'inicio');
    assert.equal(el('.voz').open, false);
    assert.equal(jogo.resumo().acoes, 0);
    jogo.fechar();
  });
}
