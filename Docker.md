1.  安裝 Docker

    - 前往 get.docker.com，照著下載步驟，如

           ```bash
           # 1. download the script
           $ curl -fsSL https://get.docker.com -o install-docker.sh

           # 4. run the script either as root, or using sudo to perform the installation.
           $ sudo sh install-docker.sh
           ```

2.  基本指令

        ```bash
        # 登入 Docker hub
        $ docker login

        # 查詢已下載鏡像
        $ docker images

        # 刪除鏡像
        $ docker rmi <image_name/image_id>

        # 運行鏡像容器，若鏡像不存在會先 docker pull
        # - d 背景執行
        $ docker run <image> [-d]

        # 查詢當前正在運行的容器
        # - a 所有
        $ docker ps
        ```
