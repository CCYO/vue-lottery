# 網域託管配置

# 申請 ssl 憑證

1.  建立配置檔

    ```bash
    $ _code home/ccy016ccy/ex/nginx/sites-available/ssl-<server_name>.nginx

    $ sudo chmod 644 /etc/nginx/sites-available/ssl-<server_name>.nginx

    $ sudo chown root:root /etc/nginx/sites-available/ssl-<server_name>.nginx

    $ sudo ln -s /etc/nginx/sites-available/ssl-<server_name>.nginx /etc/nginx/sites-enabled/ssl-<server_name>.nginx

    $ sudo nginx -t

    $ sudo systemctl restart nginx
    ```

2.  確認 80 port 開啟

    ```bash
    $ curl http://<server_name>
    ```

3.  安裝 Certbot

    ```bash
    $ sudo apt install certbot python3-certbot-nginx
    ```

4.  申請 SSL

    ```bash
    $ sudo certbot --nginx
    ```

5.  申請成功

    ```
    Successfully received certificate.
    Certificate is saved at: /etc/letsencrypt/live/<server_name>/fullchain.pem
    Key is saved at: /etc/letsencrypt/live/<server_name>/privkey.pem
    This certificate expires on <到期日>.
    These files will be updated when the certificate renews.
    Certbot has set up a scheduled task to automatically renew this certificate in the background.

    Deploying certificate
    Successfully deployed certificate for <server_name> to /etc/nginx/sites-enabled/ssh-<project>.nginx
    Congratulations! You have successfully enabled HTTPS on https://<server_name>
    ```

6.  確認 `ssl 憑證` 狀態

    ```bash
    sudo certbot certificates

    Saving debug log to /var/log/letsencrypt/letsencrypt.log

    - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
    Found the following certs:
    Certificate Name: <server_name>
    Domains: [sub-host.]<host>
    Expiry Date: <到期時間> (VALID: <有效日> days)
    Certificate Path: /etc/letsencrypt/live/<server_name>/fullchain.pem
    Private Key Path: /etc/letsencrypt/live/<server_name>/privkey.pem
    ```

7.  查看 `ssl 憑證` 自動更新的相關資訊

    ```bash
    # 詳細資訊
    sudo systemctl status certbot.timer
    # 排程資訊
    sudo systemctl list-timers certbot.timer

    # 列出 `systemd` 所有排程
    sudo systemctl list-timers
    ```

8.  測試 `ssl 憑證` 自動更新

    ```bash
    sudo certbot renew --dry-run
    ```

# NGINX 配置

1.  建立 /etc/nginx 軟連結，方便觀察

    ```bash
    $ mkdir -p _/nginx_config
    $ ln -s /etc/nginx/nginx.conf _/nginx_config
    $ ln -s /etc/nginx/conf.d/ _/nginx_config
    $ ln -s /etc/nginx/sites-available/ _/nginx_config
    $ ln -s /etc/nginx/sites-enabled/ _/nginx_config
    $ ln -s /etc/nginx/snippets/ _/nginx_config
    ```

2.  建立 ssl 的片段配置

    ```bash
    # 內容為 certbot 自動添入 /etc/nginx/sites-available/ssl-<server_name>.nginx 的 ssl certificate 配置
    $ _code /etc/nginx/snippets/ssl-<server_name>.nginx
    $ sudo chmod 644 /etc/nginx/snippets/ssl-<server_name>.nginx
    $ sudo chmod root:root /etc/nginx/snippets/ssl-<server_name>.nginx

    # 移除申請憑證的配置檔軟連結
    $ sudo rm /etc/nginx/sites-enabled/ssl-<server_name>.nginx
    ```

3.  定義專屬 log 格式

    ```bash
    $ _code /etc/nginx/conf.d/<server_name>-log-format.conf
    ```

    !!! info

          NGINX 主配置(`/etc/nginx.conf`)內部引用的規則之一 `include /etc/nginx/conf.d/*.conf`，會將匹配到的檔案內容引入 `http 層級`，導致系統會發出警告，通常需要執行 systemctl 重整指令(`systemctl daemon-reload`)。

4.  建立 log 存放資料夾

    ```bash
    $ sudo mkdir -p /var/log/_nginx/<mode>/<server_name>/ln
    $ sudo find /var/log/_nginx/<mode> -type d -exec chown <owner>:<group> {} +
    # -type d：限定找尋目錄(directory)
    # -exec chown <owner>:<group> {} +：對 find 找到的每一個目錄執行 chown ccy016ccy 指令。
    # {}：代表 find 找到的檔案或目錄
    # +：這個參數會將所有找到的結果一次性傳遞給 chown 指令，這樣效率會比逐一執行 -exec 更高。

    # 建立軟連結，以便觀察
     $ mkdir -p _/log/nginx
     $ ln -s /var/log/_nginx/<mode>/<server_name> _/log/nginx/<mode>
    ```

