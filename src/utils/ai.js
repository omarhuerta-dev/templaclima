const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-sonnet-5';

function tieneApiKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
}

/**
 * Genera el comentario tecnico de una visita de climatizacion.
 * Si hay ANTHROPIC_API_KEY configurada, usa la IA (Claude) para redactar un
 * comentario tecnico profesional. Si no hay clave configurada, arma un
 * comentario a partir de una plantilla con los datos cargados, para que el
 * sistema funcione igual mientras se consigue la clave.
 *
 * Devuelve { texto, generadoCon: 'ia' | 'plantilla' }
 */
async function generarComentarioTecnico(visita) {
  if (tieneApiKey()) {
    try {
      const texto = await generarConIA(visita);
      return { texto, generadoCon: 'ia' };
    } catch (err) {
      console.error('[ai] Fallo la generacion con IA, se usa la plantilla de respaldo:', err.message);
      return { texto: generarConPlantilla(visita), generadoCon: 'plantilla' };
    }
  }
  return { texto: generarConPlantilla(visita), generadoCon: 'plantilla' };
}

async function generarConIA(visita) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const trabajos = (visita.trabajos_realizados_lista || []).join(', ') || 'no se especificaron tareas puntuales';

  const prompt = `Sos un técnico senior de climatización (aire acondicionado, calefacción, ventilación) que redacta el comentario técnico final de un informe de visita para el cliente. Escribí en español rioplatense, tono profesional y claro, sin inventar datos que no te dieron.

Datos de la visita:
- Cliente: ${visita.cliente_nombre}
- Tipo de equipo: ${visita.tipo_equipo || 'no especificado'}
- Marca / modelo: ${visita.marca_modelo || 'no especificado'}
- Motivo de la visita: ${visita.motivo_visita || 'no especificado'}
- Tareas realizadas: ${trabajos}
- Estado del equipo al finalizar: ${visita.estado_equipo || 'no especificado'}
- Observaciones del técnico en el lugar: ${visita.observaciones_tecnico || '(sin observaciones adicionales)'}

Redactá el "Comentario técnico" del informe (3 a 6 oraciones, en párrafos, sin viñetas ni encabezados) que incluya: qué se encontró/hizo, el estado actual del equipo, y si corresponde una recomendación breve (por ejemplo próximo mantenimiento, repuesto a controlar, o aviso de riesgo). No incluyas saludo ni firma, solo el texto del comentario.`;

  const respuesta = await client.messages.create({
    model: MODEL,
    max_tokens: 500,
    messages: [{ role: 'user', content: prompt }],
  });

  const bloque = respuesta.content.find((b) => b.type === 'text');
  return bloque ? bloque.text.trim() : generarConPlantilla(visita);
}

function generarConPlantilla(visita) {
  const trabajos = (visita.trabajos_realizados_lista || []);
  const trabajosTexto = trabajos.length
    ? `Durante la visita se realizaron las siguientes tareas: ${trabajos.join(', ')}.`
    : 'Durante la visita se realizó una revisión general del equipo.';

  const equipoTexto = visita.tipo_equipo
    ? `Se intervino un equipo de tipo ${visita.tipo_equipo}${visita.marca_modelo ? ` (${visita.marca_modelo})` : ''}.`
    : '';

  const motivoTexto = visita.motivo_visita
    ? `El motivo de la visita fue: ${visita.motivo_visita}.`
    : '';

  const estadoTexto = visita.estado_equipo
    ? `Al finalizar la intervención, el equipo quedó en estado: ${visita.estado_equipo}.`
    : 'El equipo quedó operativo al finalizar la intervención.';

  const observacionesTexto = visita.observaciones_tecnico
    ? `Observaciones del técnico: ${visita.observaciones_tecnico}`
    : '';

  return [equipoTexto, motivoTexto, trabajosTexto, estadoTexto, observacionesTexto]
    .filter(Boolean)
    .join(' ');
}

module.exports = { generarComentarioTecnico, tieneApiKey };
