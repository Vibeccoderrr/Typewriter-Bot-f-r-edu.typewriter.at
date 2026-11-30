function isRunLevelPage() {
  return location.pathname === '/index.php' && new URLSearchParams(location.search).get('r') === 'typewriter/runLevel';
}

function mountAutoPanel() {
  if (!isRunLevelPage() || document.getElementById('typewriter-assist-host')) return;
  const host = document.createElement('div');
  host.id = 'typewriter-assist-host';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:18px;top:18px;';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      *{box-sizing:border-box} .card{width:310px;border:1px solid #dce2d9;border-radius:15px;background:#fffefa;color:#192824;box-shadow:0 12px 34px #17372330;padding:15px;font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      header{display:flex;align-items:center;gap:9px;margin-bottom:12px} .logo{width:31px;height:31px;border-radius:10px;background:#315d47;color:white;display:grid;place-items:center;font-size:17px}
      strong{font-size:13px} small{display:block;color:#849087;font-size:10px;margin-top:2px}.head-actions{margin-left:auto;display:flex;gap:6px}button{cursor:pointer;border:0;border-radius:8px;padding:8px 10px;font:600 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .collapse{background:#eef2ec;color:#53665a;padding:5px 8px}.recognize{width:100%;background:#e6eee7;color:#315d47;margin:0 0 10px}.label{font-size:10px;color:#657269;font-weight:600;display:flex;justify-content:space-between}textarea{display:block;width:100%;height:88px;resize:vertical;margin:5px 0 10px;border:1px solid #dce2d9;border-radius:8px;background:#fcfbf7;padding:8px;color:#24352c;font:11px/1.5 ui-monospace,monospace;outline:none}textarea:focus{border-color:#75917e}.row{display:flex;justify-content:space-between;align-items:center;margin:8px 0 3px;font-size:11px;font-weight:600} .value{color:#315d47;background:#e6eee7;border-radius:5px;padding:4px 6px;font:10px ui-monospace,monospace}input[type=range]{width:100%;height:14px;accent-color:#315d47}.count{width:100%;margin:7px 0;border:1px solid #dce2d9;border-radius:6px;padding:6px;background:white;font-size:11px}.grade-options{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.grade-option{border:1px solid #dce2d9;border-radius:6px;padding:6px 2px;background:white;color:#526158;font:600 9px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer}.grade-option.selected{border-color:#315d47;background:#315d47;color:white}.gradehint{padding:7px;border-radius:7px;background:#eef2ec;color:#647268;font-size:9px;line-height:1.4;margin:5px 0 7px}.status{margin:8px 0;padding:8px;border-radius:7px;background:#eef2ec;color:#647268;font-size:10px;line-height:1.4;min-height:31px}.progress{height:3px;background:#e1e7df;border-radius:4px;margin:7px 0;overflow:hidden}.bar{height:100%;width:0;background:#639172;transition:width .2s}.buttons{display:grid;grid-template-columns:1fr 54px;gap:7px}.start{background:#315d47;color:white}.stop{background:#eceee9;color:#69746b}.stop:disabled{opacity:.45;cursor:not-allowed}.note{font-size:9px;line-height:1.4;color:#8b968d;margin:8px 1px 0}.hidden{display:none!important}
      .pill{border:0;border-radius:999px;background:#315d47;color:white;box-shadow:0 7px 22px #17372335;padding:11px 14px;font-size:12px;font-weight:700}
    </style>
    <button class="pill hidden">⌨ Typewriter Assist</button>
    <section class="card">
      <header><span class="logo">⌨</span><div><strong>Typewriter Assist</strong><small>Live-Zeichenfeld von EDU</small></div><div class="head-actions"><button class="collapse" title="Einklappen">−</button></div></header>
      <button class="recognize">Typewriter-Zeile neu lesen</button>
      <div class="label"><span>Live-Inhalt des Zeichenfelds</span><span class="chars">–</span></div>
      <textarea readonly placeholder="Suche das Typewriter-Zeichenfeld …"></textarea>
      <div class="row"><span>Tippgeschwindigkeit</span><span class="value"><b class="speedval">600</b> Anschläge/Min</span></div><input class="speed" type="range" min="60" max="1200" step="20" value="600">
      <div class="row"><span>Fehlerquote</span><span class="value"><b class="errorsval">3</b>%</span></div><input class="errors" type="range" min="0" max="30" value="3">
      <div class="row"><span>Mindestnote</span></div>
      <div class="grade-options" role="group" aria-label="Mindestnote">
        <button type="button" class="grade-option" data-grade="1">Note 1</button>
        <button type="button" class="grade-option" data-grade="2">Note 2</button>
        <button type="button" class="grade-option" data-grade="3">Note 3</button>
        <button type="button" class="grade-option" data-grade="4">Note 4</button>
      </div>
      <div class="gradehint"></div>
      <div class="row"><span>Wechselzeit</span></div><select class="count"><option value="3">3 Sekunden</option><option value="5" selected>5 Sekunden</option><option value="8">8 Sekunden</option><option value="10">10 Sekunden</option></select>
      <div class="status">Lese das nächste Zeichen direkt aus Typewriters Zeichenfeld …</div><div class="progress"><div class="bar"></div></div>
      <div class="buttons"><button class="start">Tippen starten</button><button class="stop" disabled>Stop</button></div>
      <p class="note">Liest den Text in kurzen Abschnitten neu ein, damit die Eingabe schneller läuft. Im Countdown ins Eingabefeld klicken.</p>
    </section>`;
  const $ = selector => root.querySelector(selector);
  const card = $('.card'), pill = $('.pill'), area = $('textarea'), status = $('.status');
  let targetGrade = 2;
  const updateGradeHint = () => {
    $('.gradehint').textContent = window.TypewriterGradeTarget.describe(targetGrade, +$('.speed').value, +$('.errors').value);
  };
  async function askBackground(message) {
    try {
      const response = await chrome.runtime.sendMessage(message);
      if (!response) throw new Error('Der Hintergrunddienst hat keine Antwort gesendet.');
      return response;
    } catch (error) {
      throw new Error(`Erweiterungsdienst nicht erreichbar: ${error.message}`);
    }
  }
  function showStatus(s) {
    status.textContent = s.message || 'Bereit.';
    $('.bar').style.width = s.total ? `${Math.round(s.position / s.total * 100)}%` : '0%';
    const active = ['countdown', 'tippt'].includes(s.status);
    $('.start').disabled = active;
    $('.stop').disabled = !active;
  }
  async function recognize() {
    status.textContent = 'Lese Typewriters Zeichenfeld …';
    try {
      const result = await askBackground({ type: 'RECOGNIZE' });
      if (result?.error) { status.textContent = result.error; return false; }
      area.value = result.remaining || '';
      $('.chars').textContent = result.remainingCount === null ? `${result.remaining.length} Zeichen` : `noch ${result.remainingCount}`;
      status.textContent = `Zeichenfeld ${result.selector} gefunden. Nächstes Zeichen: „${result.nextChar || 'Ende'}“`;
      return true;
    } catch (error) { status.textContent = `Erkennung fehlgeschlagen: ${error.message}`; return false; }
  }
  $('.recognize').addEventListener('click', recognize);
  area.addEventListener('input', () => $('.chars').textContent = `${area.value.length} Zeichen`);
  window.TypewriterGradeTarget.load(root).then(grade => { targetGrade = grade; updateGradeHint(); });
  root.querySelectorAll('.grade-option').forEach(button => button.addEventListener('click', async () => {
    targetGrade = Number(button.dataset.grade);
    window.TypewriterGradeTarget.set(root, targetGrade);
    await window.TypewriterGradeTarget.save(targetGrade);
    updateGradeHint();
  }));
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.targetGrade) {
      targetGrade = Number(changes.targetGrade.newValue) || 2;
      window.TypewriterGradeTarget.set(root, targetGrade);
      updateGradeHint();
    }
  });
  $('.speed').addEventListener('input', event => { $('.speedval').textContent = event.target.value; updateGradeHint(); });
  $('.errors').addEventListener('input', event => { $('.errorsval').textContent = event.target.value; updateGradeHint(); });
  $('.start').addEventListener('click', async () => {
    try {
      const result = await askBackground({ type: 'START', speed: +$('.speed').value, errors: +$('.errors').value, countdown: +$('.count').value });
      if (result?.error) status.textContent = result.error;
    } catch (error) { status.textContent = error.message; }
  });
  $('.stop').addEventListener('click', async () => {
    try { await askBackground({ type: 'STOP' }); } catch (error) { status.textContent = error.message; }
  });
  $('.collapse').addEventListener('click', () => { card.classList.add('hidden'); pill.classList.remove('hidden'); });
  pill.addEventListener('click', () => { pill.classList.add('hidden'); card.classList.remove('hidden'); });
  setInterval(async () => {
    try { const s = await askBackground({ type: 'STATUS' }); showStatus(s); } catch { /* page may be unloading */ }
  }, 600);
  setTimeout(() => { recognize().catch(error => { status.textContent = error.message; }); }, 900);
}

// This URL is the exercise page; the panel is injected there automatically.
mountAutoPanel();
