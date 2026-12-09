// Fenêtre modale pour le JSON et la vue 3D : FNModal.openJson(urlJson, urlImage, chemin) / FNModal.open3d(chemin)
(() => {
  const MAX_CHARS = 200000; // au-delà, affichage partiel avec bouton « Tout afficher »

  const style = document.createElement('style');
  style.textContent = `
  #fn-modal { position: fixed; inset: 0; z-index: 200; background: rgba(0,0,0,.7); display: flex; align-items: center; justify-content: center; padding: 20px; }
  #fn-modal[hidden] { display: none; }
  #fn-modal .box { background: #27272f; border: 1px solid #3e3f4a; border-radius: 10px; width: min(1100px, 100%); height: min(88vh, 100%);
    display: flex; flex-direction: column; overflow: hidden; font: 12px 'FiraCode', monospace; color: #929295; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
  #fn-modal header { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #3e3f4a; background: #32333d; flex-wrap: wrap; }
  #fn-modal .ttl { flex: 1 1 200px; min-width: 0; }
  #fn-modal .ttl b { color: #ec7519; font-size: 14px; display: block; }
  #fn-modal .ttl small { color: #6b6b75; word-break: break-all; }
  #fn-modal button, #fn-modal input { font: inherit; border-radius: 6px; }
  #fn-modal button { background: transparent; color: #ec7519; border: 1px solid #ec7519; padding: 5px 12px; cursor: pointer; transition: background-color .2s; }
  #fn-modal button:hover { background: rgba(236,117,25,.1); }
  #fn-modal input { background: #27272f; color: #929295; border: 1px solid #3e3f4a; padding: 5px 10px; width: 170px; }
  #fn-modal input:focus { border-color: #ec7519; outline: 0; }
  #fn-modal .body { flex: 1; overflow: auto; padding: 14px; }
  #fn-modal pre { margin: 0; white-space: pre-wrap; word-break: break-word; line-height: 1.6; }
  #fn-modal img { max-width: 100%; max-height: 240px; display: block; margin-bottom: 12px; border-radius: 6px; }
  #fn-modal iframe { width: 100%; height: 100%; border: 0; display: block; background: #16181d; }
  #fn-modal .body.frame { padding: 0; overflow: hidden; }
  #fn-modal mark { background: rgba(236,117,25,.35); color: inherit; }
  #fn-modal mark.cur { background: #ec7519; color: #27272f; }
  #fn-modal .note { color: #6b6b75; margin: 0 0 10px; }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'fn-modal';
  root.hidden = true;
  root.innerHTML = `<div class="box" role="dialog" aria-modal="true">
    <header>
      <div class="ttl"><b></b><small></small></div>
      <span class="tools"></span>
      <button data-close title="Fermer (Échap)" aria-label="Fermer">✕</button>
    </header>
    <div class="body"></div></div>`;
  document.body.appendChild(root);

  const $ = s => root.querySelector(s);
  const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  function show(title, path, frame) {
    $('.ttl b').textContent = title;
    $('.ttl small').textContent = path;
    $('.tools').replaceChildren();
    $('.body').className = 'body' + (frame ? ' frame' : '');
    $('.body').replaceChildren();
    root.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function close() {
    root.hidden = true;
    document.body.style.overflow = '';
    $('.body').replaceChildren(); // vide l'iframe 3D et libère la mémoire
  }
  root.addEventListener('mousedown', e => { if (e.target === root) close(); });
  $('[data-close]').onclick = close;
  addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) close(); });

  function button(label, onclick) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = onclick;
    return b;
  }

  window.FNModal = {
    open3d(path) {
      show('Vue 3D', path, true);
      const frame = document.createElement('iframe');
      frame.title = 'Vue 3D';
      frame.src = `view3d.html?path=${encodeURIComponent(path)}`;
      $('.body').appendChild(frame);
    },

    async openJson(jsonUrl, imgUrl, path) {
      show('JSON', path, false);
      const body = $('.body');
      body.textContent = 'Chargement…';
      try {
        const res = await fetch(jsonUrl);
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        const text = JSON.stringify(await res.json(), null, 2);

        const pre = document.createElement('pre');
        let full = false, hits = [], cur = -1;
        const search = document.createElement('input');
        search.type = 'search';
        search.placeholder = 'Rechercher (Entrée = suivant)';

        const render = () => {
          const shown = full ? text : text.slice(0, MAX_CHARS);
          const q = search.value;
          let html = esc(shown);
          if (q) {
            const re = new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            html = html.replace(re, m => `<mark>${m}</mark>`);
          }
          pre.innerHTML = html;
          hits = [...pre.querySelectorAll('mark')];
          cur = -1;
          if (hits.length) go(1);
        };
        const go = step => {
          if (!hits.length) return;
          hits[cur]?.classList.remove('cur');
          cur = (cur + step + hits.length) % hits.length;
          hits[cur].classList.add('cur');
          hits[cur].scrollIntoView({ block: 'center' });
        };
        search.oninput = render;
        search.onkeydown = e => { if (e.key === 'Enter') go(e.shiftKey ? -1 : 1); };

        const copy = button('Copier', async () => {
          await navigator.clipboard.writeText(text);
          copy.textContent = 'Copié ✔';
          setTimeout(() => (copy.textContent = 'Copier'), 1500);
        });
        const download = button('Télécharger', () => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
          a.download = (path.split('/').pop() || 'export').replace(/\.uasset$/i, '') + '.json';
          a.click();
          URL.revokeObjectURL(a.href);
        });
        $('.tools').append(search, copy, download);

        body.replaceChildren();
        if (imgUrl) {
          const img = document.createElement('img');
          img.src = imgUrl;
          img.alt = '';
          img.onerror = () => img.remove();
          body.appendChild(img);
        }
        if (text.length > MAX_CHARS) {
          const note = document.createElement('p');
          note.className = 'note';
          note.append(`Affichage partiel (${MAX_CHARS.toLocaleString('fr-FR')} sur ${text.length.toLocaleString('fr-FR')} caractères). `,
            button('Tout afficher', () => { full = true; note.remove(); render(); }));
          body.appendChild(note);
        }
        body.appendChild(pre);
        render();
      } catch (e) {
        body.textContent = 'Erreur : ' + e.message;
      }
    },
  };
})();
