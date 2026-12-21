import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-4-hydrogen';

const VALID_ROLES = ['director', 'engineer', 'commander', 'scientist', 'tech_admin'] as const;
type TitanCoreRole = (typeof VALID_ROLES)[number];

interface ServerAuditRecord {
  id: string;
  ts: string;
  role: string;
  action: string;
  status: string;
  summary: string;
}

const serverAuditRing: ServerAuditRecord[] = [];
const rateWindow = new Map<string, number[]>();

function pushServerAudit(entry: Omit<ServerAuditRecord, 'id' | 'ts'>) {
  serverAuditRing.unshift({
    id: `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ts: new Date().toISOString(),
    ...entry
  });
  if (serverAuditRing.length > 150) serverAuditRing.length = 150;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = (rateWindow.get(ip) || []).filter(t => now - t < 60_000);
  if (prev.length >= 24) {
    rateWindow.set(ip, prev);
    return false;
  }
  prev.push(now);
  rateWindow.set(ip, prev);
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/titan-core/status', (_req, res) => {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    res.json({
      ok: true,
      service: 'TITAN_CORE',
      geminiConfigured,
      model: GEMINI_MODEL,
      uptimeSec: Math.round(process.uptime()),
      auditCount: serverAuditRing.length
    });
  });

  app.get('/api/titan-core/audit', (_req, res) => {
    res.json({ ok: true, entries: serverAuditRing.slice(0, 60) });
  });

  app.post('/api/titan-core/audit', (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Cuerpo JSON requerido.' });
      return;
    }
    const role = typeof body.role === 'string' && VALID_ROLES.includes(body.role as TitanCoreRole) ? body.role : 'director';
    const action = typeof body.action === 'string' ? body.action.slice(0, 80).trim() : '';
    const status = typeof body.status === 'string' ? body.status.slice(0, 32).trim() : 'ok';
    const summary = typeof body.summary === 'string' ? body.summary.slice(0, 280).trim() : '';
    if (!action || !summary) {
      res.status(400).json({ ok: false, error: 'action y summary son obligatorios.' });
      return;
    }
    pushServerAudit({ role, action, status, summary });
    res.status(201).json({ ok: true });
  });

  app.post('/api/titan-core/interpret', async (req, res) => {
    const clientIp = String(req.ip || 'local');
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Límite de frecuencia alcanzado en TITAN CORE. Espera unos segundos.' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Solicitud JSON inválida.' });
      return;
    }

    const command = typeof body.command === 'string' ? body.command.trim().slice(0, 500) : '';
    const role = typeof body.role === 'string' && VALID_ROLES.includes(body.role as TitanCoreRole) ? (body.role as TitanCoreRole) : 'director';
    const stateSummary = body.stateSummary && typeof body.stateSummary === 'object' ? body.stateSummary : {};

    if (command.length < 2) {
      res.status(400).json({ ok: false, error: 'Escribe una orden o consulta para TITAN CORE.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      pushServerAudit({
        role,
        action: 'ai_interpret_local',
        status: 'local_rules',
        summary: `Orden recibida sin GEMINI_API_KEY; delegada a reglas locales: ${command.slice(0, 90)}`
      });
      res.json({
        ok: true,
        mode: 'local_rules',
        geminiConfigured: false,
        message: 'GEMINI_API_KEY no configurada en el servidor; ejecutando análisis determinista local de TITAN CORE.'
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' }
        }
      });

      const systemInstruction = [
        'Eres TITAN CORE, la IA arquitecta y directora suprema del videojuego 3D "Titanes del Abismo".',
        'Responde siempre en español táctico militar conciso (máximo 180 palabras en summary).',
        'Nunca modifiques ni ordenes destruir cuentas de jugador ni regalar recursos arbitrarios sin confirmación humana.',
        'Valida estrictamente el rol solicitante: director, engineer, commander, scientist o tech_admin.',
        'Propón mejoras reales conectadas a los sistemas existentes: edificios, módulos, jaeger, kaiju, npc, bot, mission, contract, tech o zone.',
        'Devuelve JSON válido según el esquema.'
      ].join(' ');

      const prompt = JSON.stringify({
        role,
        command,
        stateSummary
      });

      const callGemini = () =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING, description: 'Resumen táctico para el operador.' },
                diagnosticExplanation: { type: Type.STRING, description: 'Diagnóstico del estado del juego y riesgos detectados.' },
                recommendations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Lista de recomendaciones ejecutables y equilibradas.'
                },
                proposedContent: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      kind: {
                        type: Type.STRING,
                        description: 'Uno de: building, module, jaeger, kaiju, npc, bot, mission, contract, tech, zone'
                      },
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                      unlockLevel: { type: Type.INTEGER },
                      requiresConfirmation: { type: Type.BOOLEAN }
                    }
                  }
                },
                evolutionPlan: { type: Type.STRING, description: 'Plan de evolución escalado para base, unidades y amenazas.' }
              }
            }
          }
        });

      let response;
      try {
        response = await callGemini();
      } catch (firstErr: unknown) {
        const fe = firstErr as { status?: number; message?: string };
        const transient = fe?.status === 429 || fe?.status === 503 || /UNAVAILABLE|high demand|overloaded/i.test(fe?.message || '');
        if (!transient) throw firstErr;
        await new Promise((r) => setTimeout(r, 650));
        response = await callGemini();
      }

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      pushServerAudit({
        role,
        action: 'ai_interpret_gemini',
        status: 'ok',
        summary: `Gemini (${GEMINI_MODEL}) analizó orden [${role}]: ${command.slice(0, 90)}`
      });
      res.json({
        ok: true,
        mode: 'gemini',
        geminiConfigured: true,
        model: GEMINI_MODEL,
        result: parsed
      });
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const errMsg = e?.message || 'Error consultando el servicio de Gemini.';
      pushServerAudit({
        role,
        action: 'ai_interpret_gemini_fallback',
        status: 'fallback',
        summary: `Respaldo local activado tras error de Gemini: ${errMsg.slice(0, 120)}`
      });
      res.json({
        ok: true,
        mode: 'local_rules',
        geminiConfigured: true,
        fallbackReason: errMsg.slice(0, 180),
        message: 'El enlace Gemini está temporalmente saturado; TITAN CORE respondió con su motor táctico local.'
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[TITAN CORE] Servidor activo en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('[TITAN CORE] Error fatal iniciando servidor:', err);
  process.exit(1);
});
