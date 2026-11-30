const byId = id => document.getElementById(id);
const send = message => chrome.runtime.sendMessage(message);
const gradeControl = byId('targetGrade');
let targetGrade = 2;
const updateGradeHint = () => {
  byId('gradeHint').textContent = window.TypewriterGradeTarget.describe(
    targetGrade, Number(byId('speed').value), Number(byId('errors').value)
  );
};
window.TypewriterGradeTarget.load(gradeControl).then(grade => { targetGrade = grade; updateGradeHint(); });
byId('text').addEventListener('input', () => byId('charcount').textContent = `${byId('text').value.length} Zeichen`);
byId('speed').addEventListener('input', () => { byId('speedval').textContent = byId('speed').value; updateGradeHint(); });
byId('errors').addEventListener('input', () => { byId('errorsval').textContent = byId('errors').value; updateGradeHint(); });
gradeControl.querySelectorAll('.grade-option').forEach(button => button.addEventListener('click', async () => {
  targetGrade = Number(button.dataset.grade);
  window.TypewriterGradeTarget.set(gradeControl, targetGrade);
  await window.TypewriterGradeTarget.save(targetGrade);
  updateGradeHint();
}));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.targetGrade) {
    targetGrade = Number(changes.targetGrade.newValue) || 2;
    window.TypewriterGradeTarget.set(gradeControl, targetGrade);
    updateGradeHint();
  }
});
byId('recognize').addEventListener('click', async () => {
  byId('status').textContent = 'Lese Typewriters nächstes Zeichen …';
  const result = await send({ type: 'RECOGNIZE' });
  if (result?.error) { byId('status').textContent = result.error; return; }
  byId('text').value = result.remaining || '';
  byId('charcount').textContent = result.remainingCount === null ? `${result.remaining.length} Zeichen` : `noch ${result.remainingCount}`;
  byId('status').textContent = `Zeichenfeld ${result.selector} gefunden. Nächstes Zeichen: „${result.nextChar || 'Ende'}“`;
});
byId('start').addEventListener('click', async () => {
  const result = await send({ type: 'START', speed: +byId('speed').value, errors: +byId('errors').value, countdown: +byId('countdown').value });
  if (result?.error) byId('status').textContent = result.error;
});
byId('stop').addEventListener('click', () => send({ type: 'STOP' }));
async function refresh() {
  const s = await send({ type: 'STATUS' });
  byId('status').textContent = s.message || 'Bereit.';
  byId('progress').style.width = s.total ? `${Math.round(s.position / s.total * 100)}%` : '0%';
  const active = ['countdown', 'tippt'].includes(s.status);
  byId('start').disabled = active;
  byId('stop').disabled = !active;
}
refresh();
setInterval(refresh, 500);
// Beim Öffnen des Popups wird das Live-Zeichenfeld einmal vorgelesen.
byId('recognize').click();
