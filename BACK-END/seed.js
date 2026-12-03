// Popula o banco com dados de demonstração. Pode ser executado várias vezes.
const bcrypt = require('bcryptjs');
const db = require('./database');

function popularBanco() {
  const senha = bcrypt.hashSync('123456', 10);

  const criarUsuario = (email, tipo) => {
    const existente = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
    if (existente) return { id: existente.id, novo: false };
    const info = db.prepare('INSERT INTO usuarios (email, senha_hash, tipo) VALUES (?, ?, ?)').run(email, senha, tipo);
    return { id: Number(info.lastInsertRowid), novo: true };
  };

  const seed = db.transaction(() => {
    // --- Estabelecimento de exemplo ---
    const u = criarUsuario('contato@exemplo.com', 'estabelecimento');
    if (u.novo) {
      const e = db.prepare(`INSERT INTO estabelecimentos (usuario_id, nome_estabelecimento, cnpj, telefone_estabelecimento,
        email_estabelecimento, bairro, rua, responsavel_nome, responsavel_cpf, responsavel_email, responsavel_telefone)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        u.id, 'Prestador Exemplo Bairro', '00000000000100', '(11) 99999-0000', 'contato@exemplo.com',
        'Centro', 'Rua Principal, 100', 'João Silva', '00000000000', 'joao@exemplo.com', '(11) 98888-0000');
      const estabId = Number(e.lastInsertRowid);

      const ins = db.prepare(`INSERT INTO servicos (estabelecimento_id, categoria_id, subcategoria, titulo, descricao,
        preco_inicial, bairro, cor_card) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      [
        [1, 'Limpeza Residencial', 'Limpeza de Casa e Apartamento', 'Limpeza completa ou parcial de ambientes residenciais. Inclui cozinha, banheiros e áreas comuns. Materiais a combinar.', 120, 'Bairro Centro', 'cor-1'],
        [1, 'Limpeza Pós-Obra', 'Limpeza Pós-Reforma e Obra', 'Remoção de entulho leve, limpeza de pisos, vidros e superfícies após reformas. Orçamento conforme metragem.', 350, 'Bairro Jardim', 'cor-2'],
        [1, 'Limpeza de Vidros', 'Lavagem de Janelas e Vidraças', 'Limpeza interna e externa de janelas, portas de vidro e fachadas de baixo risco. Ideal para residências e pequenos comércios.', 80, 'Bairro Novo', 'cor-3'],
        [1, 'Conservação', 'Higienização de Estofados e Tapetes', 'Limpeza a seco ou lavagem a vapor de sofás, cadeiras, colchões e tapetes. Remoção de manchas e odores.', 90, 'Bairro Alegre', 'cor-4'],
        [2, 'Elétrica', 'Instalação e Reparo Elétrico', 'Troca de tomadas, chuveiros, disjuntores e instalação de luminárias. Atendimento rápido no bairro.', 100, 'Bairro Centro', 'cor-3'],
        [2, 'Hidráulica', 'Conserto de Vazamentos', 'Reparo de torneiras, descargas e vazamentos em geral, com garantia do serviço.', 110, 'Bairro Jardim', 'cor-1'],
        [3, 'Cabelo', 'Corte e Escova em Domicílio', 'Corte, escova e penteados com atendimento na sua casa.', 60, 'Bairro Novo', 'cor-2'],
        [4, 'Reforço Escolar', 'Aulas de Matemática e Português', 'Reforço para ensino fundamental e médio, aulas individuais ou em grupo.', 45, 'Bairro Alegre', 'cor-4'],
        [5, 'Mudanças', 'Pequenos Fretes e Mudanças', 'Transporte de móveis e eletrodomésticos dentro da cidade.', 150, 'Bairro Centro', 'cor-3'],
        [6, 'Cuidador', 'Cuidador de Idosos', 'Acompanhamento e cuidados diários, com experiência e referências.', 90, 'Bairro Jardim', 'cor-1'],
        [7, 'Marmitas', 'Marmitas Caseiras', 'Refeições caseiras por encomenda, cardápio semanal variado.', 18, 'Bairro Novo', 'cor-2']
      ].forEach((s) => ins.run(estabId, ...s));
    }

    // --- Morador de exemplo ---
    const m = criarUsuario('morador@exemplo.com', 'morador');
    if (m.novo) {
      db.prepare(`INSERT INTO moradores (usuario_id, nome, sobrenome, cpf, telefone, bairro, rua)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(m.id, 'Maria', 'Souza', '11111111111', '(11) 97777-0000', 'Centro', 'Rua das Flores, 25');
    }
  });

  seed();
  console.log('Banco populado com sucesso!');
  console.log('  Morador:          morador@exemplo.com  / 123456');
  console.log('  Estabelecimento:  contato@exemplo.com  / 123456');
}

popularBanco();
