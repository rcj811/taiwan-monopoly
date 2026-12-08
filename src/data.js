// 遊戲固定資料：棋盤、職業、城市、卡片、股票（金額單位：新台幣）

// ===== 正統大富翁 40 格棋盤：台灣 22 縣市 + 4 車站 + 2 公用事業 =====
export const WAN = 10000;
export const REGIONS = [
  { name: '外島', color: '#8b5a2b' },
  { name: '東南', color: '#5fb4d9' },
  { name: '山海', color: '#d94f9a' },
  { name: '嘉雲', color: '#e8892b' },
  { name: '中部', color: '#d23b3b' },
  { name: '港都', color: '#e0b21a' },
  { name: '科技', color: '#2f9e55' },
  { name: '雙北', color: '#2b4fb0' },
];
// 過路費（每次停留）= 房價 × 倍率，倍率依房價高低在下列範圍內：空地、1～4 棟房子、旅館
// 過路費（每次停留）＝地價 × 倍數；r 是地段等級（0 偏鄉～1 台北）。比原版大富翁溫和，接近真實的消費金額
const TOLL_F = r => [0.05 + 0.05 * r, 0.15 + 0.1 * r, 0.3 + 0.2 * r, 0.5 + 0.3 * r, 0.7 + 0.4 * r, 0.9 + 0.6 * r];
export const U = 2000; // 大富翁 1 元 = 新台幣 2,000 元
const C = (name, region, mono, landmark) => {
  const price = mono * U; const r = (mono - 60) / 340;
  return { type: 'city', name, region, price, landmark, tolls: TOLL_F(r).map(f => Math.round(price * f / 1000) * 1000) };
};
const ST = name => ({ type: 'station', name, price: 200 * U });
const UT = (name, icon) => ({ type: 'utility', name, price: 150 * U, icon });
export const BOARD = [
  { type: 'go', name: '起點' },
  C('馬祖', 0, 60, null), { type: 'fate', name: '命運' }, C('金門', 0, 60, null),
  { type: 'tax', name: '所得稅', tax: 'income' }, ST('花蓮車站'),
  C('澎湖', 1, 100, null), { type: 'chance', name: '機會' }, C('台東', 1, 100, 'balloon'), C('屏東', 1, 120, null),
  { type: 'jail', name: '監獄・探監' },
  C('花蓮', 2, 140, 'mountain'), UT('台電', '⚡'), C('宜蘭', 2, 140, null), C('南投', 2, 160, null),
  ST('高雄車站'),
  C('雲林', 3, 180, null), { type: 'fate', name: '命運' }, C('嘉義縣', 3, 180, null), C('嘉義市', 3, 200, 'train'),
  { type: 'parking', name: '逛夜市' },
  C('苗栗', 4, 220, null), { type: 'chance', name: '機會' }, C('彰化', 4, 220, 'buddha'), C('新竹縣', 4, 240, null),
  ST('台中車站'),
  C('基隆', 5, 260, 'port'), C('台南', 5, 260, 'temple'), UT('自來水', '💧'), C('高雄', 5, 280, 'tower85'),
  { type: 'gotojail', name: '入獄' },
  C('新竹市', 6, 300, 'chip'), C('桃園', 6, 300, 'plane'), { type: 'fate', name: '命運' }, C('台中', 6, 320, 'opera'),
  ST('台北車站'), { type: 'chance', name: '機會' },
  C('新北', 7, 350, null), { type: 'tax', name: '房屋稅', tax: 'property' }, C('台北', 7, 400, 'tower101'),
];
BOARD.forEach((t, i) => { t.i = i; });
export const JAIL = 10;
export const REGION_TILES = REGIONS.map((_, r) => BOARD.filter(t => t.type === 'city' && t.region === r).map(t => t.i));
export const STATION_TILES = BOARD.filter(t => t.type === 'station').map(t => t.i);
export const UTILITY_TILES = BOARD.filter(t => t.type === 'utility').map(t => t.i);
export const STATION_TOLLS = [10, 20, 40, 80].map(v => v * U);   // 擁有 1～4 座：2／4／8／16 萬
export const UTILITY_MULT = [1 * U, 2.5 * U];   // 骰子點數 × 2,000（一家）／× 5,000（兩家）

