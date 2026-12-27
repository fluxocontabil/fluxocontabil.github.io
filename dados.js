// Usado pelo Fluxo Contábil (index.html) e pelo Relatórios Contábeis (relatorios/index.html).
// Mudou aqui: aumente o número em dados.js?v= nas duas páginas.

const SUPABASE_URL = "https://udawfwynbenufpjmcqvp.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVkYXdmd3luYmVudWZwam1jcXZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzNzk4MDYsImV4cCI6MjA5MTk1NTgwNn0.6zQXCHzSVo1mQJiD9yBk-RL7GKWCdHaSrRd_Pb1JdNk";
window._supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const TIPOS_LABEL = {MEI:'MEI',SN:'ME',LP:'Lucro Presumido',Igreja:'Igreja',Associação:'Associação',PF:'Pessoa Física'};
const TIPOS_CLASS = {MEI:'tipo-mei badge',SN:'tipo-sn badge',LP:'tipo-lp badge',Igreja:'tipo-igreja badge',Associação:'tipo-assoc badge',PF:'tipo-pf badge'};
let DB = {clientes:[],funcionarios:[],pagamentos:[],notas:[],obrigacoes:[],impostosCustom:[]};
let currentPage = 'dashboard';
let darkMode = true;
let meuPlano = null; // situação e limite que o Controle Fluxo Contábil guarda para este escritório
let _confirmResolve = null;
const INICIO_HISTORICO_IMPOSTOS = { ano: 2026, mes: 11 }; // dezembro/2026
let dadosEmpresa = null;
let empresaFalhou = false;
let tarefasTabelaOk = true;
let arquivosNovos = []; // enviados pelo portal e ainda não vistos

// Busca a tabela inteira, de 1000 em 1000 (o Supabase devolve no máximo 1000 linhas por vez).
// Se der erro, lança: tela com dados faltando é pior do que aviso de falha.
async function buscarTudo(tabela, ordem) {
  const TAM = 1000;
  const linhas = [];
  while (true) {
    let q = window._supabase.from(tabela).select('*');
    if (ordem) q = q.order(ordem, { ascending: true });
    const { data, error } = await q.order('id', { ascending: true }).range(linhas.length, linhas.length + TAM - 1);
    if (error) throw error;
    linhas.push(...(data || []));
    if (!data || data.length < TAM) return linhas;
  }
}

function mapPedido(p) {
  return { id: p.id, clienteId: p.cliente_id, titulo: p.titulo, ref: p.ref || '', obs: p.obs || '', prazo: p.prazo || '', criadoEm: p.criado_em, vistoEm: p.visto_em || null, recebidoEm: p.recebido_em || null };
}

function mapEntrega(x) {
  return { id: x.id, clienteId: x.cliente_id, ref: x.ref, tipo: x.tipo, entregueEm: x.entregue_em, valor: x.valor ?? null, obs: x.obs || '', registradoEm: x.registrado_em || null, vistoEm: x.cliente_viu_em || null, acompanha: !!x.acompanha_visto };
}

function mapPagamento(h) {
  return {
    ...h, clienteId: h.cliente_id,
    ref: h.referencia, data: h.data_pgto,
    valorLiquido: h.valor_liquido,
    descricao: h.descricao || null,
    statusPagto: h.status_pagto || null,
    saidas: h.saidas ? (typeof h.saidas === 'string' ? JSON.parse(h.saidas) : h.saidas) : []
  };
}

function mapTarefa(t) {
  return {
    id: t.id, titulo: t.titulo, clienteId: t.cliente_id,
    responsavel: t.responsavel || '', prazo: t.prazo,
    prioridade: t.prioridade || 'normal', status: t.status || 'a_fazer',
    repetir: t.repetir || 'nao', obs: t.obs || '',
    concluidaEm: t.concluida_em, criadoEm: t.criado_em
  };
}

// Converte a linha do banco no formato usado pelas telas (doc = CPF/CNPJ)
function mapCliente(c) {
  return {
    ...c, doc: c.cpf_cnpj || '',
    honorario: parseFloat(c.honorario) || 0,
    vencimento: parseInt(c.vencimento) || 10
  };
}

