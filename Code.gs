/**
 * TRACKER DE SALUD — Backend multiusuario (Google Apps Script)
 * --------------------------------------------------------------
 * - Hoja "Usuarios": cuentas con contraseña encriptada (hash + salt por usuario).
 * - Hoja "Registro": check-ins/check-outs de TODOS los usuarios, cada fila marcada
 *   con su Usuario. Un usuario normal solo puede leer/escribir sus propias filas.
 *   Jimena (rol "admin") puede leer TODAS las filas para el panel de comparación.
 *
 * SETUP:
 * 1. Sheet nuevo → Extensiones → Apps Script → pega este archivo.
 * 2. Ejecuta la función `seedAdmin` UNA VEZ desde el editor (▶) para crear tu propio
 *    usuario admin. Cambia ADMIN_USER / ADMIN_NAME / ADMIN_PASS abajo antes de correrla.
 * 3. Implementar → Nueva implementación → Aplicación web → Ejecutar como "Yo",
 *    acceso "Cualquier usuario". Copia la URL /exec para config.js del frontend.
 * 4. Cada vez que edites este archivo, vuelve a implementar (nueva versión).
 *
 * SEGURIDAD (léelo): las contraseñas se guardan con hash SHA-256 + salt único por
 * usuario, nunca en texto plano. No hay "olvidé mi contraseña" ni 2FA — nivel
 * adecuado para una competencia amistosa entre conocidos, no para datos médicos
 * o financieros sensibles.
 */

const USERS_SHEET = 'Usuarios';
const USERS_HEADERS = ['Usuario', 'Nombre', 'Salt', 'Hash', 'Rol'];

const LOG_SHEET = 'Registro';
const LOG_HEADERS = [
  'Usuario', 'Fecha', 'Sueño (1-10)', 'Entrenó', 'Tipo Entreno', 'Minutos',
  'Sensación (1-10)', 'Fatiga (1-10)', 'Lectura 15min', 'Estiramiento',
  'Hora Check-in', 'Hora Check-out'
];

// --- Cambia esto antes de correr seedAdmin() una sola vez ---
const ADMIN_USER = 'jimena';
const ADMIN_NAME = 'Jimena';
const ADMIN_PASS = 'CAMBIA_ESTA_CLAVE_ANTES_DE_CORRER';
// --------------------------------------------------------------

function getSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function randomSalt_() {
  return Utilities.getUuid();
}

function hashPassword_(password, salt) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password + ':' + salt);
  return Utilities.base64Encode(digest);
}

function findUserRow_(sheet, usuario) {
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).toLowerCase() === String(usuario).toLowerCase()) return { rowIndex: i + 1, row: data[i] };
  }
  return null;
}

function verifyCredentials_(usuario, password) {
  const sheet = getSheet_(USERS_SHEET, USERS_HEADERS);
  const found = findUserRow_(sheet, usuario);
  if (!found) return { ok: false, error: 'Usuario no encontrado' };
  const [, nombre, salt, hash, rol] = found.row;
  if (hashPassword_(password, salt) !== hash) return { ok: false, error: 'Contraseña incorrecta' };
  return { ok: true, usuario: usuario, nombre: nombre, rol: rol };
}

/** Ejecuta esto UNA VEZ desde el editor de Apps Script (▶ Run) para crear tu admin. */
function seedAdmin() {
  const sheet = getSheet_(USERS_SHEET, USERS_HEADERS);
  if (findUserRow_(sheet, ADMIN_USER)) {
    Logger.log('Ese usuario ya existe.');
    return;
  }
  const salt = randomSalt_();
  const hash = hashPassword_(ADMIN_PASS, salt);
  sheet.appendRow([ADMIN_USER, ADMIN_NAME, salt, hash, 'admin']);
  Logger.log('Admin creado: ' + ADMIN_USER);
}

