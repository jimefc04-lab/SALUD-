// ---------- Sesión ----------
// La contraseña se guarda solo en sessionStorage (se borra al cerrar la pestaña),
// no en localStorage, para no dejarla escrita permanentemente en el navegador.
function getSession() {
  const raw = sessionStorage.getItem('sesion');
  return raw ? JSON.parse(raw) : null;
}
function setSession(data) { sessionStorage.setItem('sesion', JSON.stringify(data)); }
function clearSession() { sessionStorage.removeItem('sesion'); }
function requireSession() {
  const s = getSession();
  if (!s) { window.location.href = 'login.html'; return null; }
  return s;
}

// ---------- API ----------
async function api(action, extra) {
  const s = getSession();
  const body = Object.assign({ action, usuario: s ? s.usuario : undefined, password: s ? s.password : undefined }, extra || {});
  const res = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  return res.json();
}

// ---------- Fechas ----------
function isoDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function todayISO() { return isoDate(new Date()); }
function daysAgoISO(n) { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); }
function startOfWeekISO(offsetWeeks = 0) {
  const d = new Date();
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow - offsetWeeks * 7);
  return isoDate(d);
}

// ---------- Score ----------
function dayScore(r) {
  if (!r) return null;
  const sleep = r.sueno ?? null;
  const fatigue = r.fatiga ?? null;
  if (sleep === null && fatigue === null) return null;
  const sleepC = sleep ?? 6.5;
  const recoveryC = fatigue !== null ? (10 - fatigue) : 6.5;
  const feelingC = (r.entreno === 'Sí' && r.sensacion) ? r.sensacion : 7;
  const consistencyC = r.entreno === 'Sí' ? 10 : (r.entreno === 'No' ? 4 : 6);
  return Math.round((sleepC * 0.3 + recoveryC * 0.3 + feelingC * 0.2 + consistencyC * 0.2) * 10);
}
function scoreColor(score) { if (score === null) return '#282b36'; if (score >= 75) return '#5ed9a6'; if (score >= 55) return '#ffc857'; return '#ff6b6b'; }
function scoreLabel(score) { if (score === null) return '—'; if (score >= 85) return 'Excelente'; if (score >= 70) return 'Buena'; if (score >= 55) return 'Regular'; return 'Atención'; }
function byDateMap(records) { const m = {}; records.forEach(r => m[r.fecha] = r); return m; }

function weekStats(records, offsetWeeks) {
  const days = [];
  for (let i = 0; i < 7; i++) days.push(daysAgoISO(i + offsetWeeks * 7));
  const map = byDateMap(records);
  const rows = days.map(d => map[d]).filter(Boolean);
  const scores = rows.map(dayScore).filter(s => s !== null);
  const sleeps = rows.map(r => r.sueno).filter(v => v !== undefined && v !== null);
  const fatigues = rows.map(r => r.fatiga).filter(v => v !== undefined && v !== null);
  const minutes = rows.reduce((sum, r) => sum + (Number(r.minutos) || 0), 0);
  return {
    score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    sleep: sleeps.length ? (sleeps.reduce((a, b) => a + b, 0) / sleeps.length) : null,
    fatigue: fatigues.length ? (fatigues.reduce((a, b) => a + b, 0) / fatigues.length) : null,
    minutes
  };
}

function trainingStreak(records) {
  const map = byDateMap(records);
  let streak = 0; let cursor = new Date();
  for (let i = 0; i < 400; i++) {
    const iso = isoDate(cursor); const r = map[iso];
    if (iso === todayISO() && (!r || r.entreno === undefined)) { cursor.setDate(cursor.getDate() - 1); continue; }
    if (r && r.entreno === 'Sí') { streak++; cursor.setDate(cursor.getDate() - 1); } else break;
  }
  return streak;
}
