// 로컬 시험용 가짜 Turnstile 검증 서버
import { createServer } from 'node:http';
const PORT = Number(process.argv[2] || 8799), SECRET = 'test-secret';
createServer((req, res) => {
  let raw = '';
  req.on('data', c => { raw += c; });
  req.on('end', () => {
    let b = {}; try { b = JSON.parse(raw); } catch { }
    const send = (o, ms = 0) => setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, ms);
    if (b.secret !== SECRET) return send({ success: false, 'error-codes': ['invalid-input-secret'] });
    if (b.response === 'good') return send({ success: true, hostname: 'site.test' });
    if (b.response === 'other-host') return send({ success: true, hostname: 'evil.example' });
    if (b.response === 'slow') return send({ success: true, hostname: 'site.test' }, 8000);
    return send({ success: false, 'error-codes': ['invalid-input-response'] });
  });
}).listen(PORT, '127.0.0.1', () => console.log('mock siteverify on ' + PORT));
