import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey || apiKey.includes('PEGA_AQUI')) {
  console.error('\n❌ ERROR: Falta configurar tu GEMINI_API_KEY.');
  console.error('👉 Abre el archivo .env en la raíz de tu proyecto y pega tu clave real de Google AI Studio.\n');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function testConnection() {
  console.log('🔄 Conectando con Gemini API...');
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: 'Hola, preséntate brevemente y confirma que la conexión con el taller Taller_Express está lista.'
    });

    console.log('\n✅ ¡Conexión exitosa con Gemini!\n');
    console.log('Respuesta de la IA:');
    console.log('--------------------------------------------------');
    console.log(response.text);
    console.log('--------------------------------------------------\n');
  } catch (err) {
    console.error('\n❌ Error al conectar con Gemini:');
    console.error(err.message || err);
  }
}

testConnection();
