import Anthropic from '@anthropic-ai/sdk';

export type ModelTier = 'classify' | 'reason';

// Haiku 4.5: 분류 (저비용·저지연). Sonnet 4.6: 추론·메시지 작성.
const MODEL_MAP: Record<ModelTier, string> = {
  classify: 'claude-haiku-4-5-20251001',
  reason: 'claude-sonnet-4-6',
};

export interface LLMRequest {
  tier: ModelTier;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}

export interface LLMResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreateTokens: number;
}

export interface LLMClient {
  call(req: LLMRequest): Promise<LLMResponse>;
}

// SDK 0.30.1의 TypeScript 타입은 cache_control / cache_*_tokens 누락.
// 런타임 API는 0.27.0부터 prompt caching 지원 — 컴파일 우회 cast 1지점만 사용.
// SDK 업그레이드는 네트워크 차단으로 차후 작업.
type CachedTextBlock = Anthropic.TextBlockParam & {
  cache_control?: { type: 'ephemeral' };
};

interface UsageWithCache {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

export class AnthropicLLMClient implements LLMClient {
  private client: Anthropic;
  constructor(apiKey: string = process.env.ANTHROPIC_API_KEY ?? '') {
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set');
    this.client = new Anthropic({ apiKey });
  }

  async call(req: LLMRequest): Promise<LLMResponse> {
    const systemBlock: CachedTextBlock = {
      type: 'text',
      text: req.systemPrompt,
      cache_control: { type: 'ephemeral' },
    };

    const res = await this.client.messages.create({
      model: MODEL_MAP[req.tier],
      max_tokens: req.maxTokens ?? 1024,
      system: [systemBlock],
      messages: [{ role: 'user', content: req.userPrompt }],
    });

    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('\n');

    const usage = res.usage as UsageWithCache;
    return {
      text,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheCreateTokens: usage.cache_creation_input_tokens ?? 0,
    };
  }
}

// 테스트용 결정론 클라이언트 — 외부 호출 없이 응답을 직접 주입.
export class FakeLLMClient implements LLMClient {
  constructor(private responder: (req: LLMRequest) => string) {}
  async call(req: LLMRequest): Promise<LLMResponse> {
    return {
      text: this.responder(req),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreateTokens: 0,
    };
  }
}
