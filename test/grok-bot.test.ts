import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkHttps } from '../src/checks/https.js';
import { requestHttps } from '../src/transport.js';
import { runDiagnostics } from '../src/index.js';
import type { ProbeContext } from '../src/types.js';

vi.mock('../src/transport.js', () => ({ requestHttps: vi.fn() }));

const context: ProbeContext = {
  options: { timeoutMs: 100, includeSensitive: false, includeGrokBot: true, language: 'zh' },
  dnsAddresses: new Map(),
  proxyPolicy: { route: { url: 'http://127.0.0.1:8080', source: 'test' }, bypass: [] },
};

beforeEach(() => vi.resetAllMocks());

describe('Grok Bot HTTPS 结果', () => {
  it('根路径 404 仅作为基础网络可达，沿用所选代理和超时', async () => {
    vi.mocked(requestHttps).mockResolvedValue({ status: 404, headers: {}, tls: { authorized: true } });
    const output = await checkHttps(context);
    const results = Array.isArray(output) ? output : [output];
    const bot = results.filter((result) => result.id.startsWith('https-grok-bot-'));
    expect(bot).toHaveLength(5);
    expect(bot.every((result) => result.status === 'pass')).toBe(true);
    expect(requestHttps).toHaveBeenCalledWith('https://api2.cursor.sh/', context.proxyPolicy!.route, 100);
  });

  it('代理返回 403 且没有目标 TLS 时不能报告 Grok Bot 可达', async () => {
    vi.mocked(requestHttps).mockResolvedValue({ status: 403, headers: {} });
    const output = await checkHttps(context);
    const results = Array.isArray(output) ? output : [output];
    expect(results.filter((result) => result.id.startsWith('https-grok-bot-')).every((result) => result.status === 'fail')).toBe(true);
  });

  it('无效云电脑链接在任何网络探针开始前被拒绝且不回显凭据', async () => {
    await expect(runDiagnostics({ grokBotHost: 'https://user:secret@computer.us9.cursorvm.com/' }))
      .rejects.toThrow('不含协议、路径或令牌');
    expect(requestHttps).not.toHaveBeenCalled();
  });
});
