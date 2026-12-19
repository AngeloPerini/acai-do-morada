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

export const products = [
  { id: 'tradicional', name: 'Açaí Tradicional', description: 'Copo transparente com açaí puro e cremoso, batido na hora com textura realista e sabor intenso.', price: 16.90, image: 'images/image_2.png', alt: 'Copo transparente com Açaí Tradicional puro e cremoso', toppings: [] },
  { id: 'banana-morango', name: 'Açaí com Banana e Morango', description: 'Açaí cremoso combinado com rodelas de banana doce e morangos frescos fatiados na hora.', price: 21.90, image: 'images/image_3.png', alt: 'Copo de açaí acompanhado de banana em rodelas e morangos frescos', toppings: ['banana', 'morango'] },
  { id: 'especial', name: 'Açaí Especial', description: 'Camadas generosas de açaí com leite em pó, leite condensado, morango e banana fresca.', price: 24.90, image: 'images/image_4.png', alt: 'Copo de Açaí Especial com leite em pó, leite condensado, morango e banana', badge: 'Mais pedido', toppings: ['leite-po', 'leite-condensado', 'morango', 'banana'] },
  { id: 'crocante', name: 'Açaí Crocante', description: "Açaí cremoso finalizado com Chocobol crocante, M&M's coloridos e leite condensado.", price: 25.90, image: 'images/image_5.png', alt: "Copo de Açaí Crocante com Chocobol, M&M's e leite condensado", toppings: ['chocobol', 'mm', 'leite-condensado'] }
];

export const sizes = [
  { id: '300', label: '300 ml', description: 'Dose ideal', price: 15.90, grams: 300 },
  { id: '500', label: '500 ml', description: 'Mais pedido', price: 21.90, grams: 500 },
  { id: '700', label: '700 ml', description: 'Tamanho família', price: 27.90, grams: 700 }
];

export const toppings = [
  { id: 'banana', name: 'Banana em rodelas', image: 'images/image_6.png', alt: 'Banana em rodelas em recipiente individual' },
  { id: 'morango', name: 'Morangos frescos', image: 'images/image_7.png', alt: 'Morangos frescos em recipiente individual' },
  { id: 'chocobol', name: 'Chocobol', image: 'images/image_8.png', alt: 'Chocobol em recipiente individual' },
  { id: 'mm', name: "M&M's", image: 'images/image_9.png', alt: "M&M's em recipiente individual" },
  { id: 'leite-po', name: 'Leite em pó', image: 'images/image_10.png', alt: 'Leite em pó em recipiente individual' },
  { id: 'leite-condensado', name: 'Leite condensado', image: 'images/image_11.png', alt: 'Leite condensado em recipiente individual' },
  { id: 'granola', name: 'Granola', image: 'images/image_12.png', alt: 'Granola crocante em recipiente individual' },
  { id: 'pacoca', name: 'Paçoca', image: 'images/image_13.png', alt: 'Paçoca em recipiente individual' },
  { id: 'confetes', name: 'Confetes de chocolate', image: 'images/image_14.png', alt: 'Confetes de chocolate em recipiente individual' },
  { id: 'calda', name: 'Calda de chocolate', image: 'images/image_15.png', alt: 'Calda de chocolate em recipiente individual' },
  { id: 'avela', name: 'Creme de avelã', image: 'images/image_16.png', alt: 'Creme de avelã em recipiente individual' }
];

export const addons = [
  { id: 'avela-extra', name: 'Creme de avelã extra', price: 4.50 },
  { id: 'leite-po-extra', name: 'Leite em pó extra', price: 3.00 },
  { id: 'morango-extra', name: 'Morango fresco extra', price: 3.50 },
  { id: 'kit', name: 'Colher extra + guardanapo', label: 'Kit colher + guardanapo', price: 0 }
];

export const orderSettings = {
  defaultSize: '500',
  defaultToppings: ['banana', 'morango', 'leite-po'],
  includedToppings: 3,
  extraToppingPrice: 2.50,
  maxQuantity: 20,
  maxToppingQuantity: 20
};
