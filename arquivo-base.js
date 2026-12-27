// ARQUIVOS DE CADA CLIENTE: o que já chegou, o que falta e o que vence.
// Usado pelo Fluxo Contábil (que envia) e pelo Relatórios Contábeis (que mostra).
// Mudou aqui: aumente o número em arquivo-base.js?v= nas duas páginas.

const ARQ_TODO_TIPO = /\.(pdf|xml|zip|jpe?g|png|docx?|xlsx?|csv|txt|ofx)$/i, ARQ_PDF_FOTO = /\.(pdf|jpe?g|png)$/i, ARQ_PDF_WORD = /\.(pdf|jpe?g|png|docx?)$/i;
const ARQ_CATS = {
  movimento: { nome: 'Movimentos e XML', icone: '📊', pasta: '📊 Movimentos e XML', portal: false, mensal: true, ext: ARQ_TODO_TIPO, tipos: ['XML das notas', 'Movimento de vendas', 'Notas de compra', 'Extrato bancário', 'Folha de pagamento'] },
  imposto: { nome: 'Impostos', icone: '🧾', pasta: '🧾 Impostos', portal: true, mensal: true, ext: ARQ_PDF_FOTO, tipos: [] },
  documento: { nome: 'Alvarás e certidões', icone: '📜', pasta: '📜 Alvarás e certidões', portal: true, ext: ARQ_PDF_FOTO, tipos: ['Alvará de funcionamento', 'Alvará sanitário', 'Corpo de Bombeiros', 'Licença ambiental', 'Certidão Federal', 'Certidão Estadual', 'Certidão Municipal', 'Certidão do FGTS (CRF)', 'Certidão Trabalhista (CNDT)', 'Certificado digital'] },
  honorario: { nome: 'Honorários', icone: '💰', pasta: '💰 Honorários', portal: false, mensal: true, ext: ARQ_PDF_WORD, tipos: ['Comprovante de pagamento', 'Contrato', 'Declaração'] },
  empresa: { nome: 'Documentação da empresa', icone: '🏢', pasta: '🏢 Documentação da empresa', portal: true, ext: ARQ_PDF_WORD, tipos: ['Estatuto social', 'Ata', 'Contrato social', 'Alteração contratual', 'Cartão CNPJ', 'Certificado do MEI (CCMEI)', 'Inscrição estadual', 'Documentos dos sócios', 'Procuração'] }
};
const ARQ_AVISO_DIAS = 30; // certidão ou alvará que vence em até tantos dias vira alerta
const arq = { cat: null, ano: new Date().getFullYear(), mes: new Date().getMonth(), busca: '', sit: '', tipo: '', cliente: null, anoCli: new Date().getFullYear() };