// 蓋房子：走到自己的城市就能加蓋一層。1～4 棟房子，第 5 次蓋成旅館（最高級）
export const BUILD_COST_RATE = 0.5;
export const MAX_LEVEL = 5;
// 每月租金（被動收入）= 地產價值 × 月租金報酬率（接近真實的商用不動產：年報酬約 4.8%～8.4%）
//   空地 0.4%、1～4 棟房子 0.45%～0.6%、旅館 0.7%；買齊同一區再 ×1.2
export const RENT_YIELD = [0.006, 0.0065, 0.007, 0.0075, 0.008, 0.009];
export const REGION_RENT_BONUS = 1.3;
export const START_CASH = 1500 * U;   // 起始資金 300 萬
export const BAIL = 50 * U;           // 保釋金 10 萬
// 舊版勝利目標（固定金額）；0 代表「超過每月支出」。新遊戲改用「被動收入 ≥ 薪水 × N 倍」（settings.freeMult）
export const PASSIVE_GOAL = 0; // 被動月收入 20 萬（約一般家庭每月支出的 4～5 倍，真正財務自由）
export const MORTGAGE_RATE = 0.5, UNMORTGAGE_RATE = 0.55;
export const CITY_LOAN_DOWN = 0.3;
// 銀行規則（參考台灣實務）：
//   信用貸款：年利率 6%（每月 0.5%），總額不超過月收入 22 倍（金管會無擔保貸款上限）
//   房貸（貸款買地、房地產投資）：年利率 2.4%（每月 0.2%）；生意貸款：年利率 4.8%（每月 0.4%）
//   每月所有貸款的還款加起來不能超過月收入的 60%，借完後每月現金流也不能變成負的
export const LOAN_RATE = 0.005;
export const MORT_LOAN_RATE = 0.002;
export const BIZ_LOAN_RATE = 0.004;
export const CREDIT_MULT = 22;
export const DSR_MAX = 0.6;
export const LOAN_UNIT = 10000;

export const PROFESSIONS = [
  { id: 'eng', name: '工程師', salary: 85000, tax: 9000, homeLoanPay: 22000, carPay: 9000, cardPay: 3000, otherExp: 22000, childExp: 9000, homeLoan: 4800000, carLoan: 350000, cardDebt: 60000, savings: 150000, desc: '科技業上班族，薪水高但房貸車貸也重。' },
  { id: 'nurse', name: '護理師', salary: 56000, tax: 3500, homeLoanPay: 13000, carPay: 4000, cardPay: 2000, otherExp: 16000, childExp: 7000, homeLoan: 2800000, carLoan: 150000, cardDebt: 40000, savings: 80000, desc: '醫院輪班，工作辛苦但收入穩定。' },
  { id: 'teacher', name: '老師', salary: 62000, tax: 4500, homeLoanPay: 15000, carPay: 5000, cardPay: 2000, otherExp: 18000, childExp: 7000, homeLoan: 3200000, carLoan: 200000, cardDebt: 40000, savings: 100000, desc: '寒暑假可以好好規劃理財。' },
  { id: 'sales', name: '業務', salary: 70000, tax: 6000, homeLoanPay: 18000, carPay: 8000, cardPay: 4000, otherExp: 20000, childExp: 8000, homeLoan: 3800000, carLoan: 300000, cardDebt: 80000, savings: 110000, desc: '業績好就賺得多，花錢也比較大方。' },
  { id: 'manager', name: '店長', salary: 48000, tax: 2500, homeLoanPay: 11000, carPay: 3000, cardPay: 2000, otherExp: 15000, childExp: 6000, homeLoan: 2400000, carLoan: 120000, cardDebt: 40000, savings: 50000, desc: '管理門市，熟悉做生意的眉角。' },
  { id: 'driver', name: '計程車司機', salary: 45000, tax: 1500, homeLoanPay: 9000, carPay: 7000, cardPay: 1500, otherExp: 13000, childExp: 6000, homeLoan: 1900000, carLoan: 280000, cardDebt: 30000, savings: 40000, desc: '自己就是老闆，但車貸壓力不小。' },
  { id: 'doctor', name: '醫師', salary: 180000, tax: 30000, homeLoanPay: 45000, carPay: 15000, cardPay: 6000, otherExp: 40000, childExp: 15000, homeLoan: 9800000, carLoan: 900000, cardDebt: 120000, savings: 120000, desc: '收入最高，但支出也最高；財富自由的目標是薪水的幾倍，所以最難達成。' },
  { id: 'delivery', name: '外送員', salary: 42000, tax: 1000, homeLoanPay: 0, carPay: 3000, cardPay: 2000, otherExp: 26000, childExp: 6000, homeLoan: 0, carLoan: 60000, cardDebt: 40000, savings: 30000, desc: '騎機車穿梭大街小巷，收入靠跑單，租屋生活。' },
  { id: 'chef', name: '廚師', salary: 50000, tax: 2000, homeLoanPay: 12000, carPay: 3000, cardPay: 2000, otherExp: 16000, childExp: 6500, homeLoan: 2600000, carLoan: 90000, cardDebt: 30000, savings: 60000, desc: '在餐廳掌廚，夢想有一天開自己的店。' },
  { id: 'civil', name: '公務員', salary: 52000, tax: 2500, homeLoanPay: 13000, carPay: 4000, cardPay: 1500, otherExp: 16000, childExp: 6500, homeLoan: 2700000, carLoan: 160000, cardDebt: 30000, savings: 120000, desc: '鐵飯碗，收入穩定、存款最多。' },
];

