// Regras do painel sem dependência de tela nem de rede. O banco repete as que protegem
// os dados (supabase/migrations); aqui elas servem para avisar antes de enviar.

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export const formatPrice = (value, empty = 'Consulte') => (value === null || value === undefined ? empty : Number(value) === 0 ? 'Grátis' : `R$ ${Number(value).toFixed(2).replace('.', ',')}`);
export const priceInput = value => (value === null || value === undefined ? '' : Number(value).toFixed(2).replace('.', ','));

// Aceita 20 / 20,5 / 20.50 / 1.234,50. Vazio = null ("Consulte"). Lança erro no restante.
export function parsePrice(text) {
  let clean = String(text ?? '').replace(/R\$|\s/g, '');
  if (!clean) return null;
  if (clean.includes(',')) clean = clean.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(clean)) throw new Error('Preço inválido. Use o formato 20,00.');
  return Number(clean);
}

export function parseInteger(text, label, { min = 0, max = 100000 } = {}) {
  const clean = String(text ?? '').trim();
  if (!clean) return null;
  const value = Number(clean);
  if (!/^\d+$/.test(clean) || value < min || value > max) throw new Error(`${label}: informe um número inteiro de ${min} a ${max}.`);
  return value;
}

export function slugify(text, taken = []) {
  const base = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'item';
  let slug = base;
  for (let count = 2; taken.includes(slug); count++) slug = `${base}-${count}`;
  return slug;
}

export function whatsappDigits(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const full = digits.length <= 11 ? `55${digits}` : digits;
  if (!/^55\d{10,11}$/.test(full)) throw new Error('WhatsApp inválido. Informe o DDD e o número.');
  return full;
}

export function passwordProblem(password, confirmation) {
  if (password.length < 12) return 'A senha precisa ter pelo menos 12 caracteres.';
  if (password !== confirmation) return 'As senhas não são iguais.';
  return '';
}

const byId = (list, id) => list.find(item => item.id === id);
export const recipeOf = (state, productId) => state.recipes.filter(row => row.product_id === productId).map(row => row.addon_id);

const hiddenByCategory = (state, item) => Boolean(item.category_id) && byId(state.categories, item.category_id)?.is_active === false;
export const isOnSale = (state, item) => item.is_active && !hiddenByCategory(state, item);

// O que o cliente vê hoje, com o motivo quando o item não está à venda.
export function publicStatus(state, kind, item) {
  if (!item.is_active) return { tone: 'off', label: 'Oculto' };
  if (hiddenByCategory(state, item)) return { tone: 'warn', label: 'Oculto pela categoria' };
  if (kind === 'products') {
    const missing = recipeOf(state, item.id).map(id => byId(state.addons, id)).filter(addon => addon && !isOnSale(state, addon));
    if (missing.length) return { tone: 'warn', label: `Indisponível: falta ${missing.map(addon => addon.name).join(', ')}` };
  }
  return { tone: 'on', label: 'Visível' };
}

export function linkedItems(state, categoryId) {
  return [...state.products, ...state.addons].filter(item => item.category_id === categoryId);
}

// Consequência de ocultar o item, para confirmar antes. Vazio = nada além do próprio item.
export function hideImpact(state, kind, item) {
  if (kind === 'categories') {
    const items = linkedItems(state, item.id).filter(linked => linked.is_active);
    return items.length ? `Também saem da loja: ${items.map(linked => linked.name).join(', ')}.` : '';
  }
  if (kind === 'addons') {
    const products = state.products.filter(product => isOnSale(state, product) && recipeOf(state, product.id).includes(item.id));
    return products.length ? `Ficam indisponíveis, porque usam este item na receita: ${products.map(product => product.name).join(', ')}.` : '';
  }
  if (kind === 'sizes' && item.is_active && state.sizes.filter(size => size.is_active).length === 1) {
    return 'Este é o único tamanho visível. Sem ele, a loja para de receber pedidos pelo site.';
  }
  return '';
}

export function sizeActivationProblem(size) {
  if (!(Number(size.price) > 0)) return 'Informe o preço para exibir este tamanho na loja.';
  if (size.included_addons === null || size.included_addons === undefined) return 'Informe quantos acompanhamentos estão inclusos para exibir este tamanho na loja.';
  return '';
}

// Nova ordem depois de mover um item; devolve só as linhas que mudaram.
export function reorder(list, id, delta) {
  const ordered = [...list];
  const from = ordered.findIndex(item => item.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ordered.length) return [];
  ordered.splice(to, 0, ...ordered.splice(from, 1));
  return ordered.map((item, index) => ({ item, sort_order: (index + 1) * 10 })).filter(({ item, sort_order }) => item.sort_order !== sort_order);
}

export function pendingInfo(state) {
  const names = list => list.map(item => item.name).join(', ');
  const notes = [];
  const sizes = state.sizes.filter(size => sizeActivationProblem(size));
  if (sizes.length) notes.push(`Tamanho sem preço ou inclusos: ${names(sizes)}.`);
  const weights = state.sizes.filter(size => size.acai_grams === null);
  if (weights.length) notes.push(`Tamanho sem peso informado: ${names(weights)}.`);
  const addons = state.addons.filter(addon => addon.price === null);
  if (addons.length) notes.push(`Sem preço: ${names(addons)}.`);
  if (!state.store?.opening_hours) notes.push('Horário de funcionamento não informado.');
  if (!state.store?.delivery_estimate) notes.push('Prazo de entrega não informado.');
  return notes;
}

export function errorMessage(error) {
  const code = String(error?.code ?? '');
  const message = String(error?.message ?? '');
  if (error?.friendly) return message;
  if (code === 'invalid_credentials') return 'E-mail ou senha incorretos.';
  if (code === 'same_password') return 'A nova senha precisa ser diferente da atual.';
  if (code === 'weak_password') return 'Senha fraca. Use uma senha mais longa e variada.';
  if (error?.status === 429 || /rate_limit/.test(code)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  if (code === '42501' || error?.status === 403) return 'Sua conta não tem permissão para esta ação.';
  if (code === '23503' || code === '23001') return 'Este item está em uso em uma receita ou categoria. Oculte em vez de excluir.';
  if (code === '23505') return 'Já existe um item com este identificador. Tente outro nome.';
  if (code === '23514' || code === '22001' || code === '22003') return 'Algum campo tem um valor que não é aceito. Revise e tente de novo.';
  if (/fetch|network|load failed/i.test(message)) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  return 'Não foi possível concluir. Tente de novo.';
}