// ---------- consultas ----------
const arqData = ymd => ymd ? new Date(String(ymd).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—';
const arqHora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const arqDataHora = d => d ? `${new Date(d).toLocaleDateString('pt-BR')} às ${arqHora(d)}` : '—';
// A hora só aparece quando o registro foi feito no mesmo dia informado
function arqQuando(ymd, ...registros) {
  const r = registros.find(x => x && ymdLocal(new Date(x)) === String(ymd).slice(0, 10));
  return arqData(ymd) + (r ? ` às ${arqHora(r)}` : '');
}
const arqEnviadoEm = l => arqQuando(l.entrega.entregueEm, l.entrega.registradoEm, ...l.arquivos.map(a => a.criado_em));
const arqPagoEm = l => arqQuando(l.pago.data, l.pago.registrado_em);
const arqRef = () => refMes(arq.ano, arq.mes);
const arqTodos = () => DB.arquivos || [];
const arqPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function arqAchou(c) {
  const b = normalizarTexto(arq.busca.trim());
  if (!b) return true;
  const num = b.replace(/\D/g, '');
  return normalizarTexto(c.nome || '').includes(b) || (num.length >= 3 && !/[a-z]/.test(b) && soDigitos(c.doc).includes(num));
}
// Arquivo que o próprio cliente mandou pelo portal entra sozinho: comprovante em honorários, o resto em movimentos
const arqComprovante = a => /^comprovante do honor/i.test(a.obs || '');
const arqCat = a => a.categoria || (a.origem === 'portal' ? (arqComprovante(a) ? 'honorario' : 'movimento') : null);
function arqRefDe(a) {
  if (a.ref || a.origem !== 'portal') return a.ref || '';
  const m = arqComprovante(a) && a.obs.match(/de ([A-Za-zç]+\/\d{4})/), d = new Date(a.criado_em);
  return m ? m[1] : refMes(d.getFullYear(), d.getMonth());
}
function arqDoMes(clienteId, cat, ref) {
  const k = chaveRef(ref);
  return arqTodos().filter(a => a.cliente_id === clienteId && arqCat(a) === cat && chaveRef(arqRefDe(a)) === k);
}
const arqAtivos = () => DB.clientes.filter(c => c.status === 'Ativo');
const arqOrdenados = () => DB.clientes.filter(arqAchou).sort((a, b) => a.nome.localeCompare(b.nome));
function arqGuias(clienteId, ref, tipo) {
  const k = chaveRef(ref);
  return arqTodos().filter(a => a.categoria === 'imposto' && a.cliente_id === clienteId && a.entrega_tipo === tipo && chaveRef(a.ref) === k);
}
function arqTipoGeral(c) { return ({ MEI: 'mei', SN: 'me' })[c.tipo] || null; }

// Tudo o que o cliente tem de imposto no mês: enviado, faltando ou só com o PDF guardado
function arqImpostosDoMes(c, ano, mes) {
  const ref = refMes(ano, mes), k = chaveRef(ref), linhas = [], vistos = new Set();
  DB.impostosCustom.filter(i => i.clienteId === c.id).forEach(i => {
    const tipo = tipoEntregaImposto(i), entrega = entregaDoImposto(i, ref), arquivos = arqGuias(c.id, ref, tipo);
    vistos.add(tipo);
    if (!entrega && !arquivos.length && !mesesPendentesImposto(i).some(m => m.ref === ref)) return; // mês antes do cadastro ou que ainda não chegou
    linhas.push({ c, ref, tipo, impostoId: i.id, nome: i.nome || 'Imposto', entrega, arquivos, sit: entrega ? 'enviado' : 'falta', due: dataNoMes(ano, mes, i.diaEmissao || 10) });
  });
  // Cliente marcado inteiro, ou imposto que já saiu do cadastro
  const temCadastro = linhas.some(l => l.tipo.startsWith('imp-')), extras = new Map();
  DB.entregasImpostos.filter(e => e.clienteId === c.id && chaveRef(e.ref) === k).forEach(e => {
    const geral = e.tipo === 'mei' || e.tipo === 'me';
    if (!vistos.has(e.tipo) && !(geral && temCadastro && !arqGuias(c.id, ref, e.tipo).length)) extras.set(e.tipo, e);
  });
  arqTodos().filter(a => a.categoria === 'imposto' && a.cliente_id === c.id && chaveRef(a.ref) === k && !vistos.has(a.entrega_tipo))
    .forEach(a => { if (!extras.has(a.entrega_tipo)) extras.set(a.entrega_tipo, null); });
  extras.forEach((e, tipo) => {
    const arquivos = arqGuias(c.id, ref, tipo);
    linhas.push({ c, ref, tipo, impostoId: null, nome: (arquivos[0] && arquivos[0].doc_tipo) || nomeEntrega(e || { tipo }), entrega: e, arquivos, sit: e ? 'enviado' : 'falta', due: null });
  });
  return linhas.sort((a, b) => a.nome.localeCompare(b.nome));
}
// Movimento só é obrigatório para quem está na lista "Cobrar XML"
function arqMovimentoDoMes(c, ano, mes) {
  const ref = refMes(ano, mes), k = chaveRef(ref), arquivos = arqDoMes(c.id, 'movimento', ref), h = new Date();
  const recebido = (DB.xmlEnvios || []).find(e => e.clienteId === c.id && chaveRef(e.ref) === k);
  const mesNum = ano * 12 + mes, ini = INICIO_HISTORICO_IMPOSTOS, cad = c.criado_em ? new Date(c.criado_em) : null;
  const exige = (DB.clientesXml || []).some(x => x.clienteId === c.id) && mesNum <= h.getFullYear() * 12 + h.getMonth() && mesNum >= ini.ano * 12 + ini.mes && (!cad || mesNum >= cad.getFullYear() * 12 + cad.getMonth());
  if (!arquivos.length && !recebido && !exige) return null;
  return { c, ref, nome: 'Movimentos e XML', arquivos, recebido, sit: arquivos.length || recebido ? 'recebido' : 'falta' };
}
// O que é obrigatório no mês e ainda não foi enviado
function arqFaltando(c, ano, mes) {
  if (c.status !== 'Ativo') return [];
  const m = arqMovimentoDoMes(c, ano, mes);
  return [...(m && m.sit === 'falta' ? [m] : []), ...arqImpostosDoMes(c, ano, mes).filter(l => l.sit === 'falta')];
}

// Um documento por tipo: vale o de validade mais longa; os outros ficam como anteriores
function arqDocsDoCliente(c, cat = 'documento') {
  const grupos = new Map();
  arqTodos().filter(a => a.cliente_id === c.id && a.categoria === cat).forEach(a => {
    const k = normalizarTexto(a.doc_tipo || a.nome).trim();
    grupos.set(k, [...(grupos.get(k) || []), a]);
  });
  return [...grupos.values()].map(l => {
    l.sort((a, b) => String(b.validade || '').localeCompare(String(a.validade || '')) || String(b.criado_em).localeCompare(String(a.criado_em)));
    const a = l[0], dias = a.validade ? diasAte(a.validade) : null;
    return { c, cat, a, nome: a.doc_tipo || a.nome, dias, anteriores: l.slice(1), sit: cat === 'empresa' ? 'guardado' : dias === null ? 'livre' : dias < 0 ? 'vencido' : dias <= ARQ_AVISO_DIAS ? 'vencendo' : 'emdia' };
  });
}
const arqOrdemDoc = (a, b) => (a.dias ?? 1e6) - (b.dias ?? 1e6) || a.c.nome.localeCompare(b.c.nome) || a.nome.localeCompare(b.nome);
function docsVencendo() { return arqAtivos().flatMap(c => arqDocsDoCliente(c)).filter(l => l.sit === 'vencido' || l.sit === 'vencendo').sort(arqOrdemDoc); }

function arqHonorarioDoMes(c, ano, mes) {
  const ref = refMes(ano, mes), k = chaveRef(ref), pago = pagamentoDoMes(c.id, ref), due = dataNoMes(ano, mes, c.vencimento || 10), base = { c, ref, due, nome: 'Honorário', arquivos: arqDoMes(c.id, 'honorario', ref) };
  if (pago) return { ...base, sit: 'pago', pago, adicionais: adicionaisDe(pago), valor: Number(pago.valorLiquido || pago.valor) || 0 };
  const lancado = DB.pagamentos.find(p => p.clienteId === c.id && pagamentoPendente(p) && chaveRef(p.ref) === k);
  if (!lancado && (!(c.honorario > 0) || !mesesSemPagamento(c, () => false).some(m => m.ref === ref))) return null;
  return { ...base, sit: diasAte(ymdLocal(due)) < 0 ? 'atrasado' : 'aberto', adicionais: adicionaisDe(lancado), valor: Number(lancado && lancado.valor) || c.honorario || 0 };
}

// ---------- o cliente viu? ----------
// Junta o que o portal registrou: abriu o PDF, só viu o imposto na lista ou ainda não viu
function vistoSituacao(c, entrega, arquivos) {
  if (!entrega) return null;
  const abriu = arquivos.map(a => a.cliente_viu_em).filter(Boolean).sort()[0];
  if (abriu) return { sit: 'abriu', em: abriu };
  if (entrega.vistoEm) return { sit: arquivos.length ? 'soviu' : 'viu', em: entrega.vistoEm };
  return entrega.acompanha && c && c.portal_token ? { sit: 'nao' } : null;
}
function vistoHtml(c, entrega, arquivos) {
  if (entrega && entrega.feitas) { // cliente com vários impostos marcados um a um
    const l = entrega.feitas.map(f => ({ nome: f.nome, v: vistoSituacao(c, f.entrega, arqGuias(c.id, f.ref, f.entrega.tipo)) })).filter(x => x.v);
    const faltam = l.filter(x => x.v.sit === 'nao' || x.v.sit === 'soviu');
    if (!l.length) return '';
    return faltam.length ? `<div class="arq-visto nao">⏳ O cliente ainda não abriu: ${faltam.map(x => esc(x.nome)).join(', ')}</div>` : '<div class="arq-visto abriu">👁 O cliente já viu tudo</div>';
  }
  const v = vistoSituacao(c, entrega, arquivos || (entrega && entrega.tipo ? arqGuias(c.id, entrega.ref, entrega.tipo) : []));
  if (!v) return '';
  const quando = v.em ? arqDataHora(v.em) : '';
  return `<div class="arq-visto ${v.sit}">${{ abriu: `👁 Cliente abriu a guia em ${quando}`, viu: `👁 Cliente viu no portal em ${quando}`, soviu: `👀 Viu no portal em ${quando}, mas não abriu a guia`, nao: '⏳ O cliente ainda não viu' }[v.sit]}</div>`;
}
// Busca só o que os clientes viram desde a última conferida. Devolve true se mudou algo.
let vistosDesde = Date.now();
async function atualizarVistos() {
  const desde = new Date(vistosDesde - 300000).toISOString(), agora = Date.now();
  const [e, a] = await Promise.all(['entregas_impostos', 'arquivos'].map(t => window._supabase.from(t).select('id,cliente_viu_em').gte('cliente_viu_em', desde)));
  if (e.error || a.error) return false; // sem internet: fica o que já estava na tela
  vistosDesde = agora;
  let mudou = false;
  e.data.forEach(x => { const y = DB.entregasImpostos.find(z => z.id === x.id); if (y && !y.vistoEm) { y.vistoEm = x.cliente_viu_em; mudou = true; } });
  a.data.forEach(x => { const y = arqTodos().find(z => z.id === x.id); if (y && !y.cliente_viu_em) { y.cliente_viu_em = x.cliente_viu_em; mudou = true; } });
  return mudou;
}

// ---------- pedaços da tela ----------
const ARQ_SITS = {
  enviado: ['Enviado', 'badge-green'], recebido: ['Recebido', 'badge-green'], falta: ['Falta', 'badge-red'],
  vencido: ['Vencido', 'badge-red'], vencendo: ['Vencendo', 'badge-yellow'], emdia: ['Em dia', 'badge-green'], livre: ['Não vence', 'badge-gray'], guardado: ['Guardado', 'badge-green'],
  pago: ['Pago', 'badge-green'], atrasado: ['Atrasado', 'badge-red'], aberto: ['A vencer', 'badge-blue']
};
const arqSelo = s => `<span class="badge ${ARQ_SITS[s][1]}">${ARQ_SITS[s][0]}</span>`;
function arqValidade(l) {
  if (l.dias === null) return 'Sem data de validade';
  return l.dias < 0 ? `Venceu em ${arqData(l.a.validade)} (há ${arqPlural(-l.dias, 'dia', 'dias')})` : l.dias === 0 ? 'Vence hoje' : `Vale até ${arqData(l.a.validade)} (${l.dias === 1 ? 'falta 1 dia' : `faltam ${l.dias} dias`})`;
}
// SO_LEITURA vem de cada app: true no Relatórios Contábeis, que não apaga nem corrige nada
function arqChip(a) {
  if (SO_LEITURA) return `<button class="arq-arquivo" onclick="arqVer('${a.id}')" aria-label="${arqVisivel(a) ? 'Ver' : 'Baixar'} ${esc(a.nome)}"><span aria-hidden="true">${a.origem === 'portal' ? '📥' : '📄'}</span><span class="arq-info"><b>${esc(a.nome)}</b><span class="arq-sub">${a.origem === 'portal' ? 'Enviado pelo cliente' : 'Enviado'} em ${arqDataHora(a.criado_em)}</span></span><span aria-hidden="true">${arqVisivel(a) ? '👁' : '⬇'}</span></button>`;
  return `<span class="arq-chip"><button onclick="arqVer('${a.id}')" title="${arqVisivel(a) ? 'Ver' : 'Baixar'} ${esc(a.nome)}">${a.origem === 'portal' ? '📥' : '📄'} <span>${esc(a.nome)}</span></button><button class="arq-x" onclick="arqExcluir('${a.id}')" aria-label="Excluir ${esc(a.nome)}">✕</button></span>`;
}
const arqChips = l => l.length ? `<div class="arq-chips">${l.map(arqChip).join('')}</div>` : '';
const arqNomeCli = c => `<button class="arq-cli" onclick="arqAbrirCliente('${c.id}')">${esc(c.nome)}</button>`;
const arqLinhaHtml = (l, comCliente, titulo, corpo, acoes) => `<div class="arq-linha arq-${l.sit}"><div class="arq-info">${comCliente ? arqNomeCli(l.c) : ''}<div class="arq-nome">${titulo} ${arqSelo(l.sit)}</div>${corpo}</div>${acoes && !SO_LEITURA ? `<div class="arq-acoes">${acoes}</div>` : ''}</div>`;

function arqHtmlImposto(l, comCliente = true) {
  const dias = l.due && !l.entrega ? diasAte(ymdLocal(l.due)) : null;
  const sub = l.entrega ? `Enviado em ${arqEnviadoEm(l)}${l.entrega.valor ? ' · ' + brl(l.entrega.valor) : ''}${l.entrega.obs ? ' · ' + esc(l.entrega.obs) : ''}`
    : l.due ? `${dias < 0 ? 'Era para' : 'Até'} ${l.due.toLocaleDateString('pt-BR')}` : 'PDF guardado, sem envio marcado';
  const enviar = l.impostoId || l.tipo === arqTipoGeral(l.c) ? `<button class="btn ${l.entrega ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="abrirEnviarImposto('${l.c.id}','${l.impostoId || l.tipo}','${l.ref}')">${l.entrega ? '📎 Pôr PDF' : '📤 Enviar'}</button>` : '';
  return arqLinhaHtml(l, comCliente, esc(l.nome), `<div class="arq-sub">${sub}</div>${arqChips(l.arquivos) || (l.entrega ? '<div class="arq-sub">Sem PDF guardado</div>' : '')}${vistoHtml(l.c, l.entrega, l.arquivos)}`,
    enviar + (l.entrega && l.entrega.id && !l.entrega.geral ? `<button class="btn btn-secondary btn-sm" onclick="desfazerImpostoEntregue('${l.entrega.id}')" title="Marcar como não enviado" aria-label="Marcar como não enviado">↺</button>` : ''));
}
function arqHtmlMovimento(l, comCliente = true) {
  const tipos = [...new Set(l.arquivos.map(a => a.doc_tipo || (a.origem === 'portal' ? 'Enviado pelo cliente' : '')).filter(Boolean))].join(', ');
  const sub = l.arquivos.length ? `${arqPlural(l.arquivos.length, 'arquivo', 'arquivos')}${tipos ? ' · ' + esc(tipos) : ''}` : l.recebido ? `Recebido em ${arqData(l.recebido.recebidoEm)}, sem arquivo guardado` : 'Ainda não chegou';
  return arqLinhaHtml(l, comCliente, esc(l.nome), `<div class="arq-sub">${sub}</div>${arqChips(l.arquivos)}`, `<button class="btn ${l.sit === 'falta' ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="abrirGuardar('movimento','${l.c.id}',null,'','${l.ref}')">📤 Enviar</button>`);
}
function arqHtmlDoc(l, comCliente = true) {
  const empresa = l.cat === 'empresa', data = empresa ? `Guardado em ${arqDataHora(l.a.criado_em)}` : arqValidade(l), urgente = l.sit === 'vencido' || l.sit === 'vencendo';
  const anterior = a => `<div class="arq-sub" style="margin:8px 0 4px">${empresa ? 'Guardado em ' + arqData(a.criado_em) : a.validade ? 'Valia até ' + arqData(a.validade) : 'Sem validade'}</div>${arqChip(a)}`;
  return arqLinhaHtml(l, comCliente, esc(l.nome), `<div class="arq-sub">${data}</div>${arqChips([l.a])}${l.anteriores.length ? `<details class="arq-ant"><summary>${arqPlural(l.anteriores.length, 'anterior', 'anteriores')}</summary>${l.anteriores.map(anterior).join('')}</details>` : ''}`,
    `<button class="btn ${urgente ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="abrirGuardar('${l.cat}','${l.c.id}',null,arqNomeDoc('${l.a.id}'))">↻ ${empresa ? 'Atualizar' : 'Renovar'}</button><button class="btn btn-secondary btn-sm" onclick="abrirGuardar('${l.cat}','${l.c.id}','${l.a.id}')" title="Corrigir" aria-label="Corrigir ${esc(l.nome)}">✏️</button>`);
}
function arqHtmlHonorario(l, comCliente = true) {
  const sub = l.pago ? `Pago em ${arqPagoEm(l)}${l.pago.forma ? ' · ' + esc(l.pago.forma) : ''}` : `Vencimento ${l.due.toLocaleDateString('pt-BR')}`, extra = textoAdicionais(l.adicionais);
  const comp = !l.pago && l.arquivos.find(arqEhComprovante);
  const recibo = `<button class="btn btn-secondary btn-sm" onclick="reciboDoMes('${l.c.id}','${l.ref}')">🧾 Recibo</button>`;
  return arqLinhaHtml(l, comCliente, `${comCliente ? '' : 'Honorário '}${brl(l.valor)}`, `<div class="arq-sub">${sub}</div>${comp ? `<div class="arq-aviso-comp">📥 O cliente enviou o comprovante.${SO_LEITURA ? '' : ` <button class="btn btn-primary btn-sm" onclick="arqVer('${comp.id}')">Conferir</button>`}</div>` : ''}${extra ? `<div class="arq-sub">Já inclui: ${esc(extra)}</div>` : ''}${arqChips(l.arquivos)}${SO_LEITURA ? `<div class="arq-chips">${recibo}</div>` : ''}`,
    `${recibo}${l.pago ? '' : `<button class="btn btn-secondary btn-sm" onclick="abrirAdicional('${l.c.id}','${l.ref}')">＋ Valor adicional</button><button class="btn btn-success btn-sm" onclick="openPagamento('${l.c.id}','${l.ref}')">✓ Pago</button>`}`);
}
const arqVazio = (icone, txt) => `<div class="empty" style="padding:28px 16px"><div class="empty-icon">${icone}</div><div class="empty-text">${txt}</div></div>`;
const arqCaixas = l => `<div class="arq-caixas">${l.map(([v, t, cor]) => `<div class="arq-caixa ${cor}"><strong>${v}</strong><span>${t}</span></div>`).join('')}</div>`;
const arqNomeDoc = id => (arqTodos().find(a => a.id === id) || {}).doc_tipo || '';
const arqMesHtml = () => `<div class="arq-mes"><button class="btn btn-secondary btn-icon" onclick="arqMudarMes(-1)" aria-label="Mês anterior">‹</button><strong>${arqRef()}</strong><button class="btn btn-secondary btn-icon" onclick="arqMudarMes(1)" aria-label="Próximo mês">›</button></div>`;
const arqBuscaHtml = () => `<input class="form-input" type="search" id="arq-busca" placeholder="🔎 Procurar cliente por nome ou CNPJ" aria-label="Procurar cliente" value="${esc(arq.busca)}" oninput="arq.busca=this.value;arqAtualizar()" style="margin-bottom:12px">`;
function arqMudarMes(d) { const m = new Date(arq.ano, arq.mes + d, 1); arq.ano = m.getFullYear(); arq.mes = m.getMonth(); renderPage(currentPage); }
function arqAtualizar() { const d = document.getElementById('arq-lista'); if (d) d.innerHTML = arqLista(); }
// ---------- ver o arquivo na tela, sem baixar ----------
const arqVisivel = a => /\.(pdf|png|jpe?g|gif|webp)$/i.test(a.nome || '');
const arqAchar = id => arqTodos().find(x => x.id === id) || arquivosNovos.find(x => x.id === id);
const arqEhComprovante = a => arqComprovante(a) || (a.categoria === 'honorario' && /comprovante/i.test(a.doc_tipo || ''));
let arqUrlVer = '', arqPagando = false;
function arqFecharVer() {
  document.getElementById('modal-ver-arquivo')?.classList.remove('open');
  if (arqUrlVer) { URL.revokeObjectURL(arqUrlVer); arqUrlVer = ''; }
}
async function arqVer(id) {
  const a = arqAchar(id);
  if (!a) return;
  if (!arqVisivel(a)) return arqBaixar(id);
  let ov = document.getElementById('modal-ver-arquivo');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.id = 'modal-ver-arquivo';
    ov.addEventListener('click', e => { if (e.target === ov) arqFecharVer(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) arqFecharVer(); });
    document.body.append(ov);
  }
  arqFecharVer();
  const c = DB.clientes.find(x => x.id === a.cliente_id), comp = arqEhComprovante(a), ref = comp ? arqRefDe(a) : '';
  const aberto = comp && ref && c && !SO_LEITURA && !pagamentoDoMes(c.id, ref), valor = aberto ? honorarioPendente(c, ref).valor : 0;
  ov.innerHTML = `<div class="modal arq-ver-modal" role="dialog" aria-modal="true" aria-labelledby="ver-titulo">
    <div class="modal-header"><div class="modal-title" id="ver-titulo">${comp ? '🧾 Comprovante de pagamento' : '📄 ' + esc(a.nome)}</div><button class="modal-close" aria-label="Fechar" onclick="arqFecharVer()">✕</button></div>
    <div class="modal-body">
      <div class="arq-sub" style="margin-bottom:10px">${c ? `<b>${esc(c.nome)}</b> · ` : ''}${comp && ref ? `Honorário de ${esc(ref)} · ` : ''}${a.origem === 'portal' ? 'Enviado pelo cliente' : 'Guardado'} em ${arqDataHora(a.criado_em)}</div>
      ${comp && c && ref ? (aberto ? `<div class="arq-pagar"><span>Confira se o valor bate com o honorário de <b>${esc(ref)}</b>: <b>${brl(valor)}</b>${textoAdicionais(adicionaisDe(honorarioPendente(c, ref))) ? ` (inclui ${esc(textoAdicionais(adicionaisDe(honorarioPendente(c, ref))))})` : ''}.</span></div>`
        : `<div class="arq-pagar arq-ok">✓ O honorário de ${esc(ref)} já está pago.</div>`) : ''}
      <div class="arq-ver" id="ver-arquivo-corpo"><div class="arq-sub">Abrindo...</div></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="arqBaixar('${a.id}')">⬇ Baixar</button>
      ${aberto ? `<button class="btn btn-secondary" onclick="arqFecharVer();openPagamento('${c.id}','${ref}')">Outra data ou forma</button><button class="btn btn-success" id="ver-pago" onclick="arqConfirmarPago('${c.id}','${ref}','${a.id}')">✓ Pago</button>`
        : `<button class="btn btn-primary" onclick="arqFecharVer()">Fechar</button>`}
    </div></div>`;
  ov.classList.add('open');
  ov.querySelector('.modal-close').focus();
  const { data, error } = await window._supabase.storage.from('documentos').download(a.storage_path);
  const corpo = document.getElementById('ver-arquivo-corpo');
  if (!corpo || !ov.classList.contains('open')) return;
  if (error || !data) { corpo.innerHTML = '<div class="arq-sub">Não foi possível abrir o arquivo. Confira a internet e tente de novo.</div>'; return; }
  const pdf = /\.pdf$/i.test(a.nome);
  arqUrlVer = URL.createObjectURL(pdf ? new Blob([data], { type: 'application/pdf' }) : data);
  corpo.innerHTML = pdf ? `<iframe src="${arqUrlVer}" title="${esc(a.nome)}"></iframe><a class="btn btn-secondary btn-sm" href="${arqUrlVer}" target="_blank" rel="noopener" style="margin-top:8px">↗ Abrir em tela cheia</a>`
    : `<img src="${arqUrlVer}" alt="${esc(a.nome)}">`;
  if (a.portal_novo && !SO_LEITURA && !aberto) marcarArquivosVistos([a.id]);
}
// Um clique: registra o pagamento do mês (PIX, hoje) e o portal do cliente já mostra pago
async function arqConfirmarPago(clienteId, ref, arquivoId) {
  if (arqPagando) return;
  arqPagando = true;
  const b = document.getElementById('ver-pago');
  if (b) { b.disabled = true; b.textContent = 'Salvando...'; }
  try {
    openPagamento(clienteId, ref);
    document.getElementById('fp-forma').value = 'PIX';
    await salvarPagamento();
  } finally { arqPagando = false; }
  if (!pagamentoDoMes(clienteId, ref)) { if (b) { b.disabled = false; b.textContent = '✓ Pago'; } return; }
  arqFecharVer();
  const a = arqAchar(arquivoId);
  if (a && a.portal_novo) marcarArquivosVistos([arquivoId]);
  showToast(`Pago! O cliente já vê ${ref} como pago no portal.`, 'success');
}
async function arqBaixar(id) { const a = arqTodos().find(x => x.id === id); if (a) await downloadArquivo(a.storage_path, a.nome); }
function arqListaClientes() {
  const l = arqOrdenados(), h = new Date();
  return `<div class="card">${l.length ? l.map(c => {
    const v = arqDocsDoCliente(c).filter(d => d.sit === 'vencido').length, falta = arqFaltando(c, h.getFullYear(), h.getMonth()).length;
    return `<button class="arq-linha arq-escolha" onclick="arqAbrirCliente('${c.id}')"><span class="arq-info"><span class="arq-nome">${esc(c.nome)}</span><span class="arq-sub">${esc(c.doc) || 'Sem CPF/CNPJ'}${c.status === 'Ativo' ? '' : ' · ' + esc(c.status)}</span></span>${v ? `<span class="badge badge-red">${arqPlural(v, 'documento vencido', 'documentos vencidos')}</span>` : ''}${falta ? `<span class="badge badge-yellow">falta enviar ${falta}</span>` : ''}<span aria-hidden="true">›</span></button>`;
  }).join('') : arqVazio('🔎', 'Nenhum cliente encontrado.')}</div>`;
}
