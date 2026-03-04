# frontend/Dockerfile

# 使用一個 Node.js 基礎映像檔
FROM node:18-alpine

# 將應用程式碼複製到容器內
WORKDIR /app

# 先複製所有 package.json 和 lockfile，利用 Docker 的快取機制
# 只會複製 monorepo 根目錄的 package.json 和 package-lock.json
COPY package.json ./
COPY package-lock.json ./
# 複製 frontend 子專案的 package.json
COPY ./frontend/package.json ./frontend/
# 複製 share 子專案的 package.json
COPY ./share/package.json ./share/

# 安裝所有工作區 (workspaces) 的依賴
# 這會確保所有子專案的依賴都被正確安裝
RUN npm install --workspaces

# 複製需要的文檔
COPY ./frontend ./frontend
COPY ./share ./share

# 執行 share 模組的 Vite 打包
# 這個步驟會在建置時執行，確保在啟動服務前，模組已經被編譯
RUN npm run dev:share

# 啟動應用程式（開發模式）
CMD ["npm", "run", "dev:frontend"]