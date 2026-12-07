// 遊戲固定資料：棋盤、職業、城市、卡片、股票（金額單位：新台幣）

export const REGIONS = [
  { name: '北部', color: '#c8372d' },
  { name: '中部', color: '#e08a1e' },
  { name: '南部', color: '#2f8f4e' },
  { name: '東部', color: '#2b6cb0' },
];

// 城市：price 房價、rent 每月租金（被動收入）、toll 過路費
const C = (name, region, price, landmark) => ({
  type: 'city', name, region, price,
  rent: Math.round(price * 0.012 / 100) * 100,
  toll: Math.round(price * 0.03 / 100) * 100,
  landmark,
});

// 32 格，四個角落是 0、8、16、24
export const BOARD = [
  { type: 'payday', name: '起點・發薪日' },
  C('基隆', 0, 450000, 'port'),
  { type: 'deal', name: '機會' },
  C('台北', 0, 800000, 'tower101'),
  { type: 'doodad', name: '消費誘惑' },
  C('新北', 0, 650000, null),
  { type: 'market', name: '市場消息' },
  C('桃園', 0, 550000, 'plane'),
  { type: 'downsize', name: '公司裁員' },
  C('新竹', 1, 500000, 'chip'),
  { type: 'deal', name: '機會' },
  C('苗栗', 1, 300000, null),
  { type: 'payday', name: '發薪日' },
  C('台中', 1, 550000, 'opera'),
  { type: 'charity', name: '愛心捐款' },
  C('彰化', 1, 350000, 'buddha'),
  { type: 'nightmarket', name: '逛夜市' },
  C('雲林', 2, 250000, null),
  { type: 'deal', name: '機會' },
  C('嘉義', 2, 300000, 'train'),
  { type: 'fate', name: '命運' },
  C('台南', 2, 450000, 'temple'),
  { type: 'child', name: '寶寶報到' },
  C('高雄', 2, 500000, 'tower85'),
  { type: 'invoice', name: '統一發票' },
  C('屏東', 3, 250000, null),
  { type: 'deal', name: '機會' },
  C('台東', 3, 200000, 'balloon'),
  { type: 'payday', name: '發薪日' },
  C('花蓮', 3, 300000, 'mountain'),
  { type: 'fate', name: '命運' },
  C('宜蘭', 3, 350000, null),
];
BOARD.forEach((t, i) => { t.i = i; });

export const REGION_TILES = REGIONS.map((_, r) => BOARD.filter(t => t.type === 'city' && t.region === r).map(t => t.i));

// 蓋房子：走到自己的城市就能加蓋一層。1～4 棟房子，第 5 次蓋成旅館（最高級）
export const BUILD_COST_RATE = 0.5;
export const TOLL_MULT = [1, 2, 3.5, 5.5, 8, 13];
export const RENT_MULT = [1, 1.4, 1.8, 2.3, 2.9, 4];
export const MAX_LEVEL = 5;

export const CITY_LOAN_DOWN = 0.3;      // 城市貸款頭期 30%
export const LOAN_RATE = 0.01;          // 貸款每月付 1%
export const LOAN_UNIT = 10000;

