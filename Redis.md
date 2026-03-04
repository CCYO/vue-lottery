# Redis

## 創建配置檔

```bash
# 建立配置檔資料夾
sudo mkdir /etc/_redis[-mode]-<server_name>

# 建立配置檔
sudo cat /etc/redis/redis.conf | sudo tee /etc/_redis[-mode]-<server_name>/redis.conf
sudo chmod 640 /etc/_redis[-mode]-<server_name>/redis.conf
sudo chown redis:redis /etc/_redis[-mode]-<server_name>/redis.conf

# 建立存放pid檔的資料夾
sudo mkdir /run/_redis[-mode]-<server_name>
sudo chmod 750 /run/_redis[-mode]-<server_name>
sudo chown redis:redis /run/_redis[-mode]-<server_name>

# 建立實例 redis 需要使用的資料夾
sudo mkdir /var/lib/_redis[-mode]-<server_name>
sudo chmod 750 /var/lib/_redis[-mode]-<server_name>
sudo chown redis:redis /var/lib/_redis[-mode]-<server_name>

sudo mkdir /var/log/_redis[-mode]-<server_name>
sudo chmod 750 /var/log/_redis[-mode]-<server_name>
sudo chown redis:adm /var/log/_redis[-mode]-<server_name>
```

```bash
########################
# MY SETTING
########################
port 6382
bind 127.0.0.1
pidfile /run/_redis-vue-monorepo/redis-server.pid
```

## 創建 `Service Unit File`

```bash
# 建立 Service Unit File(root:root 664)
_code /etc/systemd/system/_redis[-mode]-[server_name].service

# 建立軟連接
sudo ln -s /etc/systemd/system/_redis[-mode]-[server_name].service /home/<user_name>/<project>/_config/_redis[-mode]-[server_name].service
```