export { STOCKS, LOT } from './stocks.js';

// 投資機會卡：re 房地產、biz 生意（cashflow 為每月淨收入，mortgage = cost - down）
// stock：以特價買進某支股票
export const SMALL_DEALS = [
  { kind: 'stock', stock: 'PNB', factor: 0.35, text: '鳳梨生技新藥解盲失敗，股價暴跌，可以低價承接。' },
  { kind: 'stock', stock: 'HCS', factor: 0.55, text: '黑潮航運運價崩跌，股價腰斬。' },
  { kind: 'stock', stock: 'YSE', factor: 0.7, text: '玉山電子短期利空，股價回檔三成。' },
  { kind: 'stock', stock: 'ALS', factor: 0.75, text: '阿里山茶業遇到寒害，股價下跌。' },
  { kind: 'stock', stock: 'NMS', factor: 0.7, text: '夜市餐飲食安謠言，股價重挫。' },
  { kind: 'stock', stock: 'FMS', factor: 0.8, text: '福爾摩沙晶圓法說會保守，股價拉回。' },
  { kind: 'stock', stock: 'PNB', factor: 0.5, text: '鳳梨生技增資，股價被稀釋。' },
  { kind: 'stock', stock: 'HCS', factor: 0.45, text: '航運淡季，黑潮航運股價探底。' },
  { kind: 're', tag: 'studio', name: '學區小套房', cost: 1500000, down: 150000, cashflow: 5000, text: '大學旁的小套房，屋主急售。' },
  { kind: 're', tag: 'studio', name: '捷運站旁套房', cost: 2200000, down: 220000, cashflow: 4000, text: '近捷運，好出租。' },
  { kind: 're', tag: 'studio', name: '法拍小套房', cost: 900000, down: 90000, cashflow: 6500, text: '法拍屋，價格很漂亮。' },
  { kind: 're', tag: 'condo', name: '老公寓三房', cost: 2800000, down: 300000, cashflow: 8000, text: '老公寓整理後分租。' },
  { kind: 're', tag: 'condo', name: '重劃區兩房', cost: 3500000, down: 400000, cashflow: 3000, text: '重劃區新成屋，租金普通但地段有潛力。' },
  { kind: 'biz', tag: 'stall', name: '夜市雞排攤', cost: 200000, down: 200000, cashflow: 13000, text: '頂讓夜市雞排攤位。' },
  { kind: 'biz', tag: 'stall', name: '飲料攤', cost: 150000, down: 150000, cashflow: 8000, text: '學校旁的手搖飲攤。' },
  { kind: 'biz', tag: 'vending', name: '夾娃娃機台', cost: 80000, down: 80000, cashflow: 4000, text: '承租夾娃娃機店的兩台機台。' },
  { kind: 'biz', tag: 'vending', name: '自助洗衣機台', cost: 250000, down: 250000, cashflow: 9500, text: '在社區自助洗衣店加入機台。' },
  { kind: 're', tag: 'parking', name: '平面停車位', cost: 800000, down: 160000, cashflow: 3000, text: '市區停車位出租。' },
];

