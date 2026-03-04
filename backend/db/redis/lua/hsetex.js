// db/redis/lua/hsetex.js

/* 文檔說明 ---- */
/**
 * @fileoverview Redis 原子化 HSETEX (HSet + EX) Lua 腳本。
 *
 * 這個腳本用於以單一原子化操作執行多個欄位的 HSET 並設定 Key 的 EXPIRE 時間。
 * 腳本包含錯誤處理和補償（Rollback）機制。
 *
 * 補償（Rollback）機制：
 * 若數據寫入成功但 EXPIRE 失敗，則會執行 DEL 命令刪除整個 Key，確保操作的「全有或全無」特性。
 *
 * =========================================================================
 * 參數定義與客戶端註冊說明 (KEYS / ARGV):
 * =========================================================================
 * 腳本註冊設定:
 * 在客戶端 (例如 Node.js ioredis) 註冊時，用於定義鍵數量 (Keys) 的配置必須設定為 1。
 *
 * 範例:
 * store.defineCommand("lua_hsetex", {
 * numberOfKeys: 1, // 表示第一個參數是 Keys，其餘為 Args
 * lua: script,
 * });
 *
 * 參數分配說明 (基於 numberOfKeys: 1):
 * - 第一個傳入參數會被分配給 KEYS[1] (Hash 鍵)。
 * - 剩餘的參數會依序分配給 ARGV[1]、ARGV[2]...
 *
 * KEYS[1]: 必須是目標 Redis Hash 鍵的名稱 (Key Name)，例如: 'user:session:12345'。
 *
 * ARGV[1]: 鍵 (KEYS[1]) 的過期時間 (TTL)，單位為秒 (seconds)。
 * ARGV[2...]: 扁平化的欄位與值列表。必須是 'field1', 'value1', 'field2', 'value2', ... 依序排列。
 *
 * =========================================================================
 * Lua 內建方法說明:
 * =========================================================================
 * redis.call(): 這是 Lua 腳本用於執行標準 Redis 命令的主要函數。它的執行是同步且原子的。
 *
 * redis.error_reply(): 用於在腳本執行中主動返回一個錯誤訊息給客戶端，並終止腳本執行。
 *
 * table.insert(): Lua 內建函數，用於將元素追加到指定陣列 (table) 的末尾。
 *
 * unpack(): Lua 內建函數，用於將陣列 (table) 的元素展開作為多個獨立參數，供函數調用 (例如 HSET)。
 *
 * type(): Lua 內建函數，用於檢查變數的資料類型，此處用於檢查 redis.call 的結果是否為錯誤表格。
 */

/* Public ---- */

const HSETEX = `
-- 步驟 1: 變數初始化與參數提取
-- KEYS[1] 為 Hash Key 名稱。
local hkey = KEYS[1]
-- ARGV[1] 為過期時間 (TTL)。
local ttl_sec = ARGV[1]


-- 步驟 2: 構建 HSET 命令的參數列表
-- HSET 參數列表以 Hash Key 開頭，接著是 ARGV[2] 以後的所有 Field-Value 參數。
local hset_args = {hkey}

-- 迴圈從 ARGV[2] 開始 (跳過 ARGV[1] 的 TTL 參數)
-- #ARGV 是 Lua 的長度運算子，返回 ARGV 陣列 (即所有非鍵參數) 的總數量。
for i = 2, #ARGV do
    -- 將 ARGV 的元素 (Field 和 Value) 依序追加到 hset_args 陣列中。
    table.insert(hset_args, ARGV[i])
end


-- 步驟 3: 執行 HSET 命令並檢查錯誤
-- unpack() 將 hset_args 展開為多個獨立參數，執行 HSET 操作。
local hset_result = redis.call('HSET', unpack(hset_args))

-- hset_result 的可能值說明:
-- 1. **成功 (Integer)**: HSET 成功時，hset_result 返回一個整數，代表被添加或更新的欄位總數。
--    (e.g., 如果所有欄位都存在，返回 0；如果添加 3 個新欄位，返回 3)。
-- 2. **失敗 (Table Error)**: 當發生運行時錯誤 (e.g., KEYS[1] 已存在但不是 Hash 類型) 時，
--    redis.call() 返回一個 Lua 表格，格式為 {'ERR', '錯誤訊息'}。

if type(hset_result) == 'table' and hset_result[1] == 'ERR' then
    -- 發現 HSET 運行時錯誤，立即拋出錯誤並終止腳本。
    return redis.error_reply("ERR_LUA_HSET_FAILURE:" .. hset_result[2])
end


-- 步驟 4: 執行 EXPIRE 命令
local expire_result = redis.call('EXPIRE', hkey, ttl_sec)

-- expire_result 的可能值說明:
-- 1. **成功 (Integer 1)**: Key 的過期時間已成功設定。
-- 2. **未設定 (Integer 0)**: Key 不存在或因為某些 Redis 內部條件導致過期時間未被變更。
-- 3. **失敗 (Table Error)**: 當發生運行時錯誤 (e.g., TTL 參數格式不正確) 時，
--    redis.call() 返回一個 Lua 表格，格式為 {'ERR', '錯誤訊息'}。


-- 步驟 5: 補償邏輯 (Rollback) - 檢查 EXPIRE 是否失敗
-- 檢查是否為運行時錯誤 (Table Error)
if type(expire_result) == 'table' and expire_result[1] == 'ERR' then
    -- 發現 EXPIRE 運行時錯誤，執行 DEL 進行補償 (Rollback)。
    redis.call('DEL', hkey)

    -- 拋出錯誤，通知應用層此原子操作失敗，且已進行補償 (狀態為全無)。
    return redis.error_reply("ERR_LUA_EXPIRE_RUNTIME_FAILURE:" .. expire_result[2])
end

-- EXPIRE 成功設定 TTL 應返回數值 1。
-- 若返回 0，表示 TTL 未設定成功。
if expire_result ~= 1 then
    -- EXPIRE 返回 0 (未設定成功)，執行 DEL 進行補償 (Rollback)。
    local compensation_result = redis.call('DEL', hkey)

    -- 拋出錯誤，通知應用層此原子操作失敗，且已進行補償 (狀態為全無)。
    return redis.error_reply("ERR_LUA_EXPIRE_FAILED_COMPENSATED")
end

-- 步驟 6: 成功返回
-- 返回 HSET 的結果 (表示新設定或覆蓋的欄位數)。
return hset_result
`;

/* Exports ---- */

module.exports = HSETEX;
