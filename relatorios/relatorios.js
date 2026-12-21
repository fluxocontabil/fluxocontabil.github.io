// RELATÓRIOS CONTÁBEIS: mostra tudo o que foi enviado pelo Fluxo Contábil. Só lê: não apaga nem altera nada.
// Usa o dados.js e o arquivo-base.js. Mudou aqui: aumente o número em relatorios.js?v= no index.html.

const SO_LEITURA = true;
const REL_FILTROS = { imposto: ['falta', 'enviado'], movimento: ['falta', 'recebido'], honorario: ['atrasado', 'aberto', 'pago'], documento: ['vencido', 'vencendo', 'emdia', 'livre'], empresa: [] };
const relHtml = { imposto: arqHtmlImposto, movimento: arqHtmlMovimento, honorario: arqHtmlHonorario, documento: arqHtmlDoc, empresa: arqHtmlDoc };

// ---------- entrar e mudar de tela ----------
async function entrarNoApp() {
  const planoOk = await buscarPlano();
  if (planoOk && relBloqueado()) { await mostrarBloqueio(); return; }
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
  const carregou = planoOk && await loadDB();
  if (carregou) await carregarEmpresa();
  if (!carregou || empresaFalhou) { mostrarFalhaCarregar(); return; }
  carregadoEm = Date.now();
  abrirRota();
}
const relBloqueado = () => meuPlano && meuPlano.situacao === 'bloqueada';
async function mostrarBloqueio() {
  try { await window._supabase.auth.signOut({ scope: 'local' }); } catch (e) {}
  carregadoEm = 0;
  DB = { clientes: [], funcionarios: [], pagamentos: [], notas: [], obrigacoes: [], impostosCustom: [], obrigacoesAvulsas: [], clientesXml: [], xmlEnvios: [], entregasImpostos: [], tarefas: [], arquivos: [] };
  document.getElementById('app').style.display = 'none';
  document.getElementById('page-area').innerHTML = '';
  document.getElementById('login-screen').style.display = '';
  document.getElementById('login-bloqueado').style.display = 'flex';
}
// Traz o que foi enviado depois que o app abriu
let carregadoEm = 0, atualizando = false;
async function relAtualizar(avisar) {
  if (atualizando || !carregadoEm) return;
  atualizando = true;
  const b = document.getElementById('btn-atualizar'); b.disabled = true;
  try {
    if (await buscarPlano() && relBloqueado()) return void await mostrarBloqueio();
    if (!await loadDB()) { if (avisar) showToast('Não foi possível atualizar. Confira a internet.', 'error'); return; }
    carregadoEm = Date.now();
    const foco = document.activeElement && document.activeElement.id === 'arq-busca';
    if (foco) arqAtualizar(); else { const a = document.getElementById('page-area'), t = a.scrollTop; renderPage(currentPage); a.scrollTop = t; }
    if (avisar) showToast('Atualizado!', 'success');
  } finally { atualizando = false; b.disabled = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - carregadoEm > 60000) relAtualizar(false); });

// O endereço guarda a tela, então o botão Voltar do celular funciona
function goPage(page) { if (location.hash === '#' + page) abrirRota(); else location.hash = page; }
function abrirRota() {
  if (!carregadoEm) return;
  const r = decodeURIComponent(location.hash.slice(1)) || 'inicio', cli = r.match(/^cliente=([^\/]+)(?:\/(\d{4}))?(?:\/(\w+))?$/);
  const nova = cli ? 'cliente' : r === 'clientes' || ARQ_CATS[r] ? r : 'inicio';
  if (nova !== currentPage) { arq.sit = ''; arq.tipo = ''; }
  if (cli) { arq.cliente = cli[1]; arq.anoCli = +cli[2] || null; arq.cat = ARQ_CATS[cli[3]] ? cli[3] : 'imposto'; }
  currentPage = nova;
  const menu = nova === 'cliente' ? 'clientes' : nova;
  document.querySelectorAll('.nav-btn').forEach(b => { b.classList.toggle('active', b.dataset.p === menu); });
  renderPage(nova);
  document.getElementById('page-area').scrollTop = 0; scrollTo(0, 0);
  closeSidebar();
}
addEventListener('hashchange', abrirRota);
const arqAbrirCliente = id => goPage('cliente=' + id), openClienteDetail = arqAbrirCliente;
function relIr(page, sit) { goPage(page); setTimeout(() => { arq.sit = sit || ''; arq.busca = ''; const h = new Date(); arq.ano = h.getFullYear(); arq.mes = h.getMonth(); renderPage(page); }); }

