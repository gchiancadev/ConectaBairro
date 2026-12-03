# Conecta Bairro

Front-end (HTML/CSS/JS) + API (Express) + banco SQLite, tudo servido por um único comando.

## Como rodar

Requer Node.js 18 ou superior.

```bash
cd BACK-END
npm install
npm run seed     # cria o banco e dados de demonstração (opcional)
npm start
```

Abra **http://localhost:3000** (use este endereço; o servidor também entrega as páginas).

O banco é criado automaticamente em `BACK-END/conecta_bairro.db`.

### Contas de demonstração (após `npm run seed`)
| Tipo | E-mail | Senha |
|---|---|---|
| Morador | morador@exemplo.com | 123456 |
| Estabelecimento | contato@exemplo.com | 123456 |

## O que cada tela faz
- **index.html** – indicadores de impacto vindos do banco.
- **cadastro-morador / cadastro-estabelecimento** – criam conta (com senha) no banco.
- **login.html** – entra com e-mail e senha.
- **servicos.html** – catálogo com busca, categorias, faixa de preço e ordenação; moradores solicitam orçamento.
- **painel.html** – morador: acompanha, cancela e avalia orçamentos. Estabelecimento: anuncia/remove serviços e vê orçamentos recebidos.

## Backup (opcional)
`npm run export` / `npm run import [arquivo.json]`. Pela API (`/api/dados/exportar` e `/importar`) só funciona se você iniciar o servidor com `ADMIN_KEY=sua-chave` e enviar o cabeçalho `x-admin-key`.

## Variáveis de ambiente
`PORT` (padrão 3000), `DB_PATH`, `JWT_SECRET` (se ausente, é gerado em `BACK-END/.segredo`), `ADMIN_KEY`.

## Observação
As páginas referenciam `imagem/logo.png`, que não veio no zip. Coloque a logo em `FRONT-END/imagem/logo.png`; enquanto isso a imagem é ocultada sem quebrar o layout.
