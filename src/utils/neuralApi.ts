import type {
  AuditoryEvaluation,
  AuditoryScenario,
  LanguageCode,
  ProductionChallenge,
  ProductionEvaluation,
  ProficiencyLevel,
} from '../types/neural';

function getConfiguredApiBase(): string {
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  return metaEnv?.VITE_API_BASE_URL ?? '';
}

export function resolveApiUrl(path: string, apiBaseUrl: string = getConfiguredApiBase()): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const trimmedBase = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmedBase) {
    return normalizedPath;
  }
  return `${trimmedBase}${normalizedPath}`;
}

export function formatApiError(params: {
  status: number;
  contentType: string | null;
  payload: unknown;
  apiBaseUrl?: string;
}): string {
  const { status, contentType, payload, apiBaseUrl = '' } = params;

  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as { error: unknown }).error === 'string'
  ) {
    return (payload as { error: string }).error;
  }

  const isHtml = (contentType ?? '').toLowerCase().includes('text/html');
  const isMissingBackendStatus = status === 404 || status === 405;

  if ((isHtml || isMissingBackendStatus) && !apiBaseUrl.trim()) {
    return 'Servidor neural (/api) não encontrado neste host estático. No GitHub Pages, publique o server.ts em um host Node.js e configure a variável VITE_API_BASE_URL nas Actions do repositório (Fila FSRS e Mapa Cognitivo funcionam normalmente offline).';
  }

  if (status >= 500) {
    return `Erro interno no servidor neural (${status}). Tente novamente em instantes.`;
  }

  return `Falha na requisição ao servidor neural (${status}).`;
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const apiBaseUrl = getConfiguredApiBase();
  const url = resolveApiUrl(path, apiBaseUrl);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      apiBaseUrl.trim()
        ? `Não foi possível conectar ao servidor neural em ${apiBaseUrl}. Verifique se o backend está online e com CORS liberado.`
        : 'Não foi possível alcançar o servidor neural. Verifique sua conexão e tente novamente.',
    );
  }

  const contentType = response.headers.get('content-type');
  let data: unknown = null;
  const rawText = await response.text();
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }

  if (!response.ok || data === null) {
    throw new Error(
      formatApiError({
        status: response.status,
        contentType,
        payload: data,
        apiBaseUrl,
      }),
    );
  }

  return data as T;
}

export function fetchAuditoryScenario(params: {
  language: LanguageCode;
  level: ProficiencyLevel;
  targetChunk?: string;
  previousDomains?: string[];
  preferredTopic?: string;
}): Promise<AuditoryScenario> {
  return postJson<AuditoryScenario>('/api/neural/auditory-scenario', params);
}

export function evaluateAuditoryAttempt(params: {
  language: LanguageCode;
  level: ProficiencyLevel;
  nativeTranscript: string;
  userResponse: string;
}): Promise<AuditoryEvaluation> {
  return postJson<AuditoryEvaluation>('/api/neural/auditory-evaluate', params);
}

export function fetchOutputChallenge(params: {
  language: LanguageCode;
  level: ProficiencyLevel;
  targetChunk?: string;
  previousDomains?: string[];
  preferredTopic?: string;
}): Promise<ProductionChallenge> {
  return postJson<ProductionChallenge>('/api/neural/output-challenge', params);
}

export function evaluateOutputAttempt(params: {
  language: LanguageCode;
  level: ProficiencyLevel;
  problemBriefPt: string;
  counterpartPromptNative: string;
  anchors: string[];
  userAnswer: string;
}): Promise<ProductionEvaluation> {
  return postJson<ProductionEvaluation>('/api/neural/output-evaluate', params);
}
