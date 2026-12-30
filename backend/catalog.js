/**
 * Серверный каталог товаров и цен SkVanilla.
 * ВАЖНО: Бэкенд ВСЕГДА считает итоговую сумму по этому файлу,
 * никогда не доверяя ценам, присланным из браузера!
 */
module.exports = {
  plus: {
    id: "plus",
    name: 'Подписка "PLUS+"',
    price: 200,
    stackable: false,
    maxQuantity: 1
  },
  unban: {
    id: "unban",
    name: "Разбан",
    price: 500,
    stackable: false,
    maxQuantity: 1
  },
  unmute: {
    id: "unmute",
    name: "Размут",
    price: 300,
    stackable: false,
    maxQuantity: 1
  },
  scale: {
    id: "scale",
    name: "Изменение роста",
    price: 150,
    stackable: false,
    maxQuantity: 1
  },
  twink: {
    id: "twink",
    name: "Твинк",
    price: 149,
    stackable: false,
    maxQuantity: 1
  },
  donation: {
    id: "donation",
    name: "Пожертвования",
    price: 1,
    stackable: true,
    maxQuantity: 1000
  }
};
