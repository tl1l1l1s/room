/* small, safe Markdown: text is escaped first, links must be http(s) */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(s: unknown): string { return String(s).replace(/[&<>"']/g, c => ESC[c]); }
function inlineMd(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)"']+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}
export function md(src: string | null | undefined): string {
  const out: string[] = []; let list: string[] | null = null, para: string[] = [];
  const flush = () => { if (para.length) { out.push('<p>' + para.map(inlineMd).join('<br>') + '</p>'); para = []; } if (list) { out.push('<ul>' + list.map(x => '<li>' + inlineMd(x) + '</li>').join('') + '</ul>'); list = null; } };
  for (const raw of String(src || '').split(/\r?\n/)) {
    const line = raw.trimEnd(), h = /^(#{1,3})\s+(.*)$/.exec(line), li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (!line.trim()) { flush(); continue; }
    if (h) { flush(); out.push('<h' + (h[1].length + 3) + '>' + inlineMd(h[2]) + '</h' + (h[1].length + 3) + '>'); continue; }
    if (li) { if (para.length) { const l: string[] | null = list; list = null; flush(); list = l; } (list || (list = [])).push(li[1]); continue; }
    if (list) flush();
    para.push(line);
  }
  flush(); return out.join('');
}
export function ytId(u: string | null | undefined): string | null {
  const m = /^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(String(u || ''));
  return m ? m[1] : null;
}
