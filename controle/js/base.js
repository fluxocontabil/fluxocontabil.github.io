// Ligação com o banco, login, janelas e avisos na tela (veio do Fluxo Painel).
window.BASE = (() => {
'use strict';
const CFG = window.APP_CONFIG || {};
const PAINEL = document.body.classList.contains('e-painel'); // qual dos dois aplicativos é este
const RELAT = document.body.dataset.app === 'relatorios'; // Fluxo Relatórios (gerente e dono)
const ENCOM = document.body.dataset.app === 'encomendas'; // Fluxo Encomendas (receber e fazer pedidos)
const NO_PC = ['localhost', '127.0.0.1'].includes(location.hostname);
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hojeISO = (soma = 0) => { const d = new Date(); d.setDate(d.getDate() + soma); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = s => { const n = parseFloat(String(s ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isNaN(n) ? null : n; };

// Campos de dinheiro: a vírgula e os centavos ficam sempre na tela. Digitou 1 → 1,00; 12 → 12,00.
// Apertou vírgula (ou ponto) → o cursor pula para os centavos, e o que digitar entra no lugar dos zeros.
const DINHEIRO = 'input[inputmode="decimal"]:not([data-vq]):not([name="qtd"])';
const valorCheio = v => { const n = numero(v); return n == null ? '' : n.toFixed(2).replace('.', ','); };
document.addEventListener('focusin', e => {
  const el = e.target; if (!el.matches?.(DINHEIRO)) return;
  if (el.value) el.value = valorCheio(el.value);
  const v = el.antes = el.value; if (v) setTimeout(() => { if (document.activeElement === el && el.value === v) el.select(); }, 0); // já vem marcado: digitar troca o valor
});
document.addEventListener('input', e => {
  const el = e.target; if (!el.matches?.(DINHEIRO)) return;
  const antes = el.antes || '', por = (v, c) => { el.value = el.antes = v; if (document.activeElement === el) el.setSelectionRange(c, c); };
  if (/Paste|Drop|Replacement/.test(e.inputType || '')) { const v = valorCheio(el.value); return por(v, v.length); }
  let v = el.value, c = el.selectionStart ?? v.length;
  const junto = v.slice(0, c).replace(/\./g, ',').replace(/[^\d,]/g, ''); v = junto + v.slice(c).replace(/\./g, ',').replace(/[^\d,]/g, ''); c = junto.length;
  const partes = v.split(',');
  if (partes.length > 2) return por(antes, antes.indexOf(',') + 1); // vírgula de novo: só vai para os centavos
  let reais = partes[0], cents = partes[1] ?? '', noCent = partes.length === 2 && c > reais.length, k = c - reais.length - 1;
  if (partes.length === 1 && /^delete/.test(e.inputType || '') && antes.replace(',', '') === v && antes !== v) { cents = v.slice(c); reais = v.slice(0, Math.max(0, c - 1)); c = reais.length; } // apagou a vírgula: apaga o número antes dela
  if (noCent && cents.length > 2) { cents = cents.slice(0, k) + cents.slice(k + 1); k = Math.min(k, 2); }
  cents = cents.slice(0, 2).padEnd(2, '0');
  const zeros = reais.length - reais.replace(/^0+(?=\d)/, '').length; reais = reais.slice(zeros).slice(0, 8);
  if (!reais && !Number(cents) && !noCent) return por('', 0);
  if (!reais) { reais = '0'; if (!noCent) c = 0; }
  por(`${reais},${cents}`, noCent ? reais.length + 1 + k : Math.min(Math.max(0, c - zeros), reais.length));
}, true);

// Olhinho nos campos de senha: toca para ver (ou esconder) o que digitou. Vale para todo campo de senha que aparecer.
const OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_FECHADO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';
function olhinhos() {
  document.querySelectorAll('input[type="password"]:not([data-olho])').forEach(i => {
    i.dataset.olho = '1';
    const caixa = document.createElement('span'); caixa.className = 'com-olho'; i.replaceWith(caixa); caixa.append(i);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'olho'; b.innerHTML = OLHO; b.setAttribute('aria-label', 'Mostrar senha');
    b.onclick = e => {
      e.preventDefault(); const ver = i.type === 'password'; i.type = ver ? 'text' : 'password';
      b.innerHTML = ver ? OLHO_FECHADO : OLHO; b.setAttribute('aria-label', ver ? 'Esconder senha' : 'Mostrar senha'); i.focus();
    };
    caixa.append(b);
  });
}
new MutationObserver(olhinhos).observe(document.body, { childList: true, subtree: true });

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// Na internet, sem configuração ou sem a biblioteca, devolve null e o app mostra "tentar de novo".
// O modo de teste só existe no computador: um celular nunca abre vazio achando que está funcionando.
async function ligar() {
  if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY) return window.supabase ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { storageKey: 'controle-fluxo-contabil' } }) : null;
  return null;
}
function semConexao(msg) {
  document.body.innerHTML = `<div class="sem-conexao"><div style="font-size:56px">📶</div><h2>Não consegui carregar o app</h2>
    <p>${esc(msg || 'Confira a sua internet e toque no botão. Seus dados estão guardados, nada foi perdido.')}</p>
    <button class="bt laranja" id="tentar-de-novo">Tentar de novo</button></div>`;
  document.getElementById("tentar-de-novo").onclick = () => location.reload();
  if (!msg) setTimeout(() => location.reload(), 15000);
}
function toast(msg, tipo = '') {
  const t = $('#toast'); t.textContent = msg; t.className = tipo; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
}
const aoFechar = [];
function abrirModal(html) { $('#modal-caixa').innerHTML = html; $('#modal').hidden = false; }
// Janela de confirmação do Fluxo (no lugar da janela do navegador). Responde true/false; com "campo", responde o texto digitado ou null.
function perguntar({ icone = '❓', titulo, texto = '', sim = 'Sim', nao = 'Voltar', perigo = false, campo }) {
  return new Promise(responder => {
    const d = document.createElement('dialog'); d.className = `pergunta${perigo ? ' perigo' : ''}`; d.setAttribute('aria-labelledby', 'pergunta-t');
    d.innerHTML = `<form class="form" novalidate><div class="pg-icone" aria-hidden="true">${esc(icone)}</div><h2 id="pergunta-t">${esc(titulo)}</h2>${texto ? `<p>${esc(texto)}</p>` : ''}
      ${campo ? `<label>${esc(campo.rotulo)}<input name="valor" type="${campo.tipo || 'text'}" autocomplete="${campo.tipo === 'password' ? 'new-password' : 'off'}"></label><p class="pg-erro" role="alert"></p>` : ''}
      <div class="pg-botoes"><button type="button" class="bt claro" data-nao>${esc(nao)}</button><button type="submit" class="bt" data-sim>${esc(sim)}</button></div></form>`;
    const f = d.querySelector('form'); let resposta = campo ? null : false;
    d.addEventListener('keydown', e => e.stopPropagation()); // o Esc daqui não fecha a janela que está por baixo
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-nao]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); responder(resposta); });
    f.onsubmit = e => {
      e.preventDefault();
      if (campo) { const v = f.valor.value, erro = campo.conferir?.(v); if (erro) { d.querySelector('.pg-erro').textContent = erro; return f.valor.focus(); } resposta = v; } else resposta = true;
      d.close();
    };
    document.body.append(d); olhinhos(); d.showModal(); (campo ? f.valor : d.querySelector(perigo ? '[data-nao]' : '[data-sim]')).focus();
  });
}
// Campo obrigatório vazio: mostra a mensagem do Fluxo no lugar do balãozinho do navegador.
let avisouCampo = false;
document.addEventListener('invalid', e => {
  e.preventDefault(); const c = e.target; c.classList.add('falta'); c.addEventListener('input', () => c.classList.remove('falta'), { once: true });
  if (avisouCampo) return;
  avisouCampo = true; setTimeout(() => { avisouCampo = false; });
  const nome = [...(c.labels?.[0]?.childNodes || [])].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).find(Boolean);
  toast(c.validity.valueMissing ? (nome ? `Falta preencher: ${nome}` : 'Falta preencher um campo.') : `${nome ? nome + ': ' : ''}${c.validationMessage}`, 'erro'); c.focus();
}, true);
function fecharModal() { $('#modal').hidden = true; $('#modal-caixa').innerHTML = ''; aoFechar.forEach(f => f()); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-fechar]')) fecharModal(); });

