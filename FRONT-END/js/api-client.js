// Integração do front-end com a API do Conecta Bairro.
// Quando as páginas são servidas pelo próprio servidor (http://localhost:3000) a API é acessada
// pelo mesmo endereço; se abrir o HTML direto do disco (file://), usa localhost:3000.
const API_URL = location.protocol === 'file:' ? 'http://localhost:3000/api' : '/api';

// ==========================================
// UTILITÁRIOS
// ==========================================
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
const dataBR = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('pt-BR') : '');

function salvarSessao(token, usuario) {
  localStorage.setItem('conecta_sessao', JSON.stringify({ token, usuario }));
}
function lerSessao() {
  try { return JSON.parse(localStorage.getItem('conecta_sessao')) || null; } catch { return null; }
}
function obterSessao() { return lerSessao()?.usuario || null; }
function sair() {
  localStorage.removeItem('conecta_sessao');
  window.location.href = 'login.html';
}
function nomeExibicao(usuario) {
  return usuario?.perfil?.nome || usuario?.perfil?.nome_estabelecimento || usuario?.email || '';
}

function toast(mensagem, tipo = 'success') {
  let box = document.getElementById('toast-area');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast-area';
    box.className = 'position-fixed top-0 end-0 p-3';
    box.style.zIndex = 2000;
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = `alert alert-${tipo} shadow mb-2`;
  el.setAttribute('role', 'alert');
  el.textContent = mensagem;
  box.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

async function api(caminho, { method = 'GET', body } = {}) {
  const sessao = lerSessao();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (sessao?.token) headers.Authorization = `Bearer ${sessao.token}`;

  let resp;
  try {
    resp = await fetch(API_URL + caminho, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Ele está rodando (npm start)?');
  }
  const dados = await resp.json().catch(() => ({}));
  if (resp.status === 401 && sessao && !caminho.startsWith('/login')) {
    localStorage.removeItem('conecta_sessao');
    window.location.href = 'login.html';
  }
  if (!resp.ok) throw new Error(dados.erro || 'Erro inesperado.');
  return dados;
}

function dadosDoForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

// Desabilita o botão de envio enquanto a requisição roda.
async function comBotao(form, fn) {
  const btn = form.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try { await fn(); } catch (err) { toast(err.message, 'danger'); } finally { if (btn) btn.disabled = false; }
}

// ==========================================
// CABEÇALHO (muda conforme o login)
// ==========================================
function inicializarCabecalho() {
  const caixa = document.querySelector('.menu .botoes');
  const usuario = obterSessao();
  if (!caixa || !usuario) return;
  caixa.innerHTML = `
    <a href="painel.html" class="btn btn-borda"><i class="bi bi-person-circle"></i> ${esc(nomeExibicao(usuario))}</a>
    <button type="button" class="btn btn-verde" id="btn-sair">Sair</button>`;
  document.getElementById('btn-sair').addEventListener('click', sair);
}

// Logo ausente não deve quebrar o layout.
function tratarImagens() {
  document.querySelectorAll('img').forEach((img) => {
    const esconder = () => { img.style.display = 'none'; };
    if (img.complete && img.naturalWidth === 0) esconder();
    img.addEventListener('error', esconder);
  });
}

// ==========================================
// 1. LOGIN
// ==========================================
function inicializarLogin() {
  const form = document.querySelector('.login form');
  if (!form) return;
  if (obterSessao()) { window.location.href = 'painel.html'; return; }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    comBotao(form, async () => {
      const { email, senha } = dadosDoForm(form);
      const data = await api('/login', { method: 'POST', body: { email, senha } });
      salvarSessao(data.token, data.usuario);
      window.location.href = new URLSearchParams(location.search).get('voltar') || 'servicos.html';
    });
  });
}

// ==========================================
// 2 e 3. CADASTROS
// ==========================================
function inicializarCadastro(seletor, rota, mensagemOk) {
  const form = document.querySelector(seletor);
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const dados = dadosDoForm(form);
    if (dados.senha !== dados.senha2) return toast('As senhas não conferem.', 'danger');
    delete dados.senha2;
    comBotao(form, async () => {
      await api(rota, { method: 'POST', body: dados });
      toast(mensagemOk);
      setTimeout(() => { window.location.href = 'login.html'; }, 1200);
    });
  });
}

function inicializarCadastroMorador() {
  inicializarCadastro('.cadastro form', '/cadastro/morador', 'Conta criada com sucesso! Faça login para continuar.');
}

