import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(err: unknown, res: express.Response) {
  const message = err instanceof Error ? err.message : 'Erro desconhecido';
  const status =
    message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
      ? 403
      : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;
  res.status(status).json({
    error:
      status === 403
        ? 'Chave GEMINI_API_KEY inválida ou sem permissão. Verifique em Settings > Secrets.'
        : status === 429
          ? 'Limite temporário da API Gemini atingido. Aguarde alguns segundos e tente novamente.'
          : 'Erro ao processar resposta estruturada no Gemini. Tente novamente.',
  });
}

function languageNamePt(lang: unknown): string {
  return lang === 'es' ? 'Espanhol' : 'Inglês';
}

function levelSpec(level: unknown): string {
  if (level === 'iniciante') return 'Iniciante A2 (frases naturais diretas, ritmo cotidiano)';
  if (level === 'avancado') return 'Avançado C1 (expressões idiomáticas rápidas, nuances pragmáticas e conectores naturais)';
  return 'Intermediário B1-B2 (colocações naturais de alta frequência e fala conectada)';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const allowedOrigin = process.env.CORS_ORIGIN?.trim() || '*';
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sinapse-neural-api' });
  });

  // 1. Generate Pure Auditory Decoding Scenario (Infinite Dynamic Engine)
  app.post('/api/neural/auditory-scenario', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada. Configure-a em Settings > Secrets para ativar o motor neural.',
      });
      return;
    }

    const { language, level, targetChunk, previousDomains, preferredTopic } = req.body ?? {};
    const targetLang = languageNamePt(language);
    const levelDesc = levelSpec(level);
    const avoidDomains = Array.isArray(previousDomains) ? previousDomains.slice(-4).join(', ') : '';
    const topicHint =
      typeof preferredTopic === 'string' && preferredTopic.trim() && preferredTopic !== 'livre'
        ? `Tema escolhido pelo aluno: ${preferredTopic.trim()}. Ambientação obrigatória nesse contexto.`
        : '';

    const interleavingRule =
      typeof targetChunk === 'string' && targetChunk.trim()
        ? `OBRIGATÓRIO (Interleaving FSRS): Incorpore naturalmente o chunk exato "${targetChunk.trim()}" dentro da fala nativa (nativeTranscript), mas em um CONTEXTO COMPLETAMENTE NOVO e inesperado.`
        : 'Escolha um cenário inédito, realista e envolvente do mundo real (ex.: conexão de aeroporto, conversa em café, check-in em hotel, farmácia/clínica, reunião de trabalho, imprevisto de viagem).';

    const prompt = `Você é um motor de neurociência computacional para aquisição de ${targetLang} por falantes nativos de Português do Brasil.
Nível alvo: ${levelDesc}.
${topicHint}
${interleavingRule}
${avoidDomains ? `Evite repetir estes domínios recentes: ${avoidDomains}.` : ''}

Gere UMA micro-situação falada realista (2 a 3 frases corridas, 22 a 42 palavras no total) falada por um nativo em ${targetLang}.
REGRAS:
- "settingBriefPt": 1 frase curta em Português descrevendo o cenário SEM revelar o conteúdo exato do que a pessoa fala.
- "nativeTranscript": fala 100% autêntica em ${targetLang}, com contrações e chunks idiomáticos reais (nunca inglês/espanhol de livro didático).
- "keyChunks": 2 a 3 chunks/junções sonoras difíceis para brasileiros presentes literalmente no nativeTranscript.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              domain: { type: Type.STRING },
              situationTitlePt: { type: Type.STRING },
              settingBriefPt: { type: Type.STRING },
              speakerRolePt: { type: Type.STRING },
              nativeTranscript: { type: Type.STRING },
              keyChunks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phrase: { type: Type.STRING },
                    meaningPt: { type: Type.STRING },
                    phoneticFocusPt: { type: Type.STRING },
                  },
                  required: ['phrase', 'meaningPt', 'phoneticFocusPt'],
                },
              },
            },
            required: [
              'domain',
              'situationTitlePt',
              'settingBriefPt',
              'speakerRolePt',
              'nativeTranscript',
              'keyChunks',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        language: language === 'es' ? 'es' : 'en',
        level: level || 'intermediario',
        targetChunkUsed: typeof targetChunk === 'string' && targetChunk.trim() ? targetChunk.trim() : null,
        createdAt: Date.now(),
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 2. Evaluate Pure Auditory Decoding & Extract Missed Chunks into FSRS
  app.post('/api/neural/auditory-evaluate', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada em Settings > Secrets.',
      });
      return;
    }

    const { language, nativeTranscript, userResponse } = req.body ?? {};
    if (typeof nativeTranscript !== 'string' || typeof userResponse !== 'string' || !userResponse.trim()) {
      res.status(400).json({ error: 'Digite ou fale o que você entendeu antes de enviar a avaliação.' });
      return;
    }

    const targetLang = languageNamePt(language);
    const prompt = `Você é um neurocientista de processamento auditivo avaliando um falante de Português treinando ${targetLang}.
