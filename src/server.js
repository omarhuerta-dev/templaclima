const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const session = require('express-session');

require('./db'); // inicializa la base de datos y el usuario admin

const authRoutes = require('./routes/auth');
const visitsRoutes = require('./routes/visits');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-cambiar-en-produccion',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 12 }, // 12 horas
  })
);

// nombre de la empresa disponible en todas las vistas
app.use((req, res, next) => {
  res.locals.companyName = process.env.COMPANY_NAME || 'Templaclima';
  next();
});

app.use(authRoutes);
app.use(visitsRoutes);
app.use(adminRoutes);

app.use((req, res) => {
  res.status(404).send('Página no encontrada.');
});

app.listen(PORT, () => {
  console.log(`Informe de visitas - Templaclima corriendo en http://localhost:${PORT}`);
});