```systemd
[Unit]
# 服務描述
Description=redis for vue-monorepo
# 依賴: network.target (網路)啟動完成後，此服務才開始啟動。
After=network.target
# 額外文件與手冊頁的參考連結。
Documentation=http://redis.io/documentation, man:redis-server(1)

[Service]
# 服務類型：
# forking 傳統的背景執行模式，systemd 不易精確監控。
# notify 啟動後會主動通知 systemd，以便精確掌握服務何時真正就緒，是 systemd 推薦的現代方法。
Type=notify

# 啟動命令
# --supervised systemd 配合 Type=notify，通知 systemd。
# --daemonize 背景執行
ExecStart=/usr/bin/redis-server /etc/redis/redis.conf --supervised systemd --daemonize no
# ExecStart=/usr/bin/redis-server /etc/_redis[-mode]-<server_name>/redis.conf --supervised systemd --daemonize no

# 停止服務的命令
ExecStop=/usr/local/bin/redis-cli shutdown

# PID 檔案位置：
# - 必須與 redis.conf 內的 pidfile 配置一致。
PIDFile=/run/redis/redis-server.pid #/run/_redis[-mode]-<server_name>/redis-server.pid

# 服務停止的寬限時間：以利 service 有足夠時間處理停止前操作。
# - 對於 Redis 來說，可能有利進行數據持久化
TimeoutStopSec=30 # Redis 默認配置 0

# 重新啟動策略
# - awways 無論結束狀態為何，都自動重啟服務。
Restart=always

# 延遲重啟時間(秒)
# - 默認值（通常為 100ms），提供短暫處理錯誤的冷卻時間，避免在服務反覆崩潰時造成系統資源浪費。
RestartSec=3 # Redis 默認無此配置

# 執行身分：建議使用專用使用者以提高安全性。
User=redis
Group=redis

# 運行時目錄：啟動時建立一個專屬的執行目錄(相對 /run)，並在服務停止後移除。
RuntimeDirectory=redis #_redis[-mode]-<server_name>

# 運行時目錄權限
RuntimeDirectoryMode=2755

# 權限遮罩
UMask=007

# 資源限制：限制最大檔案描述符( file descriptors )的數量，用於處理高併發連線。
# - Linux 系統中，「檔案」是一個廣泛的概念，不僅包括實際的文件，還包括網路連線、（socket）、管道（pipes）、設備（devices）。
# - 在此 Redis 的 Service Unit File 配置中，LimitNOFILE 間接控制了**Redis服務進程**同時可以處理的最大連線數。當 Redis 服務有大量客戶端連線時，它會打開對應的 socket 檔案，如果連線數超過 LimitNOFILE，Redis 就會無法接受新的連線。
LimitNOFILE=65535

# 調整進程的最終 OOM Score 的加權值。
# - 當系統記憶體嚴重不足（OOM, Out of Memory）時，Linux 核心的 OOM Killer 會啟動並計算每個進程的 OOM Score，OOM Score 越低，該進程被 OOM Killer 終止的機率就越低。
OOMScoreAdjust=-900 # Redis 默認無此配置

# 限制服務可以建立的最大行程數：此限制避免 Redis 佔據過多資源導致其他服務發生問題。
# - Redis 通常是一個單進程應用，但它會建立子進程來執行特定的背景任務，例如資料持久化（RDB 快照）和叢集模式下的行為，如果 Redis 嘗試建立子進程來執行 RDB 快照，但此時已達到 LimitNPROC 限制，fork() 系統呼叫將會失敗，導致 RDB 快照失敗。這可能讓您的資料無法被持久化，從而帶來資料遺失的風險。
LimitNPROC=10000 # Redis 默認無此配置

# -------
# 下列四個配置 PrivateTmp、PrivateDevices、ProtectHome、ProtectSystem 的共通點
# - systemd 會運用 Linux 的檔案系統命名空間技術，為 service 創建一個隔離的、虛擬的檔案系統環境，在該環境中，systemd 會執行特定的掛載（mount）操作，限制 service 對特定目錄的存取，達到了隔離 service 與保護主系統的目的，並且只有該 service 可以在其命名空間內接觸到這些被重新掛載的資源。
# -------

# 啟用私有臨時目錄：掛載 /tmp 與 /var/tmp
PrivateTmp=true

# 啟用私有臨時目錄：只掛載 /dev 中最基本且無害的設備
PrivateDevices=true

# 啟用私有臨時目錄：/home 和 /root 重新掛載為唯讀或空目錄，以保護使用者資料。
ProtectHome=true

# 保護系統目錄：以嚴格模式保護重要的系統路徑，防止修改。
# - true 將 /usr 和 /boot 掛載為唯讀。
# - full 除了 /usr 和 /boot，還會將 /etc 掛載為唯讀。
# - strict 最嚴格的模式，除了上述目錄外，還會將更多系統目錄（如 /dev、/sys 等）掛載為唯讀。
ProtectSystem=strict

# -------
# ReadWritePaths 與 ReadWriteDirectories 的共通點
# - 都是搭配 ProtectSystem=strict 的配置，當限制了系統目錄的寫入權限後，若 service 仍針對某些特定路徑需要擁有寫入權限，systemd 會在服務的檔案系統命名空間中，執行一個特殊的**綁定掛載（bind mount）**操作，這個操作將指定路徑以可寫入模式，掛載到服務的命名空間中。
# -------

# 允許 service 擁有讀寫權限的路徑
# - 「-」符號的意義：代表 "remove" 或 "clean-up"，當 service 停止時，systemd 會卸載這個臨時的掛載點，從而將該命名空間恢復到初始狀態。
ReadWritePaths=-/var/lib/redis #/var/lib/_redis[-mode]-<server_name>
ReadWritePaths=-/var/log/redis #/var/log/_redis[-mode]-<server_name>
ReadWritePaths=-/var/run/redis #/var/run/_redis[-mode]-<server_name>

# Redis cluster 模式下，需要自動更新其節點資訊( ex: nodes.conf )，寫入位置預設是該 redis 配置檔( ex: /etc/redis/redis.conf )的同級目錄，若無使用 cluster 建議移除此行。
ReadWriteDirectories=-/etc/redis #/etc/_redis[-mode]-<server_name>

# 移除能力集合：移除所有不必要的 Linux 能力（Capabilities）。
CapabilityBoundingSet=
# 鎖定個性化：防止程式改變其位元（personality）設定，有助於安全。
LockPersonality=true
# 記憶體不允許寫入執行：防止惡意代碼注入。
MemoryDenyWriteExecute=true
# 不賦予新權限：防止執行檔取得比當前更高的權限。
NoNewPrivileges=true
# 啟用私有使用者命名空間：將 Redis 使用者與系統使用者隔離。
PrivateUsers=true
# 保護時鐘：防止服務修改系統時間。
ProtectClock=true
# 保護控制組：防止服務修改控制組。
ProtectControlGroups=true
# 保護主機名稱：防止服務修改主機名稱。
ProtectHostname=true
# 保護核心日誌：防止服務讀取或修改核心日誌。
ProtectKernelLogs=true
# 保護核心模組：防止服務載入或卸載核心模組。
ProtectKernelModules=true
# 保護核心調整：防止服務調整核心參數。
ProtectKernelTunables=true
# 保護進程：在 /proc 中隱藏部分進程，增強隔離。
ProtectProc=invisible
# 移除 IPC：服務結束時移除其 IPC 資源。
RemoveIPC=true

# 限制可使用的網路位址類型。
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
# 限制命名空間：增強隔離性。
RestrictNamespaces=true
# 限制即時：防止服務使用即時排程。
RestrictRealtime=true
# 限制 setuid/setgid 位元：防止服務執行具有特殊權限的二進制檔案。
RestrictSUIDSGID=true

# 系統呼叫架構：限制只能使用原生架構的系統呼叫。
SystemCallArchitectures=native
# 系統呼叫過濾器：只允許基本的系統服務呼叫。
SystemCallFilter=@system-service
# 系統呼叫過濾器：~ 表示排除，排除所有特權和資源相關的呼叫。
SystemCallFilter=~ @privileged @resources

# 限制可執行的二進制檔案，這可以有效防止攻擊者執行 shell 等。
# 若需要，可透過 `systemctl edit` 加入額外的路徑。
NoExecPaths=/
ExecPaths=/usr/bin/redis-server /usr/local/bin/redis-cli /usr/lib /lib

[Install]
# 服務啟動時機：當 multi-user.target 啟動後，該服務會被啟動。
WantedBy=multi-user.target
# 服務別名：提供一個簡短的服務名稱。
Alias=redis.service #_redis[-mode]-<server_name>.service
```