function inicializarCadastroEstabelecimento() {
  const form = document.querySelector('.estabelecimento form');
  if (!form) return;
  // Os nomes dos campos do HTML diferem dos esperados pela API: mapeamos aqui.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = dadosDoForm(form);
    if (f.senha !== f.senha2) return toast('As senhas não conferem.', 'danger');
    const payload = {
      nome_estabelecimento: f.nome_estabelecimento,
      cnpj: f.cnpj,
      telefone_estabelecimento: f.telefone_estabelecimento,
      email_estabelecimento: f.email_estabelecimento,
      bairro: f.bairro_estabelecimento,
      rua: f.rua_estabelecimento,
      responsavel_nome: f.nome_responsavel,
      responsavel_cpf: f.cpf_responsavel,
      responsavel_email: f.email_responsavel,
      responsavel_telefone: f.telefone_responsavel,
      senha: f.senha
    };
    comBotao(form, async () => {
      await api('/cadastro/estabelecimento', { method: 'POST', body: payload });
      toast('Estabelecimento cadastrado! Faça login com o e-mail do estabelecimento.');
      setTimeout(() => { window.location.href = 'login.html'; }, 1400);
    });
  });
}

// ==========================================
// 4. CATÁLOGO DE SERVIÇOS
// ==========================================
const ICONES_CATEGORIA = { 1: 'house', 2: 'tools', 3: 'scissors', 4: 'book', 5: 'truck', 6: 'heart', 7: 'cup-hot' };
const TAGS = ['tag-azul', 'tag-verde', 'tag-cinza'];

function cartaoServico(s, i) {
  const nota = s.nota_media ? `<span class="ms-2 text-warning"><i class="bi bi-star-fill"></i> ${s.nota_media} <small class="text-muted">(${s.total_avaliacoes})</small></span>` : '';
  return `
    <div class="col-lg-6">
      <article class="anuncio ${esc(s.cor_card)}">
        <div class="anuncio-topo"><i class="bi bi-${ICONES_CATEGORIA[s.categoria_id] || 'briefcase'}"></i></div>
        <div class="anuncio-corpo">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div>
              <span class="tag ${TAGS[i % TAGS.length]}">${esc(s.subcategoria)}</span>
              <h3>${esc(s.titulo)}</h3>
            </div>
            <div class="preco"><small>a partir de</small><strong>${moeda(s.preco_inicial)}</strong></div>
          </div>
          <p>${esc(s.descricao)}</p>
          <div class="d-flex justify-content-between align-items-center gap-2">
            <span class="local"><i class="bi bi-geo-alt"></i>${esc(s.bairro)} · ${esc(s.nome_estabelecimento)}${nota}</span>
            <button type="button" class="btn btn-escuro" data-orcamento="${s.id}">Solicitar orçamento</button>
          </div>
        </div>
      </article>
    </div>`;
}

function inicializarCatalogo() {
  const lista = document.getElementById('lista-servicos');
  if (!lista) return;

  let categoria = '';
  let nomeCategoria = 'Todos os serviços';
  const campoBusca = document.getElementById('busca');
  const faixa = document.getElementById('preco');
  const ordenar = document.querySelector('.ordenar select');
  const contagem = document.getElementById('contagem-servicos');
  const titulo = document.getElementById('titulo-categoria');
  let servicosAtuais = [];

  async function carregar() {
    const params = new URLSearchParams();
    if (campoBusca.value.trim()) params.set('busca', campoBusca.value.trim());
    if (categoria) params.set('categoria_id', categoria);
    if (faixa && Number(faixa.value) < Number(faixa.max)) params.set('preco_max', faixa.value);
    if (ordenar.value === 'Menor preço') params.set('ordenar', 'menor_preco');
    if (ordenar.value === 'Maior preço') params.set('ordenar', 'maior_preco');

    titulo.textContent = nomeCategoria;
    try {
      servicosAtuais = await api('/servicos?' + params);
      lista.innerHTML = servicosAtuais.map(cartaoServico).join('');
      contagem.textContent = servicosAtuais.length
        ? `${servicosAtuais.length} ${servicosAtuais.length === 1 ? 'serviço encontrado' : 'serviços encontrados'}`
        : 'Nenhum serviço encontrado com esses filtros.';
    } catch (err) {
      lista.innerHTML = '';
      contagem.textContent = err.message;
    }
  }

  document.querySelectorAll('.categorias a').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      document.querySelectorAll('.categorias a').forEach((a) => a.removeAttribute('aria-current'));
      link.setAttribute('aria-current', 'page');
      categoria = link.dataset.cat;
      nomeCategoria = categoria ? link.textContent.trim() : 'Todos os serviços';
      carregar();
    });
  });

  const formFiltros = document.querySelector('.filtros form');
  formFiltros.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
  if (faixa) {
    const rotulo = document.getElementById('preco-max-valor');
    faixa.addEventListener('input', () => {
      rotulo.textContent = Number(faixa.value) >= Number(faixa.max) ? moeda(faixa.max) : moeda(faixa.value);
    });
  }
  ordenar.addEventListener('change', carregar);

  lista.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-orcamento]');
    if (btn) solicitarOrcamento(Number(btn.dataset.orcamento), servicosAtuais, btn);
  });

  carregar();
}