function findLogRow_(sheet, usuario, fecha) {
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const rowUser = String(data[i][0]).toLowerCase();
    const rowDate = data[i][1] instanceof Date
      ? Utilities.formatDate(data[i][1], Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(data[i][1]);
    if (rowUser === String(usuario).toLowerCase() && rowDate === fecha) return i + 1;
  }
  return -1;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;

    if (action === 'login') {
      const result = verifyCredentials_(payload.usuario, payload.password);
      return json_(result);
    }

    if (action === 'createUser') {
      const admin = verifyCredentials_(payload.adminUsuario, payload.adminPassword);
      if (!admin.ok || admin.rol !== 'admin') return json_({ ok: false, error: 'No autorizado' });
      const usersSheet = getSheet_(USERS_SHEET, USERS_HEADERS);
      if (findUserRow_(usersSheet, payload.nuevoUsuario)) return json_({ ok: false, error: 'Ese usuario ya existe' });
      const salt = randomSalt_();
      const hash = hashPassword_(payload.nuevoPassword, salt);
      usersSheet.appendRow([payload.nuevoUsuario, payload.nuevoNombre, salt, hash, payload.nuevoRol || 'user']);
      return json_({ ok: true });
    }

    if (action === 'checkin' || action === 'checkout') {
      const auth = verifyCredentials_(payload.usuario, payload.password);
      if (!auth.ok) return json_({ ok: false, error: auth.error });
      const sheet = getSheet_(LOG_SHEET, LOG_HEADERS);
      let row = findLogRow_(sheet, payload.usuario, payload.date);
      if (row === -1) {
        sheet.appendRow([payload.usuario, payload.date, '', '', '', '', '', '', '', '', '', '']);
        row = sheet.getLastRow();
      }
      const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm');
      if (action === 'checkin') {
        sheet.getRange(row, 3).setValue(payload.sleep);
        sheet.getRange(row, 11).setValue(now);
      } else {
        sheet.getRange(row, 4).setValue(payload.trained ? 'Sí' : 'No');
        sheet.getRange(row, 5).setValue(payload.trainingType || '');
        sheet.getRange(row, 6).setValue(payload.minutes || '');
        sheet.getRange(row, 7).setValue(payload.feeling || '');
        sheet.getRange(row, 8).setValue(payload.fatigue || '');
        sheet.getRange(row, 9).setValue(payload.reading ? 'Sí' : 'No');
        sheet.getRange(row, 10).setValue(payload.stretch ? 'Sí' : 'No');
        sheet.getRange(row, 12).setValue(now);
      }
      return json_({ ok: true });
    }

    if (action === 'misDatos') {
      const auth = verifyCredentials_(payload.usuario, payload.password);
      if (!auth.ok) return json_({ ok: false, error: auth.error });
      const sheet = getSheet_(LOG_SHEET, LOG_HEADERS);
      const rows = readLogRows_(sheet).filter(r => r.usuario.toLowerCase() === payload.usuario.toLowerCase());
      return json_({ ok: true, nombre: auth.nombre, registros: rows });
    }

    if (action === 'admin') {
      const auth = verifyCredentials_(payload.usuario, payload.password);
      if (!auth.ok || auth.rol !== 'admin') return json_({ ok: false, error: 'No autorizado' });
      const logSheet = getSheet_(LOG_SHEET, LOG_HEADERS);
      const usersSheet = getSheet_(USERS_SHEET, USERS_HEADERS);
      const usersData = usersSheet.getDataRange().getValues();
      const nombresPorUsuario = {};
      for (let i = 1; i < usersData.length; i++) nombresPorUsuario[usersData[i][0]] = usersData[i][1];
      const rows = readLogRows_(logSheet).map(r => Object.assign(r, { nombre: nombresPorUsuario[r.usuario] || r.usuario }));
      return json_({ ok: true, usuarios: Object.keys(nombresPorUsuario).map(u => ({ usuario: u, nombre: nombresPorUsuario[u] })), registros: rows });
    }

    return json_({ ok: false, error: 'Acción no reconocida' });
  } catch (err) {
    return json_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function readLogRows_(sheet) {
  const data = sheet.getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (!r[0] || !r[1]) continue;
    const fecha = r[1] instanceof Date
      ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(r[1]);
    rows.push({
      usuario: r[0], fecha: fecha, sueno: r[2] || null, entreno: r[3] || null,
      tipoEntreno: r[4] || null, minutos: r[5] || null, sensacion: r[6] || null,
      fatiga: r[7] || null, lectura: r[8] === 'Sí', estiramiento: r[9] === 'Sí',
      horaCheckin: r[10] || null, horaCheckout: r[11] || null
    });
  }
  return rows;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