## 運行 systemd

1. 重新載入 Systemd 設定

   ```bash
   sudo systemctl daemon-reload
   ```

2. 啟動服務

   ```bash
   sudo systemctl start _redis-dev-vue-monorepo.service
   ```

3. 檢查服務狀態

   ```bash
   sudo systemctl status _redis-dev-vue-monorepo.service
   ```

4. 設定開機自啟

   ```bash
   sudo systemctl enable _redis-dev-vue-monorepo.service
   ```

# systemd

## Service Unit File

### 讀取順序以及優先級

    `/etc/systemd/system/` > `/run/systemd/system/` > `/usr/lib/systemd/system/`(或 `/lib/systemd/system/`)

### 說明

1. `/etc/systemd/system/`

   - 系統管理員專用，優先級最高，用於覆蓋或新增系統預設的服務設定。
   - 開發者希望客製化的服務，都應該將 `Service Unit file` (包含部分單元『.d 後綴』目錄）放在這裡。

2. `/run/systemd/system/`

   - 運行時專用，通常由程式腳本或暫時性服務在執行期間動態建立，系統重啟後自動清空。

3. `/usr/lib/systemd/system/` (或 `/lib/systemd/system/`)

   - 軟體包管理器(`apt`、`yum` 或 `dnf`)專用，存放軟體包的 `預設 Service Unit file`，此處的檔案不建議手動修改。
   - 存放軟體包提供的標準服務設定，當你使用如 `apt upgrade` 更新軟體時，這個目錄下的檔案會被更新。

# chmod 特殊權限位元

| 值  | 名稱            | 功用                                             | 適用對象  |
| --- | --------------- | ------------------------------------------------ | --------- |
| 1   | Sticky bit      | 僅允許檔案擁有者或目錄擁有者刪除目錄下的檔案。   | 目錄      |
| 2   | setgid          | 新檔案會繼承目錄的群組。可執行檔以群組身分執行。 | 目錄/檔案 |
| 4   | setuid          | 可執行檔以擁有者身分執行。                       | 檔案      |
| 3   | setgid + sticky | 組合 setgid 和 sticky 的功能。                   | 目錄      |
| 5   | setuid + sticky | 組合 setuid 和 sticky 的功能。                   | 檔案      |
| 6   | setuid + setgid | 組合 setuid 和 setgid 的功能。                   | 檔案      |
| 7   | 所有三種        | 同時啟用所有特殊權限。                           | 檔案      |

# UMask 權限遮罩

- 指定從預設權限中減去其指定的位元。
- 通常預設權限:檔案 666，目錄 777
- ex: UMask=007 意味著它會從預設權限中移除「其他使用者」的寫入（2）和執行（1）權限。
  檔案權限： 666 - 007 = 660
  目錄權限： 777 - 007 = 770