async function solicitarOrcamento(servicoId, servicos, btn) {
  const sessao = obterSessao();
  if (!sessao) {
    toast('Faça login como morador para solicitar um orçamento.', 'warning');
    return setTimeout(() => { window.location.href = 'login.html?voltar=servicos.html'; }, 1200);
  }
  if (sessao.tipo !== 'morador') return toast('Apenas moradores podem solicitar orçamentos.', 'warning');

  btn.disabled = true;
  try {
    await api('/orcamentos', { method: 'POST', body: { servico_id: servicoId } });
    const s = servicos.find((x) => x.id === servicoId);
    toast(`Orçamento solicitado! ${s ? `Contato de ${s.nome_estabelecimento}: ${s.telefone_estabelecimento}` : ''}`);
  } catch (err) {
    toast(err.message, 'danger');
  } finally {
    btn.disabled = false;
  }
}

// ==========================================
// 5. HOME (indicadores de impacto)
// ==========================================
async function inicializarHome() {
  const indicadores = document.querySelectorAll('.indicador h3');
  if (indicadores.length < 3) return;
  try {
    const d = await api('/impacto');
    indicadores[0].textContent = `${d.trabalhadores_cadastrados} Trabalhadores Cadastrados`;
    indicadores[1].textContent = `${d.servicos_realizados} Serviços Realizados`;
    indicadores[2].textContent = `${d.bairros_atendidos} Bairros Atendidos`;
  } catch {
    console.warn('API offline: mantendo textos estáticos na Home.');
  }
}

// ==========================================
// 6. PAINEL (morador e estabelecimento)
// ==========================================
const ROTULO_STATUS = {
  solicitado: '<span class="badge text-bg-warning">Em aberto</span>',
  concluido: '<span class="badge text-bg-success">Concluído</span>',
  cancelado: '<span class="badge text-bg-secondary">Cancelado</span>'
};
const estrelas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

async function inicializarPainel() {
  const raiz = document.getElementById('painel');
  if (!raiz) return;
  const sessao = obterSessao();
  if (!sessao) { window.location.href = 'login.html?voltar=painel.html'; return; }

  document.getElementById('painel-nome').textContent = nomeExibicao(sessao);
  document.getElementById(sessao.tipo === 'morador' ? 'area-morador' : 'area-estab').classList.remove('d-none');
  if (sessao.tipo === 'morador') await painelMorador(); else await painelEstabelecimento(sessao);
}