export const BIG_DEALS = [
  { kind: 're', tag: 'house', name: '透天厝', cost: 8000000, down: 1200000, cashflow: 25000, text: '整棟透天出租給家庭。' },
  { kind: 're', tag: 'house', name: '鄉下三合院', cost: 5000000, down: 600000, cashflow: 12500, text: '改裝成文青民宿。' },
  { kind: 're', tag: 'shop', name: '一樓店面', cost: 12000000, down: 2000000, cashflow: 45000, text: '人潮多的一樓店面，租給連鎖藥局。' },
  { kind: 're', tag: 'apartment', name: '六戶公寓', cost: 20000000, down: 3500000, cashflow: 77000, text: '整棟六戶公寓收租。' },
  { kind: 're', tag: 'bnb', name: '花蓮海景民宿', cost: 9000000, down: 1500000, cashflow: 36500, text: '觀光客多，旺季滿房。' },
  { kind: 'biz', tag: 'franchise', name: '超商加盟', cost: 3000000, down: 3000000, cashflow: 77000, text: '加盟便利商店，需要自己顧店管理。' },
  { kind: 'biz', tag: 'franchise', name: '連鎖早餐店', cost: 1500000, down: 1500000, cashflow: 39000, text: '頂讓經營穩定的早餐店。' },
  { kind: 'biz', tag: 'laundry', name: '自助洗衣店', cost: 2000000, down: 2000000, cashflow: 45000, text: '整間自助洗衣店。' },
  { kind: 're', tag: 'office', name: '商辦樓層', cost: 25000000, down: 5000000, cashflow: 105000, text: '辦公大樓整層出租。' },
  { kind: 're', tag: 'house', name: '新竹透天', cost: 15000000, down: 2500000, cashflow: 42000, text: '科學園區旁，工程師搶著租。' },
];

// 消費誘惑：installment 可分期（變成卡債，每月多付 cost / 20）
export const DOODADS = [
  { name: '換新手機', cost: 36000, installment: true },
  { name: '出國旅遊', cost: 60000, installment: true },
  { name: '吃高級餐廳', cost: 4500 },
  { name: '換新機車', cost: 75000, installment: true },
  { name: '演唱會門票', cost: 6800 },
  { name: '健身房年費', cost: 18000, installment: true },
  { name: '買名牌包', cost: 90000, installment: true },
  { name: '朋友結婚包紅包', cost: 6600 },
  { name: '汽車維修', cost: 15000 },
  { name: '手遊課金', cost: 3000 },
  { name: '換大電視', cost: 32000, installment: true },
  { name: '寵物看醫生', cost: 8000 },
  { name: '小孩補習費', cost: 20000, needChild: true },
  { name: '買新筆電', cost: 45000, installment: true },
];

// 市場消息
export const MARKETS = [
  { kind: 'offer', tag: 'studio', price: 2600000, text: '有人想買套房，出價 260 萬。' },
  { kind: 'offer', tag: 'studio', price: 1800000, text: '投資客收購套房，出價 180 萬。' },
  { kind: 'offer', tag: 'condo', price: 4500000, text: '建商整合老公寓，出價 450 萬。' },
  { kind: 'offer', tag: 'house', priceMult: 1.6, text: '外地買家看上你的透天厝，出價是成本的 1.6 倍。' },
  { kind: 'offer', tag: 'stall', price: 400000, text: '有人想頂下你的攤位，出價 40 萬。' },
  { kind: 'offer', tag: 'parking', price: 1300000, text: '鄰居想買停車位，出價 130 萬。' },
  { kind: 'offer', tag: 'shop', priceMult: 1.5, text: '連鎖品牌想買下店面，出價是成本的 1.5 倍。' },
  { kind: 'offer', tag: 'apartment', priceMult: 1.4, text: '都更建商收購公寓，出價是成本的 1.4 倍。' },
  { kind: 'offer', tag: 'franchise', priceMult: 1.8, text: '有人想買下你的加盟店，出價是成本的 1.8 倍。' },
  { kind: 'cityOffer', mult: 1.5, text: '房市過熱！建商收購 {region} 城市，出價是房價的 1.5 倍。' },
  { kind: 'stockMove', sector: 'semi', pct: 0.15, text: 'AI 熱潮再起！半導體族群全面大漲 15%。' },
  { kind: 'stockMove', stock: 'PNB', pct: 2.5, text: '鳳梨生技新藥獲准上市，股價飆漲 250%！' },
  { kind: 'stockMove', stock: 'HCS', pct: 1.2, text: '貨櫃塞港，黑潮航運運價暴漲，股價大漲 120%！' },
  { kind: 'stockMove', stock: 'YSE', pct: -0.3, text: '玉山電子財報不如預期，股價下跌 30%。' },
  { kind: 'stockMove', stock: 'NMS', pct: 0.4, text: '夜市餐飲展店成功，股價上漲 40%。' },
  { kind: 'stockMove', stock: 'all', pct: -0.25, text: '國際股災！所有股票下跌 25%。' },
  { kind: 'stockMove', stock: 'all', pct: 0.2, text: '台股創新高！所有股票上漲 20%。' },
  { kind: 'typhoon', cost: 10000, text: '颱風來襲！每位玩家每座城市要付修繕費 1 萬。' },
  { kind: 'boom', text: '觀光旺季！所有城市主人立刻多收一個月租金。' },
  { kind: 'rate', pct: 0.02, text: '央行升息！每位玩家立刻支付銀行借款餘額 2% 的利息。' },
  { kind: 'repair', cost: 5000, text: '房客報修：你每間房地產要付 5,000 維修費。' },
];

