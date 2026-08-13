const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireLogin, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function listarTecnicos() {
  return db.prepare('SELECT id, nombre, email, rol, creado_en FROM usuarios ORDER BY creado_en DESC').all();
}

router.get('/admin/tecnicos', requireLogin, requireAdmin, (req, res, next) => {
  try {
    res.render('admin-tecnicos', {
      tecnicos: listarTecnicos(),
      usuario: req.session.usuario,
      error: null,
      ok: null,
    });
  } catch (e) {
    next(e);
  }
});

router.post('/admin/tecnicos', requireLogin, requireAdmin, (req, res, next) => {
  try {
    const { nombre, email, password, rol } = req.body;

    if (!nombre || !email || !password) {
      return res.render('admin-tecnicos', {
        tecnicos: listarTecnicos(),
        usuario: req.session.usuario,
        error: 'Nombre, email y contraseña son obligatorios.',
        ok: null,
      });
    }

    try {
      const hash = bcrypt.hashSync(password, 10);
      db.prepare('INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (?, ?, ?, ?)').run(
        nombre,
        email.toLowerCase().trim(),
        hash,
        rol === 'admin' ? 'admin' : 'tecnico'
      );
    } catch (e) {
      console.error('[admin] error al insertar tecnico:', e.message);
      return res.render('admin-tecnicos', {
        tecnicos: listarTecnicos(),
        usuario: req.session.usuario,
        error: 'Ese email ya está registrado.',
        ok: null,
      });
    }

    res.render('admin-tecnicos', {
      tecnicos: listarTecnicos(),
      usuario: req.session.usuario,
      error: null,
      ok: 'Técnico agregado correctamente.',
    });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