5.  建立 conf.d: map 規則

    此配置檔可決定

    - 響應格式: views | api
    - 因應響應格式，決定要導向哪個命名變量，作為錯誤提示的具體呈現方式

    ```bash
    $ _code /etc/nginx/conf.d/<server_name>-map.conf
    $ sudo chmod 644 /etc/nginx/conf.d/<server_name>-map.conf
    $ sudo chown rootLroot /etc/nginx/conf.d/<server_name>-map.conf
    ```

6.  建立 snippets: 錯誤提示的響應規則(錯誤狀態碼 → $錯誤響應的命名變數 → @錯誤響應的命名路由)

        ```bash
        $ _code /etc/nginx/snippets/<server_name>-error-location.nginx
        $ sudo chmod 644 /etc/nginx/snippets/<server_name>-error-location.nginx
        $ sudo chown rootLroot /etc/nginx/snippets/<server_name>-error-location.nginx
        ```

    !!!info

         `NGINX` 不一定內建 `/etc/nginx/snippets`
         ```bash
         sudo mkdir /etc/nginx/snippets
         sudo chmod 644 /etc/nginx/snippets
         ```

7.  建立 snippets: 錯誤提示的響應規則(@錯誤響應的命名路由 → json response)

    @錯誤響應的命名路由，來自配置檔: /etc/nginx/conf.d/<server_name>-map.conf

    ```bash
    $ _code /etc/nginx/snippets/<server_name>-error-json.nginx
    $ sudo chmod 644 /etc/nginx/snippets/<server_name>-error-json.nginx
    $ sudo chown rootLroot /etc/nginx/snippets/<server_name>-error-json.nginx
    ```

8.  建立 錯誤提示響應頁

    ```bash
    $ _code /home/<user_name>/<project>/frontend/public/<status_500>.html
    ```

9.  建立 snippets: proxy 後端伺服器的通用配置

    ```bash
    $ _code /etc/nginx/snippets/<server-name>-proxy-backend.nginx
    $ sudo chmod 644 /etc/nginx/snippets/<server-name>-proxy-backend.nginx
    $ sudo chown root:root /etc/nginx/snippets/<server-name>-proxy-backend.nginx
    ```

10. 建立 snippets: proxy WS 的通用配置

    ```bash
    $ _code /etc/nginx/snippets/<server_name>-proxy-ws.nginx
    $ sudo chmod 644 /etc/nginx/snippets/<server_name>-proxy-ws.nginx
    $ sudo chown root:root /etc/nginx/snippets/<server_name>-proxy-ws.nginx
    ```

11. 建立 snippets: 靜態資源 的 通用配置

    ```bash
    $ _code /etc/nginx/snippets/<server-name>-static.nginx
    $ sudo chmod 644 /etc/nginx/snippets/<server-name>-static.nginx
    $ sudo chown root:root /etc/nginx/snippets/<server-name>-static.nginx
    ```

12. 建立 server 主配置檔

    ```bash
    $ \_code /etc/nginx/sites-available/[mode-]<server_name>.nginx
    $ sudo chmod 644 /etc/nginx/sites-available/[mode-]<server_name>.nginx
    $ sudo chown root:root /etc/nginx/sites-available/[mode-]<server_name>.nginx
    # 建立軟連接
    $ sudo ln -s /etc/nginx/sites-available/[mode-]<server_name>.nginx /etc/nginx/sites-enabled/[mode-]<server_name>.nginx
    ```

13. 處理權限問題

    `nginx`默認執行身分為 www-data，而`靜態資源位置`通常存放在`/home/<user_name>/`(默認 `<user_name>:<user_name> 750`)，
    可採取將`www-data`加入`ccy016ccy 群組`的解決方案

    ```bash
    > sudo usermod -aG ccy016ccy www-data
    # --append 追加(避免覆蓋)
    # --groups 指定要追加的群組列表(使用,分隔)
    ```

14. 確認 443 port 開啟

    ```bash
    $ curl https://<server_name>
    ```

15. 測試

    ```bash
    $ sudo nginx -t
    ```

16. 重啟 NGINX

    ```bash
    $ sudo systemctl restart nginx
    ```
