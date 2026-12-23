// ABA ARQUIVOS DO FLUXO CONTÁBIL: escolhe o cliente e envia. Quem mostra os relatórios é o app Relatórios Contábeis.
// Usa o arquivo-base.js. Mudou aqui: aumente o número em arquivo.js?v= no index.html.

const SO_LEITURA = false;
const ARQ_MAX = 10 * 1024 * 1024;

// ---------- tela ----------
function renderArquivo() {
  const c = arq.cliente && DB.clientes.find(x => x.id === arq.cliente);
  if (!c) {
    arq.cliente = null;
    return `<div class="arq-topo"><div><div style="font-size:20px;font-weight:700">🗂️ Arquivos</div><div style="font-size:13px;color:var(--text2)">Escolha o cliente para enviar</div></div></div>${arqBuscaHtml()}<div id="arq-lista">${arqLista()}</div>`;
  }
  const cat = ARQ_CATS[arq.cat];
  return `<div class="arq-barra"><button class="btn btn-secondary btn-sm" onclick="${cat ? 'arqSecao(null)' : 'arqTrocarCliente()'}">← ${cat ? 'Opções' : 'Outro cliente'}</button><div class="arq-info"><div style="font-size:17px;font-weight:700">${esc(c.nome)}</div><div class="arq-sub">${esc(c.doc) || 'Sem CPF/CNPJ'} · ${esc(TIPOS_LABEL[c.tipo] || c.tipo)}</div></div><div class="arq-acoes"><button class="btn btn-secondary btn-sm" onclick="openClienteDetail('${c.id}')">Abrir ficha</button></div></div>
  ${!cat || cat.mensal ? arqMesHtml() : ''}${cat ? arqSecaoHtml(c) : arqOpcoesHtml(c)}`;
}
function arqLista() { return arqListaClientes(); }
const arqSubirTela = () => { document.getElementById('page-area').scrollTop = 0; scrollTo(0, 0); };
function arqAbrirCliente(id, cat) { arq.cliente = id; arq.cat = cat || null; goPage('arquivo', null); arqSubirTela(); }
function arqTrocarCliente() { arq.cliente = null; arq.cat = null; arq.busca = ''; renderPage('arquivo'); }
function arqSecao(cat) { arq.cat = cat; renderPage('arquivo'); arqSubirTela(); }

