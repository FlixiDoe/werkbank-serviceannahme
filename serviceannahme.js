{
  const field = (id) => document.getElementById(id);
  const input = (id) => field(id).value.trim();
  const stages = ['order-empty', 'order-fields', 'order-preview'];
  const labels = ['Auftragsdaten', 'Auftragsdaten', 'Auftragsentwürfe'];
  const states = ['Offen', 'In Prüfung', 'Entwurf erstellt'];
  const steps = [...document.querySelectorAll('.steps li')];
  let fileRevision = 0;
  let source = '';
  let aiSelected = false;
  let aiBusy = false;
  let revision = 0;

  const say = (message) => { field('ai-status').textContent = message; };

  function setAiBusy(busy) {
    aiBusy = busy;
    for (const id of ['ai-intake', 'manual-intake', 'draft-button']) field(id).disabled = busy;
  }

  function invalidateAi() {
    revision += 1;
    aiSelected = false;
    say('');
  }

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
    invalidateAi();
    field('request').value = text;
    field('request').setCustomValidity('');
    showStage(0, false);
  }

  field('request').addEventListener('input', () => {
    fileRevision += 1;
    invalidateAi();
    field('request').setCustomValidity('');
    showStage(0, false);
    field('file-result').textContent = '';
  });

  field('channel').addEventListener('change', () => {
    invalidateAi();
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

  field('intake').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (aiBusy) return;
    const text = input('request');
    if (!text) {
      field('request').setCustomValidity('Bitte geben Sie einen Anfragetext ein.');
      field('request').reportValidity();
      return;
    }
    if (event.submitter?.id !== 'manual-intake') {
      await runAiIntake(text);
      return;
    }
    aiSelected = false;
    say('');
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

  function orderFacts() {
    return {
      service: input('service'),
      vehicle: input('vehicle'),
      oldVehicle: input('old-vehicle'),
      tires: input('tires'),
      dateWish: input('date-wish'),
      callback: field('callback').checked,
      internal: input('internal'),
    };
  }

  async function runAiIntake(mail) {
    const requestRevision = revision;
    const report = (message) => { if (requestRevision === revision) say(message); };
    setAiBusy(true);
    report('KI wird vorbereitet …');
    try {
      const { reviewMail, draftReply, browserModel } = await import('./mail-agents.mjs');
      const model = browserModel(report);
      const facts = await reviewMail(mail, model);
      if (requestRevision !== revision) return;
      const previousInternal = source === mail ? input('internal') : '';
      field('order-fields').reset();
      field('service').setCustomValidity('');
      field('service').value = facts.service;
      field('old-vehicle').value = facts.oldVehicle;
      field('vehicle').value = facts.vehicle;
      field('date-wish').value = facts.dateWish;
      field('tires').value = facts.tires;
      field('callback').checked = facts.callback;
      field('internal').value = previousInternal;
      source = mail;
      aiSelected = true;
      updateQuestion();
      if (!facts.service) {
        report('Die Leistung ist nicht eindeutig. Ergänzen Sie sie vor dem Entwurf.');
        showStage(1);
        return;
      }
      const order = orderFacts();
      try {
        const generated = await draftReply(order, model);
        if (requestRevision !== revision) return;
        renderDraft(order, generated);
        report('KI-Entwürfe bereit. Prüfen Sie die Angaben vor der Übergabe.');
      } catch {
        if (requestRevision !== revision) return;
        showStage(1);
        report('Die Angaben wurden geprüft. Der KI-Entwurf war unvollständig. Sie können ihn erneut erstellen.');
      }
    } catch (error) {
      if (requestRevision !== revision) return;
      report(error.message.includes('WebGPU')
        ? 'Für die lokale KI wird ein Browser mit WebGPU benötigt. Die manuelle Erfassung steht bereit.'
        : 'Die lokale KI konnte die Mail gerade nicht verarbeiten. Erneut versuchen oder manuell erfassen.');
    } finally {
      setAiBusy(false);
    }
  }

  field('order-fields').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (aiBusy) return;
    const order = orderFacts();
    if (!order.service) {
      field('service').setCustomValidity('Bitte geben Sie eine Leistung ein.');
      field('service').reportValidity();
      return;
    }
    if (!aiSelected) {
      renderDraft(order);
      return;
    }
    const requestRevision = revision;
    const report = (message) => { if (requestRevision === revision) say(message); };
    setAiBusy(true);
    report('KI-Entwürfe werden aktualisiert …');
    try {
      const { draftReply, browserModel } = await import('./mail-agents.mjs');
      const generated = await draftReply(order, browserModel(report));
      if (requestRevision !== revision) return;
      if (JSON.stringify(order) !== JSON.stringify(orderFacts())) {
        report('Die Angaben wurden geändert. Erstellen Sie die Entwürfe erneut.');
        return;
      }
      renderDraft(order, generated);
      report('KI-Entwürfe bereit. Prüfen Sie die Angaben vor der Übergabe.');
    } catch {
      if (requestRevision === revision) report('Der KI-Entwurf war unvollständig. Erneut versuchen oder manuell erfassen.');
    } finally {
      setAiBusy(false);
    }
  });

  function renderDraft({ service, vehicle, oldVehicle, tires, dateWish, callback, internal }, generated) {
    field('workshop-output').value = [
      'Eingang: ' + input('channel'),
      'Leistung: ' + service,
      'Fahrzeug: ' + (vehicle || 'Offen · Rückfrage erforderlich'),
      oldVehicle && 'Fahrzeug auf Altbeleg: ' + oldVehicle,
      tires && 'Rädersatz: ' + tires,
      dateWish && 'Terminwunsch: ' + dateWish + ' (offen)',
      callback && 'Vor Zusatzarbeiten Rückruf.',
      internal && 'Interner Hinweis: ' + internal,
      generated && '\nZusammenfassung: ' + generated.workshop,
    ].filter(Boolean).join('\n');

    field('customer-output').value = generated?.customer || [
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
  }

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
