const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const COMPANY_NAME = process.env.COMPANY_NAME || 'Templaclima';
const LOGO_PATH = path.join(__dirname, '..', '..', 'public', 'img', 'logo.png');
const AZUL = '#0f5c8c';
const GRIS = '#4a4a4a';

function generarPdfVisita({ visita, tecnico, fotos, res }) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="informe-visita-${visita.id}.pdf"`
  );
  doc.pipe(res);

  dibujarEncabezado(doc);
  dibujarDatosCliente(doc, visita);
  dibujarDatosVisita(doc, visita);
  dibujarComentarioTecnico(doc, visita);
  dibujarFotos(doc, fotos);
  dibujarFirma(doc, tecnico);

  doc.end();
}

function dibujarEncabezado(doc) {
  const logoExiste = fs.existsSync(LOGO_PATH);
  if (logoExiste) {
    try {
      doc.image(LOGO_PATH, 40, 30, { height: 50 });
    } catch (e) {
      dibujarLogoTexto(doc);
    }
  } else {
    dibujarLogoTexto(doc);
  }

  doc
    .fontSize(18)
    .fillColor(AZUL)
    .font('Helvetica-Bold')
    .text('Informe de visita técnica', 0, 40, { align: 'right' })
    .fontSize(10)
    .fillColor(GRIS)
    .font('Helvetica')
    .text('Climatización y aire acondicionado', { align: 'right' });

  doc.moveTo(40, 95).lineTo(555, 95).strokeColor(AZUL).lineWidth(1.5).stroke();
  doc.moveDown(2);
  doc.y = 110;
}

function dibujarLogoTexto(doc) {
  doc
    .fontSize(20)
    .fillColor(AZUL)
    .font('Helvetica-Bold')
    .text(COMPANY_NAME.toUpperCase(), 40, 35);
}

function seccionTitulo(doc, texto) {
  doc.moveDown(0.6);
  doc
    .fontSize(12)
    .fillColor(AZUL)
    .font('Helvetica-Bold')
    .text(texto);
  doc
    .moveTo(doc.x, doc.y + 2)
    .lineTo(555, doc.y + 2)
    .strokeColor('#cccccc')
    .lineWidth(0.5)
    .stroke();
  doc.moveDown(0.5);
  doc.fillColor('#000000').font('Helvetica').fontSize(10);
}

function campo(doc, etiqueta, valor) {
  if (!valor) return;
  doc
    .font('Helvetica-Bold')
    .fillColor(GRIS)
    .text(`${etiqueta}: `, { continued: true })
    .font('Helvetica')
    .fillColor('#000000')
    .text(valor);
}

function dibujarDatosCliente(doc, visita) {
  seccionTitulo(doc, 'Datos del cliente');
  campo(doc, 'Cliente', visita.cliente_nombre);
  campo(doc, 'Dirección', visita.cliente_direccion);
  campo(doc, 'Teléfono', visita.cliente_telefono);
  campo(doc, 'Email', visita.cliente_email);
  campo(doc, 'Fecha de visita', formatearFecha(visita.fecha_visita));
}

function dibujarDatosVisita(doc, visita) {
  seccionTitulo(doc, 'Detalle de la visita');
  campo(doc, 'Tipo de equipo', visita.tipo_equipo);
  campo(doc, 'Marca / modelo', visita.marca_modelo);
  campo(doc, 'Motivo de la visita', visita.motivo_visita);

  let trabajos = [];
  try {
    trabajos = JSON.parse(visita.trabajos_realizados || '[]');
  } catch (e) {
    trabajos = [];
  }
  if (trabajos.length) {
    doc.font('Helvetica-Bold').fillColor(GRIS).text('Tareas realizadas:');
    doc.font('Helvetica').fillColor('#000000');
    trabajos.forEach((t) => doc.text(`  • ${t}`));
  }
  campo(doc, 'Estado del equipo', visita.estado_equipo);
}

function dibujarComentarioTecnico(doc, visita) {
  seccionTitulo(doc, 'Comentario técnico');
  doc.font('Helvetica').fillColor('#000000').fontSize(10);
  doc.text(visita.comentario_ia || '(sin comentario técnico)', { align: 'justify' });
  if (visita.comentario_generado_con === 'ia') {
    doc
      .moveDown(0.3)
      .fontSize(7)
      .fillColor('#999999')
      .text('Comentario técnico redactado con asistencia de IA a partir de los datos cargados por el técnico.');
  }
}

function dibujarFotos(doc, fotos) {
  if (!fotos || fotos.length === 0) return;
  seccionTitulo(doc, 'Fotos de la visita');

  const anchoImg = 160;
  const altoImg = 120;
  const espacio = 10;
  let x = doc.x;
  let y = doc.y;
  const xInicial = x;
  const anchoDisponible = 555 - xInicial;
  const porFila = Math.max(1, Math.floor((anchoDisponible + espacio) / (anchoImg + espacio)));

  fotos.forEach((foto, i) => {
    const col = i % porFila;
    if (col === 0 && i !== 0) {
      y += altoImg + espacio;
    }
    if (y + altoImg > 780) {
      doc.addPage();
      y = 40;
    }
    const fx = xInicial + col * (anchoImg + espacio);
    try {
      doc.image(foto.rutaCompleta, fx, y, {
        fit: [anchoImg, altoImg],
        align: 'center',
        valign: 'center',
      });
      doc.rect(fx, y, anchoImg, altoImg).strokeColor('#dddddd').lineWidth(0.5).stroke();
    } catch (e) {
      // si la imagen no se puede leer, se omite sin romper el PDF
    }
  });

  doc.y = y + altoImg + espacio;
}

function dibujarFirma(doc, tecnico) {
  doc.moveDown(2);
  if (doc.y > 750) doc.addPage();
  doc
    .moveTo(40, doc.y + 30)
    .lineTo(220, doc.y + 30)
    .strokeColor('#000000')
    .lineWidth(0.5)
    .stroke();
  doc
    .fontSize(9)
    .fillColor(GRIS)
    .text(`Técnico responsable: ${tecnico ? tecnico.nombre : ''}`, 40, doc.y + 35);
  doc.text(`${COMPANY_NAME} - Informe generado automáticamente`, 40, doc.y + 5, {
    align: 'left',
  });
}

function formatearFecha(fechaISO) {
  if (!fechaISO) return '';
  const [anio, mes, dia] = fechaISO.split('-');
  if (!anio || !mes || !dia) return fechaISO;
  return `${dia}/${mes}/${anio}`;
}

module.exports = { generarPdfVisita };
