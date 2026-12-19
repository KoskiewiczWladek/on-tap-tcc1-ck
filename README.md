# Ôn tập Toán Cuối Kì — Trắc nghiệm & Lý thuyết

Ứng dụng web tĩnh (pure static web app) hỗ trợ ôn tập Toán cuối kì với công thức toán học KaTeX, chế độ Thi thử, Luyện tập theo chủ đề, Lý thuyết & Ma trận đề thi, Lịch sử làm bài và xem ảnh slide gốc.

## Chạy trực tiếp trên máy (Local)

- Mở trực tiếp tệp `index.html` bằng trình duyệt bất kỳ (Chrome, Edge, Firefox, Safari).
- Ứng dụng sử dụng đường dẫn tương đối (`./styles.css`, `./app.js`, `./data/quiz-data.js`, `./slides/...`) nên hoạt động ổn định cả qua giao thức `file://` lẫn khi host trên GitHub Pages.

## Hướng dẫn đưa lên GitHub & bật GitHub Pages

1. **Khởi tạo Git và đẩy mã nguồn lên GitHub:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Toan cuoi ki quiz app"
   git branch -M main
   git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```

2. **Bật GitHub Pages:**
   - Truy cập repository trên GitHub.
   - Vào **Settings** -> **Pages**.
   - Tại mục **Build and deployment** -> **Source**, chọn **Deploy from a branch**.
   - Tại mục **Branch**, chọn nhánh `main` và thư mục `/ (root)`, sau đó nhấn **Save**.
   - Đợi 1–2 phút rồi truy cập đường dẫn `https://<ten-tai-khoan>.github.io/<ten-repo>/`.

> Tệp `.nojekyll` đã được thêm sẵn để GitHub Pages phục vụ nguyên vẹn toàn bộ tệp tĩnh mà không chạy Jekyll.
