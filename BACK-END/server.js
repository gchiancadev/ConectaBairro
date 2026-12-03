const path = require('path');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const db = require('./database');
const { criarToken, exigirLogin } = require('./auth');
const { exportarObjeto, importarObjeto } = require('./import-export');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// ---------- utilitários ----------
const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function faltando(obj, campos) {
  return campos.filter((c) => !texto(obj[c]));
}

function erroUnico(err) {
  const m = String(err.message || '');
  if (m.includes('usuarios.email')) return 'Este e-mail já está cadastrado.';
  if (m.includes('moradores.cpf')) return 'Este CPF já está cadastrado.';
  if (m.includes('estabelecimentos.cnpj')) return 'Este CNPJ já está cadastrado.';
  return null;
}

function perfilDoUsuario(usuario) {
  const tabela = usuario.tipo === 'morador' ? 'moradores' : 'estabelecimentos';
  return db.prepare(`SELECT * FROM ${tabela} WHERE usuario_id = ?`).get(usuario.id);
}

// ---------- autenticação ----------
app.post('/api/login', (req, res) => {
  const email = texto(req.body.email).toLowerCase();
  const senha = typeof req.body.senha === 'string' ? req.body.senha : '';
  if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha.' });

  const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!usuario || !bcrypt.compareSync(senha, usuario.senha_hash)) {
    return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
  }
  res.json({
    mensagem: 'Login realizado com sucesso!',
    token: criarToken(usuario),
    usuario: { id: usuario.id, email: usuario.email, tipo: usuario.tipo, perfil: perfilDoUsuario(usuario) }
  });
});

app.get('/api/me', exigirLogin(), (req, res) => {
  const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.auth.id);
  if (!usuario) return res.status(401).json({ erro: 'Usuário não encontrado.' });
  res.json({ id: usuario.id, email: usuario.email, tipo: usuario.tipo, perfil: perfilDoUsuario(usuario) });
});

