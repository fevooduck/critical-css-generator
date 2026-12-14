import os from 'os';
import net from 'net';

// A API não tem login: ela roda em localhost ou no IP da máquina, na rede do
// time. Isso não pode virar uma porta aberta para qualquer site que a pessoa
// visite no navegador. As defesas daqui:
//
// - CORS só no POST /api/capture (o favorito de captura roda dentro da página
//   capturada, em outro domínio). Fora dele, o navegador barra no preflight
//   qualquer chamada de outra origem.
// - Requisições que alteram estado precisam de `Content-Type: application/json`.
//   Sem isso, um site poderia mandar um POST "simples" (text/plain, sem
//   preflight) que chega ao servidor mesmo sem CORS.
// - O Host precisa ser localhost, um IP ou um nome conhecido: barra DNS
//   rebinding (um domínio que passa a resolver para 127.0.0.1 e vira "mesma
//   origem").
// - Campos de configuração que viram código ou flags do navegador
//   (browser.launchArgs, hooksFile) só mudam por requisição da própria
//   máquina; ver PRIVILEGED_SETTINGS em app-config.js.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extraAllowedHosts() {
  return (process.env.ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/** Hostname de um cabeçalho Host (sem porta; IPv6 sem colchetes). */
export function hostnameOfHeader(host) {
  if (!host) return '';
  const value = String(host).trim().toLowerCase();
  if (value.startsWith('[')) return value.slice(1, value.indexOf(']'));
  return value.replace(/:\d+$/, '');
}

/**
 * @param {string} host - Cabeçalho Host da requisição
 * @param {string[]} [extra] - Nomes extras permitidos (ALLOWED_HOSTS)
 */
export function isAllowedHost(host, extra = extraAllowedHosts()) {
  const name = hostnameOfHeader(host);
  if (!name) return false;
  if (name === 'localhost' || name.endsWith('.localhost')) return true;
  if (net.isIP(name)) return true;
  const machine = os.hostname().toLowerCase();
  if (name === machine || name === `${machine}.local`) return true;
  return extra.includes(name);
}

/** A requisição saiu da própria máquina do servidor. */
export function isLoopbackRequest(req) {
  const addr = req.socket?.remoteAddress || '';
  return addr === '::1' || addr.startsWith('127.') || addr.startsWith('::ffff:127.');
}

export function isJsonRequest(req) {
  return /^application\/json\b/i.test(req.headers['content-type'] || '');
}

/** Middleware para /api: Host conhecido e JSON em toda escrita. */
export function apiGuard(req, res, next) {
  if (!isAllowedHost(req.headers.host)) {
    return res.status(403).json({
      error: `Host não permitido: ${hostnameOfHeader(req.headers.host) || '(vazio)'}. Acesse por localhost ou pelo IP da máquina, ou inclua o nome em ALLOWED_HOSTS.`,
    });
  }
  if (!SAFE_METHODS.has(req.method) && !isJsonRequest(req)) {
    return res.status(415).json({ error: 'Envie o corpo como application/json.' });
  }
  return next();
}
