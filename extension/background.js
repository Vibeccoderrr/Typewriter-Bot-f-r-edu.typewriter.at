let activeRun = false;
let shouldStop = false;

const setStatus = (status, message, position = 0, total = 0) =>
  chrome.storage.local.set({ status: { status, message, position, total } });

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function cdp(tabId, method, params = {}) {
  return chrome.debugger.sendCommand({ tabId }, method, params);
}

async function tap(tabId, char) {
  if (char === '\n' || char === '\r') {
    await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    return;
  }
  if (char === '\t') {
    await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    return;
  }
  const upper = char.toLocaleUpperCase('de');
  const lower = char.toLocaleLowerCase('de');
  const punctuationKeys = {
    '.': { code: 'Period', virtualKey: 190 },
    ',': { code: 'Comma', virtualKey: 188 },
    ';': { code: 'Semicolon', virtualKey: 186 },
    ':': { code: 'Semicolon', virtualKey: 186, shifted: true },
    '-': { code: 'Minus', virtualKey: 189 },
    '_': { code: 'Minus', virtualKey: 189, shifted: true }
  };
  const keyInfo = punctuationKeys[char];
  const shifted = keyInfo?.shifted ?? char !== lower;
  const code = /^[a-z]$/i.test(char) ? `Key${upper}` : keyInfo?.code || '';
  const base = { key: char, text: char, unmodifiedText: lower, code, modifiers: shifted ? 8 : 0,
    windowsVirtualKeyCode: keyInfo?.virtualKey || (/^[a-z]$/i.test(char) ? char.toUpperCase().charCodeAt(0) : 0) };
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...base, type: 'keyDown' });
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...base, type: 'keyUp', text: '', unmodifiedText: '' });
}

async function backspace(tabId) {
  const key = { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 };
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...key, type: 'keyDown' });
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
}

async function readExerciseState(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const box = document.querySelector('#text_todo_1, [id^="text_todo_"], .text_todo');
      if (!box) return { found: false, error: 'Die Typewriter-Zeile wurde auf dieser EDU-Seite nicht gefunden.' };

      const canvas = box.matches('canvas') ? box : box.querySelector('canvas');
      const rawDraws = canvas?.getAttribute('data-typewriter-assist-draws');
      let remaining = '';
      if (rawDraws) {
        try {
          const draws = JSON.parse(rawDraws).filter(run => typeof run.text === 'string' && run.text.length);
          // In most render passes EDU paints the whole visible line in one call.
          // If it splits the line into fragments, rebuild the longest text row in
          // screen order and keep each distinct draw only once.
          const isGreenProgress = run => {
            const rgb = run.color?.match(/rgba?\((\d+)[, ]+([\d.]+)[, ]+([\d.]+)/i);
            if (!rgb) return false;
            const [, r, g, b] = rgb.map(Number);
            return g > r * 1.25 && g > b * 1.25;
          };
          const isPunctuationOnly = run => /^[\p{P}\p{S}]+$/u.test(run.text.trim());
          const targetDraws = draws.filter(run => !isGreenProgress(run) || isPunctuationOnly(run));
          const usable = targetDraws.length ? targetDraws : draws;
          const longestRun = usable.reduce((best, run) => run.text.length > best.text.length ? run : best, { text: '' });
          const containsOtherRuns = usable.every(run => longestRun.text.includes(run.text));
          if (longestRun.text.length > 1 && containsOtherRuns) {
            remaining = longestRun.text;
          } else if (usable.length <= 1) {
            remaining = longestRun.text;
          } else {
            const rows = new Map();
            for (const run of usable) {
              const y = Math.round(run.y);
              if (!rows.has(y)) rows.set(y, []);
              rows.get(y).push(run);
            }
            remaining = [...rows.values()].map(row => {
              const unique = new Map();
              for (const run of row) unique.set(`${run.x}:${run.text}`, run);
              const ordered = [...unique.values()].sort((a, b) => a.x - b.x);
              let text = '';
              let previous = null;
              for (const run of ordered) {
                const fontSize = Number(run.font?.match(/([\d.]+)px/)?.[1]) || 16;
                if (previous && run.x - (previous.x + previous.width) > Math.max(4, fontSize * 0.08) && !text.endsWith(' ') && !run.text.startsWith(' ')) text += ' ';
                text += run.text;
                previous = run;
              }
              return text;
            }).sort((a, b) => b.length - a.length)[0] || '';
          }
        } catch { /* ignore an incomplete canvas draw snapshot */ }
      }
      if (!remaining) {
        return { found: false, error: canvas
          ? 'Die Textzeile wird als Canvas gezeichnet, aber es wurde noch kein Text erfasst. Lade die Typewriter-Seite nach dem Neuladen der Extension erneut.'
          : 'Das Typewriter-Zeichenfeld wurde gefunden, enthält aber keinen lesbaren Text.' };
      }
      remaining = remaining.replace(/\r/g, '').replace(/\u00a0/g, ' ');
      const nextChar = Array.from(remaining)[0] || '';
      const amountNode = document.querySelector('#amountRemaining, #charsRemaining');
      const amountText = amountNode?.innerText || amountNode?.textContent || '';
      const parsedCount = Number.parseInt(amountText.replace(/[^0-9-]/g, ''), 10);
      const remainingCount = Number.isFinite(parsedCount) ? parsedCount : Array.from(remaining).length;
      return { found: true, selector: `#${box.id}`, remaining, nextChar,
        remainingCount };
    }
  });
  return results[0]?.result || { found: false, error: 'EDU hat keinen Seiteninhalt zurückgegeben.' };
}

