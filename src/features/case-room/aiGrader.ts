// Optional AI feedback for Case Room write-ups. Off by default. The key is kept in this
// browser's localStorage only and is sent only to the endpoint the user enters.

export type RequestFormat = 'messages' | 'chat';

export interface AiSettings {
  enabled: boolean;
  format: RequestFormat;
  endpoint: string;
  model: string;
  apiKey: string;
  extraHeaders: string; // JSON object of extra request headers, optional
}

const KEY = 'ml.ai.v1';

export const DEFAULT_AI: AiSettings = { enabled: false, format: 'chat', endpoint: '', model: '', apiKey: '', extraHeaders: '' };

export function loadAi(): AiSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_AI, ...JSON.parse(raw) } : DEFAULT_AI;
  } catch {
    return DEFAULT_AI;
  }
}

export function saveAi(s: AiSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function forgetAi() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function validateEndpoint(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return 'The endpoint must start with https://';
    return null;
  } catch {
    return 'Enter the full endpoint URL, for example https://api.example.com/v1/chat/completions';
  }
}

export function buildPrompt(args: { title: string; situation: string; task: string; rubric: { criterion: string; points: number; guidance?: string }[]; answer: string }): string {
  const rubric = args.rubric.map((r, i) => `${i + 1}. ${r.criterion} (${r.points} points)${r.guidance ? `: ${r.guidance}` : ''}`).join('\n');
  return [
    'You are a strict but encouraging reviewer for a data science interview practice exercise.',
    `Exercise: ${args.title}`,
    `Situation:\n${args.situation}`,
    `Writing task:\n${args.task}`,
    `Rubric:\n${rubric}`,
    `Candidate's answer:\n"""\n${args.answer}\n"""`,
    'For each rubric item give a score and one or two sentences of specific feedback quoting the answer where useful. Then give the total score and the single most valuable improvement. Use plain text, no tables.',
  ].join('\n\n');
}

export async function requestFeedback(s: AiSettings, prompt: string, signal?: AbortSignal): Promise<string> {
  const err = validateEndpoint(s.endpoint);
  if (err) throw new Error(err);
  let extra: Record<string, string> = {};
  if (s.extraHeaders.trim()) {
    try {
      extra = JSON.parse(s.extraHeaders);
    } catch {
      throw new Error('Extra headers must be a JSON object, for example {"x-version": "1"}');
    }
  }
  const headers: Record<string, string> = { 'content-type': 'application/json', ...extra };
  let body: unknown;
  if (s.format === 'messages') {
    headers['x-api-key'] = s.apiKey;
    body = { model: s.model, max_tokens: 900, messages: [{ role: 'user', content: prompt }] };
  } else {
    headers.authorization = `Bearer ${s.apiKey}`;
    body = { model: s.model, messages: [{ role: 'user', content: prompt }] };
  }
  const res = await fetch(s.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal });
  const text = await res.text();
  if (!res.ok) throw new Error(`The endpoint answered ${res.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text);
  if (s.format === 'messages') {
    const parts = Array.isArray(data.content) ? data.content : [];
    return parts.map((p: { text?: string }) => p.text ?? '').join('\n').trim() || '(empty response)';
  }
  return data.choices?.[0]?.message?.content?.trim() ?? '(empty response)';
}