async function painelMorador() {
  const corpo = document.getElementById('lista-meus-orcamentos');
  const modalEl = document.getElementById('modal-avaliar');
  const modal = new bootstrap.Modal(modalEl);
  const formAv = document.getElementById('form-avaliar');

  async function carregar() {
    const lista = await api('/meus-orcamentos');
    corpo.innerHTML = lista.length ? lista.map((o) => `
      <div class="item-painel">
        <div class="flex-grow-1">
          <strong>${esc(o.titulo)}</strong> ${ROTULO_STATUS[o.status]}
          <div class="small text-muted">${esc(o.nome_estabelecimento)} · ${esc(o.telefone_estabelecimento)} · a partir de ${moeda(o.preco_inicial)} · solicitado em ${dataBR(o.data_solicitacao)}</div>
          ${o.nota ? `<div class="small mt-1"><span class="text-warning">${estrelas(o.nota)}</span> ${esc(o.comentario || '')}</div>` : ''}
        </div>
        ${o.status === 'solicitado' ? `
          <div class="d-flex gap-2">
            <button class="btn btn-verde btn-sm" data-avaliar="${o.id}">Concluir e avaliar</button>
            <button class="btn btn-borda btn-sm" data-cancelar="${o.id}">Cancelar</button>
          </div>` : ''}
      </div>`).join('') : '<p class="apoio">Você ainda não solicitou orçamentos. <a href="servicos.html">Explorar serviços</a></p>';
  }

  corpo.addEventListener('click', async (e) => {
    const av = e.target.closest('[data-avaliar]');
    const ca = e.target.closest('[data-cancelar]');
    if (av) { formAv.dataset.id = av.dataset.avaliar; formAv.reset(); modal.show(); }
    if (ca) {
      try { await api(`/orcamentos/${ca.dataset.cancelar}/cancelar`, { method: 'PUT' }); toast('Orçamento cancelado.'); await carregar(); }
      catch (err) { toast(err.message, 'danger'); }
    }
  });

  formAv.addEventListener('submit', (e) => {
    e.preventDefault();
    comBotao(formAv, async () => {
      const f = dadosDoForm(formAv);
      await api(`/orcamentos/${formAv.dataset.id}/avaliar`, { method: 'PUT', body: { nota: Number(f.nota), comentario: f.comentario } });
      modal.hide();
      toast('Avaliação registrada. Obrigado!');
      await carregar();
    });
  });

  try { await carregar(); } catch (err) { toast(err.message, 'danger'); }
}

async function painelEstabelecimento(sessao) {
  const listaServ = document.getElementById('lista-meus-servicos');
  const listaOrc = document.getElementById('lista-orcamentos-recebidos');
  const form = document.getElementById('form-servico');
  form.elements.bairro.value = sessao.perfil?.bairro || '';

  async function carregar() {
    const [servicos, orcs] = await Promise.all([api('/meus-servicos'), api('/meus-orcamentos')]);
    listaServ.innerHTML = servicos.length ? servicos.map((s) => `
      <div class="item-painel">
        <div class="flex-grow-1">
          <strong>${esc(s.titulo)}</strong> <span class="tag tag-azul">${esc(s.categoria_nome)}</span>
          <div class="small text-muted">${esc(s.subcategoria)} · ${esc(s.bairro)} · a partir de ${moeda(s.preco_inicial)}</div>
        </div>
        <button class="btn btn-borda btn-sm" data-remover="${s.id}">Remover</button>
      </div>`).join('') : '<p class="apoio">Você ainda não anunciou nenhum serviço.</p>';

    listaOrc.innerHTML = orcs.length ? orcs.map((o) => `
      <div class="item-painel">
        <div class="flex-grow-1">
          <strong>${esc(o.titulo)}</strong> ${ROTULO_STATUS[o.status]}
          <div class="small text-muted">${esc(o.morador_nome)} (${esc(o.morador_bairro)}) · ${esc(o.morador_telefone)} · ${dataBR(o.data_solicitacao)}</div>
          ${o.nota ? `<div class="small mt-1"><span class="text-warning">${estrelas(o.nota)}</span> ${esc(o.comentario || '')}</div>` : ''}
        </div>
      </div>`).join('') : '<p class="apoio">Nenhuma solicitação de orçamento recebida ainda.</p>';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    comBotao(form, async () => {
      const f = dadosDoForm(form);
      f.categoria_id = Number(f.categoria_id);
      f.preco_inicial = Number(String(f.preco_inicial).replace(',', '.'));
      await api('/servicos', { method: 'POST', body: f });
      toast('Serviço anunciado!');
      form.reset();
      form.elements.bairro.value = sessao.perfil?.bairro || '';
      await carregar();
    });
  });

  listaServ.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-remover]');
    if (!btn || !confirm('Remover este anúncio? Os orçamentos ligados a ele também serão apagados.')) return;
    try { await api(`/servicos/${btn.dataset.remover}`, { method: 'DELETE' }); toast('Anúncio removido.'); await carregar(); }
    catch (err) { toast(err.message, 'danger'); }
  });

  try { await carregar(); } catch (err) { toast(err.message, 'danger'); }
}

// ==========================================
// INICIALIZAÇÃO AUTOMÁTICA POR PÁGINA
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  tratarImagens();
  inicializarCabecalho();
  inicializarLogin();
  inicializarCadastroMorador();
  inicializarCadastroEstabelecimento();
  inicializarCatalogo();
  inicializarHome();
  inicializarPainel();
});
