{
  const field = (id) => document.getElementById(id);
  const input = (id) => field(id).value.trim();
  const stages = ['order-empty', 'order-fields', 'order-preview'];
  const labels = ['Auftragsdaten', 'Auftragsdaten', 'Auftragsentwürfe'];
  const states = ['Offen', 'In Prüfung', 'Entwurf erstellt'];
  const steps = [...document.querySelectorAll('.steps li')];
  let fileRevision = 0;
  let source = '';

  function showStage(stage, focus = true) {
    stages.forEach((id, index) => {
      field(id).hidden = index !== stage;
    });
    steps.forEach((step, index) => {
      step.classList.toggle('done', index < stage);
      if (index === stage) {
        step.setAttribute('aria-current', 'step');
      } else {
        step.removeAttribute('aria-current');
      }
    });
    field('order-title').textContent = labels[stage];
    field('order-state').textContent = states[stage];
    field('order-state').classList.remove('reviewed');
    if (focus) field('order-title').focus();
  }

  function updateQuestion() {
    field('vehicle-question').hidden = Boolean(input('vehicle'));
  }

  function resetReview() {
    field('review').checked = false;
    field('finish').disabled = true;
    field('finish').hidden = false;
    field('review-label').hidden = false;
    field('review-complete').hidden = true;
    field('copy-result').textContent = '';
  }

  function setRequest(text) {
    field('request').value = text;
    field('request').setCustomValidity('');
    showStage(0, false);
  }

  field('request').addEventListener('input', () => {
    fileRevision += 1;
    field('request').setCustomValidity('');
    showStage(0, false);
    field('file-result').textContent = '';
  });

  field('channel').addEventListener('change', () => {
    showStage(0, false);
  });

  field('text-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    const revision = ++fileRevision;
    event.target.value = '';
    if (!file) return;
    const status = field('file-result');
    status.textContent = '';
    try {
      if (!/\.txt$/i.test(file.name) || file.size > 16000) {
        throw new Error('Bitte wählen Sie eine kleine .txt-Datei.');
      }
      const text = (await file.text()).trim();
      if (revision !== fileRevision) return;
      if (!text || text.length > 4000 || text.includes('\u0000')) {
        throw new Error('Die Textdatei muss 1 bis 4.000 Zeichen enthalten.');
      }
      setRequest(text);
      status.textContent = 'Textdatei übernommen.';
    } catch (error) {
      if (revision === fileRevision) {
        status.textContent = error.message || 'Die Datei konnte nicht gelesen werden.';
      }
    }
  });

  field('intake').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input('request');
    if (!text) {
      field('request').setCustomValidity('Bitte geben Sie einen Anfragetext ein.');
      field('request').reportValidity();
      return;
    }
    if (text !== source) {
      field('order-fields').reset();
      field('service').setCustomValidity('');
      const wantsWheelChange = /\bRäderwechsel\b|\bRäder wechseln\b/i.test(text);
      const hasNegation = /\b(?:kein\w*|nicht)\b/i.test(text);
      if (wantsWheelChange && !hasNegation) field('service').value = 'Räderwechsel';
      source = text;
    }
    updateQuestion();
    showStage(1);
  });

  field('vehicle').addEventListener('input', updateQuestion);
  field('service').addEventListener('input', () => field('service').setCustomValidity(''));

  field('order-fields').addEventListener('submit', (event) => {
    event.preventDefault();
    const service = input('service');
    if (!service) {
      field('service').setCustomValidity('Bitte geben Sie eine Leistung ein.');
      field('service').reportValidity();
      return;
    }
    const vehicle = input('vehicle');
    const old = input('old-vehicle');
    const tires = input('tires');
    const dateWish = input('date-wish');
    const callback = field('callback').checked;
    const internal = input('internal');

    field('workshop-output').value = [
      'Eingang: ' + input('channel'),
      'Leistung: ' + service,
      'Fahrzeug: ' + (vehicle || 'Offen · Rückfrage erforderlich'),
      old && 'Fahrzeug auf Altbeleg: ' + old,
      tires && 'Rädersatz: ' + tires,
      dateWish && 'Terminwunsch: ' + dateWish + ' (offen)',
      callback && 'Vor Zusatzarbeiten Rückruf.',
      internal && 'Interner Hinweis: ' + internal,
    ].filter(Boolean).join('\n');

    field('customer-output').value = [
      'Vielen Dank für Ihre Anfrage.',
      'Gewünschte Leistung: ' + service,
      vehicle ? 'Fahrzeug: ' + vehicle : 'Für welches Fahrzeug ist die Anfrage gedacht?',
      tires && 'Vermerk zum Rädersatz: ' + tires,
      dateWish && 'Ihr Terminwunsch ist vorgemerkt. Ein Termin ist noch offen.',
      callback && 'Vor Zusatzarbeiten rufen wir Sie an.',
    ].filter(Boolean).join('\n');

    field('vehicle-status').classList.toggle('pending', !vehicle);
    field('vehicle-status').textContent = vehicle
      ? 'Fahrzeug im Entwurf: ' + vehicle
      : 'Fahrzeug offen. Der Kundenentwurf enthält die Rückfrage.';
    resetReview();
    showStage(2);
  });

  field('review').addEventListener('change', () => {
    field('finish').disabled = !field('review').checked;
  });

  field('finish').addEventListener('click', () => {
    if (!field('review').checked) return;
    field('finish').hidden = true;
    field('review-label').hidden = true;
    field('review-complete').hidden = false;
    field('order-state').textContent = 'Geprüft';
    field('order-state').classList.add('reviewed');
    field('order-title').focus();
  });

  field('edit-fields').addEventListener('click', () => showStage(1));

  field('new-case').addEventListener('click', () => {
    fileRevision += 1;
    source = '';
    field('intake').reset();
    field('order-fields').reset();
    field('service').setCustomValidity('');
    field('workshop-output').value = '';
    field('customer-output').value = '';
    field('file-result').textContent = '';
    resetReview();
    setRequest('');
    field('request').focus();
  });

  for (const button of field('order-preview').querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const area = field(button.dataset.copy);
      const result = field('copy-result');
      try {
        await navigator.clipboard.writeText(area.value);
        result.textContent = 'Text kopiert.';
      } catch {
        area.focus();
        area.select();
        result.textContent = 'Text markiert. Jetzt können Sie ihn kopieren.';
      }
    });
  }
}
