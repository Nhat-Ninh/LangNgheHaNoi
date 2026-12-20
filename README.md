# Làng nghề Hà Nội

Cẩm nang du lịch 12 làng nghề quanh Hà Nội: đường đi từ vị trí của khách, đặt lịch trải nghiệm theo tài khoản, trợ lý AI Gemini, hộ chiếu điện tử bằng mã QR, lịch sự kiện (có chợ nón làng Chuông theo âm lịch), cộng đồng và bảng quản trị. Dựng từ bản demo "LÀNG KỂ" của nhóm 404 Brain (SE-Hackathon Challenge 2026), bản gốc lưu ở `legacy/original-demo.html`.

## Có gì trên trang

| Phần | Cách hoạt động |
|---|---|
| 12 làng, 6 ngôn ngữ | Dữ liệu và nguồn tham khảo từng làng nằm ở `public/data`, bản dịch ở `public/i18n`. Có thuyết minh bằng giọng đọc của trình duyệt. |
| Bản đồ và đường đi | Trang xin quyền vị trí, xếp làng từ gần đến xa và vẽ đường đi. Có khóa Google Maps thì dùng Google Maps JS + Directions; không có khóa thì nhúng Google Maps chỉ đường, kèm tính quãng đường bằng OpenStreetMap (OSRM). Nếu khách từ chối vị trí, vẫn chọn được điểm xuất phát có sẵn. Vị trí chỉ xử lý trên máy khách, không gửi về máy chủ. |
| Đăng ký, đăng nhập | Form tên đăng nhập hoặc nút Đăng nhập bằng Google. Mật khẩu băm scrypt, phiên là cookie HttpOnly. |
| Đặt lịch | Gắn với tài khoản khách, kiểm tra số chỗ còn lại ngay trong cơ sở dữ liệu (không đặt vượt sức chứa). Khách xem và hủy ở mục Hộ chiếu; admin xem tất cả, xác nhận hoặc từ chối kèm lời nhắn. |
| Trợ lý AI | Gọi Gemini ở máy chủ (khóa không lộ ra trình duyệt), có function calling để mở form đặt lịch, mở chi tiết làng, mở đường đi. Chưa có khóa thì tự chuyển sang trợ lý quy tắc chạy trên trang. |
| Hộ chiếu | Quét ảnh mã QR của cơ sở (đọc ngay trên máy) hoặc nhập mã để nhận dấu. 5 dấu: voucher, 10 dấu: quà. |
| Quản trị | Tổng quan, lịch đặt, người dùng, sửa hồ sơ, ảnh bìa, giá, sản phẩm từng làng, hộp thư câu hỏi và đánh giá, sự kiện, mã QR để in. |

## Triển khai lên Vercel (miễn phí)