function renderPage(page) {
  const html = page === 'inicio' ? relInicio() : page === 'clientes' ? relClientes() : page === 'cliente' ? relCliente() : relAba(page);
  document.getElementById('page-area').innerHTML = `<div class="page-fade">${html}</div>`;
}

// ---------- início ----------
function relInicio() {
  const h = new Date(), a = h.getFullYear(), m = h.getMonth(), ref = refMes(a, m), ativos = arqAtivos();
  const imp = ativos.flatMap(c => arqImpostosDoMes(c, a, m)), mov = ativos.map(c => arqMovimentoDoMes(c, a, m)).filter(Boolean), hon = DB.clientes.map(c => arqHonorarioDoMes(c, a, m)).filter(l => l && (l.pago || l.c.status === 'Ativo')), docs = docsVencendo();
  const n = (l, s) => l.filter(x => x.sit === s).length, soma = s => brl(hon.filter(x => x.sit === s).reduce((t, x) => t + x.valor, 0));
  const caixa = (cor, icone, valor, txt, pag, sit, menor) => `<button class="stat-card ${cor} rel-stat" onclick="relIr('${pag}','${sit || ''}')"><span class="stat-icon ${cor}">${icone}</span><span class="stat-value" ${menor ? 'style="font-size:18px"' : ''}>${valor}</span><span class="stat-label">${txt}</span></button>`;
  return `<div style="font-size:20px;font-weight:700;margin-bottom:4px">Início</div>
  <div style="font-size:13px;color:var(--text2);margin-bottom:16px">${h.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
  <div class="stats-grid">
    ${caixa('blue', '👥', DB.clientes.length, 'Clientes', 'clientes')}
    ${caixa('green', '🧾', n(imp, 'enviado'), 'Impostos enviados no mês', 'imposto', 'enviado')}
    ${caixa('red', '⚠', n(imp, 'falta'), 'Impostos faltando', 'imposto', 'falta')}
    ${caixa('teal', '📊', n(mov, 'recebido'), 'Movimentos recebidos', 'movimento', 'recebido')}
    ${caixa('red', '⚠', n(mov, 'falta'), 'Movimentos faltando', 'movimento', 'falta')}
    ${caixa('yellow', '📜', docs.length, 'Documentos vencidos ou vencendo', 'documento', docs.some(d => d.sit === 'vencido') ? 'vencido' : 'vencendo')}
    ${caixa('green', '💰', soma('pago'), 'Honorários recebidos', 'honorario', 'pago', 1)}
    ${caixa('red', '💰', soma('atrasado'), 'Honorários atrasados', 'honorario', 'atrasado', 1)}
  </div>
  <div style="text-align:center;padding:30px 0 12px"><div style="font-size:30px;font-weight:800;letter-spacing:-1px">Relatórios<span style="color:var(--accent2)">Contábeis</span></div><div style="font-size:12px;color:var(--text2);margin-top:4px;letter-spacing:1px;text-transform:uppercase">Resumo de ${ref}</div></div>`;
}