app.post('/api/cadastro/morador', (req, res) => {
  const b = req.body;
  const obrigatorios = ['nome', 'sobrenome', 'cpf', 'telefone', 'email', 'bairro', 'rua', 'senha'];
  const vazios = faltando(b, obrigatorios);
  if (vazios.length) return res.status(400).json({ erro: `Preencha todos os campos (faltando: ${vazios.join(', ')}).` });

  const email = texto(b.email).toLowerCase();
  const cpf = soDigitos(b.cpf);
  if (!emailValido(email)) return res.status(400).json({ erro: 'E-mail inválido.' });
  if (cpf.length !== 11) return res.status(400).json({ erro: 'CPF deve ter 11 dígitos.' });
  if (b.senha.length < 6) return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres.' });

  const cadastrar = db.transaction(() => {
    const u = db.prepare('INSERT INTO usuarios (email, senha_hash, tipo) VALUES (?, ?, ?)')
      .run(email, bcrypt.hashSync(b.senha, 10), 'morador');
    const m = db.prepare(`INSERT INTO moradores (usuario_id, nome, sobrenome, cpf, telefone, bairro, rua)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(u.lastInsertRowid, texto(b.nome), texto(b.sobrenome), cpf, texto(b.telefone), texto(b.bairro), texto(b.rua));
    return { usuario_id: Number(u.lastInsertRowid), morador_id: Number(m.lastInsertRowid) };
  });

  try {
    res.status(201).json({ mensagem: 'Morador cadastrado com sucesso!', ...cadastrar() });
  } catch (err) {
    const msg = erroUnico(err);
    if (msg) return res.status(409).json({ erro: msg });
    console.error(err);
    res.status(500).json({ erro: 'Erro ao cadastrar morador.' });
  }
});

app.post('/api/cadastro/estabelecimento', (req, res) => {
  const b = req.body;
  const obrigatorios = ['nome_estabelecimento', 'cnpj', 'telefone_estabelecimento', 'email_estabelecimento',
    'bairro', 'rua', 'responsavel_nome', 'responsavel_cpf', 'responsavel_email', 'responsavel_telefone', 'senha'];
  const vazios = faltando(b, obrigatorios);
  if (vazios.length) return res.status(400).json({ erro: `Preencha todos os campos (faltando: ${vazios.join(', ')}).` });

  const email = texto(b.email_estabelecimento).toLowerCase();
  const cnpj = soDigitos(b.cnpj);
  const cpfResp = soDigitos(b.responsavel_cpf);
  if (!emailValido(email) || !emailValido(texto(b.responsavel_email))) return res.status(400).json({ erro: 'E-mail inválido.' });
  if (cnpj.length !== 14) return res.status(400).json({ erro: 'CNPJ deve ter 14 dígitos.' });
  if (cpfResp.length !== 11) return res.status(400).json({ erro: 'CPF do responsável deve ter 11 dígitos.' });
  if (b.senha.length < 6) return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres.' });

  const cadastrar = db.transaction(() => {
    const u = db.prepare('INSERT INTO usuarios (email, senha_hash, tipo) VALUES (?, ?, ?)')
      .run(email, bcrypt.hashSync(b.senha, 10), 'estabelecimento');
    const e = db.prepare(`INSERT INTO estabelecimentos (usuario_id, nome_estabelecimento, cnpj, telefone_estabelecimento,
      email_estabelecimento, bairro, rua, responsavel_nome, responsavel_cpf, responsavel_email, responsavel_telefone)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(u.lastInsertRowid, texto(b.nome_estabelecimento), cnpj, texto(b.telefone_estabelecimento), email,
        texto(b.bairro), texto(b.rua), texto(b.responsavel_nome), cpfResp,
        texto(b.responsavel_email).toLowerCase(), texto(b.responsavel_telefone));
    return { usuario_id: Number(u.lastInsertRowid), estabelecimento_id: Number(e.lastInsertRowid) };
  });

  try {
    res.status(201).json({ mensagem: 'Estabelecimento cadastrado com sucesso!', ...cadastrar() });
  } catch (err) {
    const msg = erroUnico(err);
    if (msg) return res.status(409).json({ erro: msg });
    console.error(err);
    res.status(500).json({ erro: 'Erro ao cadastrar estabelecimento.' });
  }
});

// ---------- catálogo ----------
app.get('/api/categorias', (req, res) => {
  res.json(db.prepare('SELECT * FROM categorias ORDER BY id').all());
});

app.get('/api/servicos', (req, res) => {
  const { busca, categoria_id, preco_min, preco_max, ordenar } = req.query;
  let sql = `
    SELECT s.*, c.nome AS categoria_nome, e.nome_estabelecimento, e.telefone_estabelecimento,
      (SELECT ROUND(AVG(nota), 1) FROM orcamentos_avaliacoes o WHERE o.servico_id = s.id AND o.nota IS NOT NULL) AS nota_media,
      (SELECT COUNT(nota) FROM orcamentos_avaliacoes o WHERE o.servico_id = s.id) AS total_avaliacoes
    FROM servicos s
    JOIN categorias c ON s.categoria_id = c.id
    JOIN estabelecimentos e ON s.estabelecimento_id = e.id
    WHERE 1=1`;
  const params = [];

  if (categoria_id) { sql += ' AND s.categoria_id = ?'; params.push(Number(categoria_id)); }
  if (preco_min !== undefined && preco_min !== '') { sql += ' AND s.preco_inicial >= ?'; params.push(Number(preco_min)); }
  if (preco_max !== undefined && preco_max !== '') { sql += ' AND s.preco_inicial <= ?'; params.push(Number(preco_max)); }

  if (ordenar === 'menor_preco') sql += ' ORDER BY s.preco_inicial ASC';
  else if (ordenar === 'maior_preco') sql += ' ORDER BY s.preco_inicial DESC';
  else sql += ' ORDER BY s.criado_em DESC, s.id DESC';

  let servicos = db.prepare(sql).all(...params);

  // Busca sem diferenciar maiúsculas/acentos (o LIKE do SQLite só ignora maiúsculas ASCII).
  if (busca) {
    const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const termos = norm(busca).split(/\s+/).filter(Boolean);
    servicos = servicos.filter((s) => {
      const alvo = norm([s.titulo, s.descricao, s.bairro, s.subcategoria, s.categoria_nome, s.nome_estabelecimento].join(' '));
      return termos.every((t) => alvo.includes(t));
    });
  }
  res.json(servicos);
});

app.post('/api/servicos', exigirLogin('estabelecimento'), (req, res) => {
  const b = req.body;
  const estab = db.prepare('SELECT * FROM estabelecimentos WHERE usuario_id = ?').get(req.auth.id);
  if (!estab) return res.status(404).json({ erro: 'Estabelecimento não encontrado.' });

  const vazios = faltando(b, ['subcategoria', 'titulo', 'descricao']);
  const preco = Number(b.preco_inicial);
  const categoria = db.prepare('SELECT id FROM categorias WHERE id = ?').get(Number(b.categoria_id));
  if (vazios.length || !categoria) return res.status(400).json({ erro: 'Preencha categoria, tipo, título e descrição.' });
  if (!Number.isFinite(preco) || preco < 0) return res.status(400).json({ erro: 'Preço inválido.' });
  const cor = ['cor-1', 'cor-2', 'cor-3', 'cor-4'].includes(b.cor_card) ? b.cor_card : 'cor-1';

  const info = db.prepare(`INSERT INTO servicos (estabelecimento_id, categoria_id, subcategoria, titulo, descricao,
    preco_inicial, bairro, cor_card) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(estab.id, categoria.id, texto(b.subcategoria), texto(b.titulo), texto(b.descricao), preco,
      texto(b.bairro) || estab.bairro, cor);
  res.status(201).json({ mensagem: 'Serviço anunciado!', id: Number(info.lastInsertRowid) });
});

app.get('/api/meus-servicos', exigirLogin('estabelecimento'), (req, res) => {
  const estab = db.prepare('SELECT id FROM estabelecimentos WHERE usuario_id = ?').get(req.auth.id);
  res.json(db.prepare(`SELECT s.*, c.nome AS categoria_nome FROM servicos s
    JOIN categorias c ON c.id = s.categoria_id WHERE s.estabelecimento_id = ? ORDER BY s.id DESC`).all(estab.id));
});

app.delete('/api/servicos/:id', exigirLogin('estabelecimento'), (req, res) => {
  const estab = db.prepare('SELECT id FROM estabelecimentos WHERE usuario_id = ?').get(req.auth.id);
  const apagar = db.transaction(() => {
    const serv = db.prepare('SELECT id FROM servicos WHERE id = ? AND estabelecimento_id = ?').get(req.params.id, estab.id);
    if (!serv) return false;
    db.prepare('DELETE FROM orcamentos_avaliacoes WHERE servico_id = ?').run(serv.id);
    db.prepare('DELETE FROM servicos WHERE id = ?').run(serv.id);
    return true;
  });
  if (!apagar()) return res.status(404).json({ erro: 'Serviço não encontrado.' });
  res.json({ mensagem: 'Serviço removido.' });
});

// ---------- orçamentos e avaliações ----------
app.post('/api/orcamentos', exigirLogin('morador'), (req, res) => {
  const morador = db.prepare('SELECT id FROM moradores WHERE usuario_id = ?').get(req.auth.id);
  const servico = db.prepare('SELECT id FROM servicos WHERE id = ?').get(Number(req.body.servico_id));
  if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });

  const aberto = db.prepare("SELECT id FROM orcamentos_avaliacoes WHERE servico_id = ? AND morador_id = ? AND status = 'solicitado'")
    .get(servico.id, morador.id);
  if (aberto) return res.status(409).json({ erro: 'Você já tem um orçamento em aberto para este serviço.' });

  const info = db.prepare('INSERT INTO orcamentos_avaliacoes (servico_id, morador_id) VALUES (?, ?)').run(servico.id, morador.id);
  res.status(201).json({ mensagem: 'Orçamento solicitado!', id: Number(info.lastInsertRowid) });
});

app.get('/api/meus-orcamentos', exigirLogin(), (req, res) => {
  if (req.auth.tipo === 'morador') {
    const m = db.prepare('SELECT id FROM moradores WHERE usuario_id = ?').get(req.auth.id);
    return res.json(db.prepare(`
      SELECT o.*, s.titulo, s.preco_inicial, e.nome_estabelecimento, e.telefone_estabelecimento
      FROM orcamentos_avaliacoes o JOIN servicos s ON s.id = o.servico_id
      JOIN estabelecimentos e ON e.id = s.estabelecimento_id
      WHERE o.morador_id = ? ORDER BY o.id DESC`).all(m.id));
  }
  const e = db.prepare('SELECT id FROM estabelecimentos WHERE usuario_id = ?').get(req.auth.id);
  res.json(db.prepare(`
    SELECT o.*, s.titulo, s.preco_inicial, m.nome || ' ' || m.sobrenome AS morador_nome,
      m.telefone AS morador_telefone, m.bairro AS morador_bairro
    FROM orcamentos_avaliacoes o JOIN servicos s ON s.id = o.servico_id
    JOIN moradores m ON m.id = o.morador_id
    WHERE s.estabelecimento_id = ? ORDER BY o.id DESC`).all(e.id));
});

function orcamentoDoMorador(req) {
  const m = db.prepare('SELECT id FROM moradores WHERE usuario_id = ?').get(req.auth.id);
  return db.prepare('SELECT * FROM orcamentos_avaliacoes WHERE id = ? AND morador_id = ?').get(req.params.id, m.id);
}

app.put('/api/orcamentos/:id/avaliar', exigirLogin('morador'), (req, res) => {
  const orc = orcamentoDoMorador(req);
  if (!orc) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
  if (orc.status !== 'solicitado') return res.status(409).json({ erro: 'Este orçamento já foi finalizado.' });
  const nota = Number(req.body.nota);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) return res.status(400).json({ erro: 'A nota deve ser de 1 a 5.' });

  db.prepare("UPDATE orcamentos_avaliacoes SET status = 'concluido', nota = ?, comentario = ? WHERE id = ?")
    .run(nota, texto(req.body.comentario) || null, orc.id);
  res.json({ mensagem: 'Avaliação registrada com sucesso!' });
});

app.put('/api/orcamentos/:id/cancelar', exigirLogin('morador'), (req, res) => {
  const orc = orcamentoDoMorador(req);
  if (!orc) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
  if (orc.status !== 'solicitado') return res.status(409).json({ erro: 'Este orçamento já foi finalizado.' });
  db.prepare("UPDATE orcamentos_avaliacoes SET status = 'cancelado' WHERE id = ?").run(orc.id);
  res.json({ mensagem: 'Orçamento cancelado.' });
});

// ---------- indicadores da home ----------
app.get('/api/impacto', (req, res) => {
  const um = (sql) => db.prepare(sql).get().total;
  res.json({
    trabalhadores_cadastrados: um('SELECT COUNT(*) AS total FROM estabelecimentos'),
    servicos_realizados: um("SELECT COUNT(*) AS total FROM orcamentos_avaliacoes WHERE status = 'concluido'"),
    bairros_atendidos: um('SELECT COUNT(DISTINCT bairro) AS total FROM servicos')
  });
});

// ---------- backup (protegido por ADMIN_KEY) ----------
function exigirAdmin(req, res, next) {
  const chave = process.env.ADMIN_KEY;
  if (!chave) return res.status(403).json({ erro: 'Defina a variável ADMIN_KEY para habilitar importação/exportação.' });
  if (req.headers['x-admin-key'] !== chave) return res.status(403).json({ erro: 'Chave de administrador inválida.' });
  next();
}

app.get('/api/dados/exportar', exigirAdmin, (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="conecta_bairro_backup.json"');
  res.json(exportarObjeto());
});

app.post('/api/dados/importar', exigirAdmin, (req, res) => {
  try {
    importarObjeto(req.body);
    res.json({ mensagem: 'Dados importados com sucesso!' });
  } catch (err) {
    res.status(400).json({ erro: 'Falha ao importar dados.', detalhes: err.message });
  }
});

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// ---------- front-end (servido pelo mesmo servidor) ----------
const FRONT = path.join(__dirname, '..', 'FRONT-END');
app.use(express.static(FRONT));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido.' });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno no servidor.' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Conecta Bairro rodando em http://localhost:${PORT}`));
}
module.exports = app;