// Nas lojas a pessoa entra com código da empresa + nome de usuário + senha. Por baixo vira um "e-mail" que não existe.
const normalizar = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const emailInterno = usuario => `${normalizar(usuario)}@fluxo.invalid`; // o nome de usuário é único no app inteiro (não repete entre empresas)
const usuarioDe = email => /[@.]fluxo\.invalid$/.test(email || '') ? email.split('@')[0] : email;
function telaLogin(sb, entrou, erro, voltar) {
  const testes = (sb.TESTE || []).filter(([e]) => e.startsWith('admin@') === PAINEL);
  $('#app').innerHTML = `
    <div class="entrada"><svg class="ondas" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 C70 40 140 60 210 120 S340 190 400 100 V300 H0Z"/><path d="M0 180 C80 110 150 130 220 180 S340 240 400 160 V300 H0Z"/><path d="M0 235 C80 180 160 190 230 230 S350 275 400 220 V300 H0Z"/></svg>
    <div class="login">
      <div class="nome-app"><img class="logo-app" src="icones/${PAINEL ? 'controle' : RELAT ? 'relatorios' : ENCOM ? 'encomendas' : 'icone'}-192.png" alt=""><h1>${PAINEL ? 'Controle Fluxo Contábil' : RELAT ? 'Fluxo Relatórios' : ENCOM ? 'Fluxo Encomendas' : esc(CFG.NOME)}</h1></div><p class="complemento">${PAINEL ? 'Seus escritórios e pagamentos' : RELAT ? 'Relatórios e cancelamentos' : ENCOM ? 'Receber e fazer pedidos' : esc(CFG.COMPLEMENTO)}</p>
      <form id="form-login" class="form">
${PAINEL ? `<p class="entre">Entre com o seu e-mail e a sua senha</p>
        <label>E-mail<input name="email" type="email" autocomplete="username" required></label>` : `<p class="entre">Entre com o seu nome de usuário e a sua senha</p>
        <label>Usuário<input name="email" autocomplete="username" autocapitalize="none" required placeholder="Seu nome de usuário"></label>
        <p class="miudo">Dono da empresa: pode entrar com o e-mail.</p>`}
        <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
        ${erro ? `<p class="aviso vermelho">${esc(erro)}</p>` : ''}
        <button class="bt grande" type="submit">Entrar</button>
      </form>
      ${voltar ? '<button class="bt claro largo voltar-areas" id="voltar-areas">← Voltar</button>' : ''}
      ${sb.TESTE ? `<details class="form teste"><summary>Contas de teste</summary>${testes.map(([e, n]) => `<button class="bt claro largo" data-teste="${esc(e)}">${esc(n)}</button>`).join('')}<a class="miudo trocar" href="${PAINEL ? 'index.html' : 'painel.html'}">${PAINEL ? 'Ver o app dos clientes' : 'Ver o seu painel'}</a></details>` : ''}
    </div></div>`;
  const entrar = async (email, password) => {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (!error) return entrou();
    telaLogin(sb, entrou, /invalid login/i.test(error.message) ? (PAINEL ? 'E-mail ou senha incorretos.' : 'Usuário ou senha incorretos.') : 'Não consegui entrar. Confira a internet e tente de novo.', voltar);
  };
  $('#form-login').onsubmit = e => {
    e.preventDefault(); const f = e.target, u = f.email.value.trim();
    let email = u;
    if (!PAINEL && !u.includes('@')) {
      email = emailInterno(u);
    }
    f.querySelector('[type=submit]').disabled = true; entrar(email.toLowerCase(), f.senha.value);
  };
  document.querySelectorAll('[data-teste]').forEach(b => b.onclick = () => entrar(b.dataset.teste, sb.SENHA));
  if (voltar) $('#voltar-areas').onclick = voltar;
}
// Dados públicos da empresa na Receita Federal. Tenta o CNPJ.ws (traz a inscrição estadual) e, se falhar, a BrasilAPI. Os dois são grátis. Devolve null se não achar.
async function pegarJson(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(t); }
}
async function buscarCnpj(cnpj) {
  const n = String(cnpj || '').replace(/\D/g, ''); if (n.length !== 14) return null;
  const c = (s, l = 60) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, l);
  const rua = (tipo, nome) => { tipo = c(tipo); nome = c(nome); return c(tipo && !nome.toUpperCase().includes(tipo.toUpperCase()) ? `${tipo} ${nome}` : nome); };
  const w = await pegarJson(`https://publica.cnpj.ws/cnpj/${n}`), e = w?.estabelecimento;
  if (e) {
    const ie = (e.inscricoes_estaduais || []).find(i => i.ativo && i.estado?.sigla === e.estado?.sigla);
    return { nome: c(w.razao_social), fantasia: c(e.nome_fantasia), cep: c(e.cep).replace(/\D/g, ''), rua: rua(e.tipo_logradouro, e.logradouro), numero: c(e.numero, 10), complemento: c(e.complemento),
      bairro: c(e.bairro), cidade: c(e.cidade?.nome), uf: c(e.estado?.sigla, 2), email: c(e.email, 80).toLowerCase(), ie: c(ie?.inscricao_estadual, 14), situacao: c(e.situacao_cadastral).toUpperCase() };
  }
  const d = await pegarJson(`https://brasilapi.com.br/api/cnpj/v1/${n}`); if (!d) return null;
  return { nome: c(d.razao_social), fantasia: c(d.nome_fantasia), cep: c(d.cep).replace(/\D/g, ''), rua: rua(d.descricao_tipo_de_logradouro, d.logradouro), numero: c(d.numero, 10), complemento: c(d.complemento),
    bairro: c(d.bairro), cidade: c(d.municipio), uf: c(d.uf, 2), email: c(d.email, 80).toLowerCase(), ie: '', situacao: c(d.descricao_situacao_cadastral).toUpperCase() };
}
// Cria login, troca senha, remove pessoa (função de servidor "acessos")
async function acessos(sb, corpo) {
  const r = ok(await sb.functions.invoke('escritorios', { body: corpo }));
  if (r?.erro) throw new Error(r.erro);
  return r;
}
return { CFG, $, esc, buscarCnpj, normalizar, emailInterno, usuarioDe, pad, hojeISO, brl, numero, ok, ligar, semConexao, toast, abrirModal, fecharModal, perguntar, aoFechar, telaLogin, acessos };
})();