// 命運：生活中的大小事
// kind: cash（固定金額，負數是支出）、salaryMonths（幾個月薪水）、raise（加薪，每月）、expense（生活費每月變動）
//       perProperty（每間房地產）、skip（暫停回合）、moveTo（移動到某格）、all（所有玩家）
export const FATES = [
  { kind: 'salaryMonths', months: 2, text: '公司今年賺錢，發年終獎金 2 個月薪水！' },
  { kind: 'raise', pct: 0.05, text: '表現優秀，老闆幫你調薪 5%！' },
  { kind: 'raise', amount: 3000, text: '考到專業證照，每月加薪 3,000！' },
  { kind: 'cash', amount: 30000, text: '下班接案做副業，賺了 30,000。' },
  { kind: 'cash', amount: 8000, text: '五月報稅，拿到退稅 8,000。' },
  { kind: 'cash', amount: 50000, text: '公司尾牙抽中頭獎，現金 50,000！' },
  { kind: 'cash', amount: 300000, text: '長輩留給你一筆遺產 300,000。' },
  { kind: 'cash', amount: 2000, text: '信用卡年度回饋金入帳 2,000。' },
  { kind: 'expense', amount: -1500, text: '開始自己帶便當，每月生活費省下 1,500。' },
  { kind: 'perProperty', amount: -20000, text: '五月繳房屋稅：每一筆地產（城市、車站、公用事業）付 2 萬。' },
  { kind: 'perProperty', amount: -10000, text: '十一月繳地價稅：每一筆地產付 1 萬。' },
  { kind: 'cash', amount: -25000, text: '牙痛去做根管治療加假牙，花了 25,000。' },
  { kind: 'cash', amount: -3600, text: '機車違停被拖吊，拖吊費加罰單共 3,600。' },
  { kind: 'cash', amount: -3000, text: '被測速照相拍到超速，罰款 3,000。' },
  { kind: 'scam', pct: 0.2, max: 200000, text: '接到假檢警電話被詐騙，損失現金的 20%（最多 20 萬）。記得撥 165 反詐騙專線查證！' },
  { kind: 'cash', amount: -12000, text: '手機掉到地上螢幕碎掉，換螢幕 12,000。' },
  { kind: 'cash', amount: -40000, text: '家人住院，自付醫藥費 40,000。有保險會好很多。' },
  { kind: 'cash', amount: -28000, text: '夏天冷氣壞了，換一台新的 28,000。' },
  { kind: 'cash', amount: -20000, text: '親戚來借錢，到現在還沒還，損失 20,000。' },
  { kind: 'expense', amount: 1500, text: '物價上漲（通膨），每月生活費增加 1,500。' },
  { kind: 'skip', turns: 1, text: '公司放無薪假，暫停 1 回合。' },
  { kind: 'jailFree', text: '獲得「出獄許可證」，可以保留到需要時使用。' },
  { kind: 'goJail', text: '被詐騙集團利用當人頭帳戶，直接入獄，不能經過起點領錢。' },
  { kind: 'cash', amount: 400000, text: '銀行計算錯誤，退還給你 40 萬。' },
  { kind: 'collectEach', amount: 20000, text: '生日快樂！每位玩家給你 2 萬紅包。' },
  { kind: 'cash', amount: -200000, text: '住院開刀，自付醫療費 20 萬。' },
  { kind: 'cash', amount: 200000, text: '儲蓄險到期，領回 20 萬。' },
  { kind: 'repairs', house: 80000, hotel: 230000, text: '街道整修費：每棟房子付 8 萬，每間旅館付 23 萬。' },
  { kind: 'moveTo', tile: 29, text: '搭高鐵南下高雄出差，前進到高雄。' },
  { kind: 'moveTo', tile: 39, text: '到台北參加研討會，前進到台北。' },
  { kind: 'moveTo', tile: 0, text: '回公司領年終！前進到起點，領取年度現金流。' },
  { kind: 'allExpense', amount: 1000, text: '油價、電價一起漲：所有玩家每月生活費增加 1,000。' },
  { kind: 'allCash', amount: 6000, text: '政府發放普發現金：所有玩家領 6,000！' },
];

