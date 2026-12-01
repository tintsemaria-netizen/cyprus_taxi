import http from 'node:http';
// Stand-in for Google's token endpoint: answers any code with an ID token for a fixed test person.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const p = new URLSearchParams(body);
    const nonce = globalThis.nextNonce || '';
    const tok = `${b64({ alg: 'RS256' })}.${b64({ iss: 'https://accounts.google.com', aud: p.get('client_id'), sub: '1098765432100', email: 'maria.tourist@gmail.com', email_verified: true, name: 'Maria Tourist', nonce, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id_token: tok }));
  });
}).on('request', (req) => { const m = (req.url || '').match(/nonce=([^&]+)/); if (m) globalThis.nextNonce = decodeURIComponent(m[1]); }).listen(4999);