// Devolve true se carregou tudo e false se alguma parte falhou
async function loadDB() {
  try {
    let tarefasOk = true;
    const buscarTarefas = buscarTudo('tarefas', 'prazo').catch(e => {
      // Só aceita seguir sem tarefas quando a tabela ainda não foi criada
      if (e.code === '42P01' || e.code === 'PGRST205') { tarefasOk = false; return []; }
      throw e;
    });
    // Pedidos de documento: a tabela pode ainda não existir no banco
    const buscarPedidos = buscarTudo('pedidos_documentos').catch(e => { if (e.code === '42P01' || e.code === 'PGRST205') return []; throw e; });
    const [clientes, impostos, funcionarios, honorarios, notas, avulsas, clientesXml, xmlEnvios, entregas, arquivos, tarefas, pedidos] = await Promise.all([
      buscarTudo('clientes', 'nome'), buscarTudo('impostos'), buscarTudo('funcionarios'), buscarTudo('honorarios'),
      buscarTudo('notas'), buscarTudo('obrigacoes_avulsas', 'data_limite'), buscarTudo('clientes_xml'),
      buscarTudo('xml_envios'), buscarTudo('entregas_impostos'), buscarTudo('arquivos'), buscarTarefas, buscarPedidos
    ]);
    DB = {
      clientes: clientes.map(mapCliente),
      impostosCustom: impostos.map(i => ({
        ...i, clienteId: i.cliente_id, nome: i.nome_imposto,
        diaEmissao: i.dia_emissao, dataEntrega: i.data_entrega,
        dataVencimento: i.data_vencimento, tipo: 'custom',
        valorImposto: i.valor_imposto || null
      })),
      funcionarios: funcionarios.map(f => ({
        ...f, clienteId: f.cliente_id, admissao: f.data_admissao, demissao: f.data_demissao || ''
      })),
      pagamentos: honorarios.map(mapPagamento),
      notas: notas.map(n => ({ ...n, clienteId: n.cliente_id, data: n.criado_em })),
      obrigacoes: [],
      obrigacoesAvulsas: avulsas.map(a => ({
        id: a.id, descricao: a.descricao,
        clienteId: a.cliente_id, data: a.data_limite,
        prioridade: a.prioridade, obs: a.obs,
        concluida: a.concluida, criadoEm: a.criado_em
      })),
      clientesXml: clientesXml.map(x => ({ id: x.id, clienteId: x.cliente_id })),
      xmlEnvios: xmlEnvios.map(x => ({ id: x.id, clienteId: x.cliente_id, ref: x.ref, recebidoEm: x.recebido_em })),
      entregasImpostos: entregas.map(mapEntrega),
      arquivos,
      pedidos: pedidos.map(mapPedido),
      tarefas: tarefas.map(mapTarefa)
    };
    tarefasTabelaOk = tarefasOk;
    return true;
  } catch(e) {
    console.error('Erro ao carregar dados:', e);
    return false;
  }
}

function mostrarFalhaCarregar() {
  if (document.getElementById('falha-carregar')) return;
  const div = document.createElement('div');
  div.id = 'falha-carregar';
  div.style.cssText = 'position:fixed;inset:0;z-index:9999;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:24px';
  div.innerHTML = `<div style="max-width:380px;text-align:center">
    <div style="font-size:40px;margin-bottom:12px">📡</div>
    <div style="font-size:18px;font-weight:700;margin-bottom:8px">Não foi possível carregar seus dados</div>
    <div style="font-size:14px;color:var(--text2);line-height:1.6;margin-bottom:20px">Confira a internet e tente de novo. Nada foi perdido: seus dados continuam guardados.</div>
    <button class="btn btn-primary" onclick="location.reload()">Tentar de novo</button>
  </div>`;
  document.body.appendChild(div);
}

// Abre o sistema depois do login (ou ao voltar com o login ainda ativo)
async function buscarPlano() {
  const { data, error } = await window._supabase.rpc('meu_plano');
  // Função ainda não criada no banco: segue como era antes
  if (error && (error.code === 'PGRST202' || error.code === '42883')) return true;
  if (error) return false;
  meuPlano = data;
  return true;
}

function customConfirm(msg, title='Confirmar exclusão') {
  return new Promise(resolve => {
    _confirmResolve = resolve;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-msg').textContent = msg;
    document.getElementById('modal-confirm').classList.add('open');
  });
}

