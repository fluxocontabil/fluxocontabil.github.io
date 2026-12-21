// CONTROLE FLUXO CONTÁBIL — aplicativo só do dono do sistema: escritórios, cobrança, recebimentos, bloquear e liberar.
// Quem não for o dono não passa daqui, e mesmo que passasse o banco recusa.
(async () => {
'use strict';
const { $, esc, buscarCnpj, pad, hojeISO, brl, numero, ok, ligar, semConexao, toast, abrirModal, fecharModal, perguntar, telaLogin, acessos } = window.BASE;
const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', outro: 'Outro' };
const MENSAGEM = `Olá! Aqui é do Fluxo Contábil. 😊
A mensalidade do sistema para {empresa}, no valor de {valor}, {situacao}.
{pix}
Assim que pagar, me mande o comprovante, por favor. Obrigado!`;
const TELAS = [['inicio', '🏠', 'Início'], ['clientes', '🏢', 'Escritórios'], ['recebimentos', '💰', 'Recebimentos'], ['ajustes', '⚙️', 'Ajustes']];
const FILTROS = { todos: 'Todos', dia: 'Em dia', vencendo: 'Vencendo', vencidos: 'Vencidos', bloqueados: 'Bloqueados' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataBR = d => d ? d.split('-').reverse().join('/') : '—';
const diaLocal = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const valorCampo = v => v == null ? '' : Number(v).toFixed(2).replace('.', ',');
const diasAte = d => Math.round((new Date(d + 'T12:00') - new Date(hojeISO() + 'T12:00')) / 864e5);
let sb, clientes = [], pagos = [], cfg = {}, tela = 'inicio', filtro = 'todos', busca = '', mes = hojeISO().slice(0, 7);

// ---------------- dados ----------------
async function carregar() {
  const [c, p, g] = await Promise.all([sb.rpc('controle_escritorios'), sb.from('escritorio_pagamentos').select('*').order('id', { ascending: false }).limit(1000), sb.from('controle_config').select('*').eq('id', 1)]);
  clientes = ok(c) || []; pagos = ok(p); cfg = ok(g)[0] || {}; desenhar();
}
// em que pé está cada cliente: [grupo, cor, texto]
function situacao(e) {
  if (e.situacao === 'bloqueada') return ['bloqueados', 'vermelho', '🔒 Bloqueado'];
  if (!e.pago_ate) return ['vencendo', 'laranja', '⏳ Sem vencimento'];
  const n = diasAte(e.pago_ate);
  if (n < 0) return ['vencidos', 'vermelho', `⚠️ Venceu há ${-n} dia${n === -1 ? '' : 's'}`];
  if (n <= 5) return ['vencendo', 'laranja', n === 0 ? '⏳ Vence hoje' : `⏳ Vence em ${n} dia${n === 1 ? '' : 's'}`];
  return ['dia', 'verde', `✅ Em dia até ${dataBR(e.pago_ate)}`];
}
const nomeDe = id => clientes.find(c => c.id === id)?.nome || 'Escritório';
const doMes = m => pagos.filter(p => diaLocal(p.created_at).startsWith(m));
const somar = l => l.reduce((t, p) => t + Number(p.valor), 0);
function whats(tel, texto) {
  let d = String(tel || '').replace(/\D/g, ''); if (d.length < 10) return null;
  if (d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
function textoCobranca(e) {
  const n = e.pago_ate ? diasAte(e.pago_ate) : 0;
  const sit = !e.pago_ate ? 'está em aberto' : n < 0 ? `venceu em ${dataBR(e.pago_ate)}` : n === 0 ? 'vence hoje' : `vence em ${dataBR(e.pago_ate)}`;
  const pix = cfg.pix ? `Pix: ${cfg.pix}${cfg.pix_nome ? ` (${cfg.pix_nome})` : ''}` : '';
  const troca = { '{empresa}': e.nome, '{valor}': brl(e.valor_mensal), '{situacao}': sit, '{pix}': pix };
  return (cfg.mensagem || MENSAGEM).replace(/\{\w+\}/g, k => troca[k] ?? k).replace(/\n{2,}/g, '\n');
}
function botaoCobrar(e, classe = 'mini') {
  if (!(Number(e.valor_mensal) > 0)) return ''; // sem mensalidade definida não há o que cobrar
  const l = whats(e.contato, textoCobranca(e));
  return l ? `<a class="bt whats ${classe}" href="${esc(l)}" target="_blank" rel="noopener">💬 Cobrar</a>` : '';
}

// ---------------- telas ----------------
function desenhar() {
  const app = $('#app'); app.className = 'com-menu';
  app.innerHTML = `
    <header class="topo"><img class="logo-topo" src="icones/controle-192.png" alt=""><div class="marca">Controle Fluxo Contábil</div>${sb.TESTE ? '<span class="selo">teste</span>' : ''}</header>
    <main id="conteudo"></main>
    <nav class="rodape">${TELAS.map(([id, e, n]) => `<button data-tela="${id}" class="${tela === id ? 'ativo' : ''}"><b>${e}</b><span>${n}</span></button>`).join('')}</nav>`;
  ({ inicio: telaInicio, clientes: telaClientes, recebimentos: telaRecebimentos, ajustes: telaAjustes })[tela]($('#conteudo'));
}
const noLimite = e => e.limite_clientes != null && e.clientes_ativos >= e.limite_clientes;
const usoLimite = e => `👥 ${e.clientes_ativos} cliente${e.clientes_ativos === 1 ? "" : "s"}${e.limite_clientes == null ? ", sem limite" : ` (limite ${e.limite_clientes})`}`;
function cartaoCliente(e) {
  const [, cor, txt] = situacao(e);
  return `<article class="cartao" data-a="abrir" data-id="${e.id}" tabindex="0" style="border-left:6px solid #1c4fc4">
    <div class="c-topo"><b class="cli">🏢 ${esc(e.nome)}</b><b>${e.valor_mensal != null ? brl(e.valor_mensal) : ''}</b></div>
    <div class="c-sub"><b class="sit ${cor}">${txt}</b></div>
    <div class="c-sub">${e.cidade ? `📍 ${esc(e.cidade)} · ` : ''}${usoLimite(e)}${noLimite(e) ? ' · <b class="sit laranja">no limite</b>' : ''}${e.portais ? ` · 📱 ${e.portais} no portal` : ''}</div>
  </article>`;
}
function telaInicio(c) {
  const ativos = clientes.filter(e => e.situacao === 'ativa'), mensal = ativos.reduce((t, e) => t + (Number(e.valor_mensal) || 0), 0);
  const recebido = somar(doMes(hojeISO().slice(0, 7)));
  const cobrar = clientes.filter(e => ['vencidos', 'vencendo'].includes(situacao(e)[0])).sort((a, b) => (a.pago_ate || '') < (b.pago_ate || '') ? -1 : 1);
  const parados = ativos.filter(e => !e.ultimo_uso || (Date.now() - new Date(e.ultimo_uso)) / 864e5 > 7);
  const h = new Date().getHours(), conta = g => clientes.filter(e => situacao(e)[0] === g).length;
  c.innerHTML = `
    <section class="destaque">
      <svg class="ondas" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 C70 40 140 60 210 120 S340 190 400 100 V300 H0Z"/><path d="M0 180 C80 110 150 130 220 180 S340 240 400 160 V300 H0Z"/></svg>
      <p>${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}! Recebido em ${MESES[new Date().getMonth()]}</p>
      <strong>${brl(recebido)}</strong>
      <span>Seus escritórios ativos somam ${brl(mensal)} por mês</span>
    </section>
    <div class="r-cards">
      ${[['verde', conta('dia'), 'em dia', 'dia'], ['laranja', conta('vencendo'), 'vencendo', 'vencendo'], ['vermelho', conta('vencidos'), 'vencidos', 'vencidos'], ['', conta('bloqueados'), 'bloqueados', 'bloqueados']]
        .map(([cor, n, t, f]) => `<button class="r-card ${cor}" data-a="filtro" data-f="${f}"><b>${n}</b><span>${t}</span></button>`).join('')}
    </div>
    <div class="acao-topo"><button class="bt verde" data-a="nova">＋ Cadastrar escritório</button></div>
    <div class="duas-col">
      <section class="r-bloco"><h3>💬 Para cobrar</h3>
        ${cobrar.map(e => `<div class="r-linha linha-cli"><button class="nome" data-a="abrir" data-id="${e.id}">🏢 ${esc(e.nome)}<small class="sit ${situacao(e)[1]}">${situacao(e)[2]} · ${Number(e.valor_mensal) > 0 ? brl(e.valor_mensal) : 'defina a mensalidade'}</small></button>
          <span class="bts">${botaoCobrar(e)}<button class="bt verde mini" data-a="pagar" data-id="${e.id}">Recebi</button></span></div>`).join('') || '<p class="miudo">Ninguém para cobrar agora. 🎉</p>'}
      </section>
      <section class="r-bloco"><h3>😴 Sem usar há mais de 7 dias</h3>
        ${parados.map(e => `<div class="r-linha linha-cli"><button class="nome" data-a="abrir" data-id="${e.id}">🏢 ${esc(e.nome)}<small>${e.ultimo_uso ? 'Último uso em ' + dataBR(diaLocal(e.ultimo_uso)) : 'Ainda não começou a usar'}</small></button></div>`).join('') || `<p class="miudo">${clientes.length ? 'Todos os escritórios estão usando. 👏' : 'Nenhum escritório cadastrado ainda.'}</p>`}
      </section>
    </div>`;
}
function telaClientes(c) {
  const n = f => clientes.filter(e => f === 'todos' || situacao(e)[0] === f).length;
  c.innerHTML = `
    <div class="acao-topo"><input id="busca" type="search" value="${esc(busca)}" placeholder="🔎 Procurar escritório" aria-label="Procurar escritório"><button class="bt verde" data-a="nova">＋ Cadastrar</button></div>
    <div class="abas">${Object.entries(FILTROS).map(([k, v]) => `<button class="aba ${k === filtro ? 'ativa' : ''}" data-a="filtro" data-f="${k}">${v} (${n(k)})</button>`).join('')}</div>
    <div class="lista" id="lista-cli"></div>`;
  const listar = () => {
    const t = busca.trim().toLowerCase();
    $('#lista-cli').innerHTML = clientes.filter(e => (filtro === 'todos' || situacao(e)[0] === filtro) && [e.nome, e.responsavel, e.email, e.cidade, e.contato, e.documento].some(x => String(x || '').toLowerCase().includes(t))).map(cartaoCliente).join('')
      || `<p class="vazio">${clientes.length ? 'Nenhum escritório aqui.' : 'Você ainda não tem escritórios. Toque em "Cadastrar" para começar.'}</p>`;
  };
  listar(); $('#busca').oninput = e => { busca = e.target.value; listar(); };
}
function telaRecebimentos(c) {
  const lista = doMes(mes), [a, m] = mes.split('-').map(Number);
  const formas = Object.keys(FORMAS).map(f => [f, somar(lista.filter(p => p.forma === f))]).filter(x => x[1]);
  const ultimo = {}; pagos.forEach(p => { if (!ultimo[p.escritorio_id]) ultimo[p.escritorio_id] = p.id; }); // só o último de cada cliente pode ser desfeito
  c.innerHTML = `
    <div class="mes"><button class="bt claro" data-a="mes" data-d="-1" aria-label="Mês anterior">‹</button><b>${MESES[m - 1]} de ${a}</b><button class="bt claro" data-a="mes" data-d="1" aria-label="Próximo mês" ${mes >= hojeISO().slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="r-cards tres"><div class="r-card verde"><b class="menor">${brl(somar(lista))}</b><span>recebido</span></div><div class="r-card"><b>${lista.length}</b><span>pagamento${lista.length === 1 ? '' : 's'}</span></div>
      <div class="r-card laranja"><b class="menor">${lista.length ? brl(somar(lista) / new Set(lista.map(p => p.escritorio_id)).size) : '—'}</b><span>por escritório</span></div></div>
    <div class="duas-col">
      <section class="r-bloco"><h3>💰 Pagamentos</h3>
        ${lista.map(p => `<div class="r-linha linha-cli"><span class="nome">${esc(nomeDe(p.escritorio_id))}<small>${dataBR(diaLocal(p.created_at))} · ${FORMAS[p.forma]} · ${p.meses} ${p.meses === 1 ? 'mês' : 'meses'}, até ${dataBR(p.pago_ate)}</small></span>
          <span class="bts"><b>${brl(p.valor)}</b>${ultimo[p.escritorio_id] === p.id ? `<button class="bt claro mini vermelho" data-a="desfazer" data-id="${p.id}">Desfazer</button>` : ''}</span></div>`).join('') || '<p class="miudo">Nenhum pagamento neste mês.</p>'}
      </section>
      <section class="r-bloco"><h3>📥 Como pagaram</h3>${formas.map(([f, v]) => `<div class="r-linha"><span>${FORMAS[f]}</span><b>${brl(v)}</b></div>`).join('') || '<p class="miudo">Nada ainda.</p>'}</section>
    </div>`;
}
function telaAjustes(c) {
  c.innerHTML = `
    <section class="bloco"><h3>💬 Cobrança pelo WhatsApp</h3>
      <form class="form" id="f-cfg" style="padding:0">
        <label>Sua chave Pix<input name="pix" maxlength="120" value="${esc(cfg.pix || '')}" autocomplete="off"></label>
        <label>Nome que aparece no Pix<input name="pix_nome" maxlength="80" value="${esc(cfg.pix_nome || '')}"></label>
        <label>Mensalidade padrão (R$)<input name="valor" inputmode="decimal" value="${valorCampo(cfg.valor_padrao)}" placeholder="0,00"></label>
        <label>Endereço do Fluxo Contábil (vai na mensagem de boas-vindas)<input name="endereco" maxlength="200" value="${esc(cfg.endereco_app || '')}" placeholder="Preencher quando estiver na internet"></label>
        <label>Mensagem de cobrança<textarea name="mensagem" rows="7" maxlength="800">${esc(cfg.mensagem || MENSAGEM)}</textarea></label>
        <p class="miudo">O Controle troca sozinho: {empresa}, {valor}, {situacao} e {pix}.</p>
        <button class="bt verde largo" type="submit">💾 Salvar</button>
      </form></section>
    <section class="bloco"><h3>🔒 Como funciona o bloqueio</h3><p class="miudo">O Controle avisa quem venceu, mas quem decide bloquear é você. O escritório bloqueado não consegue usar o Fluxo Contábil, e os dados ficam guardados até você liberar.</p></section>
    <section class="bloco"><h3>🔑 Sua conta</h3><button class="bt claro largo vermelho" data-a="sair">Sair do Controle</button></section>`;
  $('#f-cfg').onsubmit = async ev => {
    ev.preventDefault(); const f = ev.target, v = x => f[x].value.trim() || null;
    const valor = v('valor') ? numero(f.valor.value) : null; if (v('valor') && (valor == null || valor < 0)) return toast('Valor inválido.', 'erro');
    await salvar(async () => { const r = ok(await sb.from('controle_config').update({ pix: v('pix'), pix_nome: v('pix_nome'), valor_padrao: valor, endereco_app: v('endereco'), mensagem: v('mensagem') }).eq('id', 1).select()); if (!r.length) throw Error('sem permissão'); }, 'Ajustes salvos ✅');
  };
}

// ---------------- ações ----------------
async function salvar(fn, msg, depois) {
  try { await fn(); await carregar(); if (depois) await depois(); toast(msg, 'ok'); return true; }
  catch (e) { console.error(e); toast(/fetch|network/i.test(e.message) ? 'Sem internet. Tente de novo.' : 'Não deu certo: ' + e.message, 'erro'); return false; }
}
const campoSenha = '<label>Senha (8 ou mais, com letras e números)<input name="senha" type="password" minlength="8" pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}" title="8 ou mais, com letras e números" required autocomplete="new-password"></label>';
const escolher = (f, attr, cb) => f.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { cb(b.dataset[attr]); f.querySelectorAll(`[data-${attr}]`).forEach(x => x.classList.toggle('sel', x === b)); });

function novoCliente() {
  abrirModal(`<div class="m-topo"><h2>Cadastrar escritório</h2><button class="x" data-fechar aria-label="Fechar">✕</button></div>
    <form class="form" id="f-nova" style="padding:0 0 8px">
      <label>CPF ou CNPJ (opcional)<input name="documento" maxlength="20" inputmode="numeric" placeholder="Com CNPJ, o resto se preenche sozinho"></label><p class="miudo" id="cnpj-aviso"></p>
      <label>Nome do escritório<input name="nome" maxlength="80" required></label>
      <div class="duas"><label>WhatsApp<input name="contato" type="tel" maxlength="40" placeholder="(00) 90000-0000"></label><label>Cidade<input name="cidade" maxlength="60"></label></div>
      <div class="duas"><label>Mensalidade (R$)<input name="valor" inputmode="decimal" placeholder="0,00" value="${valorCampo(cfg.valor_padrao)}"></label>
        <label>Primeiro vencimento<input name="pago" type="date" value="${hojeISO(30)}"></label></div>
      <label>Limite de clientes ativos (vazio = sem limite)<input name="limite" type="number" inputmode="numeric" min="0" max="100000" step="1" value="30"></label>
      <h3>Login do escritório</h3>
      <label>Nome da pessoa<input name="responsavel" required maxlength="80"></label>
      <label>E-mail<input name="email" type="email" required autocomplete="off"></label>
      ${campoSenha}
      <button class="bt verde grande" type="submit">Cadastrar</button>
    </form>`);
  const f = $('#f-nova');
  let buscado = '';
  f.documento.oninput = async () => { // CNPJ: puxa nome e cidade da Receita Federal
    const n = f.documento.value.replace(/\D/g, ''), av = $('#cnpj-aviso'); if (n.length !== 14 || n === buscado) return;
    buscado = n; av.textContent = '🔎 Buscando na Receita…';
    const d = await buscarCnpj(n); if (f.documento.value.replace(/\D/g, '') !== n) return;
    if (!d) { av.textContent = 'Não achei esse CNPJ agora. Preencha à mão.'; return; }
    if (!f.nome.value.trim()) f.nome.value = d.fantasia || d.nome;
    if (!f.cidade.value.trim() && d.cidade) f.cidade.value = `${d.cidade}${d.uf ? ' - ' + d.uf : ''}`;
    if (!f.email.value.trim() && d.email) f.email.value = d.email;
    av.innerHTML = `✅ ${esc(d.nome)}${d.situacao && d.situacao !== 'ATIVA' ? ` · <b class="vermelho">${esc(d.situacao)}</b>` : ''}`;
  };
  f.onsubmit = async ev => {
    ev.preventDefault(); const v = x => f[x].value.trim() || null;
    const valor = v('valor') ? numero(f.valor.value) : null; if (v('valor') && (valor == null || valor < 0)) return toast('Valor inválido.', 'erro');
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const email = f.email.value.trim().toLowerCase();
      const r = await acessos(sb, { acao: 'criar', nome: v('nome'), responsavel: v('responsavel'), email, senha: f.senha.value, contato: v('contato'), documento: v('documento'), cidade: v('cidade'),
        limite: v('limite') == null ? null : Number(v('limite')), valor, pago_ate: v('pago') });
      await carregar(); boasVindas(r.id, email); toast('Escritório cadastrado ✅', 'ok');
    } catch (e) { console.error(e); toast(/fetch|network|non-2xx/i.test(e.message) ? 'Não consegui cadastrar. Confira a internet e tente de novo.' : e.message, 'erro'); bt.disabled = false; }
  };
}
// depois de cadastrar: mensagem pronta com o endereço e o e-mail (a senha não vai na mensagem)
function boasVindas(id, email) {
  const e = clientes.find(x => x.id === id); if (!e) return fecharModal();
  const txt = `Olá! O acesso de ${e.nome} ao Fluxo Contábil está pronto. 🎉\n${cfg.endereco_app ? `Endereço: ${cfg.endereco_app}\n` : ''}E-mail: ${email}\nA senha eu passo para você separado.`;
  const l = whats(e.contato, txt);
  abrirModal(`<div class="m-topo"><h2>Tudo pronto! 🎉</h2><button class="x" data-fechar aria-label="Fechar">✕</button></div>
    <p><b>${esc(e.nome)}</b> já pode usar o Fluxo Contábil.</p><p class="c-obs">${esc(txt)}</p>${cfg.endereco_app ? '' : '<p class="miudo">O endereço do app entra na mensagem quando você preencher em Ajustes.</p>'}
    <div class="m-acoes">${l ? `<a class="bt whats" href="${esc(l)}" target="_blank" rel="noopener">💬 Enviar pelo WhatsApp</a>` : ''}<button class="bt claro" data-a="abrir" data-id="${id}">Ver escritório</button></div>`);
}
function receber(id) {
  const e = clientes.find(x => x.id === id); let meses = 1, forma = 'pix', mexeu = false;
  const novaData = () => { // mesma conta do banco: em dia soma do vencimento, vencido soma de hoje
    const [a, m, d] = (e.pago_ate && e.pago_ate > hojeISO() ? e.pago_ate : hojeISO()).split('-').map(Number), fim = new Date(a, m + meses, 0).getDate();
    const x = new Date(a, m - 1 + meses, Math.min(d, fim)); return `${pad(x.getDate())}/${pad(x.getMonth() + 1)}/${x.getFullYear()}`;
  };
  abrirModal(`<div class="m-topo"><h2>Recebi o pagamento</h2><button class="x" data-fechar aria-label="Fechar">✕</button></div>
    <p>🏢 <b>${esc(e.nome)}</b></p>
    <form class="form" id="f-pag" style="padding:0 0 8px">
      <p class="miudo">Quantos meses?</p><div class="chips">${[1, 2, 3, 6, 12].map(n => `<button type="button" class="chip ${n === 1 ? 'sel' : ''}" data-meses="${n}">${n} ${n === 1 ? 'mês' : 'meses'}</button>`).join('')}</div>
      <p class="miudo">Como pagou?</p><div class="chips">${Object.entries(FORMAS).map(([k, v]) => `<button type="button" class="chip ${k === 'pix' ? 'sel' : ''}" data-forma="${k}">${v}</button>`).join('')}</div>
      <label>Valor recebido (R$)<input name="valor" inputmode="decimal" required value="${valorCampo(e.valor_mensal)}"></label>
      <p class="aviso">Fica pago até <b id="nova-data">${novaData()}</b>${e.situacao === 'bloqueada' ? ' e o app é liberado na hora' : ''}.</p>
      <button class="bt verde grande" type="submit">Confirmar</button></form>`);
  const f = $('#f-pag'); f.valor.oninput = () => { mexeu = true; };
  escolher(f, 'meses', v => { meses = Number(v); $('#nova-data').textContent = novaData(); if (!mexeu && e.valor_mensal != null) f.valor.value = valorCampo(e.valor_mensal * meses); });
  escolher(f, 'forma', v => { forma = v; });
  f.onsubmit = async ev => {
    ev.preventDefault(); const v = numero(f.valor.value); if (v == null || v < 0) return toast('Valor inválido.', 'erro');
    const bt = f.querySelector('[type=submit]'); bt.disabled = true; // evita anotar duas vezes
    if (!await salvar(async () => ok(await sb.rpc('controle_receber', { p_escritorio: id, p_valor: v, p_meses: meses, p_forma: forma })), 'Pagamento anotado ✅', fecharModal)) bt.disabled = false;
  };
}
function abrir(id) {
  const e = clientes.find(x => x.id === id); if (!e) return;
  const [, cor, txt] = situacao(e), bloq = e.situacao === 'bloqueada';
  abrirModal(`<div class="m-topo"><h2>🏢 ${esc(e.nome)}</h2><button class="x" data-fechar aria-label="Fechar">✕</button></div>
    <p><b class="sit ${cor}">${txt}</b> · usa desde ${dataBR(diaLocal(e.created_at))}</p>
    <p class="miudo">${usoLimite(e)}${noLimite(e) ? ' · <b class="sit laranja">no limite: não consegue cadastrar mais</b>' : ''} · ${e.ultimo_uso ? 'último uso em ' + dataBR(diaLocal(e.ultimo_uso)) : 'ainda não usou'}</p>
    <div class="m-acoes lado"><button class="bt verde" data-a="pagar" data-id="${id}">💰 Recebi</button>${botaoCobrar(e, '')}<button class="bt ${bloq ? 'laranja' : 'claro vermelho'}" data-m="bloq">${bloq ? '🔓 Liberar' : '🔒 Bloquear'}</button></div>
    ${botaoCobrar(e) ? '' : '<p class="miudo">Coloque o WhatsApp e a mensalidade para aparecer o botão de cobrar.</p>'}
    <form class="form" id="f-ass" style="padding:0">
      <label>Nome do escritório<input name="nome" maxlength="80" required value="${esc(e.nome)}"></label>
      <div class="duas"><label>Mensalidade (R$)<input name="valor" inputmode="decimal" value="${valorCampo(e.valor_mensal)}"></label><label>Pago até<input name="pago" type="date" value="${e.pago_ate || ''}"></label></div>
      <label>Limite de clientes ativos (vazio = sem limite)<input name="limite" type="number" inputmode="numeric" min="0" max="100000" step="1" value="${e.limite_clientes ?? ''}"></label>
      <div class="duas"><label>Responsável<input name="responsavel" maxlength="80" value="${esc(e.responsavel || '')}"></label><label>WhatsApp<input name="contato" type="tel" maxlength="40" value="${esc(e.contato || '')}"></label></div>
      <div class="duas"><label>Cidade<input name="cidade" maxlength="60" value="${esc(e.cidade || '')}"></label><label>CPF ou CNPJ<input name="documento" maxlength="20" value="${esc(e.documento || '')}"></label></div>
      <label>Anotação (só você vê)<textarea name="obs" rows="2" maxlength="1000">${esc(e.observacao || '')}</textarea></label>
      <button class="bt claro largo" type="submit">💾 Salvar dados</button>
    </form>
    <h3>🔑 Login</h3><div class="r-linha linha-cli"><span class="nome">${esc(e.email)}</span><button class="bt claro mini" data-m="senha">Trocar senha</button></div>
    <h3>💰 Últimos pagamentos</h3>${pagos.filter(p => p.escritorio_id === id).slice(0, 6).map(p => `<div class="r-linha"><span>${dataBR(diaLocal(p.created_at))} · ${FORMAS[p.forma]} · até ${dataBR(p.pago_ate)}</span><b>${brl(p.valor)}</b></div>`).join('') || '<p class="miudo">Nenhum pagamento anotado.</p>'}`);
  const cx = $('#modal-caixa'); cx.scrollTop = 0;
  const mudar = async d => { const r = ok(await sb.from('escritorios').update({ ...d, updated_at: new Date().toISOString() }).eq('usuario_id', id).select()); if (!r.length) throw Error('sem permissão'); };
  $('[data-m=bloq]', cx).onclick = async () => {
    if (!bloq && !await perguntar({ icone: '🔒', titulo: `Bloquear "${e.nome}"?`, texto: 'O escritório não consegue usar o Fluxo Contábil até você liberar. Os dados continuam guardados.', sim: 'Bloquear', perigo: true })) return;
    salvar(() => mudar({ situacao: bloq ? 'ativa' : 'bloqueada' }), bloq ? 'Escritório liberado 🔓' : 'Escritório bloqueado 🔒', () => abrir(id));
  };
  $('[data-m=senha]', cx).onclick = () => trocarSenha(e);
  $('#f-ass').onsubmit = ev => {
    ev.preventDefault(); const f = ev.target, v = x => f[x].value.trim() || null;
    const valor = v('valor') ? numero(f.valor.value) : null; if (v('valor') && (valor == null || valor < 0)) return toast('Valor inválido.', 'erro');
    salvar(() => mudar({ nome: v('nome'), valor_mensal: valor, pago_ate: v('pago'), limite_clientes: v('limite') == null ? null : Number(v('limite')), responsavel: v('responsavel'), contato: v('contato'), cidade: v('cidade'), documento: v('documento'), observacao: v('obs') }), 'Salvo ✅', () => abrir(id));
  };
}
function trocarSenha(e) {
  abrirModal(`<div class="m-topo"><h2>Trocar senha</h2><button class="x" data-fechar aria-label="Fechar">✕</button></div>
    <form class="form" id="f-login" style="padding:0 0 8px"><p>${esc(e.nome)} · ${esc(e.email)}</p>${campoSenha}<button class="bt verde grande" type="submit">Trocar</button></form>`);
  $('#f-login').onsubmit = ev => { ev.preventDefault(); const senha = ev.target.senha.value; salvar(() => acessos(sb, { acao: 'senha', id: e.id, senha }), 'Senha trocada ✅', () => abrir(e.id)); };
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tela]'); if (t) { tela = t.dataset.tela; desenhar(); scrollTo(0, 0); return; }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const id = el.dataset.id;
  switch (el.dataset.a) {
    case 'nova': novoCliente(); break;
    case 'abrir': abrir(id); break;
    case 'pagar': receber(id); break;
    case 'filtro': filtro = el.dataset.f; tela = 'clientes'; desenhar(); break;
    case 'mes': { const [a, m] = mes.split('-').map(Number), d = new Date(a, m - 1 + Number(el.dataset.d), 1); mes = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; desenhar(); break; }
    case 'desfazer': {
      const p = pagos.find(x => x.id === Number(id));
      if (await perguntar({ icone: '↩️', titulo: `Desfazer o pagamento de ${brl(p.valor)}?`, texto: `Escritório: ${nomeDe(p.escritorio_id)}. O vencimento volta para ${dataBR(p.venc_antes)}${p.situacao_antes === 'bloqueada' ? ' e o escritório volta a ficar bloqueado' : ''}.`, sim: 'Desfazer', perigo: true })) salvar(async () => ok(await sb.rpc('controle_desfazer', { p_id: p.id })), 'Pagamento desfeito');
      break;
    }
    case 'sair': if (await perguntar({ icone: '👋', titulo: 'Sair do Controle?', texto: 'Para voltar, vai ser preciso entrar de novo.', sim: 'Sair', nao: 'Ficar' })) { await sb.auth.signOut({ scope: 'local' }); location.reload(); } break;
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('article[data-a]')) e.target.click(); if (e.key === 'Escape' && !$('#modal').hidden) fecharModal(); });
// Verificação em duas etapas: além da senha, o código de 6 números do app autenticador do celular.
// O Supabase manda o QR como "data:image/svg+xml;utf-8,<svg...>" sem codificar: um "#" no meio corta a imagem.
function qrSeguro(q) {
  const i = String(q || '').indexOf(',');
  if (!/^data:image\/svg\+xml/.test(q) || i < 0 || /;base64,/.test(q)) return q;
  let svg = q.slice(i + 1);
  try { if (/%[0-9a-f]{2}/i.test(svg)) svg = decodeURIComponent(svg); } catch {}
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
async function telaCodigo(erro) {
  const fat = ok(await sb.auth.mfa.listFactors()), certo = fat.totp?.[0];
  let novo = null;
  if (!certo) { // primeira vez: cadastra o celular (apaga tentativas que ficaram pela metade)
    for (const f of (fat.all || []).filter(f => f.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id });
    novo = ok(await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Celular ' + new Date().toLocaleDateString('pt-BR') }));
  }
  $('#app').innerHTML = `
    <div class="entrada"><svg class="ondas" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 C70 40 140 60 210 120 S340 190 400 100 V300 H0Z"/><path d="M0 180 C80 110 150 130 220 180 S340 240 400 160 V300 H0Z"/><path d="M0 235 C80 180 160 190 230 230 S350 275 400 220 V300 H0Z"/></svg>
    <div class="login">
      <div class="nome-app"><img class="logo-app" src="icones/controle-192.png" alt=""><h1>Controle Fluxo Contábil</h1></div><p class="complemento">Verificação em duas etapas</p>
      <form id="form-codigo" class="form">
        ${novo ? `<p class="entre">Proteja o seu Controle: além da senha, ele vai pedir um código do seu celular.</p>
          <ol class="passos"><li>Instale no celular o <b>Google Authenticator</b> ou o <b>Microsoft Authenticator</b>.</li><li>No app, toque em <b>+</b> e leia este QR code:</li></ol>
          <img class="qr" src="${esc(qrSeguro(novo.totp.qr_code))}" alt="QR code para o app autenticador">
          ${/^otpauth:\/\//.test(novo.totp.uri || '') ? `<a class="bt claro largo" href="${esc(novo.totp.uri)}">Está no celular? Toque aqui para abrir no app autenticador</a>` : ''}
          <details class="miudo"><summary>Não consegue ler? Digite esta chave</summary><code class="chave">${esc(novo.totp.secret)}</code></details>
          <p class="entre">3. Digite o código de 6 números que aparece no app:</p>`
        : '<p class="entre">Digite o código de 6 números do app autenticador do seu celular</p>'}
        <input name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required aria-label="Código de 6 números">
        ${erro ? `<p class="aviso vermelho">${esc(erro)}</p>` : ''}
        ${sb.TESTE ? '<p class="miudo">Teste: o código é 123456</p>' : ''}
        <button class="bt grande" type="submit">Confirmar</button>
        <button class="bt claro largo" type="button" id="sair-codigo">Sair</button>
      </form>
    </div></div>`;
  $('#form-codigo .codigo').focus();
  $('#sair-codigo').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); };
  $('#form-codigo').onsubmit = async e => {
    e.preventDefault(); const f = e.target; f.querySelector('[type=submit]').disabled = true;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: (certo || novo).id, code: f.codigo.value.trim() });
    if (!error) return iniciar();
    if (novo) { // mantém o mesmo QR code na tela
      f.querySelector('[type=submit]').disabled = false; f.codigo.value = '';
      const av = f.querySelector('.aviso') || f.codigo.insertAdjacentElement('afterend', Object.assign(document.createElement('p'), { className: 'aviso vermelho' }));
      av.textContent = 'Código errado ou vencido. Espere o próximo e tente de novo.'; return f.codigo.focus();
    }
    telaCodigo('Código errado ou vencido. Espere o próximo e tente de novo.');
  };
}
async function iniciar() {
  if (!(await sb.auth.getSession()).data.session) return telaLogin(sb, iniciar);
  const eu = ok(await sb.rpc('controle_acesso'));
  if (!eu.admin && eu.dono_do_app) return telaCodigo();
  if (!eu.admin) { await sb.auth.signOut({ scope: 'local' }); return telaLogin(sb, iniciar, 'Este login não é do Controle. Escritórios entram pelo Fluxo Contábil.'); }
  await carregar();
}
try { sb = await ligar(); if (!sb) return semConexao(); await iniciar(); } catch (e) { console.error(e); semConexao(/outra aba/.test(e.message) ? e.message : ''); }
})();
