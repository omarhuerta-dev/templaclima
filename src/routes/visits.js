const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { generarComentarioTecnico } = require('../utils/ai');
const { generarPdfVisita } = require('../utils/pdf');

const router = express.Router();

// DATA_DIR permite apuntar a un disco persistente (ver src/db.js)
const uploadsRoot = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'uploads')
  : path.join(__dirname, '..', '..', 'uploads');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(uploadsRoot, 'tmp');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024, files: 12 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('Solo se permiten archivos de imagen.'));
  },
});

const TRABAJOS_DISPONIBLES = [
  'Limpieza de filtros',
  'Revisión de nivel de gas refrigerante',
  'Revisión eléctrica / conexiones',
  'Limpieza de serpentina (evaporadora/condensadora)',
  'Revisión de drenaje / desagüe',
  'Revisión de compresor',
  'Instalación de equipo nuevo',
  'Puesta en marcha',
  'Diagnóstico de falla',
  'Reemplazo de repuesto',
  'Carga de gas refrigerante',
  'Mantenimiento preventivo general',
];

router.get('/', requireLogin, (req, res) => {
  const esAdmin = req.session.usuario.rol === 'admin';
  const visitas = esAdmin
    ? db
        .prepare(
          `SELECT v.*, u.nombre AS tecnico_nombre FROM visitas v
           JOIN usuarios u ON u.id = v.tecnico_id
           ORDER BY v.creado_en DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT v.*, u.nombre AS tecnico_nombre FROM visitas v
           JOIN usuarios u ON u.id = v.tecnico_id
           WHERE v.tecnico_id = ?
           ORDER BY v.creado_en DESC`
        )
        .all(req.session.usuario.id);

  res.render('dashboard', { visitas, usuario: req.session.usuario });
});

router.get('/visitas/nueva', requireLogin, (req, res) => {
  res.render('visit-new', {
    trabajosDisponibles: TRABAJOS_DISPONIBLES,
    usuario: req.session.usuario,
    error: null,
    valores: {},
  });
});

