const fs = require('fs');
const path = require('path');
const db = require('./database');

const ARQUIVO_PADRAO = path.join(__dirname, 'dados_exportados.json');

function exportarObjeto() {
  return {
    exportado_em: new Date().toISOString(),
    usuarios: db.prepare('SELECT * FROM usuarios').all(),
    moradores: db.prepare('SELECT * FROM moradores').all(),
    estabelecimentos: db.prepare('SELECT * FROM estabelecimentos').all(),
    categorias: db.prepare('SELECT * FROM categorias').all(),
    servicos: db.prepare('SELECT * FROM servicos').all(),
    orcamentos_avaliacoes: db.prepare('SELECT * FROM orcamentos_avaliacoes').all()
  };
}

function exportarTudo(caminhoArquivo = ARQUIVO_PADRAO) {
  const dados = exportarObjeto();
  fs.writeFileSync(caminhoArquivo, JSON.stringify(dados, null, 2), 'utf-8');
  console.log(`Dados exportados com sucesso para: ${caminhoArquivo}`);
}

// Colunas de cada tabela, na ordem em que devem ser importadas (pais antes dos filhos).
const TABELAS = {
  categorias: ['id', 'nome', 'slug'],
  usuarios: ['id', 'email', 'senha_hash', 'tipo', 'criado_em'],
  moradores: ['id', 'usuario_id', 'nome', 'sobrenome', 'cpf', 'telefone', 'bairro', 'rua'],
  estabelecimentos: ['id', 'usuario_id', 'nome_estabelecimento', 'cnpj', 'telefone_estabelecimento', 'email_estabelecimento',
    'bairro', 'rua', 'responsavel_nome', 'responsavel_cpf', 'responsavel_email', 'responsavel_telefone'],
  servicos: ['id', 'estabelecimento_id', 'categoria_id', 'subcategoria', 'titulo', 'descricao', 'preco_inicial', 'bairro', 'cor_card', 'criado_em'],
  orcamentos_avaliacoes: ['id', 'servico_id', 'morador_id', 'status', 'nota', 'comentario', 'data_solicitacao']
};

// Usa "upsert" (e não INSERT OR REPLACE) para não apagar registros filhos por cascata.
function importarObjeto(conteudo) {
  if (!conteudo || typeof conteudo !== 'object') throw new Error('Conteúdo de importação inválido.');

  const importar = db.transaction((dados) => {
    for (const [tabela, colunas] of Object.entries(TABELAS)) {
      if (!Array.isArray(dados[tabela])) continue;
      const lista = colunas.join(', ');
      const valores = colunas.map((c) => '@' + c).join(', ');
      const atualiza = colunas.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
      const stmt = db.prepare(`INSERT INTO ${tabela} (${lista}) VALUES (${valores}) ON CONFLICT(id) DO UPDATE SET ${atualiza}`);
      for (const item of dados[tabela]) {
        const linha = {};
        colunas.forEach((c) => { linha[c] = item[c] === undefined ? null : item[c]; });
        stmt.run(linha);
      }
    }
  });
  importar(conteudo);
}

function importarTudo(caminhoArquivo = ARQUIVO_PADRAO) {
  if (!fs.existsSync(caminhoArquivo)) throw new Error('Arquivo de importação não encontrado.');
  importarObjeto(JSON.parse(fs.readFileSync(caminhoArquivo, 'utf-8')));
  console.log('Importação concluída com sucesso!');
}

if (require.main === module) {
  const acao = process.argv[2];
  if (acao === 'exportar') exportarTudo();
  else if (acao === 'importar') importarTudo(process.argv[3]);
  else console.log('Uso: node import-export.js exportar | importar [arquivo.json]');
}

module.exports = { exportarObjeto, importarObjeto, exportarTudo, importarTudo };