Áudio nativo original (${targetLang}): "${nativeTranscript}"
O que o aluno entendeu/transcreveu (pode estar em Português ou em ${targetLang}): "${userResponse}"

Avalie rigorosamente:
1. "comprehensionScore" (0 a 100): precisão real da decodificação semântica e dos detalhes críticos.
2. "missedSegments": lista exata das palavras, ligações sonoras ou chunks que o aluno NÃO captou ou distorceu (retorne vazio se captou tudo).
3. "extractedGaps": de 0 a 3 chunks específicos em ${targetLang} (tirados do áudio original) que o aluno falhou em decodificar e devem entrar automaticamente na fila crítica FSRS. Cada item deve classificar interferenceType como exatamente um de: "fonetica", "estrutura", "falso_cognato", "vocabulario".
4. "summaryFeedbackPt": diagnóstico técnico objetivo e direto em Português (2 frases no máximo, sem elogios vazios).`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              comprehensionScore: { type: Type.INTEGER },
              missedSegments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    segment: { type: Type.STRING },
                    reasonPt: { type: Type.STRING },
                    phoneticTipPt: { type: Type.STRING },
                  },
                  required: ['segment', 'reasonPt', 'phoneticTipPt'],
                },
              },
              extractedGaps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chunk: { type: Type.STRING },
                    contextPt: { type: Type.STRING },
                    interferenceType: {
                      type: Type.STRING,
                      enum: ['fonetica', 'estrutura', 'falso_cognato', 'vocabulario'],
                    },
                    explanationPt: { type: Type.STRING },
                  },
                  required: ['chunk', 'contextPt', 'interferenceType', 'explanationPt'],
                },
              },
              summaryFeedbackPt: { type: Type.STRING },
            },
            required: ['comprehensionScore', 'missedSegments', 'extractedGaps', 'summaryFeedbackPt'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 3. Generate Forced Output Challenge (Swain's Output Hypothesis with 3 mandatory anchors)
  app.post('/api/neural/output-challenge', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada em Settings > Secrets.',
      });
      return;
    }

    const { language, level, targetChunk, previousDomains, preferredTopic } = req.body ?? {};
    const targetLang = languageNamePt(language);
    const levelDesc = levelSpec(level);
    const avoidDomains = Array.isArray(previousDomains) ? previousDomains.slice(-4).join(', ') : '';
    const topicHint =
      typeof preferredTopic === 'string' && preferredTopic.trim() && preferredTopic !== 'livre'
        ? `Tema escolhido pelo aluno: ${preferredTopic.trim()}. Ambientação obrigatória nesse contexto.`
        : '';

    const anchorRule =
      typeof targetChunk === 'string' && targetChunk.trim()
        ? `OBRIGATÓRIO (Interleaving FSRS): A PRIMEIRA âncora (anchors[0].chunk) DEVE SER EXATAMENTE "${targetChunk.trim()}", aplicada a um problema prático COMPLETAMENTE NOVO.`
        : 'Escolha 3 chunks/expressões idiomáticas de alta frequência em ' + targetLang + ' que se encaixem perfeitamente na resposta.';

    const prompt = `Você é um motor de aquisição baseado na Hipótese de Produção Forçada (Output Hypothesis de Merrill Swain) para falantes de Português aprendendo ${targetLang}.
Nível alvo: ${levelDesc}.
${topicHint}
${avoidDomains ? `Evite repetir estes domínios recentes: ${avoidDomains}.` : ''}
${anchorRule}

