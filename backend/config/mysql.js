const GoodsType = {
  LIST: [
    { ind: 1, en: "3C", zh: "3C" },
    { ind: 2, en: "toy", zh: "玩具" },
  ],
};

const CLEANUP_INTERVAL = 10 * 60 * 1000; // 10 分鐘

module.exports = {
  CLEANUP_INTERVAL,
  GoodsType,
};