// 機會：大富翁風格的移動與金錢事件，加上股市消息
export const CHANCES = [
  { kind: 'moveTo', tile: 0, text: '前進到起點，領取年度現金流。' },
  { kind: 'moveTo', tile: 39, text: '到台北看跨年煙火，前進到台北。' },
  { kind: 'moveTo', tile: 34, text: '去台中逛逢甲夜市，前進到台中。' },
  { kind: 'moveTo', tile: 11, text: '去太魯閣健行，前進到花蓮。' },
  { kind: 'moveTo', tile: 25, text: '搭高鐵到台中車站。' },
  { kind: 'nearestStation', text: '趕高鐵！前進到最近的車站，有主人的話付兩倍過路費。' },
  { kind: 'back', steps: 3, text: '忘了帶錢包，退後 3 格。' },
  { kind: 'goJail', text: '酒駕被警察攔下，直接入獄，不能經過起點領錢。' },
  { kind: 'jailFree', text: '獲得「出獄許可證」，可以保留到需要時使用。' },
  { kind: 'repairs', house: 50000, hotel: 200000, text: '房屋大整修：每棟房子付 5 萬，每間旅館付 20 萬。' },
  { kind: 'cash', amount: 100000, text: '銀行配發股利 10 萬。' },
  { kind: 'cash', amount: -30000, text: '闖紅燈加上沒繳罰單，被罰 3 萬。' },
  { kind: 'payEach', amount: 100000, text: '當選社區主委，請大家吃飯：付每位玩家 10 萬。' },
  { kind: 'cash', amount: 300000, text: '房屋貸款保證金退回 30 萬。' },
  { kind: 'stockMove', sector: 'semi', pct: 0.15, text: 'AI 熱潮再起！半導體族群全面大漲 15%。' },
  { kind: 'stockMove', sector: 'ship', pct: 0.25, text: '運價飆漲！航運族群大漲 25%。' },
  { kind: 'stockMove', stock: 'all', pct: -0.25, text: '國際股災！所有股票下跌 25%。' },
  { kind: 'stockMove', stock: 'all', pct: 0.2, text: '台股創新高！所有股票上漲 20%。' },
  { kind: 'typhoon', cost: 20000, text: '颱風來襲！每位玩家每一筆地產要付修繕費 2 萬。' },
];

