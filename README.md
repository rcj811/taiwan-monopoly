# 台灣大富翁・現金流

大富翁 × 富爸爸現金流的 3D 線上桌遊。地圖是台灣 16 座城市，可以買地收租、蓋房子，也要管理自己的資產負債表，讓被動收入超過支出、達成財務自由。

- 網址：https://taiwan-monopoly-7ddd6.web.app
- 本機遊戲：同一台輪流玩，或對電腦（簡單／普通／困難）
- 線上房間：6 位數房號 + 密碼，2～6 人，空位由電腦代打；玩家斷線時電腦立即接手，重新連線自動交還
- 勝利條件：財務自由、目標淨資產、限時

## 開發

```
npm install
npm test        # 規則單元測試 + 100 局電腦模擬
npm run build   # 輸出到 dist/
```

本機測試多人連線（不連 Firebase）：開好幾個分頁到 `http://localhost:8080/?net=local`。

## 檔案

- `src/data.js` 棋盤、職業、城市、卡片、股票數值
- `src/engine.js` 規則引擎（純邏輯）
- `src/ai.js` 電腦玩家
- `src/scene.js` 3D 場景（Three.js）
- `src/net.js` Firebase 房間連線
- `src/main.js` 畫面與遊戲流程
- `database.rules.json` 資料庫安全規則
