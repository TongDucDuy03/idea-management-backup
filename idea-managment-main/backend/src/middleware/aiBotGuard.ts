import { NextFunction, Request, Response } from 'express';

export const X_ROBOTS_TAG_VALUE = 'noindex, nofollow, noarchive, noai, noimageai';

export const AI_BOT_USER_AGENT_REGEX =
  /\b(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|Google-Extended|PerplexityBot|Perplexity-User|CCBot|Bytespider|Applebot-Extended|meta-externalagent|Meta-ExternalFetcher|FacebookBot|Amazonbot|Diffbot|Omgilibot|YouBot)\b/i;

/**
 * Sets anti-indexing headers on all backend responses and blocks known AI
 * crawler User-Agents from reading API or private upload endpoints while
 * keeping /api/health accessible for uptime monitors.
 */
export function aiBotGuard(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Robots-Tag', X_ROBOTS_TAG_VALUE);

  const ua = req.get('User-Agent') || '';
  if (req.path !== '/api/health' && AI_BOT_USER_AGENT_REGEX.test(ua)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(403).json({ message: 'Truy cập tự động không được phép' });
  }

  return next();
}
