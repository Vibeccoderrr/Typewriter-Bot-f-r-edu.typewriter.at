(() => {
  const thresholds = Object.freeze({ 1: 99, 2: 98, 3: 97, 4: 96 });
  const minimumPerMinute = 35; // 350 Anschläge in 10 Minuten

  window.TypewriterGradeTarget = Object.freeze({
    set(root, grade) {
      root.querySelectorAll('.grade-option').forEach(button => {
        const selected = Number(button.dataset.grade) === Number(grade);
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
    },
    async load(root) {
      const { targetGrade } = await chrome.storage.local.get('targetGrade');
      const grade = thresholds[targetGrade] ? Number(targetGrade) : 2;
      this.set(root, grade);
      return grade;
    },
    async save(grade) {
      await chrome.storage.local.set({ targetGrade: Number(grade) });
    },
    describe(grade, speed, errors) {
      const minimumAccuracy = thresholds[grade] || thresholds[2];
      const allowedErrors = 100 - minimumAccuracy;
      const speedOkay = Number(speed) >= minimumPerMinute;
      const errorsOkay = Number(errors) <= allowedErrors;
      const speedText = speedOkay
        ? `Tempo ${Math.round(Number(speed))}/min reicht.`
        : `Tempo auf mindestens ${minimumPerMinute}/min erhöhen.`;
      const errorsText = errorsOkay
        ? `Fehler-Richtwert ${Number(errors)}% passt.`
        : `Fehler-Richtwert auf höchstens ${allowedErrors}% senken (aktuell ${Number(errors)}%).`;
      return `Note ${grade} oder besser: mindestens ${minimumAccuracy}% richtig und 350 Anschläge/10 min. ${speedText} ${errorsText} Richtwert, keine Notengarantie.`;
    }
  });
})();
