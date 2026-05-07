import { App } from '@slack/bolt';

export interface SlackPayload {
  text: string;
  approveValue?: string;     // 승인 버튼에 묶을 식별자 (보통 buildId 또는 sha)
}

export interface SlackSink {
  send(p: SlackPayload): Promise<void>;
  onApprove(handler: (value: string) => void): void;
  start?(): Promise<void>;
}

// 데모 안전망: stdout으로 메시지 출력 + 외부 트리거로 승인 시뮬레이션.
// USE_SLACK_MOCK=true (기본) 일 때 사용.
export class StdoutSlackSink implements SlackSink {
  private approveHandlers: Array<(v: string) => void> = [];
  async send(p: SlackPayload): Promise<void> {
    console.log('\n[slack-mock] ' + p.text);
    if (p.approveValue) {
      console.log(`[slack-mock] (button: approve ${p.approveValue})`);
    }
  }
  onApprove(h: (v: string) => void): void { this.approveHandlers.push(h); }
  // 데모 트리거: 외부에서 호출하면 승인 이벤트 발생.
  triggerApproval(value: string): void {
    for (const h of this.approveHandlers) h(value);
  }
}

// 실제 Bolt 사용 (데모 영상 녹화 시).
export class BoltSlackSink implements SlackSink {
  private app: App;
  private channel: string;
  private approveHandlers: Array<(v: string) => void> = [];
  constructor(opts: { token: string; signingSecret: string; channel: string }) {
    this.channel = opts.channel;
    this.app = new App({ token: opts.token, signingSecret: opts.signingSecret });
    this.app.action('approve_revert', async ({ body, ack }) => {
      await ack();
      const value = (body as { actions?: Array<{ value?: string }> }).actions?.[0]?.value ?? '';
      for (const h of this.approveHandlers) h(value);
    });
  }
  async start(port = 3000): Promise<void> { await this.app.start(port); }
  async send(p: SlackPayload): Promise<void> {
    await this.app.client.chat.postMessage({
      channel: this.channel,
      text: p.text,
      blocks: p.approveValue ? [
        { type: 'section', text: { type: 'mrkdwn', text: p.text } },
        { type: 'actions', elements: [
          { type: 'button', text: { type: 'plain_text', text: '승인 (revert)' }, action_id: 'approve_revert', value: p.approveValue, style: 'primary' },
        ] },
      ] : undefined,
    });
  }
  onApprove(h: (v: string) => void): void { this.approveHandlers.push(h); }
}
