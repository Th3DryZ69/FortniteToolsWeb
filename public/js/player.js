// Lecteur audio flottant : window.FNPlayer.play(url, titre)
(() => {
  const root = document.createElement('div');
  root.id = 'fn-player';
  root.hidden = true;
  root.innerHTML = `
    <div class="fn-title"><span id="fn-name"></span><span class="fn-status" id="fn-status"></span><button class="fn-btn" id="fn-close" title="Fermer" aria-label="Fermer le lecteur">✕</button></div>
    <div class="fn-ctl">
      <button class="fn-btn" id="fn-back" title="Reculer de 10 s" aria-label="Reculer de 10 secondes">−10</button>
      <button class="fn-btn" id="fn-toggle" title="Lecture / Pause" aria-label="Lecture ou pause">▶</button>
      <button class="fn-btn" id="fn-stop" title="Stop" aria-label="Stop">■</button>
      <button class="fn-btn" id="fn-fwd" title="Avancer de 10 s" aria-label="Avancer de 10 secondes">+10</button>
    </div>
    <div class="fn-seek"><span id="fn-cur">0:00</span><input type="range" id="fn-seek" min="0" max="1000" value="0" aria-label="Position"><span id="fn-dur">0:00</span></div>
    <div class="fn-vol"><button class="fn-btn" id="fn-mute" title="Muet" aria-label="Muet">🔊</button><input type="range" id="fn-vol" min="0" max="100" value="80" aria-label="Volume"></div>`;
  document.body.appendChild(root);
  const style = document.createElement('style');
  style.textContent = `
  #fn-player { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); width: min(900px, calc(100% - 24px)); z-index: 100;
    background: #32333d; border: 1px solid #ec7519; border-radius: 10px; padding: 10px 14px; box-shadow: 0 6px 24px rgba(0,0,0,.45);
    font: 12px 'FiraCode', monospace; color: #929295; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
  #fn-player[hidden] { display: none; }
  #fn-player .fn-title { flex: 1 1 100%; display: flex; align-items: center; gap: 12px; }
  #fn-player #fn-name { flex: 1; color: #ec7519; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #fn-player .fn-status.err { color: #e5534b; }
  #fn-player .fn-ctl, #fn-player .fn-vol { display: flex; align-items: center; gap: 6px; }
  #fn-player .fn-seek { flex: 1 1 200px; display: flex; align-items: center; gap: 10px; }
  #fn-player .fn-btn { background: transparent; color: #ec7519; border: 1px solid #ec7519; border-radius: 6px; padding: 5px 10px;
    font: inherit; cursor: pointer; transition: background-color .2s; }
  #fn-player .fn-btn:hover { background-color: rgba(236,117,25,.1); }
  #fn-player input[type=range] { accent-color: #ec7519; flex: 1; min-width: 60px; }
  #fn-player .fn-vol input { flex: none; width: 80px; }
  `;
  document.head.appendChild(style);


  const $ = id => root.querySelector('#' + id);
  const audio = new Audio();
  let objectUrl = null, dragging = false;
  const fmt = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
  const status = (t, err) => { $('fn-status').textContent = t; $('fn-status').classList.toggle('err', !!err); };

  try { $('fn-vol').value = localStorage.getItem('fn-volume') ?? 80; } catch {}
  audio.volume = $('fn-vol').value / 100;

  $('fn-toggle').onclick = () => audio.src && (audio.paused ? audio.play() : audio.pause());
  $('fn-stop').onclick = () => { audio.pause(); audio.currentTime = 0; };
  $('fn-back').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 10); };
  $('fn-fwd').onclick = () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); };
  $('fn-close').onclick = () => { audio.pause(); root.hidden = true; };
  $('fn-mute').onclick = () => { audio.muted = !audio.muted; $('fn-mute').textContent = audio.muted ? '🔇' : '🔊'; };
  $('fn-vol').oninput = e => {
    audio.volume = e.target.value / 100;
    try { localStorage.setItem('fn-volume', e.target.value); } catch {}
  };
  const seek = $('fn-seek');
  seek.oninput = () => { dragging = true; $('fn-cur').textContent = fmt(seek.value / 1000 * audio.duration); };
  seek.onchange = () => { audio.currentTime = seek.value / 1000 * audio.duration; dragging = false; };

  audio.onplay = () => { $('fn-toggle').textContent = '⏸'; status('Lecture'); };
  audio.onpause = () => { $('fn-toggle').textContent = '▶'; if (!audio.ended) status('En pause'); };
  audio.onended = () => { $('fn-toggle').textContent = '▶'; status('Terminé'); };
  audio.onloadedmetadata = () => { $('fn-dur').textContent = fmt(audio.duration); };
  audio.ontimeupdate = () => {
    if (dragging || !audio.duration) return;
    $('fn-cur').textContent = fmt(audio.currentTime);
    seek.value = audio.currentTime / audio.duration * 1000;
  };

  // Barre d'espace = lecture / pause (hors champs de saisie)
  addEventListener('keydown', e => {
    if (e.code !== 'Space' || root.hidden || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return;
    e.preventDefault();
    $('fn-toggle').click();
  });

  window.FNPlayer = {
    async play(url, title) {
      audio.pause();
      root.hidden = false;
      $('fn-name').textContent = title || 'Audio';
      $('fn-toggle').textContent = '▶';
      seek.value = 0; $('fn-cur').textContent = '0:00'; $('fn-dur').textContent = '0:00';
      status('Chargement…');
      try {
        const res = await fetch(url);
        const type = res.headers.get('content-type') || '';
        if (!res.ok || type.includes('json')) {
          const note = type.includes('json') ? (await res.json()).note : '';
          throw new Error(note || `Erreur ${res.status}`);
        }
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(await res.blob());
        audio.src = objectUrl;
        await audio.play();
      } catch (e) {
        status(e.message === 'Failed to fetch' ? 'Serveur injoignable' : e.message, true);
      }
    },
  };
})();
