// Convite para instalar como aplicativo. Some depois de instalado ou quando a pessoa fecha.
(() => {
  const emApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const nome = document.title.split('—')[0].trim(), chave = 'convite-instalar:' + location.pathname;
  const fechou = () => { try { return Date.now() - Number(localStorage.getItem(chave) || 0) < 7 * 864e5; } catch (e) { return false; } };
  if (emApp || fechou()) return;
  let pedido = null, faixa = null;
  const tirar = () => { if (faixa) faixa.remove(); faixa = null; };
  function mostrar(texto, acao) {
    tirar();
    faixa = document.createElement('div');
    faixa.id = 'faixa-instalar';
    faixa.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom));z-index:9000;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:10px 10px 10px 16px;border-radius:16px;background:linear-gradient(135deg,#1a7fe8,#1c3fa8);color:#fff;font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)';
    const t = document.createElement('span'); t.textContent = texto; faixa.append(t);
    const botao = (rotulo, css, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = rotulo; b.style.cssText = 'border:0;border-radius:11px;min-height:40px;font:700 14px system-ui,sans-serif;cursor:pointer;' + css; b.onclick = f; faixa.append(b); return b; };
    if (acao) botao('Instalar', 'padding:0 16px;background:#fff;color:#1c3fa8', acao);
    botao('✕', 'min-width:40px;background:rgba(255,255,255,.18);color:#fff', () => { try { localStorage.setItem(chave, Date.now()); } catch (e) {} tirar(); }).setAttribute('aria-label', 'Fechar');
    document.body.append(faixa);
  }
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); pedido = e;
    mostrar('📲 Instale o app ' + nome, async () => { const p = pedido; tirar(); if (p) { p.prompt(); await p.userChoice; } });
  });
  addEventListener('appinstalled', tirar);
  // iPhone e iPad não têm botão de instalar: só ensinam o caminho
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) mostrar('📲 Para instalar: toque em Compartilhar e depois em "Adicionar à Tela de Início"');
})();
