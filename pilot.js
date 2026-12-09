const find = (id) => document.getElementById(id);
const sections = ['check', 'question', 'handoff', 'complete'];
const titles = [
  'Welches Fahrzeug gehört zum Auftrag?',
  'Fahrzeug per Rückfrage klären',
  'Auftragsentwurf prüfen',
  'Übung abgeschlossen',
];
const progress = [...document.querySelectorAll('.steps li')];

function showStep(step) {
  sections.forEach((section, index) => {
    find(section).hidden = index !== step;
  });
  progress.forEach((item, index) => {
    item.classList.toggle('done', index < step);
    if (index === step) {
      item.setAttribute('aria-current', 'step');
    } else {
      item.removeAttribute('aria-current');
    }
  });
  find('step-title').textContent = titles[step];
  find('step-title').focus();
}

find('keep').addEventListener('click', () => {
  const feedback = find('feedback');
  feedback.hidden = false;
  feedback.textContent = 'Der Fabia ist nur auf dem alten Beleg bestätigt. Die Anfrage nennt einen anderen Wagen. Lassen Sie das heutige Fahrzeug offen.';
});
find('clear').addEventListener('click', () => showStep(1));

find('reply').addEventListener('click', () => {
  find('answer').hidden = false;
  find('reply').hidden = true;
  find('confirm').focus();
});
find('confirm').addEventListener('click', () => showStep(2));

find('review').addEventListener('change', () => {
  find('finish').disabled = !find('review').checked;
});
find('finish').addEventListener('click', () => {
  if (find('review').checked) showStep(3);
});

find('restart').addEventListener('click', () => {
  find('feedback').hidden = true;
  find('feedback').textContent = '';
  find('answer').hidden = true;
  find('reply').hidden = false;
  find('review').checked = false;
  find('finish').disabled = true;
  showStep(0);
});
