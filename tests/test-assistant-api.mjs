import {
  diagnosticarFalla,
  redactarPresupuesto,
  generarMensajeCliente,
  analizarFotoVehiculo
} from "../lib/gemini-assistant.mjs";

async function runTests() {
  console.log("=== TEST 1: DIAGNÓSTICO MECÁNICO ===");
  const diag = await diagnosticarFalla({
    sintoma: "Ruido metálico agudo al frenar a baja velocidad",
    vehiculo: { marca: "Nissan", modelo: "Versa", año: "2021" }
  });
  console.log("Modelo usado:", diag.modelUsed);
  console.log("Extracto respuesta:", diag.text.slice(0, 200) + "...\n");

  console.log("=== TEST 2: REDACCIÓN DE PRESUPUESTO ===");
  const presup = await redactarPresupuesto({
    vehiculo: { marca: "Nissan", modelo: "Versa" },
    servicios: ["Cambio de balatas delanteras", "Rectificado de discos"],
    refacciones: ["Balatas cerámicas", "Líquido de frenos DOT 4"],
    manoObra: 650,
    total: 2150
  });
  console.log("Modelo usado:", presup.modelUsed);
  console.log("Extracto respuesta:", presup.text.slice(0, 200) + "...\n");

  console.log("=== TEST 3: MENSAJE WHATSAPP PARA CLIENTE ===");
  const msg = await generarMensajeCliente({
    etapa: "Vehículo listo para entrega",
    cliente: "Carlos Mendoza",
    vehiculo: { marca: "Nissan", modelo: "Versa" },
    detalles: "Se cambiaron balatas y se rectificaron discos. Horario de entrega hasta las 6:30 PM."
  });
  console.log("Modelo usado:", msg.modelUsed);
  console.log("Extracto respuesta:", msg.text.slice(0, 200) + "...\n");

  console.log("=== TEST 4: ANÁLISIS MULTIMODAL DE FOTO (ODÓMETRO / CARROCERÍA) ===");
  // Pequeño píxel de prueba para verificar pipeline multimodal
  const tinyPixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const foto = await analizarFotoVehiculo({
    imageBase64: tinyPixel,
    mimeType: "image/png",
    tipoAnalisis: "inspeccion_recepcion"
  });
  console.log("Modelo usado:", foto.modelUsed);
  console.log("Extracto respuesta:", foto.text.slice(0, 200) + "...\n");

  console.log("✅ ¡TODOS LOS MÓDULOS DE GEMINI FUNCIONAN CORRECTAMENTE!");
}

runTests().catch((err) => {
  console.error("❌ Error en pruebas:", err);
  process.exit(1);
});