// ---------- clientes ----------
const relTitulo = (t, sub, botao = '') => `<div class="arq-topo"><div><div style="font-size:20px;font-weight:700">${t}</div><div style="font-size:13px;color:var(--text2)">${sub}</div></div>${botao}</div>`;
function relClientes() { return relTitulo('👥 Clientes', 'Toque no cliente para ver tudo dele') + arqBuscaHtml() + `<div id="arq-lista">${arqListaClientes()}</div>`; }
function relAnoCliente(c, ano) {
  return Array.from({ length: 12 }, (_, i) => 11 - i).map(mes => ({ mes, ref: refMes(ano, mes), mov: arqMovimentoDoMes(c, ano, mes), impostos: arqImpostosDoMes(c, ano, mes), hon: arqHonorarioDoMes(c, ano, mes), soltos: arqDoMes(c.id, 'honorario', refMes(ano, mes)) }))
    .map(m => ({ ...m, soltos: m.hon ? [] : m.soltos })).filter(m => m.mov || m.impostos.length || m.hon || m.soltos.length);
}
const relOutros = c => arqTodos().filter(a => a.cliente_id === c.id && !arqCat(a));
// Documento sem mês (alvará, estatuto) aparece no ano em que foi enviado e nos seguintes, enquanto valer
function relDocsAno(c, cat, ano) {
  return arqTodos().filter(a => a.cliente_id === c.id && a.categoria === cat).filter(a => { const env = new Date(a.criado_em).getFullYear(); return env === ano || (env < ano && (!a.validade || +a.validade.slice(0, 4) >= ano)); })
    .sort((a, b) => (a.doc_tipo || a.nome).localeCompare(b.doc_tipo || b.nome) || String(b.criado_em).localeCompare(String(a.criado_em)))
    .map(a => { const dias = a.validade ? diasAte(a.validade) : null; return { c, cat, a, nome: a.doc_tipo || a.nome, dias, anteriores: [], sit: cat === 'empresa' ? 'guardado' : dias === null ? 'livre' : dias < 0 ? 'vencido' : dias <= ARQ_AVISO_DIAS ? 'vencendo' : 'emdia' }; });
}
function relAnosDoCliente(c) {
  const hoje = new Date().getFullYear(), anos = new Set([hoje]), por = x => { const n = parseInt(x, 10); if (n > 1990 && n < 2100) anos.add(n); };
  arqTodos().filter(a => a.cliente_id === c.id).forEach(a => por(arqRefDe(a) ? chaveRef(arqRefDe(a)) : new Date(a.criado_em).getFullYear()));
  [DB.entregasImpostos, DB.pagamentos, DB.xmlEnvios].forEach(l => l.filter(x => x.clienteId === c.id).forEach(x => por(chaveRef(x.ref))));
  mesesSemPagamento(c, () => false).forEach(m => { if (c.honorario > 0) por(m.ano); });
  return [...anos].sort((a, b) => b - a);
}
const relCabecalho = (c, voltar, para, extra = '') => `<div class="arq-barra"><button class="btn btn-secondary btn-sm" onclick="goPage('${para}')">← ${voltar}</button><div class="arq-info"><div style="font-size:18px;font-weight:700">${esc(c.nome)}</div><div class="arq-sub">${esc(c.doc) || 'Sem CPF/CNPJ'} · ${esc(TIPOS_LABEL[c.tipo] || c.tipo)} · ${esc(c.status)}</div></div>${extra}</div>`;
const relFaltaAno = meses => meses.reduce((s, m) => s + m.impostos.filter(l => l.sit === 'falta').length + (m.mov && m.mov.sit === 'falta' ? 1 : 0), 0);
// Primeiro os anos; dentro do ano, as abas
function relCliente() {
  const c = DB.clientes.find(x => x.id === arq.cliente);
  if (!c) return relClientes();
  if (arq.anoCli) return relClienteAno(c, arq.anoCli);
  const dado = (t, v) => v ? `<div><span class="arq-sub">${t}</span><div>${esc(v)}</div></div>` : '', outros = relOutros(c);
  const ano = a => {
    const f = relFaltaAno(relAnoCliente(c, a));
    return `<button class="arq-opcao rel-ano" onclick="goPage('cliente=${c.id}/${a}')"><span class="arq-icone" aria-hidden="true">📁</span><strong>${a}</strong><span class="${f ? 'arq-urgente' : ''}">${f ? `falta enviar ${f}` : 'Ver o ano'}</span></button>`;
  };
  return relCabecalho(c, 'Clientes', 'clientes') + `<div class="card rel-dados">${dado('Responsável', c.responsavel)}${dado('Telefone', c.telefone)}${dado('E-mail', c.email)}${dado('Endereço', c.endereco)}${dado('Honorário', c.honorario > 0 ? `${brl(c.honorario)} · dia ${c.vencimento || '-'}` : '')}</div>
  <div class="section-title">Escolha o ano</div><div class="rel-anos">${relAnosDoCliente(c).map(ano).join('')}</div>
  ${outros.length ? `<div class="section-title" style="margin-top:22px">Outros arquivos das pastas (${outros.length})</div>${arqChips(outros)}` : ''}`;
}
function relClienteAno(c, ano) {
  const cat = arq.cat, v = ARQ_CATS[cat], meses = relAnoCliente(c, ano);
  const porMes = { imposto: m => m.impostos.map(l => arqHtmlImposto(l, false)).join(''), movimento: m => m.mov ? arqHtmlMovimento(m.mov, false) : '', honorario: m => m.hon ? arqHtmlHonorario(m.hon, false) : m.soltos.length ? `<div class="arq-linha"><div class="arq-info"><div class="arq-nome">Arquivos de honorários</div>${arqChips(m.soltos)}</div></div>` : '' }[cat];
  const html = porMes ? meses.map(m => [m.ref, porMes(m)]).filter(x => x[1]).map(([ref, h]) => `<div class="card" style="margin-bottom:12px"><div class="rel-mes">${ref}</div>${h}</div>`).join('')
    : (l => l.length ? `<div class="card">${l.map(d => arqHtmlDoc(d, false)).join('')}</div>` : '')(relDocsAno(c, cat, ano));
  const aba = k => `<button class="tab-btn ${k === cat ? 'active' : ''}" ${k === cat ? 'aria-current="page"' : ''} onclick="location.replace('#cliente=${c.id}/${ano}/${k}')">${ARQ_CATS[k].icone} ${ARQ_CATS[k].nome}</button>`;
  return relCabecalho(c, 'Anos', 'cliente=' + c.id, `<button class="btn btn-secondary btn-sm" onclick="if(!arqGerando){arq.tudo=true;arqGerar('zip')}">🗜️ Baixar o ano todo</button>`) + `<div style="font-size:26px;font-weight:800;letter-spacing:-1px;margin-bottom:10px">${ano}</div>
  <div class="tabs rel-abas">${['imposto', 'movimento', 'honorario', 'documento', 'empresa'].map(aba).join('')}</div>
  ${html ? `<div class="arq-barra"><div class="arq-info"></div>${relBotoes(relMontarCliente(c, ano, cat).arquivos.length)}</div>${html}` : `<div class="card">${arqVazio(v.icone, `Nada em ${ano}.`)}</div>`}`;
}