1. Vào [vercel.com/new](https://vercel.com/new), chọn **Import Git Repository** và chọn `Nhat-Ninh/LangNgheHaNoi`. Giữ nguyên mọi cấu hình (Framework: Other), bấm Deploy.
2. **Cơ sở dữ liệu**: trong dự án chọn Storage, Marketplace, **Neon** (Postgres, gói Free). Tích hợp tự thêm biến `DATABASE_URL`. Bảng tự tạo ở lần gọi API đầu tiên, không cần chạy lệnh nào.
3. Vào Settings, Environment Variables, thêm các biến dưới đây rồi bấm Redeploy.

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `DATABASE_URL` | Có | Tự có khi cài Neon. |
| `SESSION_SECRET` | Nên có | Chuỗi ngẫu nhiên dài, ví dụ `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `ADMIN_PASSWORD` | **Nên có** | Tài khoản `admin` mặc định có mật khẩu `admin` theo yêu cầu ban đầu. Ai biết địa chỉ trang cũng đoán được, nên hãy đặt biến này (hoặc đổi mật khẩu ở mục Người dùng) trước khi chia sẻ link. |
| `GEMINI_API_KEY` | Muốn dùng AI | Khóa miễn phí tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey), đăng nhập bằng tài khoản Google. |
| `GOOGLE_MAPS_API_KEY` | Muốn bản đồ Google đầy đủ | Google Cloud Console: bật **Maps JavaScript API** và **Directions API**, tạo API key, giới hạn theo HTTP referrer là tên miền Vercel của bạn. Google yêu cầu gắn tài khoản thanh toán nhưng có hạn mức miễn phí hằng tháng. |
| `GOOGLE_CLIENT_ID` | Muốn nút Google | Google Cloud Console, APIs & Services, Credentials, tạo OAuth client loại **Web application**, thêm tên miền Vercel vào *Authorized JavaScript origins*. |

Không có `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY` hay `GOOGLE_CLIENT_ID` thì trang vẫn chạy: trợ lý dùng chế độ ngoại tuyến, bản đồ dùng khung nhúng, nút Google ẩn đi.

Vercel gói Hobby giới hạn 12 hàm, nên toàn bộ API gộp trong một hàm `api/[...path].js`. Phần giao diện là tệp tĩnh, không cần bước build.

## Chạy trên máy

Cần Node 20 trở lên.

```powershell
npm install
npm run dev
```

Mở http://localhost:3000. Không có `DATABASE_URL` thì trang tự dùng cơ sở dữ liệu cục bộ (PGlite) trong `.data/`. Muốn thử Gemini hoặc Google Maps, sao chép `.env.example` thành `.env.local` và điền khóa. Kiểm thử API đầu cuối (cần `npm run dev` đang chạy):

```powershell
npm test
```

## Ảnh và nguồn dữ liệu

- **Pinterest**: Pinterest không cho nhúng hay lấy ảnh hàng loạt (điều khoản dịch vụ) và ảnh trên đó thuộc về từng tác giả, nên trang không nhúng ảnh Pinterest. Thay vào đó mỗi làng có nút mở thẳng kết quả tìm trên Pinterest và Google Hình ảnh.
- **Ảnh trên trang** lấy từ Wikimedia Commons theo giấy phép tự do (CC BY-SA, CC0…). Mỗi ảnh hiện tên tác giả, giấy phép và link trang gốc, danh sách đầy đủ ở mục Ảnh thực tế. Tệp đã nén WebP, tổng khoảng 1 MB, nằm ở `public/img`; thông tin ghi công ở `public/data/photos.json`.
- Hiện **6/12 làng có ảnh** (Bát Tràng, Vạn Phúc, Quảng Phú Cầu, Phú Vinh, Hạ Thái, Chuyên Mỹ); Hạ Thái và Chuyên Mỹ là ảnh minh họa nghề chụp ở xưởng khác tại Hà Nội và được ghi rõ như vậy. Sáu làng còn lại (Sơn Đồng, Chàng Sơn, Thạch Xá, Kiêu Kỵ, Đa Sỹ, Chuông) chưa tìm được ảnh tự do chụp đúng làng nên đang dùng tranh vẽ. Quản trị viên có thể tải ảnh của mình lên làm ảnh bìa ở mục *Làng, giá, sản phẩm*; chỉ tải ảnh bạn có quyền dùng.
- Thông tin từng làng, tên đơn vị hành chính sau 01/7/2025, giá sản phẩm và nơi mua đều có link nguồn ngay trên trang. Giá trải nghiệm trong `public/data/workshops.json` là **giá dự kiến** do nhóm đề xuất (đánh dấu "dự kiến" trên trang) cho tới khi cơ sở nhập giá thật.

## Cấu trúc

```
api/[...path].js     một hàm serverless cho toàn bộ /api
lib/                 CSDL, xác thực, các nhóm route (auth, data, admin, ai)
public/              giao diện tĩnh (index.html, css, js ES module, data, i18n, img)
scripts/             dev server, kiểm thử, và công cụ lấy ảnh/dữ liệu từ bản gốc
legacy/              bản demo HTML gốc
```

Công cụ ở `scripts/` (tìm và nén ảnh) cần thêm `npm install sharp --no-save`.
