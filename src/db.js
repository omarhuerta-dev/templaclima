const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

// DATA_DIR permite apuntar a un disco persistente (por ejemplo en Render:
// un Disk montado en /data) para que la base de datos no se pierda en cada
// despliegue. Si no se define, se usa una carpeta local del proyecto.
const dataDir = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'db')
  : path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'visitas.sqlite'));
// Se usa el modo de journal por defecto (DELETE) en lugar de WAL: WAL necesita
// archivos auxiliares (-wal, -shm) con locking de archivos que en algunos
// discos persistentes de hosting en la nube no funciona de forma confiable
// y puede hacer que el proceso se caiga en la primera escritura "en caliente".
// Con el volumen de esta app (equipo chico, pocas visitas por dia) el modo
// por defecto es mas que suficiente.

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    rol TEXT NOT NULL DEFAULT 'tecnico', -- 'admin' | 'tecnico'
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS visitas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tecnico_id INTEGER NOT NULL REFERENCES usuarios(id),
    cliente_nombre TEXT NOT NULL,
    cliente_direccion TEXT,
    cliente_telefono TEXT,
    cliente_email TEXT,
    fecha_visita TEXT NOT NULL,
    tipo_equipo TEXT,
    marca_modelo TEXT,
    motivo_visita TEXT,
    trabajos_realizados TEXT, -- JSON array de checklist
    observaciones_tecnico TEXT,
    estado_equipo TEXT,
    comentario_ia TEXT,
    comentario_generado_con TEXT, -- 'ia' | 'plantilla'
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS fotos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visita_id INTEGER NOT NULL REFERENCES visitas(id) ON DELETE CASCADE,
    archivo TEXT NOT NULL,
    comentario TEXT,
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Migracion liviana: agrega la columna "comentario" a fotos si la base de
// datos ya existia de una version anterior del sistema (SQLite no soporta
// "ADD COLUMN IF NOT EXISTS", asi que se revisa a mano).
const columnasFotos = db.prepare('PRAGMA table_info(fotos)').all();
if (!columnasFotos.some((c) => c.name === 'comentario')) {
  db.exec('ALTER TABLE fotos ADD COLUMN comentario TEXT');
  console.log('[setup] Migracion aplicada: fotos.comentario');
}

// Seed del usuario administrador inicial, si no existe ninguno
const existeAlguno = db.prepare('SELECT COUNT(*) AS c FROM usuarios').get();
if (existeAlguno.c === 0) {
  const nombre = process.env.ADMIN_NAME || 'Administrador';
  const email = (process.env.ADMIN_EMAIL || 'admin@templaclima.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'admin1234';
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(
    'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (?, ?, ?, ?)'
  ).run(nombre, email, hash, 'admin');
  console.log(`[setup] Usuario administrador creado: ${email} (cambiar la clave luego de iniciar sesion)`);
}

module.exports = db;
