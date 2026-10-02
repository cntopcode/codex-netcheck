import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { checkDns } from './checks/dns.js';
import { checkEnvironment } from './checks/environment.js';
import { checkHttps } from './checks/https.js';
import { checkProxy } from './checks/proxy.js';
import { checkRoute } from './checks/route.js';
import { checkTcp } from './checks/tcp.js';
import { checkTls } from './checks/tls.js';
import { checkWebSocket } from './checks/websocket.js';
import { VERSION, grokBotEnabled, validateGrokBotHost } from './constants.js';
import { redactValue } from './redact.js';
import type { CheckResult, CheckStatus, DiagnosticReport, Probe, ProbeContext, RunOptions } from './types.js';

export type { CheckResult, CheckStatus, DiagnosticReport, RunOptions } from './types.js';
export { renderMarkdown } from './reporters/markdown.js';
export { renderText } from './reporters/text.js';

const DEFAULT_OPTIONS: RunOptions = {
  timeoutMs: 8_000,
  includeSensitive: false,
  includeClaude: false,
  language: 'zh',
};

const probes: Probe[] = [
  checkEnvironment,
  checkProxy,
  checkDns,
  checkRoute,
  checkTcp,
  checkTls,
  checkHttps,
  checkWebSocket,
];

function deriveSummary(results: CheckResult[], options: RunOptions): DiagnosticReport['summary'] {
  const passed = results.filter((result) => result.status === 'pass').length;
  const warnings = results.filter((result) => result.status === 'warn').length;
  const failed = results.filter((result) => result.status === 'fail').length;
  const skipped = results.filter((result) => result.status === 'skip').length;
  let status: CheckStatus = 'pass';
  let conclusion = options.includeClaude
    ? '所选路径上的 OpenAI 与 Claude 网络探针通过；未验证账号权限或实际模型请求。'
    : '所选路径上的 OpenAI 网络探针通过；未验证 Codex 账号权限或实际模型请求。';
  if (grokBotEnabled(options)) {
    conclusion = `所选路径上的 OpenAI${options.includeClaude ? '、Claude' : ''} 与 Grok Bot 基础网络探针通过；未验证登录、流式传输或实际任务。`;
  }

  if (failed > 0) {
    status = 'fail';
    const categories = [...new Set(results.filter((result) => result.status === 'fail').map((result) => result.category))];
    conclusion = `检测到 ${failed} 项失败，优先排查：${categories.join('、')}。`;
  } else if (warnings > 0) {
    status = 'warn';
    conclusion = '检查完成，有警告项，请按各项说明判断；可用 --direct 对比直连/TUN 路径。';
  }

  return { status, passed, warnings, failed, skipped, conclusion };
}

export async function runDiagnostics(input: Partial<RunOptions> = {}): Promise<DiagnosticReport> {
  const options = { ...DEFAULT_OPTIONS, ...input };
  if (options.grokBotHost) options.grokBotHost = validateGrokBotHost(options.grokBotHost);
  const context: ProbeContext = { options, dnsAddresses: new Map() };
  const results: CheckResult[] = [];
  const startedAt = performance.now();

  // DNS 必须先于路由检查，其他探针按顺序执行以避免瞬时并发影响延迟读数。
  for (const probe of probes) {
    const output = await probe(context);
    results.push(...(Array.isArray(output) ? output : [output]));
  }
  if (grokBotEnabled(options)) {
    results.push({
      id: 'grok-bot-scope', category: 'environment', name: 'Grok Bot 检查范围', status: 'skip',
      summary: options.grokBotHost
        ? '已包含指定云电脑的基础网络检查；未验证登录、HTTP/2/SSE 流式传输、云电脑会话或实际任务'
        : '云电脑仅检查官方示例域名 DNS；未验证实际云电脑、登录、HTTP/2/SSE 流式传输或任务',
      remediation: options.grokBotHost
        ? '聊天正常但云电脑连接异常时，核对嵌套 cursorvm.com 域名放行规则、证书和代理缓冲设置。'
        : '需要检查实际云电脑时，追加 --grok-bot-host <computer>.<cluster>.cursorvm.com；只提供域名，不提供会话链接或令牌。',
    });
  }

  const report: DiagnosticReport = {
    schemaVersion: 1,
    tool: { name: 'codex-netcheck', version: VERSION },
    generatedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - startedAt),
    platform: {
      os: os.platform(),
      release: os.release(),
      architecture: os.arch(),
      node: process.version,
    },
    summary: deriveSummary(results, options),
    results,
  };

  return redactValue(report, options.includeSensitive) as DiagnosticReport;
}
