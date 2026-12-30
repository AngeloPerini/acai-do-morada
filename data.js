export const business = {
  name: 'Açaí do Morada',
  address: 'Rua B, 1523',
  whatsapp: '5579998523375',
  whatsappDisplay: '(79) 99852-3375',
  instagram: '',
  messages: {
    hero: 'Olá! Vim pelo site do Açaí do Morada e quero pedir meu açaí!',
    delivery: 'Olá! Gostaria de fazer um pedido para entrega no Açaí do Morada.',
    floating: 'Olá! Quero fazer um pedido no Açaí do Morada!',
    contact: 'Olá! Quero conversar com o Açaí do Morada.'
  }
};

// active: false oculta o item da loja sem apagar o registro (produtos, tamanhos,
// acompanhamentos, complementos e categorias). O preço dos copos prontos vem do tamanho.
export const products = [
  { id: 'tradicional', name: 'Açaí Tradicional', description: 'Copo transparente com açaí puro e cremoso, batido na hora com textura realista e sabor intenso.', image: 'images/produto-tradicional.webp', alt: 'Copo transparente com Açaí Tradicional puro e cremoso', toppings: [] },
  { id: 'banana-morango', name: 'Açaí com Banana e Morango', description: 'Açaí cremoso combinado com rodelas de banana doce e morangos frescos fatiados na hora.', image: 'images/produto-banana-morango.webp', alt: 'Copo de açaí acompanhado de banana em rodelas e morangos frescos', toppings: ['banana', 'morango'] },
  { id: 'especial', name: 'Açaí Especial', description: 'Camadas generosas de açaí com leite em pó, leite condensado, morango e banana fresca.', image: 'images/produto-especial.webp', alt: 'Copos do Açaí do Morada com morango, banana, leite em pó e granola', badge: 'Mais pedido', toppings: ['leite-po', 'leite-condensado', 'morango', 'banana'] },
  { id: 'crocante', name: 'Açaí Crocante', description: "Açaí cremoso finalizado com Chocobol crocante, M&M's coloridos e leite condensado.", image: 'images/produto-crocante.webp', alt: "Copo do Açaí do Morada com Chocobol, M&M's, leite em pó e granola", toppings: ['chocobol', 'mm', 'leite-condensado'] }
];

// Valores oficiais. included = acompanhamentos já inclusos no preço do copo.
export const sizes = [
  { id: '300', label: '300 ml', description: 'Dose ideal', price: 20.00, included: 3, grams: 300 },
  { id: '500', label: '500 ml', description: 'Mais pedido', price: 30.00, included: 4, grams: 500 },
  // Sem preço nem quantidade de inclusos confirmados: oculto.
  { id: '700', label: '700 ml', description: 'Tamanho família', price: null, included: null, grams: 700, active: false }
];

export const toppings = [
  { id: 'banana', name: 'Banana em rodelas', image: 'images/acompanhamento-banana.webp', alt: 'Banana em rodelas em recipiente individual' },
  { id: 'morango', name: 'Morangos frescos', image: 'images/acompanhamento-morango.webp', alt: 'Morangos frescos em recipiente individual' },
  { id: 'chocobol', name: 'Chocobol', image: 'images/acompanhamento-chocobol.webp', alt: 'Chocobol em recipiente individual' },
  { id: 'mm', name: "M&M's", image: 'images/acompanhamento-mm.webp', alt: "M&M's em recipiente individual" },
  { id: 'leite-po', name: 'Leite em pó', image: 'images/acompanhamento-leite-po.webp', alt: 'Leite em pó em recipiente individual' },
  { id: 'leite-condensado', name: 'Leite condensado', image: 'images/acompanhamento-leite-condensado.webp', alt: 'Leite condensado em recipiente individual' },
  { id: 'granola', name: 'Granola', image: 'images/acompanhamento-granola.webp', alt: 'Granola crocante em recipiente individual' },
  { id: 'pacoca', name: 'Paçoca', image: 'images/acompanhamento-pacoca.webp', alt: 'Paçoca em recipiente individual' },
  { id: 'confetes', name: 'Confetes de chocolate', image: 'images/acompanhamento-confetes.webp', alt: 'Confetes de chocolate em recipiente individual' },
  { id: 'calda', name: 'Calda de chocolate', image: 'images/acompanhamento-calda.webp', alt: 'Calda de chocolate em recipiente individual' },
  { id: 'avela', name: 'Creme de avelã', image: 'images/acompanhamento-avela.webp', alt: 'Creme de avelã em recipiente individual' }
];

// Complementos sempre cobrados à parte. Ocultos até a confirmação dos preços.
export const addons = [
  { id: 'avela-extra', name: 'Creme de avelã extra', price: 4.50, active: false },
  { id: 'leite-po-extra', name: 'Leite em pó extra', price: 3.00, active: false },
  { id: 'morango-extra', name: 'Morango fresco extra', price: 3.50, active: false },
  { id: 'kit', name: 'Colher extra + guardanapo', label: 'Kit colher + guardanapo', price: 0, active: false }
];

// Nenhuma categoria confirmada. Um item com categoryId some quando a categoria é ocultada.
export const categories = [];

export const orderSettings = {
  defaultToppings: ['banana', 'morango', 'leite-po'],
  // Usado pelos acompanhamentos sem preço próprio (campo price).
  extraToppingPrice: 2.50,
  maxQuantity: 20,
  maxToppingQuantity: 20
};
