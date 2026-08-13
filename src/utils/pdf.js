const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const COMPANY_NAME = process.env.COMPANY_NAME || 'Templaclima';
const LOGO_PATH = path.join(__dirname, '..', '..', 'public', 'img', 'logo.png');

const AZUL = '#0f5c8c';
const AZUL_OSCURO = '#0a3f61';
const GRIS = '#4a4a4a';
const GRIS_CLARO = '#f3f5f7';
const BORDE = '#dcdfe3';

const MARGEN = 40;
const ANCHO_UTIL = 595.28 - MARGEN * 2; // A4 en puntos, menos margenes

const ESTADOS = {
  'Funcionando correctamente': { color: '#1a7f37', fondo: '#e9f7ee' },
  'Funcionando con observaciones': { color: '#8a6d1f', fondo: '#fbf3d9' },
  'Requiere repuesto / próxima visita': { color: '#b45309', fondo: '#fdeee0' },
  'Fuera de servicio': { color: '#c0392b', fondo: '#fdecea' },
};

function generarPdfVisita({ visita, tecnico, fotos, res }) {
  const doc = new PDFDocument({ size: 'A4', margin: MARGEN, bufferPages: true });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="informe-visita-${visita.id}.pdf"`);
  doc.pipe(res);

  dibujarEncabezado(doc, visita);

  let seccion = 1;
  dibujarDatosCliente(doc, visita, seccion++);
  dibujarDetalleVisita(doc, visita, seccion++);
  dibujarComentarioTecnico(doc, visita, seccion++);
  if (fotos && fotos.length) dibujarFotos(doc, fotos, seccion++);
  dibujarFirma(doc, tecnico);

  agregarPiePagina(doc, visita);
  doc.end();
}

// ---------- Encabezado ----------

function dibujarEncabezado(doc, visita) {
  const yInicio = MARGEN;

  if (fs.existsSync(LOGO_PATH)) {
    try {
      doc.image(LOGO_PATH, MARGEN, yInicio, { height: 46 });
    } catch (e) {
      dibujarLogoTexto(doc, yInicio);
    }
  } else {
    dibujarLogoTexto(doc, yInicio);
  }

  const numeroInforme = String(visita.id).padStart(6, '0');
  const fechaEmision = formatearFechaHora(new Date());

  doc
    .fontSize(16)
    .fillColor(AZUL_OSCURO)
    .font('Helvetica-Bold')
    .text('INFORME DE VISITA TÉCNICA', MARGEN, yInicio, { align: 'right', width: ANCHO_UTIL });
  doc
    .fontSize(9)
    .fillColor(GRIS)
    .font('Helvetica')
    .text('Climatización, aire acondicionado y calefacción', { align: 'right', width: ANCHO_UTIL });
  doc
    .fontSize(8)
    .fillColor(GRIS)
    .text(`Informe N° ${numeroInforme}   ·   Emitido el ${fechaEmision}`, { align: 'right', width: ANCHO_UTIL });

  const yLinea = yInicio + 55;
  doc.moveTo(MARGEN, yLinea).lineTo(MARGEN + ANCHO_UTIL, yLinea).strokeColor(AZUL).lineWidth(1.5).stroke();
  doc.y = yLinea + 14;
}

function dibujarLogoTexto(doc, y) {
  doc.fontSize(18).fillColor(AZUL_OSCURO).font('Helvetica-Bold').text(COMPANY_NAME.toUpperCase(), MARGEN, y);
}

// ---------- Utilidades de seccion ----------

function tituloSeccion(doc, numero, texto) {
  asegurarEspacio(doc, 40);
  doc.moveDown(0.4);
  const y = doc.y;

  doc.rect(MARGEN, y, 20, 20).fill(AZUL);
  doc.fontSize(10).fillColor('#ffffff').font('Helvetica-Bold').text(String(numero), MARGEN, y + 5, {
    width: 20,
    align: 'center',
  });

  doc
    .fontSize(12)
    .fillColor(AZUL_OSCURO)
    .font('Helvetica-Bold')
    .text(texto, MARGEN + 28, y + 4, { width: ANCHO_UTIL - 28 });

  doc.y = y + 26;
  doc
    .moveTo(MARGEN, doc.y)
    .lineTo(MARGEN + ANCHO_UTIL, doc.y)
    .strokeColor(BORDE)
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
    .text(`${etiqueta}: `, MARGEN, doc.y, { continued: true, width: ANCHO_UTIL })
    .font('Helvetica')
    .fillColor('#000000')
    .text(limpiarTexto(valor));
}

// La fuente estandar del PDF (Helvetica) solo entiende el set de caracteres
// WinAnsi (los acentos y la ñ andan bien, ya probado). Pero el texto que
// escriben los tecnicos desde el celular a veces trae saltos de linea
// "raros" (los que insertan algunas apps de notas al copiar y pegar,
// distintos del salto de linea normal) u otros caracteres de control
// invisibles que esa fuente no sabe dibujar y termina mostrando un simbolo
// random (por ejemplo "Ð"). Esta funcion normaliza esos saltos de linea a
// uno normal y saca cualquier caracter de control que pueda romper el
// dibujo, sin tocar los caracteres normales (incluidos acentos y ñ).
function limpiarTexto(texto) {
  if (texto === null || texto === undefined) return texto;

  const separadorDeLinea = String.fromCharCode(0x2028); // LINE SEPARATOR
  const separadorDeParrafo = String.fromCharCode(0x2029); // PARAGRAPH SEPARATOR
  const siguienteLinea = String.fromCharCode(0x0085); // NEXT LINE (NEL)

  const normalizado = String(texto)
    .split('\r\n')
    .join('\n')
    .split(separadorDeLinea)
    .join('\n')
    .split(siguienteLinea)
    .join('\n')
    .split(separadorDeParrafo)
    .join('\n\n')
    .split('\r')
    .join('\n');

  let limpio = '';
  for (let i = 0; i < normalizado.length; i++) {
    const codigo = normalizado.charCodeAt(i);
    const esControlInvisible = codigo <= 0x1f && codigo !== 0x0a && codigo !== 0x09;
    const esDelete = codigo === 0x7f;
    if (!esControlInvisible && !esDelete) {
      limpio += normalizado[i];
    }
  }
  return limpio;
}

function asegurarEspacio(doc, alturaNecesaria) {
  const limite = doc.page.height - doc.page.margins.bottom;
  if (doc.y + alturaNecesaria > limite) {
    doc.addPage();
  }
}

// ---------- Secciones ----------

function dibujarDatosCliente(doc, visita, numero) {
  tituloSeccion(doc, numero, 'Datos del cliente');
  campo(doc, 'Cliente', visita.cliente_nombre);
  campo(doc, 'Dirección', visita.cliente_direccion);
  campo(doc, 'Teléfono', visita.cliente_telefono);
  campo(doc, 'Email', visita.cliente_email);
  campo(doc, 'Fecha de la visita', formatearFecha(visita.fecha_visita));
  if (visita.tecnico_nombre) campo(doc, 'Técnico responsable', visita.tecnico_nombre);
}

function dibujarDetalleVisita(doc, visita, numero) {
  tituloSeccion(doc, numero, 'Detalle técnico de la visita');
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
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fillColor(GRIS).text('Tareas realizadas:', MARGEN, doc.y, { width: ANCHO_UTIL });
    doc.font('Helvetica').fillColor('#000000');
    doc.moveDown(0.15);
    trabajos.forEach((t) => {
      const y = doc.y;
      doc.circle(MARGEN + 3, y + 4, 1.6).fill(AZUL);
      doc.fillColor('#000000').text(limpiarTexto(t), MARGEN + 12, y, { width: ANCHO_UTIL - 12 });
    });
  }

  if (visita.estado_equipo) {
    doc.moveDown(0.5);
    dibujarBadgeEstado(doc, visita.estado_equipo);
  }
}

function dibujarBadgeEstado(doc, estado) {
  const estilo = ESTADOS[estado] || { color: GRIS, fondo: GRIS_CLARO };
  const texto = `ESTADO DEL EQUIPO: ${estado.toUpperCase()}`;
  doc.font('Helvetica-Bold').fontSize(9);
  const anchoTexto = doc.widthOfString(texto) + 20;
  const y = doc.y;

  asegurarEspacio(doc, 24);
  const yReal = doc.y;
  doc.roundedRect(MARGEN, yReal, anchoTexto, 20, 4).fill(estilo.fondo);
  doc.fillColor(estilo.color).text(texto, MARGEN + 10, yReal + 6, { lineBreak: false });
  doc.y = yReal + 28;
  doc.fillColor('#000000').font('Helvetica').fontSize(10);
}

function dibujarComentarioTecnico(doc, visita, numero) {
  tituloSeccion(doc, numero, 'Comentario técnico');

  asegurarEspacio(doc, 50);
  const yCaja = doc.y;
  const texto = limpiarTexto(visita.comentario_ia || '(sin comentario técnico)');
  const alturaTexto = doc.font('Helvetica').fontSize(10).heightOfString(texto, { width: ANCHO_UTIL - 28, align: 'justify' });

  doc.rect(MARGEN, yCaja, ANCHO_UTIL, alturaTexto + 24).fillAndStroke(GRIS_CLARO, BORDE);
  doc
    .fillColor('#000000')
    .font('Helvetica')
    .fontSize(10)
    .text(texto, MARGEN + 14, yCaja + 12, { width: ANCHO_UTIL - 28, align: 'justify' });

  doc.y = yCaja + alturaTexto + 24 + 8;

  if (visita.comentario_generado_con === 'ia') {
    doc
      .fontSize(7.5)
      .fillColor('#999999')
      .text('Comentario técnico redactado con asistencia de IA a partir de los datos cargados por el técnico.', MARGEN, doc.y, {
        width: ANCHO_UTIL,
      });
  }
  doc.fillColor('#000000').font('Helvetica').fontSize(10);
}

function dibujarFotos(doc, fotos, numero) {
  tituloSeccion(doc, numero, 'Registro fotográfico');

  const columnas = 2;
  const espacio = 16;
  const anchoImg = (ANCHO_UTIL - espacio * (columnas - 1)) / columnas;
  const altoImg = anchoImg * 0.72;

  for (let i = 0; i < fotos.length; i += columnas) {
    const filaFotos = fotos.slice(i, i + columnas);

    // altura de la fila = imagen + numero + comentario (el mas alto de la fila)
    doc.font('Helvetica').fontSize(8.5);
    const alturasCaption = filaFotos.map((f) =>
      doc.heightOfString(limpiarTexto(f.comentario || ''), { width: anchoImg })
    );
    const alturaFila = altoImg + 16 + Math.max(...alturasCaption, 10) + espacio;

    asegurarEspacio(doc, Math.min(alturaFila, doc.page.height - doc.page.margins.top - doc.page.margins.bottom));
    const yFila = doc.y;

    filaFotos.forEach((foto, col) => {
      const x = MARGEN + col * (anchoImg + espacio);
      const numeroFoto = i + col + 1;

      try {
        doc.image(foto.rutaCompleta, x, yFila, { fit: [anchoImg, altoImg], align: 'center', valign: 'center' });
      } catch (e) {
        // si la imagen no se puede leer, se deja el espacio en blanco sin romper el PDF
      }
      doc.rect(x, yFila, anchoImg, altoImg).strokeColor(BORDE).lineWidth(0.5).stroke();

      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(AZUL_OSCURO)
        .text(`Foto ${numeroFoto}`, x, yFila + altoImg + 4, { width: anchoImg });

      if (foto.comentario) {
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor(GRIS)
          .text(limpiarTexto(foto.comentario), x, doc.y, { width: anchoImg });
      }
    });

    doc.y = yFila + alturaFila;
  }

  doc.fillColor('#000000').font('Helvetica').fontSize(10);
}

function dibujarFirma(doc, tecnico) {
  asegurarEspacio(doc, 70);
  doc.moveDown(1.5);
  const y = doc.y + 25;
  doc.moveTo(MARGEN, y).lineTo(MARGEN + 200, y).strokeColor('#000000').lineWidth(0.5).stroke();
  doc
    .fontSize(9)
    .fillColor(GRIS)
    .text(`Firma y aclaración — Técnico responsable: ${limpiarTexto(tecnico ? tecnico.nombre : '')}`, MARGEN, y + 6, {
      width: ANCHO_UTIL,
    });
}

// ---------- Pie de pagina ----------

function agregarPiePagina(doc, visita) {
  const numeroInforme = String(visita.id).padStart(6, '0');
  const range = doc.bufferedPageRange();

  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - 26;

    // El pie va dentro del margen inferior normal: se baja el margen a 0
    // temporalmente para que escribir ahi no dispare el agregado automatico
    // de una pagina nueva por "quedarse sin espacio".
    const margenInferiorOriginal = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    doc
      .moveTo(MARGEN, y - 6)
      .lineTo(doc.page.width - MARGEN, y - 6)
      .strokeColor(BORDE)
      .lineWidth(0.5)
      .stroke();

    doc
      .fontSize(7.5)
      .fillColor('#999999')
      .font('Helvetica')
      .text(`${COMPANY_NAME} · Informe N° ${numeroInforme} · Generado automáticamente`, MARGEN, y, {
        width: 320,
        lineBreak: false,
      });

    doc.text(`Página ${i - range.start + 1} de ${range.count}`, doc.page.width - MARGEN - 150, y, {
      width: 150,
      align: 'right',
      lineBreak: false,
    });

    doc.page.margins.bottom = margenInferiorOriginal;
  }
}

// ---------- Formateo ----------

function formatearFecha(fechaISO) {
  if (!fechaISO) return '';
  const [anio, mes, dia] = fechaISO.split('-');
  if (!anio || !mes || !dia) return fechaISO;
  return `${dia}/${mes}/${anio}`;
}

function formatearFechaHora(fecha) {
  const dia = String(fecha.getDate()).padStart(2, '0');
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const anio = fecha.getFullYear();
  const horas = String(fecha.getHours()).padStart(2, '0');
  const minutos = String(fecha.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${anio} ${horas}:${minutos}`;
}

module.exports = { generarPdfVisita };