// ---------- relatórios de cada mês ----------
function relDados(p) {
  const cl = arqOrdenados(), vale = l => l && (l.c.status === 'Ativo' || l.pago || l.entrega || (l.arquivos && l.arquivos.length));
  if (p === 'imposto') return cl.flatMap(c => arqImpostosDoMes(c, arq.ano, arq.mes)).filter(vale);
  if (p === 'movimento') return cl.map(c => arqMovimentoDoMes(c, arq.ano, arq.mes)).filter(vale);
  if (p === 'honorario') return cl.map(c => arqHonorarioDoMes(c, arq.ano, arq.mes)).filter(vale);
  const docs = cl.filter(c => c.status === 'Ativo' || arq.busca).flatMap(c => arqDocsDoCliente(c, p));
  return p === 'documento' ? docs.sort(arqOrdemDoc) : docs;
}
const relMesmoTipo = l => !arq.tipo || normalizarTexto(l.nome).trim() === arq.tipo;
const relFiltrar = l => l.filter(x => (!arq.sit || x.sit === arq.sit) && relMesmoTipo(x));
const relTemArquivo = l => l.some(x => x.a || (x.arquivos && x.arquivos.length));
function relBotoes(zip, assinar) {
  return `<div class="arq-acoes"><button class="btn btn-secondary btn-sm" onclick="arqGerar('pdf')">📄 PDF</button>${assinar ? `<button class="btn btn-secondary btn-sm" onclick="arqGerar('assinar')">✍️ PDF para assinar</button>` : ''}${zip ? `<button class="btn btn-secondary btn-sm" onclick="arqGerar('zip')">🗜️ ZIP com os arquivos</button>` : ''}</div>`;
}
function relAba(p) {
  const v = ARQ_CATS[p];
  return relTitulo(`${v.icone} ${v.nome}`, v.mensal ? 'Relatório do mês, de todos os clientes' : 'Guardados de todos os clientes') + (v.mensal ? arqMesHtml() : '') + arqBuscaHtml() + `<div id="arq-lista">${arqLista()}</div>`;
}
function relFiltro(s) { arq.sit = arq.sit === s ? '' : s; arqAtualizar(); }
function arqLista() {
  if (currentPage === 'clientes') return arqListaClientes();
  const p = currentPage, todas = relDados(p), linhas = relFiltrar(todas);
  const filtros = `<div class="arq-filtros">${REL_FILTROS[p].map(s => `<button class="arq-filtro ${arq.sit === s ? 'on' : ''}" aria-pressed="${arq.sit === s}" onclick="relFiltro('${s}')">${ARQ_SITS[s][0]} <b>${todas.filter(l => l.sit === s && relMesmoTipo(l)).length}</b></button>`).join('')}</div>`;
  let extra = '', selTipo = '';
  if (p === 'imposto' || !ARQ_CATS[p].mensal) {
    const tipos = new Map(todas.map(l => [normalizarTexto(l.nome).trim(), l.nome]));
    if (arq.tipo && !tipos.has(arq.tipo)) tipos.set(arq.tipo, arq.tipo);
    if (tipos.size > 1) selTipo = `<select class="form-input" style="width:auto;max-width:100%" aria-label="Filtrar por tipo" onchange="arq.tipo=this.value;arqAtualizar()"><option value="">${p === 'imposto' ? 'Todos os impostos' : 'Todos os documentos'}</option>${[...tipos].sort((a, b) => a[1].localeCompare(b[1])).map(([k, n]) => `<option value="${esc(k)}" ${arq.tipo === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  }
  if (p === 'honorario') {
    const soma = s => todas.filter(l => l.sit === s).reduce((t, l) => t + l.valor, 0), adic = todas.reduce((t, l) => t + somaAdicionais(l.adicionais), 0);
    extra = arqCaixas([[brl(soma('pago')), 'recebido', 'verde'], [brl(soma('atrasado')), 'atrasado', 'vermelho'], [brl(soma('aberto')), 'a vencer', 'azul'], [brl(adic), 'valores adicionais no mês', '']]);
  }
  const nada = { imposto: `Nenhum imposto em ${arqRef()}.`, movimento: `Nenhum movimento em ${arqRef()}.`, honorario: `Nenhum honorário em ${arqRef()}.`, documento: 'Nenhum alvará ou certidão guardado ainda.', empresa: 'Nenhum documento de empresa guardado ainda.' }[p];
  return `${extra}<div class="arq-barra">${filtros}${selTipo}${linhas.length ? relBotoes(relTemArquivo(linhas), p === 'imposto' || p === 'honorario') : ''}</div>
  <div class="card">${linhas.length ? linhas.map(l => relHtml[p](l)).join('') : arqVazio(ARQ_CATS[p].icone, todas.length ? 'Nada com esse filtro.' : arq.busca ? 'Nada encontrado para essa busca.' : nada)}</div>`;
}

// ---------- PDF e ZIP ----------
const relTab = {
  imposto: (l, porMes) => ({ head: [porMes ? 'Mês' : 'Cliente', 'Imposto', 'Situação', 'Enviado em', 'Valor'], dir: [4], body: l.map(x => [porMes ? x.ref : x.c.nome, x.nome, ARQ_SITS[x.sit][0], x.entrega ? arqEnviadoEm(x) : '-', x.entrega && x.entrega.valor ? brl(x.entrega.valor) : '-']), foot: ['Total dos valores informados', '', '', '', brl(l.reduce((s, x) => s + (Number(x.entrega && x.entrega.valor) || 0), 0))] }),
  movimento: (l, porMes) => ({ head: [porMes ? 'Mês' : 'Cliente', 'Situação', 'Arquivos e envio'], body: l.map(x => [porMes ? x.ref : x.c.nome, ARQ_SITS[x.sit][0], x.arquivos.map(a => `${a.nome} (${arqDataHora(a.criado_em)})`).join(', ') || '-']) }),
  documento: (l, soDele) => ({ head: [...(soDele ? [] : ['Cliente']), 'Documento', 'Enviado em', 'Validade', 'Situação'], body: l.map(x => [...(soDele ? [] : [x.c.nome]), x.nome, arqDataHora(x.a.criado_em), x.a.validade ? arqData(x.a.validade) : 'Não vence', ARQ_SITS[x.sit][0]]) }),
  empresa: (l, soDele) => ({ head: [...(soDele ? [] : ['Cliente']), 'Documento', 'Guardado em'], body: l.map(x => [...(soDele ? [] : [x.c.nome]), x.nome, arqDataHora(x.a.criado_em)]) }),
  honorario: (l, porMes) => {
    const soma = pago => brl(l.filter(x => !!x.pago === pago).reduce((t, x) => t + x.valor, 0));
    return { head: [porMes ? 'Mês' : 'Cliente', 'Vencimento', 'Situação', 'Pago em', 'Adicional incluído', 'Valor'], dir: [5], body: l.map(x => [porMes ? x.ref : x.c.nome, x.due.toLocaleDateString('pt-BR'), ARQ_SITS[x.sit][0], x.pago ? arqPagoEm(x) : '-', textoAdicionais(x.adicionais) || '-', brl(x.valor)]), foot: [`Recebido: ${soma(true)}`, '', '', '', 'Em aberto:', soma(false)] };
  }
};
// Lista para imprimir e o cliente assinar que recebeu
const relTabAssinar = (p, l) => ({ alto: 1, head: ['Cliente', p === 'imposto' ? 'Imposto' : 'Situação', 'Valor', 'Assinatura'], dir: [2], body: l.map(x => [x.c.nome, p === 'imposto' ? x.nome : ARQ_SITS[x.sit][0], p === 'honorario' ? brl(x.valor) : x.entrega && x.entrega.valor ? brl(x.entrega.valor) : '-', '']) });
const REL_NOMES = { imposto: 'Impostos', movimento: 'Movimentos e XML', honorario: 'Honorários', documento: 'Alvarás e certidões', empresa: 'Documentação da empresa' };
const dosMeses = (l, base, pasta) => l.flatMap(x => x.arquivos.map(a => ({ a, em: `${base(x.c)}${pasta}/${chaveRef(x.ref)} ${nomeArquivoLimpo(x.nome === "Movimentos e XML" ? a.nome.replace(/\.[^.]+$/, "") : a.doc_tipo || x.nome)}` })));
const dosDocs = (l, base, pasta) => l.map(x => ({ a: x.a, em: `${base(x.c)}${pasta}/${nomeArquivoLimpo(x.nome)}${x.a.validade ? ` (até ${x.a.validade})` : ''}` }));
// Uma aba do cliente, ou o ano inteiro quando "cat" vem vazio
function relMontarCliente(c, ano, cat) {
  const meses = relAnoCliente(c, ano), raiz = () => '', hon = meses.map(m => m.hon).filter(Boolean), movs = meses.map(m => m.mov).filter(Boolean), imps = meses.flatMap(m => m.impostos);
  const linhas = { movimento: movs, imposto: imps, honorario: hon, documento: relDocsAno(c, 'documento', ano), empresa: relDocsAno(c, 'empresa', ano) };
  const soltos = meses.filter(m => m.soltos.length).map(m => ({ c, ref: m.ref, nome: 'Honorário', arquivos: m.soltos })), cats = cat ? [cat] : Object.keys(linhas);
  return { titulo: c.nome, sub: `${c.doc ? 'CPF/CNPJ ' + c.doc + ' - ' : ''}Ano de ${ano}`, nome: `${cat ? REL_NOMES[cat] : 'Relatório'} ${c.nome} ${ano}`, secoes: cats.map(k => [REL_NOMES[k], relTab[k](linhas[k], true)]),
    arquivos: cats.flatMap(k => ARQ_CATS[k].mensal ? dosMeses(k === 'honorario' ? [...hon, ...soltos] : linhas[k], raiz, REL_NOMES[k]) : dosDocs(linhas[k], raiz, REL_NOMES[k])) };
}
function arqMontar(formato) {
  const tudo = arq.tudo; arq.tudo = false;
  if (currentPage === 'cliente') return relMontarCliente(DB.clientes.find(x => x.id === arq.cliente), arq.anoCli, tudo ? null : arq.cat);
  const p = currentPage, l = relFiltrar(relDados(p)), base = c => (nomeArquivoLimpo(c.nome) || 'Cliente') + '/', mensal = ARQ_CATS[p].mensal;
  const filtro = [arq.sit && ARQ_SITS[arq.sit][0], arq.tipo && l[0] && l[0].nome, arq.busca.trim() && `busca "${arq.busca.trim()}"`].filter(Boolean).join(', ');
  return { titulo: REL_NOMES[p], sub: (mensal ? arqRef() : `Situação em ${new Date().toLocaleDateString('pt-BR')}`) + (filtro ? ` - Só: ${filtro}` : ''), nome: `${REL_NOMES[p]} ${mensal ? arqRef().replace('/', '-') : hojeYmd()}${formato === 'assinar' ? ' para assinar' : ''}`,
    secoes: [['', formato === 'assinar' ? relTabAssinar(p, l) : relTab[p](l)]], arquivos: mensal ? dosMeses(l, base, REL_NOMES[p]) : dosDocs(l, base, REL_NOMES[p]) };
}
function arqPdf(jsPDF, d) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), azul = [26, 94, 170], M = 14;
  let y = 18;
  const txt = (s, tam, cor, estilo) => { doc.setFont('helvetica', estilo || 'normal'); doc.setFontSize(tam); Array.isArray(cor) ? doc.setTextColor(...cor) : doc.setTextColor(cor); const l = doc.splitTextToSize(textoPdf(s), 210 - 2 * M); doc.text(l, M, y); y += l.length * tam * 0.42 + 1.5; };
  if (dadosEmpresa && dadosEmpresa.nome) {
    txt(dadosEmpresa.nome, 13, azul, 'bold');
    const info = [dadosEmpresa.cnpj && 'CNPJ ' + dadosEmpresa.cnpj, dadosEmpresa.telefone && 'Tel. ' + dadosEmpresa.telefone].filter(Boolean).join('  |  ');
    if (info) txt(info, 9, 90);
    doc.setDrawColor(...azul); doc.setLineWidth(0.6); doc.line(M, y, 210 - M, y); y += 9;
  }
  txt(d.titulo, 16, 40, 'bold'); txt(d.sub, 10, 100); y += 2;
  d.secoes.forEach(([nome, t]) => {
    if (nome) { if (y > 255) { doc.addPage(); y = 20; } y += 5; txt(nome, 12, azul, 'bold'); }
    if (!t.body.length) { txt('Nada registrado.', 10, 100); return; }
    const dir = {}; (t.dir || []).forEach(i => { dir[i] = { halign: 'right' }; });
    const cel = (v, i) => ({ content: textoPdf(v), styles: dir[i] || {} });
    doc.autoTable({ startY: y, margin: { left: M, right: M, bottom: 18 }, theme: 'grid', showFoot: 'lastPage', styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, ...(t.alto ? { minCellHeight: 11, valign: 'middle' } : {}) }, headStyles: { fillColor: azul }, footStyles: { fillColor: [232, 240, 254], textColor: 40 }, columnStyles: t.alto ? { ...dir, 3: { cellWidth: 70 } } : dir,
      head: [t.head.map(cel)], body: t.body.map(l => l.map(textoPdf)), foot: t.foot ? [t.foot.map(cel)] : undefined,
      didParseCell: c => { if (c.section === 'body' && t.head[c.column.index] === 'Situação') { const v = c.cell.raw; c.cell.styles.textColor = ['Falta', 'Vencido', 'Atrasado'].includes(v) ? [190, 30, 30] : v === 'Vencendo' ? [160, 100, 0] : [30, 110, 50]; c.cell.styles.fontStyle = 'bold'; } } });
    y = doc.lastAutoTable.finalY + 6;
  });
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) { doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(130); doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')} pelo Relatórios Contábeis`, M, 290); doc.text(`${p}/${n}`, 210 - M, 290, { align: 'right' }); }
  return doc.output('blob');
}
let arqGerando = false;
async function arqGerar(formato) {
  if (arqGerando) return;
  arqGerando = true;
  try {
    const d = arqMontar(formato), nome = nomeArquivoLimpo(d.nome);
    showToast(formato === 'zip' ? `Juntando ${arqPlural(d.arquivos.length, 'arquivo', 'arquivos')}...` : 'Gerando o PDF...', 'info');
    const pdf = arqPdf(await carregarJsPDF(), d);
    if (formato !== 'zip') { baixarArquivo(pdf, nome + '.pdf'); showToast('PDF pronto! Veja na pasta de downloads.', 'success'); return; }
    const zip = new (await carregarJSZip())(), usados = new Set(), faltou = [], fila = [...d.arquivos];
    zip.file('Relatório.pdf', pdf);
    const puxar = async () => {
      for (let x; (x = fila.shift());) {
        const { data, error } = await window._supabase.storage.from('documentos').download(x.a.storage_path);
        if (error || !data) { faltou.push(`${x.em} (${x.a.nome})`); continue; }
        const ext = (x.a.nome.match(/\.[a-z0-9]{1,5}$/i) || [''])[0].toLowerCase();
        let c = x.em + ext;
        for (let i = 2; usados.has(c.toLowerCase()); i++) c = `${x.em} ${i}${ext}`;
        usados.add(c.toLowerCase()); zip.file(c, data);
      }
    };
    await Promise.all([1, 2, 3, 4].map(puxar)); // quatro de cada vez
    if (faltou.length) zip.file('ARQUIVOS QUE NÃO VIERAM.txt', faltou.join('\r\n'));
    baixarArquivo(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), nome + '.zip');
    showToast(faltou.length ? `ZIP pronto, mas ${arqPlural(faltou.length, 'arquivo não veio', 'arquivos não vieram')}. A lista está dentro do ZIP.` : 'ZIP pronto! Veja na pasta de downloads.', faltou.length ? 'warning' : 'success');
  } catch (e) { console.error(e); showToast('Não foi possível gerar. Confira a internet e tente de novo.', 'error'); }
  finally { arqGerando = false; }
}

// ---------- começar ----------
document.addEventListener('DOMContentLoaded', async () => {
  if (localStorage.getItem('fluxo_dark') === 'false') { darkMode = false; document.body.classList.add('light'); document.getElementById('theme-btn').textContent = '🌙 Modo Escuro'; }
  document.getElementById('login-form').addEventListener('submit', e => { e.preventDefault(); doLogin(); });
  const { data: { session } } = await window._supabase.auth.getSession(); // mesmo login do Fluxo Contábil
  if (session) await entrarNoApp();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open')); closeSidebar(); } });