function arqOpcoesHtml(c) {
  const falta = arqFaltando(c, arq.ano, arq.mes), docs = arqDocsDoCliente(c), venc = docs.filter(d => d.sit === 'vencido' || d.sit === 'vencendo').length, hon = arqHonorarioDoMes(c, arq.ano, arq.mes);
  const nImp = falta.filter(l => l.tipo).length, temImp = DB.impostosCustom.some(i => i.clienteId === c.id), mov = arqMovimentoDoMes(c, arq.ano, arq.mes);
  const sub = {
    movimento: !mov ? ['Nada no mês'] : mov.sit === 'falta' ? ['Falta enviar', 1] : [mov.arquivos.length ? arqPlural(mov.arquivos.length, 'arquivo', 'arquivos') + ' no mês' : 'Recebido'],
    imposto: nImp ? [`Falta enviar ${nImp}`, 1] : [arqImpostosDoMes(c, arq.ano, arq.mes).length ? 'Tudo enviado' : temImp ? 'Nada neste mês' : 'Sem impostos no cadastro'],
    documento: venc ? [arqPlural(venc, 'precisa renovar', 'precisam renovar'), 1] : [docs.length ? 'Tudo em dia' : 'Nada guardado'],
    honorario: hon ? [`${brl(hon.valor)} · ${ARQ_SITS[hon.sit][0].toLowerCase()}`, hon.sit === 'atrasado'] : ['Nada neste mês'],
    empresa: [arqPlural(arqDocsDoCliente(c, 'empresa').length, 'documento guardado', 'documentos guardados')]
  };
  const botaoFalta = l => `<button class="btn btn-primary btn-sm" onclick="${l.tipo ? `abrirEnviarImposto('${c.id}','${l.impostoId || l.tipo}','${l.ref}')` : `abrirGuardar('movimento','${c.id}',null,'','${l.ref}')`}">📤 ${esc(l.nome)}</button>`;
  const aviso = falta.length ? `<strong>⚠️ Obrigatório em ${arqRef()}: falta enviar ${falta.length}</strong><div class="arq-chips">${falta.map(botaoFalta).join('')}</div>`
    : temImp || mov ? `<strong>✓ Nada faltando em ${arqRef()}</strong>` : `<strong>Este cliente não tem imposto no cadastro, então o app não sabe o que cobrar.</strong><div class="arq-chips"><button class="btn btn-secondary btn-sm" onclick="openClienteDetail('${c.id}','impostos')">Cadastrar impostos</button></div>`;
  return `<div class="arq-aviso ${falta.length || !(temImp || mov) ? '' : 'arq-ok'}">${aviso}</div>
  <div class="section-title">O que você quer enviar?</div>
  <div class="arq-opcoes">${Object.entries(ARQ_CATS).map(([k, v]) => `<button class="arq-opcao" onclick="arqSecao('${k}')"><span class="arq-icone" aria-hidden="true">${v.icone}</span><strong>${v.nome}</strong><span class="${sub[k][1] ? 'arq-urgente' : ''}">${sub[k][0]}</span></button>`).join('')}</div>`;
}
function arqSecaoHtml(c) {
  const cat = arq.cat, ref = arqRef(), v = ARQ_CATS[cat], guardar = (txt, cor = 'btn-primary') => `<button class="btn ${cor}" onclick="abrirGuardar('${cat}','${c.id}',null,'','${v.mensal ? ref : ''}')">${txt}</button>`;
  let botoes, linhas, extra = '';
  if (cat === 'imposto') {
    botoes = `<button class="btn btn-primary" onclick="abrirEnviarImposto('${c.id}',null,'${ref}')">📤 Enviar imposto</button>`;
    linhas = arqImpostosDoMes(c, arq.ano, arq.mes).map(l => arqHtmlImposto(l, false));
  } else if (cat === 'movimento') {
    const m = arqMovimentoDoMes(c, arq.ano, arq.mes);
    botoes = guardar('📤 Enviar movimento ou XML'); linhas = m ? [arqHtmlMovimento(m, false)] : [];
    if (!DB.clientesXml.some(x => x.clienteId === c.id)) extra = `<div class="arq-dica" style="margin-top:12px">O movimento não é obrigatório para este cliente. <button onclick="adicionarClienteXml('${c.id}',arqNomeDe('${c.id}'))">Tornar obrigatório todo mês</button></div>`;
  } else if (cat === 'honorario') {
    const h = arqHonorarioDoMes(c, arq.ano, arq.mes), soltos = h ? [] : arqDoMes(c.id, 'honorario', ref);
    botoes = `<button class="btn btn-primary" onclick="abrirAdicional('${c.id}','${ref}')">＋ Valor adicional</button>${guardar('📎 Guardar comprovante', 'btn-secondary')}`;
    linhas = h ? [arqHtmlHonorario(h, false)] : soltos.length ? [`<div class="arq-linha">${arqChips(soltos)}</div>`] : [];
  } else {
    const docs = arqDocsDoCliente(c, cat).sort(arqOrdemDoc), tem = new Set(docs.map(d => normalizarTexto(d.nome).trim())), faltam = v.tipos.filter(n => !tem.has(normalizarTexto(n)));
    botoes = guardar(cat === 'empresa' ? '📤 Enviar documento' : '📤 Enviar alvará ou certidão'); linhas = docs.map(d => arqHtmlDoc(d, false));
    if (faltam.length) extra = `<div class="section-title" style="margin-top:18px">Ainda não enviados</div><div class="arq-chips">${faltam.map(n => `<button class="btn btn-secondary btn-sm" onclick="abrirGuardar('${cat}','${c.id}',null,'${n}')">+ ${n}</button>`).join('')}</div>`;
  }
  return `<div class="arq-barra"><div class="arq-info" style="font-size:16px;font-weight:700">${v.icone} ${v.nome}</div><div class="arq-acoes">${botoes}</div></div><div class="card">${linhas.join('') || arqVazio(v.icone, v.mensal ? `Nada em ${ref}.` : 'Nada enviado ainda.')}</div>${extra}`;
}
const arqNomeDe = id => (DB.clientes.find(c => c.id === id) || {}).nome || '';

