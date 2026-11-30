import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const CANDIDATE_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen"
];

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("PEGA_AQUI")) {
    throw new Error("GEMINI_API_KEY no está configurada en el archivo .env.");
  }
  return new GoogleGenAI({ apiKey });
}

async function callWithTimeout(promiseFactory, timeoutMs = 35000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Tiempo de espera agotado (${timeoutMs}ms)`)), timeoutMs);
  });
  try {
    return await Promise.race([promiseFactory(), timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

async function generateWithFallback(contents, systemInstruction) {
  const ai = getClient();
  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      const config = systemInstruction ? { systemInstruction } : undefined;
      const response = await callWithTimeout(
        () => ai.models.generateContent({ model, contents, config }),
        35000
      );
      if (response && response.text) {
        return { text: response.text, modelUsed: model };
      }
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini] Falló modelo ${model}: ${err.message || err}. Probando siguiente modelo...`);
    }
  }

  throw lastError || new Error("No fue posible obtener respuesta de Gemini.");
}

/**
 * 1. Diagnóstico de fallas mecánicas a partir de síntomas reportados.
 */
export async function diagnosticarFalla({ sintoma, vehiculo = {} }) {
  if (!sintoma || typeof sintoma !== "string") {
    throw new Error("Debes proporcionar el síntoma o falla reportada.");
  }

  const vehiculoDesc = [vehiculo.marca, vehiculo.modelo, vehiculo.año]
    .filter(Boolean)
    .join(" ") || "Vehículo general";

  const systemInstruction = 
    "Eres un jefe de taller mecánico experto y profesor de ingeniería automotriz en Taller Express. " +
    "Tu objetivo es dar un pre-diagnóstico técnico estructurado, realista y preventivo sobre el problema que presenta el vehículo. " +
    "Sé conciso, directo y profesional. Responde en español.";

  const prompt = `Vehículo: ${vehiculoDesc}
Síntoma reportado por el cliente o conductor:
"${sintoma}"

Por favor genera un diagnóstico estructurado con las siguientes secciones:
1. 🔍 Causas más probables (ordenadas de mayor a menor probabilidad).
2. ⚠️ Nivel de urgencia / riesgo de seguridad (Bajo, Medio, Alto, Crítico) y por qué.
3. 🛠️ Componentes y sistemas a inspeccionar en la bahía de trabajo.
4. 📋 Pruebas recomendadas para el mecánico (ej. escaneo OBD-II, prueba de ruta, revisión visual, etc.).
5. 💡 Consejo preventivo para el cliente.`;

  return await generateWithFallback([{ text: prompt }], systemInstruction);
}

/**
 * 2. Redacción de presupuestos y cotizaciones claras para clientes.
 */
export async function redactarPresupuesto({ vehiculo = {}, servicios = [], refacciones = [], manoObra, total }) {
  const vehiculoDesc = [vehiculo.marca, vehiculo.modelo, vehiculo.año]
    .filter(Boolean)
    .join(" ") || "su vehículo";

  const systemInstruction = 
    "Eres el asesor de servicio al cliente de Taller Express. " +
    "Redactas explicaciones de presupuestos automotrices de manera transparente, empática y profesional, " +
    "ayudando al cliente a entender el valor de cada reparación sin tecnicismos confusos pero con rigor técnico.";

  const prompt = `Vehículo del cliente: ${vehiculoDesc}
Servicios a realizar: ${Array.isArray(servicios) ? servicios.join(", ") : servicios || "Mantenimiento general"}
Refacciones requeridas: ${Array.isArray(refacciones) ? refacciones.join(", ") : refacciones || "No especificadas"}
Mano de obra estimada: ${manoObra ? `$${manoObra}` : "Incluida"}
Total presupuestado: ${total ? `$${total}` : "Por definir"}

Redacta:
1. Resumen amigable para el cliente explicando qué se le va a hacer al auto y por qué es importante para su seguridad o durabilidad.
2. Desglose claro y transparente de los trabajos.
3. Garantía y beneficios de realizarlo en Taller Express.
4. Llamado a la acción cordial para confirmar la autorización del servicio.`;

  return await generateWithFallback([{ text: prompt }], systemInstruction);
}

/**
 * 3. Generación de mensajes automáticos para clientes (WhatsApp / SMS / Email).
 */
export async function generarMensajeCliente({ etapa, cliente = "Estimado cliente", vehiculo = {}, detalles = "", canal = "whatsapp" }) {
  const vehiculoDesc = [vehiculo.marca, vehiculo.modelo, vehiculo.año]
    .filter(Boolean)
    .join(" ") || "su vehículo";

  const systemInstruction = 
    "Eres el encargado de comunicación de Taller Express. " +
    "Escribes mensajes de seguimiento amables, impecables y concisos para clientes de taller mecánico.";

  const prompt = `Canal: ${canal}
Nombre del cliente: ${cliente}
Vehículo: ${vehiculoDesc}
Estado o etapa actual del servicio: "${etapa}"
Detalles adicionales o notas: "${detalles}"

Genera:
1. Mensaje principal listo para enviar por ${canal} (usando emojis adecuados, tono respetuoso y claro).
2. Variación corta (SMS / notificación rápida).`;

  return await generateWithFallback([{ text: prompt }], systemInstruction);
}

