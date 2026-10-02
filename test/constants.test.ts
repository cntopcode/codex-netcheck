import { describe, expect, it } from 'vitest';
import { connectionTargets, diagnosticHosts, httpsTargets, validateGrokBotHost } from '../src/constants.js';
import type { RunOptions } from '../src/types.js';

function options(includeClaude: boolean): RunOptions {
  return {
    timeoutMs: 8_000,
    includeSensitive: false,
    includeClaude,
    language: 'zh',
  };
}

describe('诊断目标选择', () => {
  it('默认只检查 OpenAI/Codex', () => {
    expect(diagnosticHosts(options(false))).toEqual(['api.openai.com', 'chatgpt.com']);
    expect(connectionTargets(options(false)).map((target) => target.host)).toEqual([
      'api.openai.com',
    ]);
    expect(httpsTargets(options(false)).every((target) => target.provider === 'openai')).toBe(true);
  });

  it('启用 Claude 后追加 Anthropic 目标', () => {
    expect(diagnosticHosts(options(true))).toContain('api.anthropic.com');
    expect(diagnosticHosts(options(true))).toContain('claude.ai');
    expect(connectionTargets(options(true)).map((target) => target.host)).toContain(
      'api.anthropic.com',
    );
    expect(httpsTargets(options(true)).map((target) => target.id)).toEqual(
      expect.arrayContaining(['https-claude-api', 'https-claude-web']),
    );
  });

  it.each([false, true])('Grok Bot 与 Claude 开关互不影响（Claude=%s）', (includeClaude) => {
    const selected = { ...options(includeClaude), includeGrokBot: true };
    const hosts = diagnosticHosts(selected);
    expect(hosts).toContain('api2.cursor.sh');
    expect(hosts).toContain('authenticator.cursor.sh');
    expect(hosts).toContain('prod.authentication.cursor.sh');
    expect(hosts).toContain('accounts.x.ai');
    expect(hosts).toContain('accounts.spacex.ai');
    expect(hosts).toContain('test.us9.cursorvm.com');
    expect(hosts.includes('api.anthropic.com')).toBe(includeClaude);
    expect(httpsTargets(selected).some((target) => target.provider === 'claude')).toBe(includeClaude);
    expect(connectionTargets(selected).some((target) => target.host === 'api2.cursor.sh')).toBe(true);
    expect(connectionTargets(selected).some((target) => target.host === 'test.us9.cursorvm.com')).toBe(false);
    expect(httpsTargets(selected).some((target) => target.url === 'https://api2.cursor.sh/')).toBe(true);
  });

  it('仅开启 Claude 不会顺带检查 Grok Bot', () => {
    expect(diagnosticHosts(options(true))).not.toContain('api2.cursor.sh');
    expect(connectionTargets(options(true)).some((target) => target.provider === 'grok-bot')).toBe(false);
    expect(httpsTargets(options(true)).some((target) => target.provider === 'grok-bot')).toBe(false);
  });

  it('实际云电脑域名自动启用 Grok Bot 并代替 DNS 示例', () => {
    const selected = { ...options(false), grokBotHost: ' COMPUTER.US9.CURSORVM.COM ' };
    expect(diagnosticHosts(selected)).toContain('computer.us9.cursorvm.com');
    expect(diagnosticHosts(selected)).not.toContain('test.us9.cursorvm.com');
    expect(connectionTargets(selected).some((target) => target.host === 'computer.us9.cursorvm.com')).toBe(true);
    expect(httpsTargets(selected).some((target) => target.url === 'https://computer.us9.cursorvm.com/')).toBe(true);
  });

  it.each(['https://computer.us9.cursorvm.com/?token=secret', 'user:secret@computer.us9.cursorvm.com',
    '127.0.0.1', '*.us9.cursorvm.com', 'computer.cursorvm.com', 'computer.us9.cursorvm.com.evil.test',
    '-computer.us9.cursorvm.com'])('拒绝无效或含凭据的云电脑地址：%s', (host) => {
    expect(() => validateGrokBotHost(host)).toThrow('--grok-bot-host');
  });
});
