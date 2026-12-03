// Autenticação sem dependências extras: token assinado com HMAC-SHA256.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function carregarSegredo() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const arquivo = path.join(__dirname, '.segredo');
  if (fs.existsSync(arquivo)) return fs.readFileSync(arquivo, 'utf-8').trim();
  const novo = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(arquivo, novo, { mode: 0o600 });
  return novo;
}

const SEGREDO = carregarSegredo();
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

const b64 = (b) => Buffer.from(b).toString('base64url');
const assinar = (dados) => crypto.createHmac('sha256', SEGREDO).update(dados).digest('base64url');

function criarToken(usuario) {
  const corpo = b64(JSON.stringify({ id: usuario.id, tipo: usuario.tipo, exp: Date.now() + VALIDADE_MS }));
  return `${corpo}.${assinar(corpo)}`;
}

function lerToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [corpo, assinatura] = token.split('.');
  if (!corpo || !assinatura) return null;
  const esperado = assinar(corpo);
  const a = Buffer.from(assinatura);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return dados.exp > Date.now() ? dados : null;
  } catch { return null; }
}

// Middleware: exige login (e opcionalmente um tipo de conta).
function exigirLogin(tipo) {
  return (req, res, next) => {
    const cab = req.headers.authorization || '';
    const dados = lerToken(cab.startsWith('Bearer ') ? cab.slice(7) : null);
    if (!dados) return res.status(401).json({ erro: 'Sessão expirada. Faça login novamente.' });
    if (tipo && dados.tipo !== tipo) return res.status(403).json({ erro: 'Ação não permitida para este tipo de conta.' });
    req.auth = dados;
    next();
  };
}

module.exports = { criarToken, lerToken, exigirLogin };
