# Deploy Jaden Blog lên VM Linux

Hướng dẫn này dùng Ubuntu trên Oracle Cloud hoặc VPS khác, Docker Compose và Caddy. Website, API và trang quản trị dùng chung một tên miền HTTPS. SQLite nằm trên ổ đĩa VM, ngoài container. Mỗi pull request chạy lint và build cả hai chế độ. Khi bạn bật deploy VM, mỗi bản cập nhật `main` qua kiểm tra sẽ tạo image `amd64` và `arm64` trên GitHub Container Registry (GHCR), rồi deploy lên VM. Bạn cũng có thể chạy workflow thủ công để tạo image trước khi bật deploy.

Trước khi mở website công khai, kiểm tra lại dependency bằng `npm audit --omit=dev`. [Next.js security advisories](https://github.com/vercel/next.js/security/advisories)

## 1. Chuẩn bị VM

- Nếu dùng Oracle Cloud, có thể tạo Ubuntu trên shape `VM.Standard.A1.Flex` trong home region khi còn suất Always Free. Chọn subnet công khai, gán IPv4 công khai và thêm SSH public key của bạn khi tạo VM. [Oracle Cloud Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- Trỏ DNS của `blog.example.com` về IP công khai của VM. Thay tên miền ví dụ bằng tên miền của bạn trong các bước bên dưới.
- Cho phép TCP 80 và 443 ở firewall của VM và firewall của nhà cung cấp. GitHub-hosted runner cần kết nối được tới SSH TCP 22. Dùng xác thực khóa SSH. Cổng 3100 chỉ lắng nghe trên loopback của VM.
- Cài Docker Engine cùng Compose plugin và cài Caddy dưới dạng dịch vụ. Tài khoản deploy phải chạy được `docker compose` qua SSH. Quyền truy cập Docker daemon tương đương quyền quản trị máy, vì vậy hãy dùng VM dành riêng cho blog và khóa SSH dành riêng cho CI. [Docker Engine trên Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Cài Caddy](https://caddyserver.com/docs/install)

Đăng nhập VM bằng tài khoản deploy rồi tạo thư mục cho ứng dụng và dữ liệu. Image chạy bằng UID và GID `1000` để ghi vào thư mục SQLite.

```bash
sudo install -d -m 0750 -o "$USER" -g "$(id -gn)" /srv/jaden-blog
sudo install -d -m 0700 -o 1000 -g 1000 /srv/jaden-blog/data
docker compose version
docker info --format '{{.ServerVersion}}'
```

Nếu `docker info` báo thiếu quyền trên Docker socket, chạy `sudo usermod -aG docker "$USER"` rồi thoát SSH và đăng nhập lại trước khi kiểm tra. [Quyền Docker trên Linux](https://docs.docker.com/engine/install/linux-postinstall/)

Từ máy có repo, thay `ubuntu@blog.example.com` bằng tài khoản và host SSH của VM.

```powershell
scp deploy/compose.yaml ubuntu@blog.example.com:/srv/jaden-blog/compose.yaml
```

Trên VM, tạo `/srv/jaden-blog/cms.env` với quyền `600`. Dùng `openssl rand -hex 32` để sinh giá trị `CMS_ACCESS_KEY` rồi điền vào file trên VM.

```dotenv
CMS_ORIGIN=https://blog.example.com
CMS_ADMIN_USERNAME=admin
CMS_ACCESS_KEY=THAY_BANG_KHOA_NGAU_NHIEN
```

`CMS_ORIGIN` chỉ gồm giao thức và tên miền. Giữ file này trên VM. Compose tự đặt `CMS_DB_PATH=/data/posts.sqlite` trong container, tương ứng với `/srv/jaden-blog/data/posts.sqlite` trên VM.

Thêm cấu hình sau vào `/etc/caddy/Caddyfile`, sau đó kiểm tra cấu hình và nạp lại dịch vụ. Caddy giữ nguyên đường dẫn `/jaden-blog/` khi chuyển tiếp yêu cầu. [Caddy reverse proxy](https://caddyserver.com/docs/quick-starts/reverse-proxy)

```caddyfile
blog.example.com {
    reverse_proxy 127.0.0.1:3100
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

## 2. Kết nối GitHub Actions

1. Đưa các thay đổi của CMS và workflow lên `main`. Trong tab **Actions**, chọn **Run workflow** cho **Jaden Blog CMS CI/CD** trên `main` để tạo image GHCR đầu tiên. Có thể để bước deploy tắt trong khi chuẩn bị VM.
2. Tạo một khóa SSH Ed25519 riêng cho Actions, không đặt passphrase để workflow chạy tự động. Thêm public key vào `~/.ssh/authorized_keys` của tài khoản deploy. Trên GitHub, tạo environment **`cms-production`** tại **Settings → Environments** và điền bốn secret bên dưới. [Quản lý GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
3. Nếu package GHCR là private, đăng nhập GHCR **trên VM bằng chính tài khoản deploy**. Dùng `docker login ghcr.io -u GITHUB_USERNAME` và nhập PAT classic có `read:packages` và quyền đọc package. Nếu muốn dùng image công khai, đổi visibility của package trên GitHub. Image lấy mã nguồn và Markdown công khai trong repo khi build, còn DB và thông tin đăng nhập được cung cấp ở runtime. [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
4. Trong **Settings → Secrets and variables → Actions → Variables**, tạo **repository variable** `CMS_DEPLOY_ENABLED` với giá trị `true`. Mở workflow trong tab **Actions**, chọn **Run workflow** trên nhánh `main` để deploy lần đầu. Các lần push `main` tiếp theo sẽ tự deploy sau khi kiểm tra thành công.

Ví dụ tạo khóa từ PowerShell khi thư mục `.ssh` đã có sẵn:

```powershell
ssh-keygen -t ed25519 -C 'jaden-cms-actions' -f "$env:USERPROFILE/.ssh/jaden-cms-actions"
```

| Environment secret | Giá trị |
| --- | --- |
| `CMS_SSH_HOST` | Tên máy hoặc IPv4 của VM, không có giao thức hay cổng |
| `CMS_SSH_USER` | Tài khoản Linux có quyền deploy |
| `CMS_SSH_KEY` | Toàn bộ private key riêng của Actions |
| `CMS_SSH_KNOWN_HOSTS` | Dòng `known_hosts` ghim khóa của VM |

Để tạo dòng `known_hosts`, đọc `/etc/ssh/ssh_host_ed25519_key.pub` từ console tin cậy của VM. Ghép đúng giá trị `CMS_SSH_HOST`, một khoảng trắng, rồi `ssh-ed25519` và phần public key. Ví dụ `blog.example.com ssh-ed25519 AAAA...`. Actions chỉ kết nối nếu máy chủ trình đúng khóa này.

## 3. Kiểm tra và cập nhật

- Mở `https://blog.example.com/jaden-blog/home/` và thử tìm một bài Markdown khi chưa đăng nhập.
- Mở `https://blog.example.com/jaden-blog/admin/`, đăng nhập và xuất bản thử. Mở bài bằng cửa sổ ẩn danh để kiểm tra kết quả tìm kiếm và URL trực tiếp.
- Khi sửa code hoặc Markdown trong repo, đưa thay đổi lên `main`. Khi viết bài trong CMS, nút **Publish** lưu trực tiếp vào SQLite và bài xuất hiện trên bản CMS. Bản GitHub Pages tiếp tục lấy Markdown từ repo.
- Khi thay đổi `deploy/compose.yaml`, chép lại file đó lên VM trước khi chạy workflow. Cấu hình Caddy và `cms.env` được quản lý trên VM.

Script deploy chờ health check đọc được dữ liệu công khai qua API trước khi ghi lại digest tại `/srv/jaden-blog/.release`. Nếu bản mới không lên được, script khởi động lại image đã chạy thành công trước đó. Mỗi lần thay container có thể gián đoạn ngắn. Rollback image giữ nguyên dữ liệu SQLite.

Nếu cần rollback chủ động về digest trong bản ghi của một workflow cũ, tạm đặt `CMS_DEPLOY_ENABLED=false` khi xử lý, rồi chạy từ Bash trên máy có repo và SSH.

```bash
ssh ubuntu@blog.example.com 'bash -s -- ghcr.io/owner/repo@sha256:DIGEST' < deploy/release.sh
```

## 4. Di chuyển dữ liệu và sao lưu

Nếu đã có bài viết trong SQLite local, tạo bản snapshot bằng lệnh `.backup` của SQLite. Trước lần deploy đầu, chuyển snapshot qua SSH và đặt nó thành `/srv/jaden-blog/data/posts.sqlite` với owner `1000:1000` và mode `600`. Nếu CMS trên VM đã chạy và có dữ liệu, hãy sao lưu dữ liệu VM trước khi lên kế hoạch khôi phục. [SQLite Online Backup API](https://www.sqlite.org/backup.html)

Để sao lưu VM đang chạy, cài SQLite CLI trên VM rồi dùng lệnh bên dưới. Giữ thêm một bản sao ở ngoài VM.

```bash
sudo install -d -m 0700 /var/backups/jaden-blog
sudo sqlite3 /srv/jaden-blog/data/posts.sqlite \
  ".backup '/var/backups/jaden-blog/posts-$(date -u +%Y%m%dT%H%M%SZ).sqlite'"
```