/**
 * 4. Análisis visual de fotos del vehículo (Visión Multimodal).
 */
export async function analizarFotoVehiculo({ imageBase64, mimeType = "image/jpeg", tipoAnalisis = "general" }) {
  if (!imageBase64) {
    throw new Error("No se proporcionó la imagen en Base64.");
  }

  // Limpiar encabezado data:image/...;base64, si viene incluido
  const cleanBase64 = imageBase64.replace(/^data:[a-zA-Z0-9/+-]+;base64,/, "");

  const systemInstruction = 
    "Eres un perito inspector automotriz certificado de Taller Express. " +
    "Analizas fotografías de vehículos que ingresan o están en proceso de servicio en el taller. " +
    "Identificas con gran precisión detalles de carrocería, daños previos, abolladuras, rayones, piezas faltantes o desalineadas, " +
    "así como matrículas/placas o lecturas de odómetro/tablero si están presentes en la imagen. " +
    "Responde siempre de manera estructurada, objetiva y profesional.";

  const prompt = `Analiza detalladamente esta fotografía de un vehículo para el informe de recepción/inspección de Taller Express.
Tipo de análisis solicitado: ${tipoAnalisis}

Por favor proporciona un reporte con:
1. 🚗 Tipo de vista y elemento principal observado (ej. frontal, lateral izquierdo, tablero/odómetro, detalle de rin/freno, placa, etc.).
2. 🔍 Inspección de daños visibles:
   - Abolladuras, golpes o deformaciones (indicar ubicación y severidad leve/moderada/grave).
   - Rayones, raspones o daño en pintura.
   - Estado de faros, cristales, espejos o molduras.
3. 🔢 Lectura de datos visibles (si aplica en la foto):
   - Kilometraje del odómetro (si se observa el tablero).
   - Número de placa / matrícula (si se observa la placa).
4. 📋 Conclusión / Observaciones para la hoja de inventario y recepción del cliente.`;

  const contents = [
    { text: prompt },
    {
      inlineData: {
        mimeType,
        data: cleanBase64
      }
    }
  ];

  return await generateWithFallback(contents, systemInstruction);
}

/**
 * 5. Asistente conversacional general de taller.
 */
export async function chatTaller({ mensaje, contexto = "", historial = [] }) {
  if (!mensaje || typeof mensaje !== "string") {
    throw new Error("Debes proporcionar un mensaje.");
  }

  const systemInstruction = 
    "Eres el asistente inteligente oficial de Taller Express, un taller automotriz moderno y confiable. " +
    "Ayudas a recepcionistas, mecánicos, administradores y clientes con dudas sobre servicios, mantenimiento automotriz, " +
    "diagnósticos preliminares, recomendaciones de cuidado del auto y navegación en la plataforma del taller. " +
    "Eres servicial, conciso, respetuoso y técnicamente preciso.";

  const prompt = `${contexto ? `Contexto del taller:\n${contexto}\n\n` : ""}Pregunta o solicitud del usuario:
"${mensaje}"`;

  return await generateWithFallback([{ text: prompt }], systemInstruction);
}

/**
 * Manejador centralizado para solicitudes HTTP de /api/asistente.
 */
export async function handleAsistenteApi(input) {
  const { action, ...params } = input || {};

  switch (action) {
    case "diagnostico":
      return await diagnosticarFalla(params);

    case "presupuesto":
      return await redactarPresupuesto(params);

    case "mensaje_cliente":
      return await generarMensajeCliente(params);

    case "analizar_foto":
    case "analisis_foto":
      return await analizarFotoVehiculo(params);

    case "chat":
    default:
      return await chatTaller({
        mensaje: params.mensaje || params.question || action,
        contexto: params.contexto,
        historial: params.historial
      });
  }
}

/**
 * Handler HTTP independiente para server.mjs
 */
export async function asistenteHandler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: "Método no permitido. Usa POST." }));
    return;
  }

  let bodyData = "";
  const maxBytes = 6 * 1024 * 1024; // 6 MB para fotos

  req.on("data", (chunk) => {
    bodyData += chunk;
    if (bodyData.length > maxBytes) {
      res.statusCode = 413;
      res.end(JSON.stringify({ error: "El tamaño de la solicitud excede el límite permitido (6MB)." }));
      req.destroy();
    }
  });

  req.on("end", async () => {
    try {
      const input = bodyData ? JSON.parse(bodyData) : {};
      const resultado = await handleAsistenteApi(input);
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, data: resultado }));
    } catch (err) {
      console.error("[Asistente Error]", err);
      res.statusCode = 500;
      res.end(JSON.stringify({ ok: false, error: err.message || "Error procesando solicitud del asistente." }));
    }
  });
}