function confirmResolve(val) {
  document.getElementById('modal-confirm').classList.remove('open');
  if (_confirmResolve) { _confirmResolve(val); _confirmResolve = null; }
}

async function doLogin() {
  const email = document.getElementById('login-user').value.trim();
  const senha = document.getElementById('login-pass').value;
  if (!email || !senha) { showToast('Preencha email e senha','error'); return; }
  
  const { data, error } = await window._supabase.auth.signInWithPassword({
    email: email,
    password: senha
  });

  if (error) {
    // Verifica se é usuário banido/bloqueado
    if (error.message && (error.message.includes('banned') || error.message.includes('disabled') || error.message.includes('not allowed'))) {
      document.getElementById('login-bloqueado').style.display = 'flex';
      // Anima o botão do WhatsApp
      const waBtn = document.getElementById('wa-login-btn');
      if (waBtn) {
        waBtn.style.animation = 'waPulse 1s ease infinite';
      }
    } else {
      showToast('Email ou senha incorretos','error');
    }
    return;
  }

  await entrarNoApp();
}

function doLogout() {
  customConfirm('Deseja sair do sistema?', 'Sair').then(async ok => {
    if (!ok) return;
    try { await window._supabase.auth.signOut({ scope: 'local' }); } catch(e) {}
    // Sem internet o signOut pode falhar: apaga o login deste aparelho de qualquer jeito
    const projeto = new URL(SUPABASE_URL).hostname.split('.')[0];
    try {
      Object.keys(localStorage).filter(k => k.startsWith(`sb-${projeto}-auth-token`)).forEach(k => localStorage.removeItem(k));
    } catch(e) {}
    location.reload(); // tira da memória os dados que estavam na tela
  });
}

function togglePassVis(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (inp.type === 'password') {
    inp.type = 'text';
    btn.innerHTML = `<svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" stroke-width="1.8"/><line x1="1" y1="1" x2="23" y2="23" stroke-width="1.8"/></svg>`;
  } else {
    inp.type = 'password';
    btn.innerHTML = `<svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke-width="1.8"/><circle cx="12" cy="12" r="3" stroke-width="1.8"/></svg>`;
  }
}

function openModal(id) { document.getElementById(id).classList.add('open'); }

function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('overlay');
  sb.classList.toggle('open');
  ov.style.display = sb.classList.contains('open') ? 'block' : 'none';
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').style.display = 'none';
}

function toggleTheme() {
  darkMode = !darkMode;
  document.body.classList.toggle('light', !darkMode);
  document.getElementById('theme-btn').textContent = darkMode ? '☀️ Modo Claro' : '🌙 Modo Escuro';
  localStorage.setItem('fluxo_dark', darkMode);
}

function showToast(msg, type='info') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type==='success'?'✓':type==='error'?'✕':type==='warning'?'⚠':'ℹ';
  t.innerHTML = `<span style="font-size:15px">${icon}</span> ${msg}`;
  document.getElementById('toast-container').appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

function globalSearch(q) {
  const box = document.getElementById('search-results');
  const trimmed = q.trim();
  if (!trimmed) { box.classList.remove('show'); box.innerHTML = ''; return; }
  const lower = trimmed.toLowerCase();
  const digits = trimmed.replace(/\D/g,'');
  const res = DB.clientes.filter(c => {
    const nome = (c.nome||'').toLowerCase();
    const doc = (c.doc||c.cpf_cnpj||'').replace(/\D/g,'');
    const resp = (c.responsavel||'').toLowerCase();
    return nome.includes(lower) || resp.includes(lower) || (digits && doc.includes(digits));
  }).slice(0,8);
  if (!res.length) {
    box.innerHTML = '<div style="padding:14px 16px;color:var(--text3);font-size:13px;text-align:center">Nenhum cliente encontrado</div>';
    box.classList.add('show');
    return;
  }
  box.innerHTML = res.map(c => `<div class="search-result-item" onmousedown="event.preventDefault();openClienteDetail('${c.id}');document.getElementById('global-search').value='';hideSearchResults()">
    <div style="width:34px;height:34px;border-radius:50%;background:var(--accent-glow);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--accent2);flex-shrink:0">${(c.nome||'??').substring(0,2).toUpperCase()}</div>
    <div style="min-width:0"><div class="sr-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.nome}</div><div class="sr-doc">${c.doc||c.cpf_cnpj||''} · <span class="badge ${TIPOS_CLASS[c.tipo]||''}" style="font-size:10px;padding:1px 6px">${c.tipo||''}</span></div></div>
  </div>`).join('');
  box.classList.add('show');
}

