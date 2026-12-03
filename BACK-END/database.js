const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'conecta_bairro.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');

db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    senha_hash TEXT NOT NULL,
    tipo TEXT CHECK(tipo IN ('morador', 'estabelecimento')) NOT NULL,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS moradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER UNIQUE NOT NULL,
    nome TEXT NOT NULL,
    sobrenome TEXT NOT NULL,
    cpf TEXT UNIQUE NOT NULL,
    telefone TEXT NOT NULL,
    bairro TEXT NOT NULL,
    rua TEXT NOT NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS estabelecimentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER UNIQUE NOT NULL,
    nome_estabelecimento TEXT NOT NULL,
    cnpj TEXT UNIQUE NOT NULL,
    telefone_estabelecimento TEXT NOT NULL,
    email_estabelecimento TEXT NOT NULL,
    bairro TEXT NOT NULL,
    rua TEXT NOT NULL,
    responsavel_nome TEXT NOT NULL,
    responsavel_cpf TEXT NOT NULL,
    responsavel_email TEXT NOT NULL,
    responsavel_telefone TEXT NOT NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL
  );

  CREATE TABLE IF NOT EXISTS servicos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estabelecimento_id INTEGER NOT NULL,
    categoria_id INTEGER NOT NULL,
    subcategoria TEXT NOT NULL,
    titulo TEXT NOT NULL,
    descricao TEXT NOT NULL,
    preco_inicial REAL NOT NULL,
    bairro TEXT NOT NULL,
    cor_card TEXT DEFAULT 'cor-1',
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (estabelecimento_id) REFERENCES estabelecimentos(id) ON DELETE CASCADE,
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
  );

  CREATE TABLE IF NOT EXISTS orcamentos_avaliacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    servico_id INTEGER NOT NULL,
    morador_id INTEGER NOT NULL,
    status TEXT CHECK(status IN ('solicitado', 'concluido', 'cancelado')) DEFAULT 'solicitado',
    nota INTEGER CHECK(nota >= 1 AND nota <= 5),
    comentario TEXT,
    data_solicitacao DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (servico_id) REFERENCES servicos(id),
    FOREIGN KEY (morador_id) REFERENCES moradores(id)
  );
`);

// Categorias são dados fixos da plataforma: garantimos que existam sempre,
// na mesma ordem usada pelo front-end (id 1..7).
const CATEGORIAS = [
  ['Limpeza e Conservação', 'limpeza-conservacao'],
  ['Reparos e Manutenção', 'reparos-manutencao'],
  ['Beleza e Estética', 'beleza-estetica'],
  ['Aulas e Tutoria', 'aulas-tutoria'],
  ['Fretes e Entregas', 'fretes-entregas'],
  ['Cuidados e Saúde', 'cuidados-saude'],
  ['Alimentação', 'alimentacao']
];
const insCat = db.prepare('INSERT OR IGNORE INTO categorias (nome, slug) VALUES (?, ?)');
CATEGORIAS.forEach(c => insCat.run(c[0], c[1]));

module.exports = db;
