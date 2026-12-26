import { execFileSync } from 'node:child_process';
import { ProxyAgent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from 'undici';

function readEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) return '';
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

function envProxy(): string {
  return (
    readEnv('SMTP_PROXY') ||
    readEnv('ALL_PROXY') ||
    readEnv('HTTPS_PROXY') ||
    readEnv('HTTP_PROXY') ||
    readEnv('all_proxy') ||
    readEnv('https_proxy') ||
    readEnv('http_proxy')
  );
}

function macSystemHttpProxy(): string {
  if (process.platform !== 'darwin') return '';
  if (process.env.NODE_ENV === 'production') return '';
  try {
    const out = execFileSync('scutil', ['--proxy'], {
      encoding: 'utf8',
      timeout: 1000,
    });
    const httpsEnabled = /HTTPSEnable\s*:\s*1/.test(out);
    const httpEnabled = /HTTPEnable\s*:\s*1/.test(out);
    if (!httpsEnabled && !httpEnabled) return '';
    const host =
      (httpsEnabled ? out.match(/HTTPSProxy\s*:\s*(\S+)/)?.[1] : '') ||
      (httpEnabled ? out.match(/HTTPProxy\s*:\s*(\S+)/)?.[1] : '');
    const port =
      (httpsEnabled ? out.match(/HTTPSPort\s*:\s*(\d+)/)?.[1] : '') ||
      (httpEnabled ? out.match(/HTTPPort\s*:\s*(\d+)/)?.[1] : '');
    if (!host || !port) return '';
    return `http://${host}:${port}`;
  } catch {
    return '';
  }
}

export function outboundProxyUrl(): string {
  return envProxy() || macSystemHttpProxy();
}

let proxyAgent: ProxyAgent | null = null;
let proxyAgentUrl = '';

export async function outboundFetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const proxy = outboundProxyUrl();
  if (!proxy) {
    return fetch(url, init);
  }
  if (!proxyAgent || proxyAgentUrl !== proxy) {
    proxyAgent = new ProxyAgent(proxy);
    proxyAgentUrl = proxy;
  }
  return undiciFetch(url, {
    ...(init as UndiciRequestInit),
    dispatcher: proxyAgent,
  }) as unknown as Promise<Response>;
}