function showSearchResults() {
  const val = document.getElementById('global-search').value;
  if (val.trim()) globalSearch(val);
}

function hideSearchResults() {
  document.getElementById('search-results').classList.remove('show');
}

function soDigitos(s) { return String(s || '').replace(/\D/g, ''); }

function diasAte(ymd) {
  const h = new Date(); h.setHours(0,0,0,0);
  const d = new Date(ymd + 'T00:00:00');
  return Math.round((d - h) / 86400000);
}

async function carregarEmpresa() {
  const { data, error } = await window._supabase.from('empresas').select('*').limit(1).maybeSingle();
  empresaFalhou = !!error;
  if (!error) dadosEmpresa = data || null;
  atualizarUserCard();
  return dadosEmpresa;
}

function atualizarUserCard() {
  const nomeEl = document.getElementById('user-card-nome');
  const subEl = document.getElementById('user-card-sub');
  const avatarEl = document.getElementById('user-avatar-initials');
  if (!nomeEl) return;
  if (dadosEmpresa && dadosEmpresa.nome) {
    const initials = dadosEmpresa.nome.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase();
    nomeEl.textContent = dadosEmpresa.nome;
    subEl.textContent = dadosEmpresa.cnpj || 'Contabilidade';
    avatarEl.textContent = initials;
    avatarEl.style.fontSize = '13px';
  } else {
    nomeEl.textContent = 'Configurar Empresa';
    subEl.textContent = 'Clique para cadastrar';
    avatarEl.textContent = '⚠️';
    avatarEl.style.fontSize = '16px';
  }
}

function ehParcelamento(imposto) { return (imposto.nome||'').toLowerCase().includes('parcelamento'); }

function tipoEntregaImposto(imposto) { return (ehParcelamento(imposto) ? 'parc-' : 'imp-') + imposto.id; }

// Registros que marcam este imposto como entregue no mês
function entregasDoImposto(imposto, ref) {
  const doMes = DB.entregasImpostos.filter(e => e.clienteId===imposto.clienteId && e.ref===ref);
  const lista = doMes.filter(e => e.tipo===tipoEntregaImposto(imposto));
  if (!ehParcelamento(imposto)) {
    const cliente = DB.clientes.find(c => c.id===imposto.clienteId);
    const geral = cliente && ({ MEI: 'mei', SN: 'me' })[cliente.tipo];
    if (geral) lista.push(...doMes.filter(e => e.tipo===geral).map(e => ({ ...e, geral: true })));
  }
  // Entrega marcada na versão antiga, guardada no próprio cadastro do imposto
  if (imposto.entregue && imposto.dataEntrega) {
    const d = new Date(imposto.dataEntrega + 'T12:00');
    if (refMes(d.getFullYear(), d.getMonth())===ref) lista.push({ id: null, antiga: true, entregueEm: imposto.dataEntrega, valor: imposto.valorImposto || null, obs: '' });
  }
  return lista;
}

function entregaDoImposto(imposto, ref) { return entregasDoImposto(imposto, ref)[0] || null; }

// Meses sem entrega, do início do histórico até o mês atual (mais antigo primeiro)
function mesesPendentesImposto(imposto) {
  const hoje = new Date();
  const cliente = DB.clientes.find(c => c.id===imposto.clienteId);
  let m = new Date(INICIO_HISTORICO_IMPOSTOS.ano, INICIO_HISTORICO_IMPOSTOS.mes, 1);
  [imposto.criado_em, cliente && cliente.criado_em].filter(Boolean).forEach(x => {
    const d = new Date(x), ini = new Date(d.getFullYear(), d.getMonth(), 1);
    if (ini > m) m = ini;
  });
  const atual = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  if (m > atual) m = atual;
  const lista = [];
  for (; m <= atual; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const ref = refMes(m.getFullYear(), m.getMonth());
    if (!entregaDoImposto(imposto, ref)) lista.push({ ano: m.getFullYear(), mes: m.getMonth(), ref });
  }
  return lista;
}

