/**
 * Logger Utility
 * Security-first console handling:
 * - Disable console.log/info/debug by default (even in dev) to avoid leaking PII (user id, wallet address).
 * - Keep warn/error but sanitize sensitive content.
 *
 * Enable verbose logs only when explicitly requested:
 * - localStorage.setItem('debug_logs', '1')
 */

const isDebugEnabled = () => {
  try {
    return localStorage.getItem('debug_logs') === '1';
  } catch {
    return false;
  }
};

const sanitize = (arg) => {
  // Mask common sensitive strings / fields
  if (typeof arg === 'string') {
    // Redact JWT-ish tokens (three dot-separated base64url parts)
    const looksLikeJwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(arg);
    if (looksLikeJwt) return '[REDACTED_JWT]';

    const lowered = arg.toLowerCase();
    if (
      lowered.includes('token') ||
      lowered.includes('secret') ||
      lowered.includes('private key') ||
      lowered.includes('apikey') ||
      lowered.includes('auth_token') ||
      lowered.includes('refreshtoken')
    ) {
      return '[REDACTED]';
    }

    // Mask wallet addresses inside strings
    return arg.replace(/0x[a-fA-F0-9]{40}/g, (m) => `${m.slice(0, 6)}...${m.slice(-4)}`);
  }

  if (typeof arg === 'object' && arg !== null) {
    // Shallow clone and remove common sensitive fields
    const clone = Array.isArray(arg) ? [...arg] : { ...arg };
    for (const key of [
      'token',
      'auth_token',
      'refreshToken',
      'password',
      'secret',
      'privateKey',
      'SUPABASE_SERVICE_ROLE_KEY'
    ]) {
      if (key in clone) clone[key] = '[REDACTED]';
    }
    // Mask wallet-like values in known fields
    for (const key of Object.keys(clone)) {
      const v = clone[key];
      if (typeof v === 'string') {
        clone[key] = sanitize(v);
      }
    }
    return clone;
  }

  return arg;
};

export const initConsoleSecurity = () => {
  // Disable noisy logs by default to avoid leaking PII in user consoles.
  const original = {
    log: console.log,
    info: console.info,
    debug: console.debug,
    warn: console.warn,
    error: console.error
  };

  console.log = (...args) => {
    if (isDebugEnabled()) original.log(...args.map(sanitize));
  };
  console.info = (...args) => {
    if (isDebugEnabled()) original.info(...args.map(sanitize));
  };
  console.debug = (...args) => {
    if (isDebugEnabled()) original.debug(...args.map(sanitize));
  };
  console.warn = (...args) => {
    original.warn(...args.map(sanitize));
  };
  console.error = (...args) => {
    original.error(...args.map(sanitize));
  };
};

export const logger = {
  info: (...args) => console.info(...args),
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),
  debug: (...args) => console.debug(...args),
  never: () => {}
};

export default logger;