// ===== 投資機會（混在「機會」牌裡）：可以選擇投不投，結果有成功也有失敗 =====
// p：成功機率；win / lose：結果。cashflow = 之後每月被動收入，payout = 一次拿回的錢，extra = 額外支出（負數）
// asset：成功後變成什麼資產（re 房地產、biz 生意、paper 金融商品）
const W = WAN;
export const INVESTMENTS = [
  { name: '夜市雞排攤', cost: 30 * W, risk: '中', p: 0.7, asset: 'biz', text: '老闆退休，要頂讓人潮不錯的雞排攤。',
    win: { cashflow: 0.8 * W, text: '排隊人潮不斷，扣掉攤租和人事，每月穩定淨賺 8,000！' }, lose: { payout: 8 * W, text: '房東收回攤位，設備賣掉只拿回 8 萬。' },
    lesson: '小生意的關鍵是地點和人流，還有租約保障。' },
  { name: '手搖飲加盟', cost: 80 * W, risk: '中高', p: 0.45, asset: 'biz', text: '熱門手搖飲品牌開放加盟，總部說一年回本。',
    win: { cashflow: 2 * W, text: '開在學校旁，生意很好，扣掉加盟金和人事每月淨賺 2 萬。' }, lose: { payout: 15 * W, text: '同一條街開了 5 家飲料店，撐了半年收掉，設備賣掉拿回 15 萬。' },
    lesson: '加盟前要先調查商圈是否飽和，總部說的回本時間只是參考。' },
  { name: '學區小套房', cost: 150 * W, risk: '低', p: 0.85, asset: 're', text: '大學旁的小套房，總價 150 萬，出租給學生。',
    win: { cashflow: 0.8 * W, text: '學生租客穩定，扣掉管理費和稅，每月淨收 8,000（年報酬約 6.4%）。' }, lose: { cashflow: 0.4 * W, extra: -20 * W, text: '遇到惡房客半年沒繳租還打官司，損失 20 萬，之後每月只剩 4,000。' },
    lesson: '房地產是穩定的被動收入，但要慎選房客、簽好租約。' },
  { name: '高股息 ETF', cost: 100 * W, risk: '低', p: 0.9, asset: 'paper', text: '定期定額買進高股息 ETF 100 萬。',
    win: { cashflow: 0.5 * W, text: '每季配息，平均每月有 5,000 元股息入帳。' }, lose: { cashflow: 0.3 * W, text: '遇到股災股價下跌，配息也變少，每月只剩 3,000。' },
    lesson: 'ETF 分散風險、報酬穩定但不高，適合長期持有。' },
  { name: '朋友的新創公司', cost: 50 * W, risk: '極高', p: 0.15, asset: 'paper', text: '大學同學創業做 App，邀你當天使投資人。',
    win: { payout: 200 * W, text: '公司被大企業收購！你的股份賣了 200 萬（4 倍）！' }, lose: { payout: 0, text: '燒完資金找不到下一輪投資，公司倒閉，血本無歸。' },
    lesson: '新創十家有九家會失敗，只能拿「賠光也不影響生活」的錢來投。' },
  { name: '虛擬貨幣', cost: 50 * W, risk: '極高', p: 0.3, asset: 'paper', text: '網紅推薦的新幣，聽說會漲十倍。',
    win: { payout: 130 * W, text: '剛好遇到幣圈大漲，賣掉拿回 130 萬！' }, lose: { payout: 0, text: '交易所捲款跑路，錢全部拿不回來。' },
    lesson: '虛擬貨幣波動極大，而且不產生現金流，不是被動收入。' },
  { name: '屋頂太陽能板', cost: 120 * W, risk: '低', p: 0.92, asset: 'biz', text: '在老家屋頂裝太陽能板，賣電給台電 20 年。',
    win: { cashflow: 1.1 * W, text: '日照充足，每月賣電收入 1.1 萬。' }, lose: { cashflow: 0.8 * W, extra: -30 * W, text: '颱風吹壞面板，修理花 30 萬，之後每月 0.8 萬。' },
    lesson: '綠能收入穩定，但要算進維修和保險成本。' },
  { name: '市區停車位', cost: 200 * W, risk: '低', p: 0.88, asset: 're', text: '捷運站旁的平面車位出售。',
    win: { cashflow: 0.9 * W, text: '出租給上班族，每月租金 9,000。' }, lose: { cashflow: 0.3 * W, text: '附近蓋了大型停車場，車位租不出去，只能降價到 3,000。' },
    lesson: '停車位管理簡單，但報酬率不高，要注意周邊開發。' },
  { name: '自助洗衣店', cost: 250 * W, risk: '中', p: 0.7, asset: 'biz', text: '在租屋族多的社區開一間自助洗衣店。',
    win: { cashflow: 3 * W, text: '社區住戶天天來，扣掉房租水電每月淨賺 3 萬，幾乎不用顧店。' }, lose: { cashflow: 0.5 * W, text: '機器常故障、附近又開了一家，每月只剩 5,000。' },
    lesson: '自助型生意不用親自顧店，是很好的被動收入，但要選對地點。' },
  { name: '花蓮民宿', cost: 400 * W, risk: '中高', p: 0.6, asset: 're', text: '頂下一間海景民宿。',
    win: { cashflow: 3.5 * W, text: '觀光客多，網路評價好，扣掉清潔人事每月淨賺 3.5 萬！' }, lose: { cashflow: 0.8 * W, text: '遇到地震後觀光客大減，每月只剩 8,000。' },
    lesson: '觀光業收入高但受天災、疫情影響大，要有備用金。' },
  { name: '老屋翻新出租', cost: 300 * W, risk: '中', p: 0.75, asset: 're', text: '買下老公寓重新裝潢，隔成套房出租。',
    win: { cashflow: 2 * W, text: '裝潢漂亮很快租滿，每月淨收 2 萬（年報酬 8%）。' }, lose: { cashflow: 2 * W, extra: -80 * W, text: '施工發現漏水和管線問題，多花了 80 萬，好在之後每月還是有 2 萬。' },
    lesson: '翻新物件要預留預算，買之前請專業的人看屋。' },
  { name: '保證月息 3% 的投資', cost: 100 * W, risk: '？', p: 0, scam: true, asset: 'paper', text: '朋友介紹：「保證每月配息 3%，穩賺不賠！」',
    win: { payout: 0, text: '' }, lose: { payout: 0, text: '這是龐氏騙局！前兩個月有拿到利息，之後公司人去樓空，100 萬全部被騙走。' },
    lesson: '「保證高報酬、穩賺不賠」就是詐騙的特徵，遇到請撥 165 反詐騙專線。' },
  { name: '便利商店加盟', cost: 500 * W, risk: '中', p: 0.72, asset: 'biz', text: '大型超商開放加盟，總部提供培訓。',
    win: { cashflow: 6 * W, text: '開在住宅區，來客穩定，請店長顧店，每月淨賺 6 萬。' }, lose: { cashflow: 1.5 * W, text: '對面開了另一家超商，搶走一半客人，每月只剩 1.5 萬。' },
    lesson: '加盟品牌風險較低，但競爭者出現時獲利會大幅下降。' },
  { name: '商辦樓層出租', cost: 800 * W, risk: '低', p: 0.85, asset: 're', text: '頭期 800 萬買下市中心辦公樓層。',
    win: { cashflow: 4 * W, text: '租給科技公司，簽了五年約，每月淨收 4 萬（年報酬 6%）！' }, lose: { cashflow: 2 * W, text: '前租客退租空了半年，新租客壓低租金，每月只剩 2 萬。' },
    lesson: '商用不動產金額大、租金高，長租約是穩定收入的保障。' },
  { name: '黃金存摺', cost: 100 * W, risk: '中', p: 0.6, asset: 'paper', text: '把 100 萬換成黃金存起來。',
    win: { payout: 125 * W, text: '金價上漲，賣出拿回 125 萬。' }, lose: { payout: 88 * W, text: '金價下跌，賣出只拿回 88 萬。' },
    lesson: '黃金可以保值，但不會每月生錢，所以不是被動收入。' },
  { name: '夾娃娃機台', cost: 20 * W, risk: '中高', p: 0.5, asset: 'biz', text: '在夾娃娃機店承租兩台機台。',
    win: { cashflow: 0.6 * W, text: '補貨勤快、商品吸引人，每月淨賺 6,000。' }, lose: { payout: 4 * W, text: '機台被破壞又沒人夾，收掉只拿回 4 萬。' },
    lesson: '門檻低的生意競爭也多，要花心思經營才賺得到。' },
  { name: '共享充電站', cost: 60 * W, risk: '高', p: 0.4, asset: 'biz', text: '在商圈布點共享行動電源。',
    win: { cashflow: 1.5 * W, text: '借用率高，每月分潤 1.5 萬。' }, lose: { payout: 0, text: '平台公司經營不善倒閉，機台都拿不回來。' },
    lesson: '跟著平台做生意，平台倒了你也跟著倒，要分散風險。' },
  { name: '連鎖早餐店', cost: 150 * W, risk: '中', p: 0.68, asset: 'biz', text: '頂讓一間經營十年的早餐店。',
    win: { cashflow: 2.5 * W, text: '熟客很多，請店長顧店，每月淨賺 2.5 萬。' }, lose: { cashflow: 0.5 * W, text: '老店長離職，品質下降客人流失，每月只剩 5,000。' },
    lesson: '買下生意也要留住關鍵人才，系統比老闆更重要。' },
];

