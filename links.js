// Which links may be opened, and how. "practice": clicks and types. "look": opens it and reads it, nothing else.
export function sortLink(text, { origin, real }) {
  let u;
  try {
    u = new URL(String(text).trim());
  } catch {
    return { code: 400, error: "That doesn't look like a link. It should start with http:// or https://" };
  }
  if (u.origin === origin && u.pathname.startsWith('/practice/')) return { mode: 'practice', url: u.href };
  if (!real) return { code: 403, error: 'Here I only open the practice links.' };
  if (!/^https?:$/.test(u.protocol))
    return { code: 400, error: 'I can only open links that start with http:// or https://' };
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.username || u.password)
    return { code: 400, error: "That link has a name or password hidden inside it, so I won't open it." };
  if (u.port) return { code: 400, error: "That link uses an unusual door (a port number), so I won't open it." };
  if (
    !h.includes('.') ||
    /^[\d.]+$/.test(h) ||
    h.startsWith('[') ||
    /\.(internal|local|localhost|lan|home|arpa|flycast)$/.test(h) ||
    u.origin === origin
  )
    return { code: 403, error: "That address isn't a normal public website, so I won't open it." };
  return { mode: 'look', url: u.href };
}