Crie um problema prático real e concreto que obrigue o aluno a negociar, resolver um conflito ou convencer alguém em ${targetLang}.
REGRAS:
- "problemBriefPt": descrição clara da tensão/objetivo em Português (2 frases).
- "counterpartPromptNative": a fala direta do interlocutor nativo em ${targetLang} à qual o aluno precisa responder.
- "anchors": EXATAMENTE 3 chunks/expressões obrigatórias em ${targetLang} com sua nuance contextual curta em Português (sem tradução literal seca).`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              domain: { type: Type.STRING },
              problemTitlePt: { type: Type.STRING },
              problemBriefPt: { type: Type.STRING },
              counterpartPromptNative: { type: Type.STRING },
              anchors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chunk: { type: Type.STRING },
                    nuancePt: { type: Type.STRING },
                  },
                  required: ['chunk', 'nuancePt'],
                },
              },
            },
            required: ['domain', 'problemTitlePt', 'problemBriefPt', 'counterpartPromptNative', 'anchors'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        language: language === 'es' ? 'es' : 'en',
        level: level || 'intermediario',
        targetChunkUsed: typeof targetChunk === 'string' && targetChunk.trim() ? targetChunk.trim() : null,
        createdAt: Date.now(),
      });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 4. Evaluate Forced Production (Naturalness 0-100%, Native Rewrite, L1 Interference, FSRS Gaps)
  app.post('/api/neural/output-evaluate', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada em Settings > Secrets.',
      });
      return;
    }

    const { language, problemBriefPt, counterpartPromptNative, anchors, userAnswer } = req.body ?? {};
    if (typeof userAnswer !== 'string' || !userAnswer.trim()) {
      res.status(400).json({ error: 'Escreva ou grave sua resposta usando as 3 âncoras antes de analisar.' });
      return;
    }

    const targetLang = languageNamePt(language);
    const anchorList = Array.isArray(anchors) ? anchors.join(' | ') : '';

    const prompt = `Você é um linguista computacional especialista em interferência L1 (Português -> ${targetLang}).
Situação: ${problemBriefPt ?? ''}
Fala do interlocutor (${targetLang}): "${counterpartPromptNative ?? ''}"
3 âncoras obrigatórias: ${anchorList}
Resposta produzida pelo aluno em ${targetLang}: "${userAnswer}"

Analise com precisão cirúrgica e retorne JSON:
1. "naturalnessScore" (0 a 100): quanto soa como um nativo autêntico vs. decalque/tradução literal do Português.
2. "anchorsEvaluation": avalie cada uma das 3 âncoras (se foi usada com naturalidade sintática e pragmática).
3. "nativeRewrite": como um falante nativo diria EXATAMENTE a mesma intenção do aluno de forma natural, incorporando as 3 âncoras.
4. "l1InterferenceAnalysis": lista exata dos trechos onde o Português interferiu na estrutura, preposição, colocação ou falso cognato (retorne vazio apenas se não houver interferência real).
5. "extractedGaps": de 0 a 3 chunks em ${targetLang} (âncoras mal usadas ou expressões nativas que corrigem a interferência L1) para entrar automaticamente na fila crítica FSRS.
6. "coachDiagnosisPt": síntese técnica objetiva em Português (máx. 2 frases).`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              naturalnessScore: { type: Type.INTEGER },
              anchorsEvaluation: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chunk: { type: Type.STRING },
                    usedProperly: { type: Type.BOOLEAN },
                    notePt: { type: Type.STRING },
                  },
                  required: ['chunk', 'usedProperly', 'notePt'],
                },
              },
              nativeRewrite: { type: Type.STRING },
              l1InterferenceAnalysis: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    userFragment: { type: Type.STRING },
                    ptCausePt: { type: Type.STRING },
                    nativeAlternative: { type: Type.STRING },
                  },
                  required: ['userFragment', 'ptCausePt', 'nativeAlternative'],
                },
              },
              extractedGaps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chunk: { type: Type.STRING },
                    contextPt: { type: Type.STRING },
                    interferenceType: {
                      type: Type.STRING,
                      enum: ['fonetica', 'estrutura', 'falso_cognato', 'vocabulario'],
                    },
                    explanationPt: { type: Type.STRING },
                  },
                  required: ['chunk', 'contextPt', 'interferenceType', 'explanationPt'],
                },
              },
              coachDiagnosisPt: { type: Type.STRING },
            },
            required: [
              'naturalnessScore',
              'anchorsEvaluation',
              'nativeRewrite',
              'l1InterferenceAnalysis',
              'extractedGaps',
              'coachDiagnosisPt',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sinapse Neural Simulator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
