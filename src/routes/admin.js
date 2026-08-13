const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireLogin, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/admin/tecnicos', requireLogin, requireAdmin, (req, res) => {
  const tecnicos = db.prepare('SELECT id, nombre, email, rol, creado_en FROM usuarios ORDER BY creado_en DESC').all();
  res.render('admin-tecnicos', { tecnicos, usuario: req.session.usuario, error: null, ok: null });
});

router.post('/admin/tecnicos', requireLogin, requireAdmin, (req, res) => {
  const { nombre, email, password, rol } = req.body;
  const tecnicos = db.prepare('SELECT id, nombre, email, rol, creado_en FROM usuarios ORDER BY creado_en DESC').all();

  if (!nombre || !email || !password) {
    return res.render('admin-tecnicos', {
      tecnicos,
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
    return res.render('admin-tecnicos', {
      tecnicos,
      usuario: req.session.usuario,
      error: 'Ese email ya está registrado.',
      ok: null,
    });
  }

  const tecnicosActualizados = db
    .prepare('SELECT id, nombre, email, rol, creado_en FROM usuarios ORDER BY creado_en DESC')
    .all();
  res.render('admin-tecnicos', {
    tecnicos: tecnicosActualizados,
    usuario: req.session.usuario,
    error: null,
    ok: 'Técnico agregado correctamente.',
  });
});

module.exports = router;