router.post('/visitas', requireLogin, upload.array('fotos', 12), async (req, res) => {
  const b = req.body;

  if (!b.cliente_nombre || !b.fecha_visita) {
    limpiarArchivosTemp(req.files);
    return res.render('visit-new', {
      trabajosDisponibles: TRABAJOS_DISPONIBLES,
      usuario: req.session.usuario,
      error: 'El nombre del cliente y la fecha de visita son obligatorios.',
      valores: b,
    });
  }

  const trabajosSeleccionados = [].concat(b.trabajos_realizados || []).filter(Boolean);

  const visitaParaIA = {
    cliente_nombre: b.cliente_nombre,
    tipo_equipo: b.tipo_equipo,
    marca_modelo: b.marca_modelo,
    motivo_visita: b.motivo_visita,
    trabajos_realizados_lista: trabajosSeleccionados,
    observaciones_tecnico: b.observaciones_tecnico,
    estado_equipo: b.estado_equipo,
  };

  let comentario;
  try {
    comentario = await generarComentarioTecnico(visitaParaIA);
  } catch (e) {
    comentario = { texto: b.observaciones_tecnico || '', generadoCon: 'plantilla' };
  }

  const insert = db.prepare(`
    INSERT INTO visitas (
      tecnico_id, cliente_nombre, cliente_direccion, cliente_telefono, cliente_email,
      fecha_visita, tipo_equipo, marca_modelo, motivo_visita, trabajos_realizados,
      observaciones_tecnico, estado_equipo, comentario_ia, comentario_generado_con
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = insert.run(
    req.session.usuario.id,
    b.cliente_nombre,
    b.cliente_direccion || null,
    b.cliente_telefono || null,
    b.cliente_email || null,
    b.fecha_visita,
    b.tipo_equipo || null,
    b.marca_modelo || null,
    b.motivo_visita || null,
    JSON.stringify(trabajosSeleccionados),
    b.observaciones_tecnico || null,
    b.estado_equipo || null,
    comentario.texto,
    comentario.generadoCon
  );

  const visitaId = info.lastInsertRowid;
  guardarFotosSubidas(visitaId, req.files, b.foto_comentarios);

  res.redirect(`/visitas/${visitaId}`);
});

router.get('/visitas/:id', requireLogin, (req, res) => {
  const visita = obtenerVisitaAccesible(req);
  if (!visita) return res.status(404).send('Visita no encontrada.');

  const fotos = db.prepare('SELECT * FROM fotos WHERE visita_id = ?').all(visita.id);
  res.render('visit-detail', { visita, fotos, usuario: req.session.usuario });
});

router.get('/visitas/:id/editar', requireLogin, (req, res, next) => {
  try {
    // obtenerVisitaAccesible ya permite solo al admin o al tecnico dueño de
    // la visita, que es exactamente el permiso que necesitamos para editar.
    const visita = obtenerVisitaAccesible(req);
    if (!visita) return res.status(404).send('Visita no encontrada.');

    let trabajos = [];
    try {
      trabajos = JSON.parse(visita.trabajos_realizados || '[]');
    } catch (e) {
      trabajos = [];
    }

    const fotosExistentes = db.prepare('SELECT * FROM fotos WHERE visita_id = ?').all(visita.id);

    res.render('visit-new', {
      trabajosDisponibles: TRABAJOS_DISPONIBLES,
      usuario: req.session.usuario,
      error: null,
      modoEdicion: true,
      visitaId: visita.id,
      fotosExistentes,
      valores: {
        cliente_nombre: visita.cliente_nombre,
        cliente_direccion: visita.cliente_direccion,
        cliente_telefono: visita.cliente_telefono,
        cliente_email: visita.cliente_email,
        fecha_visita: visita.fecha_visita,
        tipo_equipo: visita.tipo_equipo,
        marca_modelo: visita.marca_modelo,
        motivo_visita: visita.motivo_visita,
        trabajos_realizados: trabajos,
        observaciones_tecnico: visita.observaciones_tecnico,
        estado_equipo: visita.estado_equipo,
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post('/visitas/:id/editar', requireLogin, upload.array('fotos', 12), async (req, res, next) => {
  try {
    const visita = obtenerVisitaAccesible(req);
    if (!visita) {
      limpiarArchivosTemp(req.files);
      return res.status(404).send('Visita no encontrada.');
    }

    const b = req.body;
    const trabajosSeleccionados = [].concat(b.trabajos_realizados || []).filter(Boolean);

    if (!b.cliente_nombre || !b.fecha_visita) {
      limpiarArchivosTemp(req.files);
      const fotosExistentes = db.prepare('SELECT * FROM fotos WHERE visita_id = ?').all(visita.id);
      return res.render('visit-new', {
        trabajosDisponibles: TRABAJOS_DISPONIBLES,
        usuario: req.session.usuario,
        error: 'El nombre del cliente y la fecha de visita son obligatorios.',
        modoEdicion: true,
        visitaId: visita.id,
        fotosExistentes,
        valores: { ...b, trabajos_realizados: trabajosSeleccionados },
      });
    }

    const visitaParaIA = {
      cliente_nombre: b.cliente_nombre,
      tipo_equipo: b.tipo_equipo,
      marca_modelo: b.marca_modelo,
      motivo_visita: b.motivo_visita,
      trabajos_realizados_lista: trabajosSeleccionados,
      observaciones_tecnico: b.observaciones_tecnico,
      estado_equipo: b.estado_equipo,
    };

    let comentario;
    try {
      comentario = await generarComentarioTecnico(visitaParaIA);
    } catch (e) {
      comentario = { texto: b.observaciones_tecnico || '', generadoCon: 'plantilla' };
    }

    db.prepare(
      `UPDATE visitas SET
         cliente_nombre = ?, cliente_direccion = ?, cliente_telefono = ?, cliente_email = ?,
         fecha_visita = ?, tipo_equipo = ?, marca_modelo = ?, motivo_visita = ?,
         trabajos_realizados = ?, observaciones_tecnico = ?, estado_equipo = ?,
         comentario_ia = ?, comentario_generado_con = ?
       WHERE id = ?`
    ).run(
      b.cliente_nombre,
      b.cliente_direccion || null,
      b.cliente_telefono || null,
      b.cliente_email || null,
      b.fecha_visita,
      b.tipo_equipo || null,
      b.marca_modelo || null,
      b.motivo_visita || null,
      JSON.stringify(trabajosSeleccionados),
      b.observaciones_tecnico || null,
      b.estado_equipo || null,
      comentario.texto,
      comentario.generadoCon,
      visita.id
    );

    guardarFotosSubidas(visita.id, req.files, b.foto_comentarios);

    res.redirect(`/visitas/${visita.id}`);
  } catch (e) {
    next(e);
  }
});

router.get('/uploads/:visitaId/:archivo', requireLogin, (req, res) => {
  const visita = db.prepare('SELECT * FROM visitas WHERE id = ?').get(req.params.visitaId);
  if (!visita) return res.status(404).send('No encontrado.');

  const esAdmin = req.session.usuario.rol === 'admin';
  if (!esAdmin && visita.tecnico_id !== req.session.usuario.id) {
    return res.status(403).send('No tenes acceso a esta foto.');
  }

  const archivo = path.basename(req.params.archivo); // evita path traversal
  const ruta = path.join(uploadsRoot, String(visita.id), archivo);
  if (!fs.existsSync(ruta)) return res.status(404).send('No encontrado.');
  res.sendFile(ruta);
});

router.get('/visitas/:id/pdf', requireLogin, (req, res) => {
  const visita = obtenerVisitaAccesible(req);
  if (!visita) return res.status(404).send('Visita no encontrada.');

  const tecnico = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(visita.tecnico_id);
  const fotosDb = db.prepare('SELECT * FROM fotos WHERE visita_id = ?').all(visita.id);
  const fotos = fotosDb.map((f) => ({
    ...f,
    rutaCompleta: path.join(uploadsRoot, String(visita.id), f.archivo),
  }));

  generarPdfVisita({ visita, tecnico, fotos, res });
});

function obtenerVisitaAccesible(req) {
  const esAdmin = req.session.usuario.rol === 'admin';
  const visita = db
    .prepare(
      `SELECT v.*, u.nombre AS tecnico_nombre FROM visitas v
       JOIN usuarios u ON u.id = v.tecnico_id
       WHERE v.id = ?`
    )
    .get(req.params.id);
  if (!visita) return null;
  if (!esAdmin && visita.tecnico_id !== req.session.usuario.id) return null;
  return visita;
}

function limpiarArchivosTemp(files) {
  (files || []).forEach((f) => {
    fs.unlink(f.path, () => {});
  });
}

// Mueve las fotos subidas (temporales) a la carpeta de la visita y guarda
// el registro en la base de datos, junto con el comentario de cada una
// (si vino). Se usa tanto al crear una visita como al editarla.
function guardarFotosSubidas(visitaId, files, comentariosFotos) {
  if (!files || !files.length) return;
  const comentarios = [].concat(comentariosFotos || []);
  const destDir = path.join(uploadsRoot, String(visitaId));
  fs.mkdirSync(destDir, { recursive: true });
  const insertFoto = db.prepare('INSERT INTO fotos (visita_id, archivo, comentario) VALUES (?, ?, ?)');
  files.forEach((f, i) => {
    const destino = path.join(destDir, f.filename);
    fs.renameSync(f.path, destino);
    const comentario = (comentarios[i] || '').trim() || null;
    insertFoto.run(visitaId, f.filename, comentario);
  });
}

module.exports = router;
