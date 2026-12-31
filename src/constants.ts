import type { RunOptions } from './types.js';

export const VERSION = '0.3.1';

export const OPENAI_HOSTS = ['api.openai.com', 'chatgpt.com'] as const;
export const CLAUDE_HOSTS = ['api.anthropic.com', 'claude.ai'] as const;
// Grok Bot 使用 Cursor 的聊天与云电脑服务；普通 Grok API 不能代表 Bot 的连接状态。
export const GROK_BOT_TARGETS = [
  { id: 'grok-bot-api', provider: 'grok-bot', name: 'Grok Bot 聊天 API', host: 'api2.cursor.sh' },
  { id: 'grok-bot-auth', provider: 'grok-bot', name: 'Grok Bot 登录回退页', host: 'authenticator.cursor.sh' },
  { id: 'grok-bot-token', provider: 'grok-bot', name: 'Grok Bot 认证服务', host: 'prod.authentication.cursor.sh' },
  { id: 'grok-bot-accounts-x', provider: 'grok-bot', name: 'Grok Bot xAI 登录页', host: 'accounts.x.ai' },
  { id: 'grok-bot-accounts-spacex', provider: 'grok-bot', name: 'Grok Bot SpaceX 登录页', host: 'accounts.spacex.ai' },
] as const;
export const GROK_BOT_DNS_SAMPLE = 'test.us9.cursorvm.com';

export function validateGrokBotHost(host: string): string {
  const normalized = host.trim().toLowerCase();
  // 只接受实际云电脑域名，不接收带凭据、路径或查询参数的会话链接。
  const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  if (!new RegExp(`^${label}\\.${label}\\.cursorvm\\.com$`).test(normalized)) {
    throw new Error('--grok-bot-host 必须为 <computer>.<cluster>.cursorvm.com 域名，不含协议、路径或令牌');
  }
  return normalized;
}

export function grokBotEnabled(options: RunOptions): boolean {
  return !!(options.includeGrokBot || options.grokBotHost);
}

function grokBotTargets(options: RunOptions) {
  if (!grokBotEnabled(options)) return [];
  return [
    ...GROK_BOT_TARGETS,
    ...(options.grokBotHost ? [{ id: 'grok-bot-computer', provider: 'grok-bot',
      name: 'Grok Bot 云电脑', host: validateGrokBotHost(options.grokBotHost) }] : []),
  ];
}

export function diagnosticHosts(options: RunOptions): readonly string[] {
  return [...new Set([
    ...OPENAI_HOSTS, ...(options.includeClaude ? CLAUDE_HOSTS : []),
    ...grokBotTargets(options).map((target) => target.host),
    ...(grokBotEnabled(options) && !options.grokBotHost ? [GROK_BOT_DNS_SAMPLE] : []),
  ])];
}

export const CONNECTION_TARGETS = [
  {
    id: 'api',
    provider: 'openai',
    name: 'OpenAI API',
    host: 'api.openai.com',
  },
  {
    id: 'claude-api',
    provider: 'claude',
    name: 'Claude API',
    host: 'api.anthropic.com',
  },
] as const;

export function connectionTargets(options: RunOptions) {
  return [...CONNECTION_TARGETS.filter(
    (target) => target.provider === 'openai' || options.includeClaude,
  ), ...grokBotTargets(options)];
}

export const HTTPS_TARGETS = [
  {
    id: 'https-api',
    provider: 'openai',
    name: 'OpenAI API HTTPS',
    url: 'https://api.openai.com/v1/models',
    acceptedStatuses: [200, 401, 403, 429],
  },
  {
    id: 'https-chatgpt',
    provider: 'openai',
    name: 'ChatGPT HTTPS',
    url: 'https://chatgpt.com/',
    acceptedStatuses: [200, 301, 302, 307, 308, 401, 403, 429],
  },
  {
    id: 'https-claude-api',
    provider: 'claude',
    name: 'Claude API HTTPS',
    url: 'https://api.anthropic.com/v1/messages',
    acceptedStatuses: [200, 400, 401, 403, 405, 429],
  },
  {
    id: 'https-claude-web',
    provider: 'claude',
    name: 'Claude Web HTTPS',
    url: 'https://claude.ai/',
    acceptedStatuses: [200, 301, 302, 307, 308, 401, 403, 429],
  },
] as const;

export function httpsTargets(options: RunOptions) {
  return [...HTTPS_TARGETS.filter(
    (target) => target.provider === 'openai' || options.includeClaude,
  ), ...grokBotTargets(options).map((target) => ({
    ...target, id: `https-${target.id}`, name: `${target.name} HTTPS`, url: `https://${target.host}/`,
    // 根路径不一定提供网页；404/405 仅说明 TLS 后收到 HTTP 响应，不代表登录成功。
    acceptedStatuses: [200, 204, 301, 302, 303, 307, 308, 400, 401, 403, 404, 405, 429],
  }))];
}

export const WEBSOCKET_TARGET = {
  url: 'wss://api.openai.com/v1/realtime?model=gpt-realtime',
  name: 'OpenAI Realtime WebSocket',
};