function nomeEntrega(e) {
  if (e.tipo==='mei' || e.tipo==='me') return 'Todos os impostos do mês';
  const imposto = DB.impostosCustom.find(i => e.tipo==='imp-'+i.id || e.tipo==='parc-'+i.id);
  return imposto ? imposto.nome : 'Imposto excluído do cadastro';
}

function pagamentoDoMes(clienteId, ref) {
  const k = chaveRef(ref);
  return DB.pagamentos.find(p => p.clienteId===clienteId && p.forma !== 'Em Aberto' && chaveRef(p.ref)===k);
}

// Linha "Em Aberto" já lançada para o mês, ou uma montada só para o recibo (nada é gravado)
function honorarioPendente(c, ref) {
  const k = chaveRef(ref);
  return DB.pagamentos.find(p => p.clienteId === c.id && pagamentoPendente(p) && chaveRef(p.ref) === k)
    || { id: String(c.id).slice(-4) + k.replace('-', '').slice(-4), clienteId: c.id, ref, valor: c.honorario || 0, saidas: [], forma: 'Em Aberto', data: hojeYmd() };
}

// Quanto o cliente deve no mês, já com os valores adicionais
function valorHonorario(c, ref) { return Number(honorarioPendente(c, ref).valor) || 0; }
function valorMeses(c, meses) { return meses.reduce((s, m) => s + valorHonorario(c, m.ref), 0); }
// Honorário sem adicional: zero se o cliente ainda não era cobrado naquele mês
function honorarioBase(c, ref) {
  const h = new Date(), futuro = chaveRef(ref) > chaveRef(refMes(h.getFullYear(), h.getMonth()));
  return futuro || mesesSemPagamento(c, () => false).some(m => m.ref === ref) ? c.honorario || 0 : 0;
}

// Recibo do mês: sai como PAGO se já foi pago, senão como PENDENTE
function reciboDoMes(clienteId, ref) {
  const c = DB.clientes.find(x => x.id === clienteId);
  if (!c) return;
  const p = pagamentoDoMes(clienteId, ref) || honorarioPendente(c, ref);
  if (!(p.valor > 0)) { showToast('Cadastre o valor do honorário deste cliente primeiro', 'error'); return; }
  gerarRecibo(p, clienteId);
}

function gerarRecibo(pagamentoId, clienteId) {
  const p = typeof pagamentoId === 'object' ? pagamentoId : DB.pagamentos.find(x => x.id===pagamentoId);
  const c = DB.clientes.find(x => x.id===clienteId);
  if (!p || !c) { showToast('Dados não encontrados','error'); return; }
  const janela = window.open('', '_blank');
  if (!janela) { showToast('O navegador bloqueou a janela do recibo. Libere os pop-ups deste site.', 'error'); return; }
  janela.document.write(htmlRecibo(p, c, dadosEmpresa, true));
  janela.document.close();
}

// ---------- Baixar o faturamento em PDF ou ZIP ----------
function carregarScript(src) {
  return new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok; s.onerror = () => { s.remove(); falha(new Error('sem internet para carregar o gerador')); };
    document.head.appendChild(s);
  });
}

async function carregarJsPDF() {
  if (!window.jspdf) await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if (!window.jspdf.jsPDF.API.autoTable) await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  return window.jspdf.jsPDF;
}

async function carregarJSZip() {
  if (window.JSZip) return window.JSZip;
  await new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    s.onload = ok; s.onerror = () => falha(new Error('não foi possível carregar o leitor de ZIP (sem internet?)'));
    document.head.appendChild(s);
  });
  return window.JSZip;
}

function baixarArquivo(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Tira só o que o Windows não aceita em nome de arquivo
function nomeArquivoLimpo(s) { return String(s).replace(/[\\\/:*?"<>|\x00-\x1f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/[. ]+$/, ''); }

// A letra padrão do PDF só tem os caracteres do português e vizinhos
function textoPdf(s) { return String(s ?? '').replace(/\u00a0/g, ' ').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa1-\xff]/g, ''); }

async function downloadArquivo(storagePath, nome) {
  const { data, error } = await window._supabase.storage.from('documentos').download(storagePath);
  if (error) { showToast('Erro ao baixar: ' + error.message,'error'); return; }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.click();
  URL.revokeObjectURL(url);
}

