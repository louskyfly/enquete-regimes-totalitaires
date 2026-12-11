/* ==================================================================
   Verrou de classe partagé avec Clio.
   Le professeur ferme l'accès depuis Clio : cette page se couvre,
   même si l'élève a gardé le lien direct de l'activité.
   Le professeur garde l'accès (localStorage « enquete-teacher »).
   ================================================================== */
(function () {
  'use strict';

  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const GATE = 'kleo/live/7d3f9a1c/gate';
  const PROJECT_ID = document.documentElement.dataset.clioProject || 'proj_regimes';
  const PROJECT = 'kleo/live/7d3f9a1c/project/' + PROJECT_ID;
  const TEACHER_CODE = '314324';

  function isTeacher() {
    try { if (localStorage.getItem('enquete-teacher') === '1') return true; } catch (e) {}
    return /(?:^|[?&])prof=1(?:&|$)/.test(location.search);
  }
  if (isTeacher()) return;

  let gateOpen = true;
  let projectOpen = true;
  let overlay = null;

  function makeOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'clio-gate-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483647',
      'display:flex', 'align-items:center', 'justify-content:center',
      'padding:24px', 'background:#F7F2E7',
      'font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif',
      'color:#152420', 'text-align:center'
    ].join(';');
    overlay.innerHTML = ''
      + '<div style="max-width:460px">'
      + '<div style="width:58px;height:58px;border-radius:16px;background:#152420;color:#F7F2E7;display:grid;place-items:center;margin:0 auto 18px;font-size:26px">🔒</div>'
      + '<p style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#B8542F;font-weight:700;margin:0 0 8px">HG-EMC SANCHEZ</p>'
      + '<h1 id="clio-gate-title" style="font-family:Fraunces,Georgia,serif;font-size:30px;line-height:1.05;margin:0 0 10px">Séance fermée</h1>'
      + '<p id="clio-gate-text" style="font-size:14px;line-height:1.5;color:#3C4B44;margin:0 0 18px">Le professeur n’a pas ouvert l’accès pour le moment.</p>'
      + '<button id="clio-gate-retry" style="border:0;border-radius:999px;background:#152420;color:#F7F2E7;padding:12px 20px;font:inherit;font-weight:600;cursor:pointer">Réessayer</button>'
      + '<p style="margin:22px 0 0"><button id="clio-gate-teacher" style="border:0;background:none;color:#8A8378;font:inherit;font-size:11px;text-decoration:underline;cursor:pointer">Accès professeur</button></p>'
      + '</div>';
    document.body.appendChild(overlay);
    overlay.querySelector('#clio-gate-retry').addEventListener('click', () => location.reload());
    overlay.querySelector('#clio-gate-teacher').addEventListener('click', () => {
      const code = window.prompt('Code professeur');
      if (code && code.trim() === TEACHER_CODE) {
        try { localStorage.setItem('enquete-teacher', '1'); } catch (e) {}
        location.reload();
      }
    });
    return overlay;
  }

  function apply() {
    const closed = !gateOpen || !projectOpen;
    if (closed) {
      const el = makeOverlay();
      const title = el.querySelector('#clio-gate-title');
      const text = el.querySelector('#clio-gate-text');
      if (!gateOpen) {
        title.textContent = 'Séance fermée';
        text.textContent = 'Le professeur a fermé l’accès de la classe. Reviens quand il l’ouvrira.';
      } else {
        title.textContent = 'Expérience fermée';
        text.textContent = 'Le professeur a fermé cette activité. Reviens quand elle sera rouverte.';
      }
      document.body.style.overflow = 'hidden';
    } else if (overlay) {
      overlay.remove();
      overlay = null;
      document.body.style.overflow = '';
    }
  }

  if (typeof mqtt === 'undefined') return;
  BROKERS.forEach((url) => {
    const client = mqtt.connect(url, {
      clientId: 'clio-gate-' + Math.random().toString(16).slice(2),
      clean: true,
      connectTimeout: 5000,
      reconnectPeriod: 6000
    });
    client.on('connect', () => {
      client.subscribe(GATE, { qos: 1 });
      client.subscribe(PROJECT, { qos: 1 });
    });
    client.on('message', (topic, payload) => {
      try {
        const data = JSON.parse(payload.toString());
        if (topic === GATE) gateOpen = data.open !== false;
        if (topic === PROJECT) projectOpen = data.open !== false;
        apply();
      } catch (e) {}
    });
    client.on('error', () => {});
  });
})();