async function exerciseState(tab) {
  if (!tab?.id || !tab.url?.startsWith('https://edu.typewriter.at/')) {
    throw new Error('Öffne zuerst die Typewriter-Schreibübung.');
  }
  const state = await readExerciseState(tab.id);
  if (!state?.found) throw new Error(state?.error || 'Typewriter-Zeichenfeld nicht gefunden.');
  await chrome.storage.local.set({ targetTabId: tab.id });
  return state;
}

async function typeText(tabId, speed, errors, countdown) {
  activeRun = true;
  shouldStop = false;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url?.startsWith('https://edu.typewriter.at/')) throw new Error('Der gespeicherte Tab ist nicht mehr die EDU-Schreibübung. Öffne sie neu und lies die Zeile erneut.');
    const initial = await readExerciseState(tabId);
    if (!initial?.found) throw new Error(initial?.error || 'Typewriter-Zeichenfeld nicht gefunden.');
    await chrome.tabs.update(tabId, { active: true });
    await chrome.debugger.attach({ tabId }, '1.3');
    await setStatus('countdown', `Wechsle ins Texteingabefeld. Start in ${countdown} Sekunden …`, 0, initial.remainingCount || 0);
    for (let left = countdown; left > 0; left--) {
      if (shouldStop) return await setStatus('bereit', 'Abgebrochen.');
      await pause(1000);
      await setStatus('countdown', `Start in ${left - 1} Sekunden …`, 0, initial.remainingCount || 0);
    }
    await setStatus('tippt', 'Tippt Zeichen aus dem Typewriter-Feld …', 0, initial.remainingCount || 0);
    const interval = 60000 / speed;
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    let position = 0;
    let stalled = 0;
    const startState = await readExerciseState(tabId);
    if (!startState?.found) throw new Error(startState?.error || 'Typewriter-Zeichenfeld wurde nicht mehr gefunden.');
    let remaining = startState.remaining;
    let remainingCount = startState.remainingCount;
    let nextDeadline = Date.now();
    const checkpointSize = 20;
    while (position < 100_000) {
      if (shouldStop) return await setStatus('bereit', 'Tippen abgebrochen.', position, initial.remainingCount || 0);
      if (!remaining || remainingCount === 0) {
        return await setStatus('fertig', 'Fertig! Die Übung ist abgeschlossen.', position, initial.remainingCount || position);
      }

      // Read the page once per small group instead of twice for every character.
      // This removes most extension/page messaging overhead while still correcting
      // the local cursor from the live EDU text regularly.
      const batchStartText = remaining;
      const batchStartCount = remainingCount;
      const batchChars = Array.from(remaining);
      const batchLength = Math.min(checkpointSize, batchChars.length);
      for (let i = 0; i < batchLength; i++) {
        if (shouldStop) return await setStatus('bereit', 'Tippen abgebrochen.', position, initial.remainingCount || 0);
        const char = batchChars[i];
        if (!char) break;
        if (!/[\s]/.test(char) && Math.random() * 100 < errors) {
          const replacement = alphabet[Math.floor(Math.random() * alphabet.length)];
          await tap(tabId, replacement);
          await pause(Math.min(80, interval * 0.4));
          await backspace(tabId);
        }
        await tap(tabId, char);
        position++;
        nextDeadline += interval;
        const wait = nextDeadline - Date.now();
        if (wait > 0) await pause(wait);
      }
      remaining = batchChars.slice(batchLength).join('');

      const current = await readExerciseState(tabId);
      if (!current?.found) throw new Error(current?.error || 'Typewriter-Zeichenfeld wurde nicht mehr gefunden.');
      const countDidNotMove = batchStartCount !== null && current.remainingCount !== null && current.remainingCount >= batchStartCount;
      const textDidNotMove = current.remaining === batchStartText;
      stalled = countDidNotMove && textDidNotMove ? stalled + 1 : 0;
      if (stalled >= 2) throw new Error('Das nächste Zeichen im Typewriter-Feld ändert sich nicht. Bitte Eingabefeld anklicken und erneut starten.');
      remaining = current.remaining || '';
      remainingCount = current.remainingCount;
      await setStatus('tippt', 'Tippt Zeichen aus dem Typewriter-Feld …', position, initial.remainingCount || position);
    }
    throw new Error('Sicherheitslimit erreicht (100.000 Zeichen).');
  } catch (error) {
    await setStatus('fehler', `Tastatureingabe fehlgeschlagen: ${error.message}`);
  } finally {
    try { await chrome.debugger.detach({ tabId }); } catch { /* tab may have closed */ }
    activeRun = false;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message?.type === 'RECOGNIZE') {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = sender.tab?.id ? sender.tab : activeTab;
      const state = await exerciseState(tab);
      sendResponse({ ok: true, ...state });
    } else if (message?.type === 'START') {
      if (activeRun) throw new Error('Es läuft bereits ein Tippvorgang.');
      const { targetTabId } = await chrome.storage.local.get('targetTabId');
      const tabId = sender.tab?.id || targetTabId;
      if (!tabId) throw new Error('Bitte zuerst „Text erkennen“ klicken.');
      typeText(tabId, Math.max(30, Math.min(1200, Number(message.speed) || 240)), Math.max(0, Math.min(50, Number(message.errors) || 0)), Math.max(1, Math.min(15, Number(message.countdown) || 5)));
      sendResponse({ ok: true });
    } else if (message?.type === 'STOP') {
      shouldStop = true;
      sendResponse({ ok: true });
    } else if (message?.type === 'STATUS') {
      const stored = await chrome.storage.local.get('status');
      sendResponse(stored.status || { status: 'bereit', message: 'Bereit.' });
    }
  })().catch(error => sendResponse({ error: error.message }));
  return true;
});
