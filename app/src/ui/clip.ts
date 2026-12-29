/** 브라우저가 막으면(틀 안의 페이지, 권한 없음) execCommand로 다시 해 보고, 그래도 안 되면 false */
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
    document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove();
    return ok;
  } catch { return false; }
}
