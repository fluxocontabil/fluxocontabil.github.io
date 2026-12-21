// Usado pelo Fluxo Contábil (index.html) e pelo portal do cliente (cliente/index.html).
// Mudou aqui: aumente o número em comum.js?v= nas duas páginas.

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function normalizarTexto(t) {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function ymdLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function hojeYmd() { return ymdLocal(new Date()); }
function brl(v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2}); }
// "Dezembro/2026", "dez/2026" e "12/2026" são o mesmo mês
function chaveRef(ref) {
  const s = normalizarTexto(String(ref || '')).trim();
  const m = s.match(/^([a-z]{3,}|\d{1,2})\s*(?:\/|-|\s|de\s)\s*(\d{4}|\d{2})$/);
  if (!m) return s;
  const mes = /^\d/.test(m[1]) ? +m[1] : MESES.findIndex(n => normalizarTexto(n).startsWith(m[1])) + 1;
  if (mes < 1 || mes > 12) return s;
  return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${String(mes).padStart(2,'0')}`;
}
function refMes(ano, mes) { return MESES[mes] + '/' + ano; }
// Dia dentro do mês (dia 31 em fevereiro vira o último dia)
function dataNoMes(ano, mes, dia) { return new Date(ano, mes, Math.min(dia, new Date(ano, mes + 1, 0).getDate())); }
// Honorário lançado ou montado na hora, mas ainda não pago
function pagamentoPendente(p) { return p.statusPagto === 'atrasado' || p.forma === 'Em Aberto'; }
function vencimentoDaRef(c, ref) {
  const m = chaveRef(ref).match(/^(\d{4})-(\d{2})$/);
  return m ? dataNoMes(+m[1], +m[2] - 1, c.vencimento || 10).toLocaleDateString('pt-BR') : '—';
}
// Valores adicionais do honorário: contrato, declaração... O "valor" do mês já inclui a soma deles
function adicionaisDe(p) {
  let l = p && p.adicionais;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = null; } }
  return Array.isArray(l) ? l.filter(a => a && Number(a.valor) > 0).map(a => ({ nome: String(a.nome || 'Adicional'), valor: Number(a.valor) })) : [];
}
function somaAdicionais(l) { return Math.round(l.reduce((s, a) => s + a.valor, 0) * 100) / 100; }
function textoAdicionais(l) { return l.map(a => `${a.nome} ${brl(a.valor)}`).join(', '); }
// Bloco "Pague com PIX" que sai no recibo, quando o cliente tem chave PIX cadastrada
function tipoChavePix(chave) {
  const k = String(chave || '').trim();
  const dig = k.replace(/\D/g, '');
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k)) return 'E-mail';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return 'Chave aleatória';
  if (/^\+/.test(k) || (/^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/.test(k) && !/^\d{11}$/.test(k))) return 'Telefone';
  if (dig.length === 14 && !/[a-z]/i.test(k)) return 'CNPJ';
  if (dig.length === 11 && !/[a-z]/i.test(k)) return 'CPF ou telefone';
  return 'Chave';
}
function blocoPixRecibo(c, emp) {
  // Chave do cliente tem prioridade; se não tiver, usa a do escritório (Minha Empresa)
  const chave = ((c && c.chave_pix) || (emp && emp.chave_pix) || '').trim();
  if (!chave) return '';
  const seguro = chave.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  return `<div style="display:flex;align-items:center;gap:16px;background:#effaf6;border:2px dashed #32bcad;border-radius:12px;padding:16px 20px;margin:0 0 24px;page-break-inside:avoid">
    <div style="width:46px;height:46px;border-radius:12px;background:#32bcad;display:flex;align-items:center;justify-content:center;flex-shrink:0">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linejoin="round"><path d="M12 2.5l4.2 4.2-4.2 4.2-4.2-4.2zM12 13.1l4.2 4.2-4.2 4.2-4.2-4.2zM6.7 7.8l4.2 4.2-4.2 4.2-4.2-4.2zM17.3 7.8l4.2 4.2-4.2 4.2-4.2-4.2z"/></svg>
    </div>
    <div style="flex:1;min-width:0">
      <div style="font-size:10px;font-weight:700;color:#1f8f82;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Pague com PIX · ${tipoChavePix(chave)}</div>
      <div style="font-size:18px;font-weight:800;color:#0f3d38;font-family:Consolas,monospace;word-break:break-all;user-select:all">${seguro}</div>
      <div style="font-size:11px;color:#4d6f6a;margin-top:4px">Abra o app do seu banco, escolha <b>PIX → Pagar com chave</b> e cole a chave acima.</div>
    </div>
  </div>`;
}
// Página do recibo: PENDENTE enquanto não foi pago, PAGO depois. Todo texto entra protegido.
function htmlRecibo(pagamento, clienteOriginal, empOriginal, imprimir) {
  const limpar = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, typeof v === 'string' ? esc(v) : v]));
  const p = { ...limpar(pagamento), saidas: (pagamento.saidas || []).map(limpar) };
  const extras = adicionaisDe(pagamento).map(limpar);
  const c = limpar(clienteOriginal), emp = empOriginal ? limpar(empOriginal) : null;
  const pendente = pagamentoPendente(p);
  const vencimento = vencimentoDaRef(c, p.ref);
  const numRecibo = p.id.slice(-8).toUpperCase();
  const dataEmissao = new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
  const dataPgto = new Date(p.data+'T12:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
  const valorExtenso = (v) => {
    // Formata valor por extenso simplificado
    const reais = Math.floor(v);
    const cents = Math.round((v - reais) * 100);
    const unidades = ['','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
    const dezenas = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
    const centenas = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
    const toWords = (n) => {
      if (n === 0) return '';
      if (n < 20) return unidades[n];
      if (n < 100) return dezenas[Math.floor(n/10)] + (n%10 ? ' e ' + unidades[n%10] : '');
      if (n === 100) return 'cem';
      if (n < 1000) return centenas[Math.floor(n/100)] + (n%100 ? ' e ' + toWords(n%100) : '');
      if (n < 1000000) { const m = Math.floor(n/1000); return (m===1?'mil':toWords(m)+' mil') + (n%1000 ? ' e ' + toWords(n%1000) : ''); }
      return n.toString();
    };
    let ext = toWords(reais) + (reais===1?' real':' reais');
    if (cents > 0) ext += ' e ' + toWords(cents) + (cents===1?' centavo':' centavos');
    return ext.charAt(0).toUpperCase() + ext.slice(1);
  };

  return `<!DOCTYPE html><html lang="pt-BR"><head>
<meta charset="UTF-8"><title>Recibo Nº ${numRecibo}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{font-family:'Segoe UI',Arial,sans-serif;background:#f0f2f5;min-height:100vh;display:flex;justify-content:center;align-items:flex-start;padding:30px;}
  .page{width:760px;background:white;border-radius:4px;box-shadow:0 2px 20px rgba(0,0,0,0.15);overflow:hidden;}
  /* TOPO AZUL */
  .topo{background:#1a5eaa;padding:0;}
  .topo-inner{display:flex;justify-content:space-between;align-items:stretch;}
  .topo-empresa{padding:28px 32px;flex:1;}
  .topo-titulo{font-size:10px;font-weight:700;letter-spacing:2px;color:rgba(255,255,255,0.7);text-transform:uppercase;margin-bottom:8px;}
  .empresa-nome{font-size:22px;font-weight:800;color:white;margin-bottom:6px;line-height:1.2;}
  .empresa-dados{font-size:11px;color:rgba(255,255,255,0.75);line-height:1.8;}
  .topo-recibo{background:#1348880;background:rgba(0,0,0,0.2);padding:28px 32px;text-align:right;min-width:200px;display:flex;flex-direction:column;justify-content:center;}
  .recibo-label{font-size:10px;font-weight:700;letter-spacing:2px;color:rgba(255,255,255,0.7);text-transform:uppercase;margin-bottom:6px;}
  .recibo-num{font-size:22px;font-weight:800;color:white;font-family:monospace;margin-bottom:8px;}
  .recibo-data{font-size:11px;color:rgba(255,255,255,0.7);}
  /* CORPO */
  .corpo{padding:32px;}
  /* VALOR DESTAQUE */
  .valor-destaque{background:linear-gradient(135deg,#f0f7ff,#dceeff);border:2px solid #1a5eaa;border-radius:10px;padding:20px 28px;margin-bottom:28px;display:flex;justify-content:space-between;align-items:center;}
  .valor-label{font-size:11px;font-weight:700;color:#1a5eaa;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;}
  .valor-numero{font-size:38px;font-weight:800;color:#1a5eaa;line-height:1;}
  .valor-extenso{font-size:12px;color:#555;font-style:italic;max-width:340px;text-align:right;}
  /* SEÇÕES */
  .secoes{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:24px;}
  .secao{background:#f8faff;border-radius:8px;padding:16px 18px;border:1px solid #e0eaff;}
  .secao-titulo{font-size:10px;font-weight:700;color:#1a5eaa;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;padding-bottom:6px;border-bottom:2px solid #dceeff;}
  .secao-linha{display:flex;flex-direction:column;margin-bottom:8px;}
  .secao-linha:last-child{margin-bottom:0;}
  .sl-label{font-size:10px;color:#888;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:2px;}
  .sl-valor{font-size:13px;color:#333;font-weight:500;}
  /* DESCRICAO */
  .descricao{background:#f8faff;border-left:4px solid #1a5eaa;border-radius:0 8px 8px 0;padding:14px 18px;margin-bottom:28px;font-size:13px;color:#444;line-height:1.7;}
  .descricao strong{color:#1a5eaa;}
  /* ASSINATURAS */
  .assinaturas{display:flex;justify-content:center;margin-top:8px;}
  .assinatura{text-align:center;width:320px;}
  .ass-linha{border-bottom:1.5px solid #333;margin-bottom:8px;height:48px;}
  .ass-nome{font-size:12px;font-weight:600;color:#333;margin-bottom:2px;}
  .ass-cargo{font-size:11px;color:#888;}
  /* RODAPÉ */
  .rodape{background:#f0f4fa;border-top:1px solid #dde8f5;padding:12px 32px;text-align:center;font-size:11px;color:#888;line-height:1.6;}
  .rodape strong{color:#1a5eaa;}
  /* WATERMARK STATUS */
  .status-pago{position:absolute;top:50%;right:40px;transform:translateY(-50%) rotate(-15deg);font-size:56px;font-weight:900;color:rgba(26,127,58,0.08);letter-spacing:4px;text-transform:uppercase;pointer-events:none;}
  .status-pendente{color:rgba(192,88,0,0.12);}
  .corpo-wrap{position:relative;}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  @media print{
    body{background:white;padding:0;}
    .page{box-shadow:none;border-radius:0;width:100%;}
  }
</style></head><body>
<div class="page">
  <div class="topo">
    <div class="topo-inner">
      <div class="topo-empresa">
        <div class="topo-titulo">Recibo de Honorário Contábil</div>
        <div class="empresa-nome">${emp ? emp.nome : 'Contabilidade'}</div>
        <div class="empresa-dados">
          ${emp && emp.cnpj ? `CNPJ: <strong style="color:white">${emp.cnpj}</strong><br>` : ''}
          ${emp && emp.endereco ? `${emp.endereco}<br>` : ''}
          ${emp && emp.telefone ? `Tel: ${emp.telefone}` : ''}${emp && emp.telefone && emp.email ? ' &nbsp;·&nbsp; ' : ''}${emp && emp.email ? emp.email : ''}
        </div>
      </div>
      <div class="topo-recibo">
        <div class="recibo-label">Número do Recibo</div>
        <div class="recibo-num">#${numRecibo}</div>
        <div class="recibo-data">Emitido em ${dataEmissao}</div>
      </div>
    </div>
  </div>

  <div class="corpo-wrap">
    <div class="status-pago ${pendente ? 'status-pendente' : ''}">${pendente ? 'PENDENTE' : 'PAGO'}</div>
    <div class="corpo">

      <div class="valor-destaque">
        <div>
          <div class="valor-label">${pendente ? 'Valor a pagar' : 'Honorário'}</div>
          <div class="valor-numero">R$ ${p.valor.toLocaleString('pt-BR',{minimumFractionDigits:2})}</div>
          ${(p.saidas && p.saidas.length) ? `<div style="font-size:12px;color:#1a7f3c;margin-top:4px">Recebido: R$ ${(p.valorLiquido||(p.valor-p.saidas.reduce((s,x)=>s+x.valor,0))).toLocaleString('pt-BR',{minimumFractionDigits:2})}</div>` : ''}
        </div>
        <div class="valor-extenso">${valorExtenso(p.valor)}</div>
      </div>

      ${extras.length ? `
      <div style="background:#f8faff;border:1px solid #cfe0fb;border-radius:10px;padding:14px 18px;margin-bottom:20px">
        <div style="font-size:10px;font-weight:700;color:#1a5eaa;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #cfe0fb">O que está incluído</div>
        ${[...(p.valor - somaAdicionais(extras) > 0.004 ? [{ nome: 'Honorário mensal', valor: p.valor - somaAdicionais(extras) }] : []), ...extras].map(a => `<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:13px"><span style="color:#555">${a.nome}</span><span style="font-weight:600;color:#333;white-space:nowrap">${brl(a.valor)}</span></div>`).join('')}
      </div>` : ''}

      ${(p.saidas && p.saidas.length) ? `
      <div style="background:#fff8f0;border:1px solid #ffd0a0;border-radius:10px;padding:14px 18px;margin-bottom:20px">
        <div style="font-size:10px;font-weight:700;color:#c05800;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #ffd0a0">Saídas / Descontos</div>
        ${p.saidas.map(s => `<div style="display:flex;justify-content:space-between;padding:5px 0;font-size:13px;border-bottom:1px solid #ffe8cc"><span style="color:#555">${s.desc}</span><span style="color:#c05800;font-weight:600">- R$ ${s.valor.toLocaleString('pt-BR',{minimumFractionDigits:2})}</span></div>`).join('')}
        <div style="display:flex;justify-content:space-between;padding:8px 0 0;font-size:14px;font-weight:800"><span style="color:#1a5eaa">Valor Recebido:</span><span style="color:#1a7f3c">R$ ${(p.valorLiquido||(p.valor-p.saidas.reduce((s,x)=>s+x.valor,0))).toLocaleString('pt-BR',{minimumFractionDigits:2})}</span></div>
      </div>` : ''}

      <div class="secoes">
        <div class="secao">
          <div class="secao-titulo">Dados do Pagante</div>
          <div class="secao-linha"><span class="sl-label">Nome / Razão Social</span><span class="sl-valor">${c.nome}</span></div>
          <div class="secao-linha"><span class="sl-label">CNPJ / CPF</span><span class="sl-valor">${c.doc||'—'}</span></div>
          <div class="secao-linha"><span class="sl-label">Tipo</span><span class="sl-valor">${c.tipo||'—'}</span></div>
          ${c.responsavel?`<div class="secao-linha"><span class="sl-label">Responsável</span><span class="sl-valor">${c.responsavel}</span></div>`:''}
        </div>
        <div class="secao">
          <div class="secao-titulo">Dados do Pagamento</div>
          <div class="secao-linha"><span class="sl-label">Referência</span><span class="sl-valor">${p.ref}</span></div>
          <div class="secao-linha"><span class="sl-label">${pendente ? 'Vencimento' : 'Data do Pagamento'}</span><span class="sl-valor">${pendente ? vencimento : dataPgto}</span></div>
          ${pendente ? '' : `<div class="secao-linha"><span class="sl-label">Forma de Pagamento</span><span class="sl-valor">${p.forma}</span></div>`}
          <div class="secao-linha"><span class="sl-label">Status</span><span class="sl-valor" style="color:${pendente ? '#c05800' : '#1a7f3c'};font-weight:700">${pendente ? '⏳ Pendente' : '✓ Pago'}</span></div>
        </div>
      </div>

      <div class="descricao">
        ${p.descricao ? p.descricao : `${pendente ? 'Valor a receber de' : 'Recebi(emos) de'} <strong>${c.nome}</strong>${c.doc?' ('+c.doc+')':''}${pendente ? ':' : ' a importância de'}
        <strong>R$ ${p.valor.toLocaleString('pt-BR',{minimumFractionDigits:2})} (${valorExtenso(p.valor)})</strong>,
        referente à prestação de serviços contábeis do período <strong>${p.ref}</strong>,
        compreendendo escrituração fiscal, elaboração e entrega de obrigações acessórias
        e assessoria tributária${extras.length ? ', além de ' + extras.map(a => a.nome).join(', ') : ''}, conforme contrato de prestação de serviços vigente entre as partes.
        ${pendente ? `Vencimento: <strong>${vencimento}</strong>` : `Forma de pagamento: <strong>${p.forma}</strong>`}.`}
      </div>

      ${pendente ? blocoPixRecibo(clienteOriginal, empOriginal) : ''}

      <div class="assinaturas"${pendente ? ' style="display:none"' : ''}>
        <div class="assinatura">
          <div class="ass-linha"></div>
          <div class="ass-nome">${emp ? emp.nome : 'Contabilidade'}</div>
          <div class="ass-cargo">Prestador de Serviço${emp && emp.cnpj ? ' · CNPJ: '+emp.cnpj : ''}</div>
        </div>
      </div>

    </div>
  </div>

  <div class="rodape">
    <strong>Fluxo Contábil</strong> — Documento emitido eletronicamente em ${dataEmissao}<br>
    ${pendente ? 'Pagamento pendente. Este documento não vale como comprovante; o recibo quitado é emitido após o pagamento.' : 'Este recibo é válido como comprovante de pagamento de honorários contábeis.'}
  </div>
</div>
${imprimir ? '<script>window.onload=function(){window.print();}<\/script>' : ''}
</body></html>`;
}

// Meses sem pagamento até o mês atual (até 12 para trás). "pago(ref)" diz se o mês já está resolvido.
// Só conta a partir do cadastro no sistema: antes disso não havia como registrar o pagamento.
function mesesSemPagamento(c, pago) {
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const atual = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  let m = new Date(hoje.getFullYear(), hoje.getMonth() - 12, 1);
  const datas = [c.criado_em && new Date(c.criado_em), c.inicio && new Date(c.inicio + 'T12:00')].filter(Boolean);
  if (!c.criado_em || !(c.honorario > 0)) m = atual;
  datas.forEach(d => {
    // Entrou depois do vencimento: a primeira cobrança é a do mês seguinte
    const ini = new Date(d.getFullYear(), d.getMonth() + (d.getDate() > c.vencimento ? 1 : 0), 1);
    if (ini > m) m = ini;
  });
  if (m > atual) m = atual;
  const meses = [];
  for (; m <= atual; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const ano = m.getFullYear(), mes = m.getMonth(), ref = refMes(ano, mes);
    if (pago(ref)) continue;
    const due = dataNoMes(ano, mes, c.vencimento);
    meses.push({ ano, mes, ref, due, diff: Math.round((due - hoje) / 86400000) });
  }
  return meses;
}