// ---------- guardar ----------
async function arqPasta(clienteId, categoria) {
  const cfg = ARQ_CATS[categoria], sb = window._supabase;
  const { data, error } = await sb.from('pastas').select('*').eq('cliente_id', clienteId).eq('nome', cfg.pasta).order('criado_em', { ascending: true }).limit(1);
  if (error) throw error;
  if (data.length) return data[0];
  const nova = await sb.from('pastas').insert({ cliente_id: clienteId, nome: cfg.pasta, portal: cfg.portal }).select().single();
  if (nova.error) throw nova.error;
  return nova.data;
}
function arqConferirArquivos(lista, cat) {
  for (const f of lista) {
    if (!ARQ_CATS[cat].ext.test(f.name)) return `“${esc(f.name)}” não é um tipo de arquivo aceito aqui.`;
    if (f.size > ARQ_MAX) return `“${esc(f.name)}” é muito grande. O máximo é 10 MB.`;
    if (!f.size) return `“${esc(f.name)}” está vazio.`;
  }
  return '';
}
// Sobe os arquivos na pasta certa. Se um falhar, para e diz quantos já ficaram guardados.
async function arqSubir(clienteId, categoria, lista, campos) {
  const pasta = await arqPasta(clienteId, categoria), sb = window._supabase;
  for (const [i, f] of lista.entries()) {
    const caminho = `${clienteId}/${pasta.id}/${Date.now()}_${i}_${f.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)}`;
    const up = await sb.storage.from('documentos').upload(caminho, f);
    if (up.error) throw Object.assign(up.error, { guardados: i });
    const { data, error } = await sb.from('arquivos').insert({ pasta_id: pasta.id, cliente_id: clienteId, nome: f.name, tamanho: f.size, tipo: f.type, storage_path: caminho, categoria, ...campos }).select().single();
    if (error) { await sb.storage.from('documentos').remove([caminho]); throw Object.assign(error, { guardados: i }); }
    (DB.arquivos ||= []).push(data);
  }
  return pasta;
}
function arqErro(e) { return e && ['PGRST204', '42703', '23514'].includes(e.code) ? 'Essa parte ainda não foi ligada no banco.' : 'Confira a internet e tente de novo.'; }
function arqExcluir(id) {
  const a = arqTodos().find(x => x.id === id);
  if (!a) return;
  customConfirm(`Excluir “${a.nome}”? Não dá para desfazer.`, 'Excluir arquivo').then(async ok => {
    if (!ok) return;
    const st = await window._supabase.storage.from('documentos').remove([a.storage_path]);
    const { error } = st.error ? st : await window._supabase.from('arquivos').delete().eq('id', id);
    if (error) { showToast('Não foi possível excluir. Confira a internet e tente de novo.', 'error'); return; }
    arqEsquecer(x => x.id === id);
    showToast('Arquivo excluído', 'info');
    updateBadges(); renderPage(currentPage);
  });
}
// Tira da memória o que foi apagado no banco
function arqEsquecer(quais) { DB.arquivos = arqTodos().filter(a => !quais(a)); arquivosNovos = arquivosNovos.filter(a => !quais(a)); }
const arqOpcoesCliente = id => '<option value="">Escolha o cliente</option>' + DB.clientes.filter(c => c.status === 'Ativo' || c.id === id).sort((a, b) => a.nome.localeCompare(b.nome)).map(c => `<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('');
function arqOcupado(botao, sim, txt) { const b = document.getElementById(botao); b.disabled = sim; b.textContent = sim ? 'Guardando...' : txt; }

// ---------- enviar imposto ----------
function abrirEnviarImposto(clienteId, qual, ref) {
  const hoje = new Date(), refs = Array.from({ length: 13 }, (_, n) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1); return refMes(d.getFullYear(), d.getMonth()); });
  const padrao = ref || (currentPage === 'arquivo' && arq.cliente && refs.includes(arqRef()) ? arqRef() : refs[0]);
  if (!refs.includes(padrao)) refs.push(padrao);
  const $ = id => document.getElementById(id);
  $('ce-cliente').innerHTML = arqOpcoesCliente(clienteId);
  $('ce-ref').innerHTML = refs.map(r => `<option ${r === padrao ? 'selected' : ''}>${r}</option>`).join('');
  $('ce-data').value = hojeYmd(); $('ce-valor').value = ''; $('ce-obs').value = ''; $('ce-arquivos').value = '';
  arqOcupado('ce-salvar', false, '');
  envTrocarCliente(qual);
  openModal('modal-confirmar-entrega');
}
function envTrocarCliente(qual) {
  const c = DB.clientes.find(x => x.id === document.getElementById('ce-cliente').value), sel = document.getElementById('ce-imposto');
  const l = c ? DB.impostosCustom.filter(i => i.clienteId === c.id).sort((a, b) => (a.nome || '').localeCompare(b.nome || '')) : [], geral = c && arqTipoGeral(c);
  const ops = l.map(i => [i.id, i.nome]);
  if (geral && (!l.length || qual === geral)) ops.push([geral, 'Todos os impostos do mês']);
  sel.innerHTML = (ops.length === 1 ? '' : `<option value="">${c ? 'Escolha o imposto' : 'Escolha o cliente primeiro'}</option>`) + ops.map(([v, n]) => `<option value="${v}" ${v === qual ? 'selected' : ''}>${esc(n)}</option>`).join('');
  document.getElementById('ce-sem-imposto').innerHTML = !c ? '' : `${l.length ? 'Não achou o imposto?' : 'Este cliente ainda não tem impostos no cadastro.'} <button type="button" onclick="closeModal('modal-confirmar-entrega');openClienteDetail('${c.id}','impostos')">Cadastrar imposto</button>`;
  envSituacao();
}
function envEscolha() {
  const v = id => document.getElementById(id).value, clienteId = v('ce-cliente'), q = v('ce-imposto'), ref = v('ce-ref');
  if (!clienteId || !q) return null;
  const i = DB.impostosCustom.find(x => x.id === q), tipo = i ? tipoEntregaImposto(i) : q;
  const feitas = i ? entregasDoImposto(i, ref) : DB.entregasImpostos.filter(e => e.clienteId === clienteId && e.tipo === tipo && chaveRef(e.ref) === chaveRef(ref));
  return { clienteId, ref, tipo, nome: i ? i.nome : 'Todos os impostos do mês', entrega: feitas[0] || null };
}
// Já enviado: só falta guardar o PDF
function envSituacao() {
  const e = envEscolha(), feito = e && e.entrega, av = document.getElementById('ce-ja');
  document.getElementById('ce-novo').style.display = feito ? 'none' : 'flex';
  av.style.display = feito ? '' : 'none';
  if (feito) av.textContent = `Já marcado como enviado em ${arqData(feito.entregueEm)}. Aqui você só guarda o PDF.`;
  document.getElementById('ce-salvar').textContent = feito ? 'Guardar PDF' : '✓ Marcar como enviado';
}
// Aviso no celular do cliente que ligou os avisos no portal. Se falhar, o envio do imposto continua valendo.
async function avisarCliente(clienteId, entregaId) {
  const c = DB.clientes.find(x => x.id === clienteId);
  if (!c || !c.portal_token || !entregaId) return;
  try {
    const { data, error } = await window._supabase.functions.invoke('avisos', { body: { entrega: entregaId } });
    if (error) throw error;
    if (data && data.enviados) showToast(`🔔 Aviso enviado para o celular: ${esc(c.nome)}.`, 'success');
  } catch (e) { console.error('aviso', e); }
}
async function salvarEnvioImposto() {
  const $ = id => document.getElementById(id), e = envEscolha(), lista = [...$('ce-arquivos').files];
  if ($('ce-salvar').disabled) return;
  if (!$('ce-cliente').value) return showToast('Escolha o cliente', 'error');
  if (!e) return showToast('Escolha o imposto', 'error');
  if (e.entrega && !lista.length) return showToast('Escolha o PDF para guardar', 'error');
  if (!e.entrega && !$('ce-data').value) return showToast('Informe a data do envio', 'error');
  const problema = arqConferirArquivos(lista, 'imposto');
  if (problema) return showToast(problema, 'error');
  arqOcupado('ce-salvar', true);
  try {
    // Primeiro marca o envio: se o PDF falhar, tentar de novo só guarda o PDF, sem marcar duas vezes
    let entregaId = e.entrega && e.entrega.id;
    if (!e.entrega && !(entregaId = await gravarEntrega(e.clienteId, e.ref, e.tipo, $('ce-data').value, parseFloat($('ce-valor').value) || null, $('ce-obs').value.trim()))) return;
    let pasta = null;
    try { if (lista.length) pasta = await arqSubir(e.clienteId, 'imposto', lista, { doc_tipo: e.nome, ref: e.ref, entrega_tipo: e.tipo }); }
    catch (x) {
      console.error(x);
      showToast(`O imposto está marcado como enviado, mas ${x.guardados ? `só ${x.guardados} de ${lista.length} arquivos foram guardados` : 'o PDF não foi guardado'}. ${arqErro(x)}`, 'error');
      if (x.guardados) $('ce-arquivos').value = '';
      avisarCliente(e.clienteId, entregaId);
      updateBadges(); renderPage(currentPage); return;
    }
    closeModal('modal-confirmar-entrega');
    showToast(lista.length ? `Enviado: ${esc(e.nome)}.${pasta.portal ? ' O cliente já vê no portal.' : ''}` : `${esc(e.nome)} marcado como enviado!`, 'success');
    updateBadges(); renderPage(currentPage);
    avisarCliente(e.clienteId, entregaId);
  } finally { arqOcupado('ce-salvar', false, ''); envSituacao(); }
}

// ---------- guardar movimento, alvará, comprovante ou documento da empresa ----------
let gdCat = 'documento';
function abrirGuardar(cat, clienteId, id, tipo, ref) {
  const $ = x => document.getElementById(x), v = ARQ_CATS[cat], a = id && arqTodos().find(x => x.id === id), h = new Date();
  gdCat = cat;
  $('gd-titulo').textContent = `${v.icone} ${a ? 'Corrigir' : 'Enviar'}: ${v.nome}`;
  $('gd-id').value = a ? a.id : '';
  $('gd-cliente').innerHTML = arqOpcoesCliente(clienteId); $('gd-cliente').disabled = !!a;
  $('gd-tipos').innerHTML = [...new Set([...v.tipos, ...arqTodos().filter(x => x.categoria === cat).map(x => x.doc_tipo).filter(Boolean)])].map(n => `<option value="${esc(n)}">`).join('');
  $('gd-tipo').placeholder = 'Ex: ' + v.tipos[0]; $('gd-tipo').value = a ? a.doc_tipo || '' : tipo || '';
  // Do mês que vem até um ano atrás
  const refs = Array.from({ length: 14 }, (_, n) => { const d = new Date(h.getFullYear(), h.getMonth() + 1 - n, 1); return refMes(d.getFullYear(), d.getMonth()); }), sel = ref || refs[1];
  if (!refs.includes(sel)) refs.push(sel);
  $('gd-ref').innerHTML = refs.map(r => `<option ${r === sel ? 'selected' : ''}>${r}</option>`).join('');
  $('gd-ref-linha').style.display = v.mensal ? '' : 'none'; $('gd-validade-linha').style.display = cat === 'documento' ? '' : 'none';
  $('gd-validade').value = a ? a.validade || '' : ''; $('gd-sem').checked = !!a && !a.validade; $('gd-validade').disabled = $('gd-sem').checked;
  $('gd-arquivo').value = ''; $('gd-arquivo-linha').style.display = a ? 'none' : '';
  $('gd-arquivo').accept = cat === 'movimento' ? '.pdf,.xml,.zip,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.csv,.txt,.ofx' : cat === 'documento' ? '.pdf,.jpg,.jpeg,.png' : '.pdf,.jpg,.jpeg,.png,.doc,.docx';
  $('gd-dica').textContent = cat === 'movimento' ? 'PDF, XML, ZIP, planilha ou foto, até 10 MB cada. Pode escolher vários.' : 'PDF ou foto, até 10 MB. Pode escolher mais de um.';
  arqOcupado('gd-salvar', false, a ? 'Guardar' : '📤 Enviar');
  openModal('modal-guardar-doc');
}
async function salvarDocumento() {
  const $ = x => document.getElementById(x), cat = gdCat, v = ARQ_CATS[cat], id = $('gd-id').value, clienteId = $('gd-cliente').value, tipo = $('gd-tipo').value.trim(), lista = [...$('gd-arquivo').files];
  const validade = cat !== 'documento' || $('gd-sem').checked ? null : $('gd-validade').value, ref = v.mensal ? $('gd-ref').value : null;
  if ($('gd-salvar').disabled) return;
  if (!clienteId) return showToast('Escolha o cliente', 'error');
  if (!tipo) return showToast('Diga qual é o documento', 'error');
  if (validade === '') return showToast('Informe a validade ou marque “Não vence”', 'error');
  if (!id && !lista.length) return showToast('Escolha o arquivo', 'error');
  const problema = arqConferirArquivos(lista, cat);
  if (problema) return showToast(problema, 'error');
  arqOcupado('gd-salvar', true);
  try {
    if (id) {
      const { data, error } = await window._supabase.from('arquivos').update({ doc_tipo: tipo, validade }).eq('id', id).select().single();
      if (error) throw error;
      Object.assign(arqTodos().find(a => a.id === id), data);
    } else await arqSubir(clienteId, cat, lista, { doc_tipo: tipo, validade, ref });
    if (cat === 'movimento') await arqMarcarXmlRecebido(clienteId, ref);
    closeModal('modal-guardar-doc');
    const venceu = validade && diasAte(validade) < 0;
    showToast(venceu ? `Guardado: ${esc(tipo)}. Atenção: já está vencido.` : `${id ? 'Guardado' : 'Enviado'}: ${esc(tipo)}${lista.length > 1 ? ` (${lista.length} arquivos)` : ''}`, venceu ? 'warning' : 'success');
    updateBadges(); renderPage(currentPage);
  } catch (x) {
    console.error(x);
    if (x.guardados) { $('gd-arquivo').value = ''; renderPage(currentPage); }
    showToast(`${x.guardados ? `Só ${x.guardados} de ${lista.length} arquivos foram enviados.` : 'Não foi possível enviar.'} ${arqErro(x)}`, 'error');
  } finally { arqOcupado('gd-salvar', false, id ? 'Guardar' : '📤 Enviar'); }
}
// Cliente da lista "Cobrar XML": o movimento guardado já marca o mês como recebido
async function arqMarcarXmlRecebido(clienteId, ref) {
  if (!DB.clientesXml.some(x => x.clienteId === clienteId) || DB.xmlEnvios.some(e => e.clienteId === clienteId && chaveRef(e.ref) === chaveRef(ref))) return;
  const { data: u } = await window._supabase.auth.getUser();
  const { data, error } = await window._supabase.from('xml_envios').insert({ usuario_id: u.user.id, cliente_id: clienteId, ref, recebido_em: hojeYmd() }).select().single();
  if (error) { console.error(error); return; } // o arquivo já está guardado e a aba já mostra como recebido
  DB.xmlEnvios.push({ id: data.id, clienteId, ref: data.ref, recebidoEm: data.recebido_em });
}

// ---------- valor adicional do honorário ----------
function abrirAdicional(clienteId, ref) {
  const $ = x => document.getElementById(x), c = DB.clientes.find(x => x.id === clienteId), h = new Date();
  if (!c) return;
  // Do mês atual até dois para frente; outro mês só quando veio da tela dele
  const refs = [0, 1, 2].map(n => { const d = new Date(h.getFullYear(), h.getMonth() + n, 1); return refMes(d.getFullYear(), d.getMonth()); });
  if (ref && !refs.includes(ref)) refs.unshift(ref);
  const livres = refs.filter(r => !pagamentoDoMes(clienteId, r)), sel = livres.includes(ref) ? ref : livres[0];
  if (!livres.length) return showToast('Os próximos meses deste cliente já estão pagos', 'error');
  $('ad-cliente').value = clienteId; $('ad-nome-cliente').textContent = c.nome;
  $('ad-ref').innerHTML = refs.map(r => `<option value="${r}" ${r === sel ? 'selected' : ''} ${livres.includes(r) ? '' : 'disabled'}>${r}${livres.includes(r) ? '' : ' (já pago)'}</option>`).join('');
  $('ad-nome').value = ''; $('ad-valor').value = '';
  adicionalResumo(); arqOcupado('ad-salvar', false, '＋ Adicionar');
  openModal('modal-adicional');
}
function adicionalDados() {
  const v = id => document.getElementById(id).value, c = DB.clientes.find(x => x.id === v('ad-cliente')), ref = v('ad-ref');
  const aberto = DB.pagamentos.find(p => p.clienteId === c.id && pagamentoPendente(p) && chaveRef(p.ref) === chaveRef(ref)), lista = adicionaisDe(aberto);
  return { c, ref, aberto, lista, base: aberto ? aberto.valor - somaAdicionais(lista) : honorarioBase(c, ref) };
}
function adicionalResumo() {
  const { base, lista } = adicionalDados(), novo = parseFloat(document.getElementById('ad-valor').value) || 0, linha = (a, b, c = '') => `<div class="ad-linha ${c}"><span>${a}</span><span>${b}</span></div>`;
  document.getElementById('ad-resumo').innerHTML = linha('Honorário do mês', brl(base)) + lista.map((a, i) => linha(esc(a.nome), `${brl(a.valor)} <button type="button" class="ad-tirar" onclick="tirarAdicional(${i})" aria-label="Tirar ${esc(a.nome)}">✕</button>`)).join('')
    + (novo > 0 ? linha(esc(document.getElementById('ad-nome').value.trim()) || 'Novo adicional', brl(novo)) : '') + linha('Total a cobrar', brl(base + somaAdicionais(lista) + novo), 'ad-total');
}
async function gravarAdicionais(d, lista) {
  const sb = window._supabase.from('honorarios'), valor = Math.round((d.base + somaAdicionais(lista)) * 100) / 100;
  if (!lista.length && d.aberto && !d.aberto.descricao) { // linha criada só por causa do adicional
    const { error } = await sb.delete().eq('id', d.aberto.id);
    if (error) throw error;
    DB.pagamentos = DB.pagamentos.filter(p => p.id !== d.aberto.id); return;
  }
  const campos = { valor, valor_liquido: valor, adicionais: lista };
  const { data, error } = d.aberto ? await sb.update(campos).eq('id', d.aberto.id).select().single()
    : await sb.insert({ ...campos, cliente_id: d.c.id, referencia: d.ref, data_pgto: hojeYmd(), forma: 'Em Aberto' }).select().single();
  if (error) throw error;
  DB.pagamentos = [...DB.pagamentos.filter(p => p.id !== data.id), mapPagamento(data)];
}
async function salvarAdicional() {
  const $ = x => document.getElementById(x), nome = $('ad-nome').value.trim(), valor = Math.round((parseFloat($('ad-valor').value) || 0) * 100) / 100;
  if ($('ad-salvar').disabled) return;
  if (!nome) return showToast('Diga do que é o valor, por exemplo: Contrato', 'error');
  if (!(valor > 0)) return showToast('Informe o valor', 'error');
  arqOcupado('ad-salvar', true);
  try {
    const d = adicionalDados();
    await gravarAdicionais(d, [...d.lista, { nome, valor }]);
    closeModal('modal-adicional');
    showToast(`${esc(nome)} de ${brl(valor)} somado ao honorário de ${d.ref}`, 'success');
    updateBadges(); renderPage(currentPage);
  } catch (e) { console.error(e); showToast('Não foi possível guardar. ' + arqErro(e), 'error'); }
  finally { arqOcupado('ad-salvar', false, '＋ Adicionar'); }
}
async function tirarAdicional(i) {
  if (document.getElementById('ad-salvar').disabled) return;
  arqOcupado('ad-salvar', true);
  try {
    const d = adicionalDados(), saiu = d.lista[i];
    await gravarAdicionais(d, d.lista.filter((_, n) => n !== i));
    showToast(`${esc(saiu.nome)} retirado`, 'info'); updateBadges(); renderPage(currentPage);
  } catch (e) { console.error(e); showToast('Não foi possível retirar. ' + arqErro(e), 'error'); }
  finally { arqOcupado('ad-salvar', false, '＋ Adicionar'); adicionalResumo(); }
}

// ---------- alertas ----------
function cartaoDocsVencendo() {
  const l = docsVencendo();
  if (!l.length) return '';
  return `<div class="card" style="margin-bottom:14px;border-left:3px solid var(--red)"><div class="card-header"><div class="card-title">📜 Alvarás e certidões vencidos ou vencendo (${l.length})</div></div><div class="card-body" style="padding:8px">${l.map(d => `<div class="alert-item"><div class="alert-dot" style="background:${d.dias < 0 ? 'var(--red)' : 'var(--yellow)'}"></div><div class="alert-info"><div class="alert-title">${esc(d.c.nome)} — ${esc(d.nome)}</div><div class="alert-sub">${arqValidade(d)}</div></div><button class="btn btn-secondary btn-sm" onclick="arqAbrirCliente('${d.c.id}','documento')">Ver</button></div>`).join('')}</div></div>`;
}