export const PROFESSIONS = [
  { id: 'eng', name: '工程師', salary: 85000, tax: 9000, homeLoanPay: 22000, carPay: 9000, cardPay: 3000, otherExp: 22000, childExp: 9000, homeLoan: 4800000, carLoan: 350000, cardDebt: 60000, savings: 150000, desc: '科技業上班族，薪水高但房貸車貸也重。' },
  { id: 'nurse', name: '護理師', salary: 56000, tax: 3500, homeLoanPay: 13000, carPay: 4000, cardPay: 2000, otherExp: 16000, childExp: 7000, homeLoan: 2800000, carLoan: 150000, cardDebt: 40000, savings: 80000, desc: '醫院輪班，工作辛苦但收入穩定。' },
  { id: 'teacher', name: '老師', salary: 62000, tax: 4500, homeLoanPay: 15000, carPay: 5000, cardPay: 2000, otherExp: 18000, childExp: 7000, homeLoan: 3200000, carLoan: 200000, cardDebt: 40000, savings: 100000, desc: '寒暑假可以好好規劃理財。' },
  { id: 'sales', name: '業務', salary: 70000, tax: 6000, homeLoanPay: 18000, carPay: 8000, cardPay: 4000, otherExp: 20000, childExp: 8000, homeLoan: 3800000, carLoan: 300000, cardDebt: 80000, savings: 110000, desc: '業績好就賺得多，花錢也比較大方。' },
  { id: 'manager', name: '店長', salary: 48000, tax: 2500, homeLoanPay: 11000, carPay: 3000, cardPay: 2000, otherExp: 15000, childExp: 6000, homeLoan: 2400000, carLoan: 120000, cardDebt: 40000, savings: 50000, desc: '管理門市，熟悉做生意的眉角。' },
  { id: 'driver', name: '計程車司機', salary: 45000, tax: 1500, homeLoanPay: 9000, carPay: 7000, cardPay: 1500, otherExp: 13000, childExp: 6000, homeLoan: 1900000, carLoan: 280000, cardDebt: 30000, savings: 40000, desc: '自己就是老闆，但車貸壓力不小。' },
  { id: 'doctor', name: '醫師', salary: 180000, tax: 30000, homeLoanPay: 45000, carPay: 15000, cardPay: 6000, otherExp: 40000, childExp: 15000, homeLoan: 9800000, carLoan: 900000, cardDebt: 120000, savings: 120000, desc: '收入最高，但支出也最高，最難擺脫老鼠賽跑。' },
  { id: 'delivery', name: '外送員', salary: 42000, tax: 1000, homeLoanPay: 0, carPay: 3000, cardPay: 2000, otherExp: 26000, childExp: 6000, homeLoan: 0, carLoan: 60000, cardDebt: 40000, savings: 30000, desc: '騎機車穿梭大街小巷，收入靠跑單，租屋生活。' },
  { id: 'chef', name: '廚師', salary: 50000, tax: 2000, homeLoanPay: 12000, carPay: 3000, cardPay: 2000, otherExp: 16000, childExp: 6500, homeLoan: 2600000, carLoan: 90000, cardDebt: 30000, savings: 60000, desc: '在餐廳掌廚，夢想有一天開自己的店。' },
  { id: 'civil', name: '公務員', salary: 52000, tax: 2500, homeLoanPay: 13000, carPay: 4000, cardPay: 1500, otherExp: 16000, childExp: 6500, homeLoan: 2700000, carLoan: 160000, cardDebt: 30000, savings: 120000, desc: '鐵飯碗，收入穩定、存款最多。' },
];

// 股票（虛構公司），一張 = 1000 股；div = 每次發薪日每股配息
export const STOCKS = [
  { id: 'FMS', name: '福爾摩沙晶圓', base: 600, vol: 0.06, div: 0 },
  { id: 'YSE', name: '玉山電子', base: 120, vol: 0.08, div: 0.4 },
  { id: 'HCS', name: '黑潮航運', base: 80, vol: 0.13, div: 0 },
  { id: 'ALS', name: '阿里山茶業', base: 45, vol: 0.05, div: 0.3 },
  { id: 'PNB', name: '鳳梨生技', base: 30, vol: 0.2, div: 0 },
  { id: 'NMS', name: '夜市餐飲', base: 55, vol: 0.07, div: 0.35 },
];
export const LOT = 1000;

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
  { kind: 'stockMove', stock: 'FMS', pct: 0.35, text: '福爾摩沙晶圓 AI 訂單爆量，股價大漲 35%！' },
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
  { kind: 'perProperty', amount: -3000, text: '五月繳房屋稅：每間房地產（城市和投資房產）付 3,000。' },
  { kind: 'perProperty', amount: -2000, text: '十一月繳地價稅：每間房地產付 2,000。' },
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
  { kind: 'moveTo', tile: 23, text: '搭高鐵南下高雄出差，直接移動到高雄。' },
  { kind: 'moveTo', tile: 3, text: '到台北參加研討會，直接移動到台北。' },
  { kind: 'moveTo', tile: 0, text: '回公司領薪水！直接移動到起點。' },
  { kind: 'allExpense', amount: 1000, text: '油價、電價一起漲：所有玩家每月生活費增加 1,000。' },
  { kind: 'allCash', amount: 6000, text: '政府發放普發現金：所有玩家領 6,000！' },
];