// ---------- 全體卡牌：在機會、命運有機率抽到，放進手牌（最多 3 張），輪到自己時使用，效果作用在所有人身上 ----------
export const GLOBAL_CARD_CHANCE = 0.15;   // 抽機會或命運時，有 15% 抽到全體卡牌
export const HAND_MAX = 3;                 // 手牌上限，滿了再抽到會直接使用
export const GLOBAL_CARDS = [
  { id: 'equalRich', name: '均富卡', icon: '💰', color: '#d4a017', text: '每個人的現金都變成和現金第一名一樣多！' },
  { id: 'equalPoor', name: '均貧卡', icon: '🪙', color: '#7a6a5a', text: '每個人的現金都變成和現金最後一名一樣多！（欠款中的人不受影響）' },
  { id: 'crash', name: '股災卡', icon: '📉', color: '#2f8a57', text: '股市崩盤：每個人損失持股市值 30% 的現金（追繳保證金），現金不夠就賠到 0 為止。' },
  { id: 'bull', name: '牛市卡', icon: '📈', color: '#c8372d', text: '大牛市：每個人拿到持股市值 30% 的現金紅利！' },
  { id: 'disaster', name: '天災卡', icon: '🌪️', color: '#5a6f8a', text: '颱風地震：每個人付地產價值 5% 的修繕費，現金不夠就付到 0 為止。' },
  { id: 'infra', name: '基建紅利卡', icon: '🏗️', color: '#e07b1e', text: '政府擴大基礎建設：每個人的現金增加 30%！' },
  { id: 'raise', name: '全民加薪卡', icon: '💼', color: '#2b6cb0', text: '景氣大好：每個人的薪水增加 10%！' },
  { id: 'inflation', name: '通膨卡', icon: '🛒', color: '#8a4fc9', text: '物價上漲：每個人每月的生活費增加 10%。' },
];
export const GLOBAL_BY_ID = Object.fromEntries(GLOBAL_CARDS.map(c => [c.id, c]));
