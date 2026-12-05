# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM

26/10/2026 — **Yêu cầu bảng dữ liệu:** cột có input/textarea/select sắp xếp theo giá trị hiện tại, đúng kiểu số/ngày; giữ số điện thoại như chuỗi. Tiêu đề căn giữa, nội dung ô giữ cách căn hiện có. Chu kỳ sort tăng dần → giảm dần → thứ tự ban đầu; bảng phân trang sắp xếp toàn bộ danh sách đã lọc, giữ các ngoại lệ chủ đích tắt sort.

23/10/2026 — Kiểm tra giá bán (Invoice Price Audit) đã hoàn thiện và push 2 remote GitHub (`origin`, `tks_web`): chuẩn hóa danh sách 10 khách bao cước HN sang tên KiotViet mới (giữ dấu), đọc bậc giá theo chiếc (`CT`, `lẻ`) trực tiếp, khóa 4 mức giá Vừa - Lớn - VIP - Cắt lỗ, email 'mới' tính khách Lớn. Gộp PR #16 (Vat Draft paste codes) và PR #17 (Vat Request no hscroll).

22/10/2026 — Danh sách nhân sự: Quản lý xem/sửa Số bảo hiểm sau Vân tay dưới dạng text tự do, xuất Excel kèm ID và nhập lại chỉ cập nhật Số bảo hiểm sau khi kiểm tra ID, trùng giá trị, cơ sở; không áp mẫu định dạng số.

*(Software Requirements Specification – SRS)*

**HỆ THỐNG DASHBOARD NỘI BỘ — TOKOSI**

| **Thông tin**      | **Nội dung**                                               |
|--------------------|------------------------------------------------------------|
| Tên dự án          | Hệ thống Dashboard nội bộ TOKOSI                           |
| Phiên bản          | 3.0                                                        |
| Ngày tạo           | 27/07/2026                                                 |
| Ngày cập nhật      | 02/11/2026                                                 |
| Tài liệu liên quan | BRD v2.2 · BPMN v3.0 · Implementation Plan (cập nhật 05/10/2026) · CSNS-NP-01 (Chính sách nghỉ phép) · `server/db/SCHEMA.md` · Design System MASTER (mục 7 — ràng buộc hiệu năng) |
| Trạng thái         | Nội dung nền rà soát tại HEAD `11751c4` (05/10); FR-15 Sổ quỹ bổ sung và kiểm chứng 06/10. Migration `0033` đã áp thành công lên Supabase DB. Deploy production còn chờ. Số kiểm thử 1.704/1.701/0/3 là mốc lịch sử 05/10. |

> **Ghi chú v3.0 (05/10/2026):** viết lại để khớp code hiện tại. Đã loại các mô tả thuộc thời Apps Script/Google Sheets (schema 9 tab, `Trả NCC` trên Sheets, webhook qua Apps Script, API vận chuyển `/api/shipment/orders`, `/api/hr/leave/*`, `/api/auth/request-reset-otp`…) vì không còn tồn tại; cập nhật theo mô hình "Cả hai" là bộ lọc xem, Báo cáo tổng hợp tải theo tab, bộ lọc Từ–Đến theo từng bảng, Vòng đời đơn hàng hợp nhất đơn KiotViet, Vị trí hàng, khóa tự đăng ký, ID Telegram do Quản lý quản lý, bot Telegram cho quản lý. Tên file giữ `…_GoogleSheets.md` vì lý do lịch sử.

# 1. Giới thiệu

## 1.1. Mục đích

Tài liệu đặc tả yêu cầu chức năng và phi chức năng của Dashboard TOKOSI, làm cơ sở cho thiết kế, xây dựng, kiểm thử và bảo trì. Cụ thể hóa các yêu cầu trong BRD v2.2 thành đặc tả có thể kiểm chứng với code.

## 1.2. Phạm vi hệ thống

Web Application nội bộ gồm:

1. **Engine đồng bộ KiotViet (Node.js):** `server/kiotvietSync/` polling KiotViet API cho hai cơ sở, nạp dữ liệu bán hàng vào Supabase PostgreSQL; webhook KiotViet chỉ được lưu thô.
2. **Web Server (Node.js/Express) + frontend HTML tĩnh:** xác thực JWT, phân quyền theo tính năng, tính KPI/bảng/biểu đồ, xuất Excel/HTML, SSE, bot Telegram quản lý nghỉ phép. Đọc dữ liệu KiotViet, tài khoản, nhân sự, nghỉ phép, công nợ CN1/CN3/CN7, Trả NCC từ Postgres; đọc Google Sheets cho **Bảng Công nợ**, **Vòng đời đơn hàng** (kèm ghi tab `Lịch sử cập nhật`), **Vị trí hàng** và **Báo cáo Marketing**.

## 1.3. Định nghĩa & thuật ngữ

| **Thuật ngữ**           | **Giải thích**                                                                        |
|-------------------------|---------------------------------------------------------------------------------------|
| Dashboard / Báo cáo tổng hợp | Trang `/reports/` gồm 6 tab: Tổng quan, Hàng hóa (Báo cáo hàng hóa + Dự kiến hàng về + Tăng trưởng mã hàng), Hóa đơn, Khách hàng (tăng trưởng Sale/Khách theo tháng, FR-16; trước đây là tab Báo cáo kinh doanh), Quản lý công nợ, Báo cáo Marketing (FR-17). |
| Doanh số tháng (Báo cáo kinh doanh) | Σ tổng tiền hóa đơn `Hoàn thành` trong tháng − Σ tổng tiền phiếu trả `Đã trả` trong tháng, gộp HN + SG (FR-16.2). |
| KPI Card                | Thẻ hiển thị 1 chỉ số tổng hợp.                                                        |
| CN1 / CN3 / CN7         | Khách hàng có hoạt động công nợ trong 1/3/7 ngày gần nhất (trước đây HN1/HN3/HN7), bảng `customer_debt_activity_periods`. |
| Cơ sở vật lý            | `Hà Nội` hoặc `Sài Gòn` — giá trị duy nhất được lưu vào cột nghiệp vụ (`branch` = `hanoi`/`saigon`). |
| `Cả hai` (BRANCH_BOTH)  | Lựa chọn **phạm vi xem** trên thanh điều hướng, không phải cơ sở thứ ba; `resolveBranchScope('Cả hai')` quy về hai cơ sở vật lý trước mọi truy vấn. |
| Cơ sở mặc định          | `app_users.co_so` (`hanoi`/`saigon`/`both`/rỗng = Cả hai): chỉ là cơ sở chọn sẵn lúc đăng nhập, **không** giới hạn quyền xem. |
| Chữ ký cảnh báo         | SHA-256 của loại cảnh báo và số nợ hiện tại; vô hiệu trạng thái kết thúc của công nợ khi khoản nợ đổi. |
| Quyền tính năng         | Khóa trong `server/auth/featureRegistry.js` (vd `reports.overview`, `shipment.lifecycle`); mặc định theo vai trò, Quản lý ghi đè từng tài khoản (`app_users.feature_permissions`). |
| Service Account         | Tài khoản dịch vụ Google để backend đọc/ghi các workbook Google Sheets còn dùng.        |
| Rollup                  | Bảng tổng hợp theo ngày (`daily_invoice_summary`, `daily_product_sales`, `product_first_purchase`) làm mới định kỳ. |
| Phiếu tạm               | Trạng thái đơn đặt hàng KiotViet đang giữ hàng cho khách (`raw->>'statusValue' = 'Phiếu tạm'`). |
| Tồn có thể bán          | Tồn thực tế − Đặt hàng Phiếu tạm (không kẹp về 0; không cộng Hàng đang vận chuyển).   |
| Hàng đang vận chuyển    | Số lượng trong phiếu **Đặt hàng nhập** (`order_suppliers`) trạng thái "Đã xác nhận NCC" của Kiot Sài Gòn. |
| OTP                     | Mã dùng một lần 6 số (hiệu lực 5 phút) để khôi phục mật khẩu / xác minh thay đổi liên hệ. |
| HR Leave                | Phân hệ đơn nghỉ phép (bảng `hr_leave_requests`) theo chính sách CSNS-NP-01.           |
| SSE                     | Server-Sent Events: `/api/dashboard/events` (báo dữ liệu mới) và `/api/hr/leave-requests/stream` (nghỉ phép). |

## 1.4. Tài liệu tham khảo

- BRD v2.2, BPMN v3.0, `server/db/SCHEMA.md`, `server/README.md`, `README.md`.
- CSNS-NP-01 — Quy định & Chính sách quản lý nghỉ phép nhân sự.
- `server/kiotviet/API_ENDPOINTS.md` — tham số KiotViet Public API đã kiểm chứng.
- `docs/telegram-manager-leave-setup.md` (`docs/stock-locations-setup.md` của module Vị trí hàng cũ đã xóa 30/10/2026).
- Supabase PostgreSQL, Google Sheets API v4, KiotViet Public API Documentation.

# 2. Mô tả tổng quan hệ thống

## 2.1. Kiến trúc tổng quan

```
KiotViet Public API
    |  polling REST (nguồn dữ liệu)            webhook POST (chỉ lưu thô)
    v                                          v
Node.js Sync Engine (server/kiotvietSync/)    server/kiotviet/webhookEventQueue.js -> webhook_events_raw
    ├── scheduler.js / syncDriver.js : nhóm fast 7 phút, nhóm slow 20 phút, checkpoint theo (branch, entity)
    ├── dashboardRollupRefresh.js    : rollup nóng 7 ngày sau mỗi lượt fast; rollup đầy đủ 400 ngày mỗi 30 phút
    ├── customerDebtReportRefresh.js : CN1/CN3/CN7 mỗi 5 phút
    ├── productReportRefresh.js      : product_report + product_report_customers, 1 lần/đêm
    ├── productReportIncremental.js  : lam moi tang dan product_report (ghi khac biet) sau moi sync fast khi REPORTS_INCREMENTAL_ENABLED
    ├── customerInvoiceLinesRefresh.js : customer_invoice_lines_90d, 1 lần/đêm sau 00:10 VN (+ lượt tăng dần sau mỗi sync fast khi REPORTS_INCREMENTAL_ENABLED)
    └── inventoryValueSnapshot.js    : inventory_value_snapshots, chụp 23:59 VN
    |
    v
Supabase PostgreSQL
    ├── KiotViet: categories, products, customers, staff, invoices(+details, payments), orders(+details),
    │             returns(+details), purchases(+details), order_suppliers(+details), cash_flows
    ├── Tổng hợp: daily_invoice_summary, daily_product_sales, product_first_purchase, customer_debt_activity_periods,
    │             product_report, product_report_customers, customer_invoice_lines_90d(+_state), inventory_value_snapshots
    ├── Nghiệp vụ: app_users, hr_employees, debt_collection_statuses, supplier_return_imports, hr_rule_documents
    ├── Nghỉ phép/Telegram: hr_leave_requests, hr_telegram_links, hr_telegram_sessions, hr_leave_change_events,
    │             hr_leave_manager_messages, hr_manager_telegram_sessions/_updates/_state
    └── Kỹ thuật: webhook_events_raw, sync_checkpoints, backfill_progress, schema_migrations

Google Sheets (service account)
    ├── Bảng Công nợ (DEBT_MANAGEMENT_SPREADSHEET_ID)         : chỉ đọc
    ├── Vòng đời đơn hàng (ORDER_LIFECYCLE_SPREADSHEET_ID)    : đọc DonHang_HN/SG/MienNam, GHI tab `Lịch sử cập nhật`
    ├── CÂN ĐO (STOCK_LOCATIONS_SPREADSHEET_ID — tên biến di sản, hoặc SHIPPING_MEASURE_SPREADSHEET_ID) : chỉ đọc sheet `CÂN ĐO` bằng job nền `sheetSnapshots` (5 phút) vào `shipping_measures`; web không gọi Google mỗi request. Hai sheet `Vị trí HN`/`Vị trí SG` không còn được đọc (module Vị trí hàng cũ đã gỡ 30/10/2026; Vị trí hàng nay nằm trong Postgres `stock_positions`)
    └── Marketing (TRỰC PAGE, SĐT, ADS; MARKETING_*_SPREADSHEET_ID): chỉ đọc; riêng ADS được job nền chép vào `marketing_ads_costs` mỗi 30 phút (FR-17.9)
    (Workbook HR và tab `Trả NCC` không còn được đọc)

File JSON cục bộ: server/data/notifications.json (chuông thông báo), server/data/roleChangeRequests.json (yêu cầu đổi vai trò)

Backend Express (server/): index.js · routes.js · config.js · auth/ · branch/ · dashboard/ · hr/ · shipment/ · stockPositions/
    · notifications/ · telegram/ · sheets/ · lib/ · db/
    REST: /api/auth/*, /api/admin/*, /api/role-requests/*, /api/branch, /api/dashboard(+/events), /api/customer-*,
          /api/product-report*, /api/inventory-value-history, /api/invoice-detail, /api/export*, /api/products/*,
          /api/debt-management/status, /api/shipment/lifecycle/*, /api/stock-positions/*, /api/hr/*, /api/notifications/*,
          /api/internal/kiotviet-sync/status, /api/kiotviet/webhook/:secret, /api/telegram/manager-leave/webhook, /health, /api/debug
    |
    v
Frontend (server/public/): index.html (Báo cáo tổng hợp, phục vụ ở /reports/ và /), account/, humanresources/, shipment/lifecycle/,
    vt-positions/, login/, register/, 404.html, shared/ (shared-nav.js, shared.css, dateInput.js…), js/ (pagination.js, table-explorer.js), vendor/ (Chart.js, html2pdf)
```

## 2.2. Stack công nghệ thực tế

### Backend
- **Runtime:** Node.js 22.x (`engines`), Express 4.
- **Dependencies:** `pg`, `googleapis`, `google-auth-library`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `compression`, `multer`, `exceljs` (xuất), `xlsx` (đọc file Trả NCC upload), `nodemailer` (OTP). Dev: `dotenv`, `jsdom`, `@electric-sql/pglite`.
- **Entry point:** `server/index.js` (`npm start` dùng `--max-old-space-size=1536`).
- **Testing:** `node:test` + `node:assert/strict`, 177 file test, `npm test` trong `server/`; frontend được kiểm thử bằng JSDOM.
- **Lưu ý trạng thái trong tiến trình:** OTP, bộ đếm đăng nhập sai, job đứt hàng, SSE, hàng đợi webhook là **bộ nhớ tiến trình** ⇒ chỉ chạy **một instance**.

### Frontend
- HTML5/CSS3/JavaScript thuần (không React/Tailwind/TypeScript, không bước build), Chart.js vendor cục bộ (`server/public/vendor/chart.umd.min.js`), `pagination.js`, `table-explorer.js`.
- Điều hướng dùng chung `shared/shared-nav.js` (sidebar theo quyền, chuông thông báo, lịch nghỉ phép, hồ sơ cá nhân, đổi cơ sở, theme sáng/tối).

### Dữ liệu & Caching
- **Nguồn chính:** Supabase PostgreSQL (`SUPABASE_DB_URL`; pool `PG_POOL_MAX`, mặc định 7).
- **Cache báo cáo:** cache bảng nguồn theo từng bảng (TTL 90 giây, tối đa stale 10 phút) + cache kết quả theo (cơ sở, tab, bộ lọc của tab) TTL 90 giây; nạp sẵn lúc khởi động (`DASHBOARD_PREWARM`). Cache đơn Kiot của Vòng đời đơn hàng 2 phút (stale-while-revalidate). Vị trí hàng không cache giá trị.
- **Xác thực Google:** `GOOGLE_SERVICE_ACCOUNT_JSON`.

### Hạ tầng & triển khai
- Render.com (Web Service) `tokosi.onrender.com`; deploy từ branch `main`; biến môi trường cấu hình trên Render; cookie `tks_auth` `secure` khi `NODE_ENV=production`.

## 2.3. Đối tượng người dùng

| **Vai trò**  | **Mô tả**                                                              |
|--------------|------------------------------------------------------------------------|
| Quản lý      | Toàn quyền mặc định: báo cáo (kể cả xuất file, sửa công nợ), vòng đời đơn hàng (kể cả xuất, ghi đè), nhân sự (duyệt nghỉ, tải quy định), tài khoản/phân quyền, trạng thái đồng bộ. **Quản lý cấp cao** = tài khoản admin cứng. |
| Trợ lý       | 6 tab báo cáo + xuất Excel + sửa trạng thái công nợ; vòng đời đơn hàng (xem, tra cứu, lịch sử); nhân sự (xem). Không "Tính lại tháng" của tab Khách hàng. |
| Nhân viên sale | 6 tab báo cáo (xem), vòng đời đơn hàng (xem), nhân sự (xem). Không xuất báo cáo, không sửa công nợ. |
| Kế toán, Trưởng kho, Lái xe | Vòng đời đơn hàng (xem/tra cứu/lịch sử), nhân sự (xem), vị trí hàng (VT Hà Nội/Sài Gòn: xem + xuất Excel). Không có tab báo cáo mặc định. |
| Nhân viên kho / marketing / mua hàng | Nhân sự (xem), vị trí hàng (xem + xuất Excel); **không** có Vòng đời đơn hàng. |
| Khách        | Chỉ trang Tài khoản/hồ sơ; không vào báo cáo, vòng đời đơn hàng, nhân sự; **được xem + xuất Excel VT Hà Nội/Sài Gòn** (từ 30/10/2026, theo phạm vi cơ sở cookie), không sửa/import/xóa lịch sử. |
| IT Admin     | Cấu hình biến môi trường Render, migration, webhook KiotViet, bot Telegram.   |

Quyền mặc định ở trên tính từ `featureRegistry.js`; Quản lý có thể cấp thêm/rút từng quyền cho từng tài khoản tại `/account/#users`.

## 2.4. Giả định & phụ thuộc

- Schema Postgres đã thiết kế đến migration `0044` (0001–0044; bao gồm `0036`–`0037` Báo cáo kinh doanh, `0038`–`0042` Nhân sự/Nghỉ phép/Audit log, `0043` thông báo ngày lễ/sinh nhật và `0044` `purchases.raw_hash` giảm egress Supabase).
- Service account Google: Viewer trên workbook CÂN ĐO (`STOCK_LOCATIONS_SPREADSHEET_ID`) và 3 workbook Marketing; Editor trên workbook Vòng đời đơn hàng.
- Scheduler chạy liên tục (`KIOTVIET_SYNC_ENABLED=true`); webhook KiotViet trỏ về `/api/kiotviet/webhook/<secret>`.
- Bot xin nghỉ của nhân viên chạy **ngoài repo** và ghi trực tiếp vào Postgres.

## 2.5. Định hướng kiến trúc mở rộng

- Giữ mô-đun theo miền (`dashboard`, `auth`, `hr`, `shipment`, `stockPositions`, `telegram`).
- Thêm quyền/trang mới: sửa `featureRegistry.js` (+ `PAGE_FEATURES`, menu `shared-nav.js`, guard route) và test tương ứng.
- Thay đổi schema bằng migration mới; không sửa migration đã áp.

# 3. Yêu cầu chức năng (Functional Requirements)

## 3.1. FR-01: Nguồn dữ liệu & caching

| **Mã**  | **Mô tả**                                                                                                                        | **Ưu tiên** | **Trạng thái** |
|---------|----------------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-01.1 | Dữ liệu KiotViet của dashboard đọc từ Postgres qua `dashboardPgReader.js` (7 bảng nguồn dạng "sheet": Nhóm hàng, Hàng hóa, Hóa đơn, Chi tiết hóa đơn, Đặt hàng, Trả hàng, Khách hàng) và các bảng rollup; không đọc Google Sheets. | Cao | Hoàn thành |
| FR-01.2 | Google Sheets dùng cho Bảng Công nợ (chỉ đọc), Vòng đời đơn hàng (đọc + ghi `Lịch sử cập nhật`), sheet CÂN ĐO và Báo cáo Marketing (chỉ đọc), xác thực bằng Service Account JSON. | Cao | Hoàn thành |
| FR-01.3 | Mọi ID workbook và `GOOGLE_SERVICE_ACCOUNT_JSON` đọc từ biến môi trường; thiếu ID workbook chỉ tắt tính năng tương ứng (503), không làm sập server. | Cao | Hoàn thành |
| FR-01.4 | Thông tin xác thực KiotViet (`KIOTVIET_CLIENT_ID/SECRET/RETAILER`, hậu tố `_SG`) đọc từ biến môi trường; không hard-code. | Cao | Hoàn thành |
| FR-01.5 | Lỗi đọc dữ liệu trả HTTP 500 kèm `detail`; log chi tiết phía server. Lỗi workbook công nợ chỉ làm `debtManagement.available = false`. | Cao | Hoàn thành |
| FR-01.6 | Cache theo từng bảng nguồn (TTL 90 giây, stale tối đa 10 phút) và cache kết quả theo (cơ sở, tab, bộ lọc của tab); đổi bộ lọc của tab khác không làm mất cache của tab này. | Cao | Hoàn thành |
| FR-01.7 | Nạp sẵn cache nguồn lúc khởi động (tuần tự từng cơ sở, lỗi chỉ log) để người dùng đầu tiên sau restart không chờ; tắt bằng `DASHBOARD_PREWARM=false`. | Trung bình | Hoàn thành |
| FR-01.8 | Workbook công nợ: Hà Nội → `Công nợ HN`, Sài Gòn → `Công nợ SG`; service account chỉ cần Viewer. | Cao | Hoàn thành |
| FR-01.9 | Cột TIMESTAMPTZ của KiotViet lưu "giờ treo tường VN mang nhãn UTC"; mốc lọc ngày so sánh trực tiếp cột gốc (không bọc `AT TIME ZONE`) để dùng index ngày (migration `0021`). | Cao | Hoàn thành |

## 3.2. FR-02: KPI

| **Mã**  | **Mô tả**                                                                                                                              | **Ưu tiên** | **Trạng thái** |
|---------|----------------------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-02.1 | **Đã gỡ 2026-10-05:** KPI "hôm nay" (`kpi.revenueToday`, `invoicesToday`, `cancelledToday`) không còn được tính/trả; dashboard chỉ hiện số liệu trong kỳ ở FR-02.2. | — | Đã gỡ |
| FR-02.2 | Mục "Xu hướng" của tab Tổng quan có 3 thẻ trong kỳ lọc: **Doanh thu thực tế** (hóa đơn hoàn thành trừ tiền phiếu trả `Đã trả` theo ngày trả), số hóa đơn hoàn thành, số hóa đơn hủy. | Cao | Hoàn thành |
| FR-02.3 | KPI hàng hóa/khách hàng của `/api/dashboard` (tổng mã, mã có hàng, giá trị tồn, tổng khách, tổng nợ…) **đã gỡ 16/10/2026** cùng các mục cũ của tab Hàng hóa; `kpi` luôn là `{}`. Giá trị tồn kho theo ngày vẫn có ở Tổng quan (bản chụp 23:59). | Cao | Đã gỡ |
| FR-02.4 | KPI khách hàng: tổng khách, số khách có công nợ, tổng công nợ. | Cao | Hoàn thành |
| FR-02.5 | Tab Hóa đơn hiển thị 4 thẻ trong kỳ: Số giao dịch, Doanh thu, Giảm giá, Thực thu. Thẻ "Đặt hàng đang chờ" đã bỏ 2026-10-01 (đơn Phiếu tạm theo dõi ở Vòng đời đơn hàng, FR-14); thẻ Trả hàng (`invoices.returnsCount`/`totalReturns`) đã gỡ khỏi payload 2026-10-05 nên tab Hóa đơn không còn đọc bảng Trả hàng (doanh thu trừ trả hàng lấy từ rollup `daily_invoice_summary`). | Cao | Hoàn thành |
| FR-02.6 | KPI nhà cung cấp / nhập hàng của Báo cáo tổng hợp **đã gỡ** cùng tab Nhà cung cấp (2026-09-30, migration `0026`); `purchases` chỉ còn phục vụ kiểm tra đứt hàng và "Hàng mới nhập". | — | Đã gỡ |
| FR-02.7 | Tab Quản lý công nợ có 4 KPI riêng (xem FR-11.5). Mỗi mục lớn của các tab có chỉ số then chốt riêng ở đầu mục và tính theo bộ lọc Từ–Đến của chính bảng. | Cao | Hoàn thành |

## 3.3. FR-03: Biểu đồ & bảng chi tiết (theo tab)

| **Mã**  | **Mô tả**                                                                                                                                          | **Ưu tiên** | **Trạng thái** |
|---------|----------------------------------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-03.1 | **Tổng quan mục 1 Xu hướng:** biểu đồ "Doanh thu thực tế theo ngày" (`revenueByDay`) và biểu đồ cột chồng "Giá trị tồn kho theo ngày" (HN + SG; chọn 1 cơ sở thì 1 màu) từ `inventory_value_snapshots` qua `GET /api/inventory-value-history`, bộ lọc Từ–Đến riêng, mặc định 7 ngày; ngày trước 30/09/2026 không có số liệu. | Cao | Hoàn thành |
| FR-03.2 | **Khách hàng mục 1 Báo cáo doanh thu theo khách (chuyển từ Tổng quan mục 2, 16/10/2026):** tìm khách (`/api/customer-suggest`), doanh thu 90 ngày gần nhất theo sản phẩm (`/api/customer-product-revenue`, nguồn `customer_invoice_lines_90d`, đã trừ hàng trả, cửa sổ kết thúc hôm qua), biểu đồ + bảng chi tiết sản phẩm. | Cao | Hoàn thành |
| FR-03.3 | **Tab Hàng hóa mục 1 Báo cáo hàng hóa** (chuyển từ Tổng quan ngày 16/10/2026; quyền `reports.products`): bảng gộp hai cơ sở từ `product_report` (`GET /api/product-report`), **34 cột theo thứ tự sheet BC CHUNG (từ 19/10/2026)**: Mã sản phẩm, Tên sản phẩm, Giá trị có bán HN, SL bán 30 ngày HN, Tồn thực HN, Có bán HN, Điều chuyển SG, Tồn thực SG, Có bán SG, SL bán 30 ngày SG, Giá trị có bán SG, Tổng tồn thực + ĐC, Tổng có bán + ĐC, SL bán 30 ngày, Đứt HN, Đứt SG, Đã bốc, Chưa bốc, Ngày cần đặt, Ngày SG + ĐC, Ngày HN, Ngày 2 miền, DS 90 ngày, SL khách bán, SL đơn 90 ngày, SL đơn 30 ngày, Tăng trưởng, DS khách lớn nhất, Khách lớn nhất, Tỉ trọng khách lớn nhất, Đơn giá HN, Đơn giá SG, Mô tả HN, Mô tả SG (12 cột mới: Giá trị có bán HN/SG, SL bán 30 ngày HN/SG, Đứt HN/SG, Ngày SG + ĐC, Ngày HN, Ngày 2 miền, SL đơn 90/30 ngày, Tăng trưởng; DS khách lớn nhất được đưa vào giao diện; Đơn giá HN/SG dời xuống cuối bảng, là "giá vốn" của BC CHUNG). Có bán HN/SG = tồn thực − phiếu tạm của từng cơ sở; Mô tả HN/SG = Mô tả sản phẩm KiotViet; Ngày cần đặt = (Tổng có bán + Chưa bốc + Đã bốc) × 30 ÷ SL bán 30 ngày. Cột suy ra (tính khi đọc, mẫu số ≤ 0 hoặc thiếu → trống): Giá trị có bán = Có bán × Đơn giá cùng cơ sở; Ngày HN = Có bán HN ÷ SL bán 30 ngày HN × 30; Ngày SG + ĐC = (Điều chuyển SG + Có bán SG) ÷ SL bán 30 ngày SG × 30; Ngày 2 miền = Tổng có bán + ĐC ÷ SL bán 30 ngày (tổng) × 30; Tăng trưởng = SL đơn 30 ngày × 3 ÷ SL đơn 90 ngày − 1. SL đơn = số hóa đơn không hủy (cả hai cơ sở) chứa mã hàng. Đứt HN/SG = tổng số ngày đứt hàng trong 30 ngày gần nhất theo lần chạy "Quét đứt hàng 30 ngày" gần nhất (FR-03.12), mặc định 0, không có lịch tự chạy. Giá trị có bán HN/SG và Đơn giá HN/SG chỉ Quản lý/Trợ lý (quyền `reports.products.price`) ở API, giao diện và Excel/HTML. Khung nhìn mặc định: 12 cột mới và DS khách lớn nhất ẨN ở cả khung Sale lẫn Quản lý; phần còn lại giữ như cũ (Nhân viên sale hiện Mã, Tên, Tồn thực/Có bán từng cơ sở, Điều chuyển SG, Đã bốc, Chưa bốc, DS 90 ngày, Mô tả HN/SG; vai trò khác ẩn Tồn thực/Có bán từng cơ sở, Điều chuyển SG, Mô tả HN/SG và Khách lớn nhất; đổi được bằng "Cột hiển thị"). Bấm dòng mở hộp chi tiết: Doanh số theo khách 90 ngày (từ 21/10/2026 mục Hàng dự kiến chuyển sang bảng Dự kiến hàng về, xem FR-03.5B) (bảng Khách hàng + biểu đồ tròn, `product_report_customers`, `GET /api/product-report/customers?code=`); bấm số Chưa bốc/Đã bốc không còn dẫn tới mục Hàng dự kiến (đã chuyển sang bảng Dự kiến hàng về từ 21/10/2026), bấm Tỉ trọng khách lớn nhất → mục Doanh số theo khách. Migration `0057` lưu Có bán/Mô tả theo cơ sở. | Cao | Hoàn thành |
| FR-03.4 | **Tổng quan mục 3 Kiểm tra đứt hàng** (chỉ hiện khi có quyền `reports.products`): nhập Trả NCC, Hàng đứt gần đây, kiểm tra 30 ngày, kiểm tra 90 ngày (FR-03.12). | Cao | Hoàn thành |
| FR-03.5 | **Tab Hàng hóa mục 2 Tăng trưởng mã hàng** (chuyển từ tab Khách hàng, `GET /api/business-report/products`; chỉ hiện khi có quyền `reports.business`). Các mục cũ của tab Hàng hóa — Cơ cấu tồn kho, Phân tích (bán chạy), Tất cả mã hàng, Hàng mới nhập, Mã mới tạo — **đã gỡ 16/10/2026**. | Cao | Hoàn thành |
| FR-03.5A | **Tab Hàng hóa mục 2 Dự kiến hàng về** (20/10/2026; migration `0075` đã áp DB 20/10/2026; quyền `reports.products.expected`; Tăng trưởng mã hàng đổi thành mục 3): bảng liệt kê TOÀN BỘ dòng hàng của mọi cont trong 7 sheet CONT (gộp HN + SG, không theo cơ sở đang chọn), 11 cột — Nguồn, Lịch / Trạng thái, Tên Cont, Mã SP, Tên SP, Màu sắc, Ghi chú sale, Người đặt, Số cái/kiện, Số kiện, Tổng số lượng; từ 21/10/2026 (migration `0078`) thêm 2 cột Giá SP (tệ) và Giá hàng về VN sau Tổng số lượng (13 cột), chỉ hiện với quyền `reports.overview.containers.full` (Quản lý, Trợ lý) — khi có quyền này Màu sắc và Ghi chú sale ẩn mặc định, bật lại bằng "Cột hiển thị"; vai trò còn lại thấy 11 cột. Cột Lịch / Trạng thái = cột B + 1 dấu cách + cột C của dòng nhãn CONT. Bộ lọc Nguồn (tên sheet), Cont và Trạng thái (lọc theo cột B `status_label`, cột hiển thị là B+C); thẻ KPI theo mục (số cont, số dòng hàng, tổng số lượng); phân trang, ẩn/hiện cột, độ rộng cột (`table-controls.js`), sáng/tối, responsive; xuất Excel/HTML theo bộ lọc đang chọn. Dữ liệu là bảng tính sẵn `product_container_expected` (+ `product_container_expected_state`) dựng bởi job `productContainers/expectedRefresh.js` từ `product_container_lines` (đồng bộ CONT 10 phút; ghi diff-only, `version` chỉ đổi khi nội dung đổi; không gọi Sheets), web chỉ đọc, cache theo `version`. API: `GET /api/expected-arrivals`, `GET /api/expected-arrivals/export/fields`, `GET /api/expected-arrivals/export` (`format`, `columns`, `source`, `container`, `status`, `q`; từ 21/10/2026 `source`, cột/dropdown Nguồn và cột Nguồn khi xuất chỉ dành cho `reports.overview.containers.full`, thiếu quyền thì `sheetName` ẩn danh `#1`, `#2`…), đặt ngoài `/api/product-report`. Quyền `reports.products.expected` mặc định: Quản lý, Trợ lý, Nhân viên sale, Kế toán, Nhân viên marketing, Nhân viên mua hàng, Nhân viên kho; không kéo theo `reports.products` (người chỉ có quyền này vào tab Hàng hóa và chỉ thấy mục này); xuất file cùng quyền, không cần `reports.export`; Khách không xem. Không sửa dữ liệu từ dashboard. |
| FR-03.5B | **Hộp chi tiết dòng Dự kiến hàng về + cột giá (21/10/2026; migration `0078_product_container_expected_prices.sql`):** bấm một dòng (hoặc Enter/Space) mở hộp chi tiết `expectedArrival` (cỡ rộng, `.dp-*`) liệt kê TOÀN BỘ CONT của cùng mã SP (so khớp lower/trim) và các chỉ số tổng số lượng theo từng trạng thái 1–5; hộp lọc từ dữ liệu bảng đã tải, không gọi API riêng, có khóa cấu hình bảng riêng cho "Cột hiển thị". Mục "Hàng dự kiến" bị gỡ khỏi hộp "Chi tiết hàng hóa" của Báo cáo hàng hóa (hộp chỉ còn Doanh số theo khách). Migration `0078` thêm `listed_at`, `unit_price_cny`, `vietnam_price` vào `product_container_expected`; `expectedRefresh.js` sao ba cột từ `product_container_lines`; sau khi áp phải chạy tay `node productContainers/expectedRefresh.js` một lần (chưa chạy thì hai cột giá trống; code chịu được DB chưa migrate, bắt `42703`). `GET /api/expected-arrivals` trả thêm `fullAccess` và mỗi dòng có `status`; thiếu quyền `reports.overview.containers.full` thì máy chủ bỏ `listedAt`, `unitPriceCny`, `vietnamPrice` khỏi từng dòng (không chỉ ẩn ở giao diện). Xuất Excel/HTML chỉ có cột giá khi có quyền. `GET /api/product-report/containers` giữ nguyên cho Vòng đời đơn hàng. | Cao | Đang triển khai (chưa deploy) |
24/10/2026 — **Dự kiến hàng về:** bỏ các chỉ số tổng quan, bảng Tổng hợp CONT và cột Nguồn trên bảng dòng hàng. Ba ô lọc Nguồn / CONT / Trạng thái giới hạn lựa chọn theo các ô còn lại; từ khóa tìm kiếm chỉ lọc dòng, không thay đổi danh sách lựa chọn. Ô Nguồn vẫn theo quyền fullAccess; xuất file tiếp tục áp dụng các bộ lọc đang chọn. Không migration hoặc API mới.
| FR-03.6 | **Công thức Tồn có thể bán** = Tồn thực tế − Đặt hàng Phiếu tạm (không kẹp về 0, hàng bị giữ quá tồn hiện số âm; Hàng đang vận chuyển chỉ hiển thị, không cộng); dùng chung cho bảng Cơ cấu tồn kho, `product_report.available_to_sell` và các file xuất. | Cao | Hoàn thành |
| FR-03.7 | **Tab Hóa đơn:** bảng "Chi tiết giao dịch" (hóa đơn) trong khoảng Từ–Đến; bấm dòng mở hộp thoại chi tiết (dòng hàng, tổng tiền, phương thức thanh toán) qua `GET /api/invoice-detail?code=&branch=`. Hai bảng Danh sách đặt hàng / Danh sách trả hàng đã bỏ 2026-10-01. | Cao | Hoàn thành |
| FR-03.8 | **Tab Khách hàng cũ đã gỡ (16/10/2026):** bảng "Top khách hàng theo doanh thu", "Chi tiết khách nợ", `view=customers`, bộ lọc `cu*`, bảng xuất `customers.revenue` / `customers.debt` và quyền `reports.customers` không còn. Chi tiết công nợ theo khách xem ở tab Công nợ; tab "Khách hàng" nay là báo cáo tăng trưởng (FR-16). | Cao | Đã gỡ |
| FR-03.9 | **Tab Quản lý công nợ:** xem FR-11. | Cao | Hoàn thành |
| FR-03.10 | Tên nhân viên bán lấy từ KiotViet dạng `<tên> - <ID Telegram>` hiển thị chỉ còn `<tên>` ở mọi nơi (kể cả file xuất, Vòng đời đơn hàng) — `dashboard/saleName.js`; dữ liệu gốc giữ nguyên. | Trung bình | Hoàn thành |
| FR-03.11 | Cột thời gian của mọi bảng sắp xếp theo thời gian thật (`dd/MM/yyyy[ HH:mm[:ss]]`, `yyyy-MM-dd[ HH:mm[:ss]]`) trên toàn bộ dữ liệu đã lọc; bảng "Chi tiết giao dịch" trả thêm `timeMs`. | Cao | Hoàn thành |
| FR-03.12 | **Kiểm tra đứt hàng & Trả NCC** (quyền `reports.products`): upload file Excel "Trả hàng nhập" (`POST /api/products/supplier-returns/import`, thay toàn bộ dữ liệu của cơ sở trong `supplier_return_imports`; `GET .../import-status`); quét `stockout-recent`, `stockout-30d`, `stockout-90d` (`POST .../scan` → `GET .../:jobId/progress` → `GET .../:jobId/result`), đọc hóa đơn/nhập hàng/khách trả/Trả NCC từ Postgres (`stockoutPgSource.js`, mốc sàn dữ liệu quét `STOCKOUT_DATA_FLOOR_DATE_KEY` = 01/02/2026); ở "Cả hai" quét tuần tự hai cơ sở rồi gộp, một cơ sở lỗi thì job báo lỗi. Job lưu trong bộ nhớ tiến trình. Từ 19/10/2026 mỗi lần quét `stockout-30d` của một cơ sở còn lưu `totalStockoutDays` từng mã vào bảng `product_stockout_days` (migration `0067`, `stockoutDaysStore.js`: reset cột cơ sở vừa quét về 0 rồi ghi mã có đứt, tăng `product_report_state.version`, khóa advisory `20531056`; lỗi lưu chỉ là cảnh báo của kết quả quét) để cấp cột Đứt HN/SG của Báo cáo hàng hóa (FR-03.3); `stockout-recent`/`stockout-90d` không lưu. | Cao | Hoàn thành |
| FR-03.13 | Doanh thu thực tế: các nguồn doanh thu (theo ngày, theo khách, theo hàng hóa, `product_report`, `customer_invoice_lines_90d`) đều **trừ hàng khách trả** (phiếu trả `statusValue = 'Đã trả'`, tính vào ngày trả). | Cao | Hoàn thành |

## 3.4. FR-04: Bộ lọc thời gian

| **Mã**  | **Mô tả**                                                                                                     | **Ưu tiên** | **Trạng thái** |
|---------|---------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-04.1 | Không còn bộ lọc chung 7/30/90 ngày và không còn thanh tìm kiếm chung đầu tab. Mỗi bảng/biểu đồ có bộ lọc **Từ – Đến** riêng (tiền tố tham số: `pr`, `in`, `cu`, `np`, `ni` + `Mode`/`Days`/`From`/`To`); xóa trống cả hai ô = "Tất cả". Bộ lọc riêng `ov*` của Tổng quan đã bỏ 2026-10-05: doanh thu theo ngày ở Tổng quan dùng bộ lọc `in*` (`filters.overview` không còn). | Cao | Hoàn thành |
| FR-04.2 | Mặc định: 30 ngày gần nhất cho Chi tiết giao dịch/doanh thu theo ngày; **7 ngày** cho Giá trị tồn kho theo ngày (bộ lọc riêng, gọi API riêng). | Cao | Hoàn thành |
| FR-04.3 | Client cũ chỉ gửi `days` vẫn được hỗ trợ (tham số `days` làm giá trị dự phòng); bộ lọc `or*`/`rt*` của hai bảng đã bỏ bị bỏ qua. | Trung bình | Hoàn thành |
| FR-04.4 | Đổi bộ lọc tải lại đúng tab đang xem, không tải lại trang. Mọi mốc ngày tính theo Asia/Ho_Chi_Minh. | Cao | Hoàn thành |

## 3.5. FR-05: Cập nhật dữ liệu

| **Mã**  | **Mô tả**                                                                                                              | **Ưu tiên** | **Trạng thái** |
|---------|------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-05.1 | `GET /api/dashboard?view=<tab>`: chỉ đọc/tính/trả phần của một tab (`overview`, `invoices`, `debt`; ghép nhiều tab bằng dấu phẩy; bỏ `view` = cả 3 tab; `view=products` và `view=customers` nay trả 400; tên sai → 400 `INVALID_VIEW`; tab không có quyền → `{ filters: {}, kpi: {} }`). Trang chỉ gọi tab đang mở. Tab Hàng hóa (Báo cáo hàng hóa + Dự kiến hàng về + Tăng trưởng mã hàng) và tab Khách hàng (view `business`, trước là Báo cáo kinh doanh) không nằm trong API này mà dùng `/api/business-report/*` (FR-16). | Cao | Hoàn thành |
| FR-05.2 | Hiển thị `updatedAt` định dạng `dd/MM/yyyy HH:mm:ss` theo Asia/Ho_Chi_Minh; trạng thái loading và thông báo lỗi tiếng Việt khi gọi API thất bại. | Trung bình | Hoàn thành |
| FR-05.3 | Cập nhật gần thời gian thực qua SSE: sau mỗi lượt sync fast + rollup, server phát `dashboard-updated` trên `GET /api/dashboard/events` (heartbeat 25 giây); trình duyệt đánh dấu mọi tab đã tải là cũ, tải lại tab đang xem sau trễ ngẫu nhiên 0–3 giây, tab khác tải lại khi mở. | Cao | Hoàn thành |
| FR-05.4 | Tab trở lại hiển thị sau ≥ 60 giây tải lại và nối lại SSE; SSE lỗi 5 lần liên tiếp thì thử nối lại sau 1, 5, 15 phút. Nút "Làm mới" tải lại tab hiện tại; chỉ render lại khi dữ liệu nghiệp vụ đổi (so fingerprint). | Trung bình | Hoàn thành |

## 3.6. FR-06: Sync Engine — KiotViet → Supabase PostgreSQL

| **Mã**  | **Mô tả**                                                                                                                                                                     | **Ưu tiên** | **Trạng thái** |
|---------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-06.1 | `preflightCheck`, `backfill.js`, `reconcileCounts.js` (`npm run kiotviet-sync:*`): kiểm tra kết nối, nạp lịch sử, đối chiếu số lượng cho cả hai cơ sở. | Cao | Hoàn thành |
| FR-06.2 | `POST /api/kiotviet/webhook/<KIOTVIET_WEBHOOK_SECRET>`: trả `200` ngay, đưa payload vào hàng đợi nền và **chỉ ghi thô** vào `webhook_events_raw` (không cập nhật bảng nghiệp vụ). Secret sai → 404; đường dẫn cũ không secret còn mở cho tới khi đặt `KIOTVIET_WEBHOOK_LEGACY_PATH_ENABLED=false`. Chỉ nhận khi `KIOTVIET_SYNC_ENABLED=true`. | Cao | Hoàn thành |
| FR-06.3 | `scheduler.js` + `syncDriver.js`: nhóm **fast** mỗi 7 phút (`invoices`, `orders`, `product_on_hands`, `product_on_hands_snapshot`, `order_suppliers`), nhóm **slow** mỗi 20 phút (`categories`, `products`, `customers`, `returns`, `purchases`, `cash_flows`); chạy bù ngay khi khởi động; checkpoint `(branch, entity)` chỉ tiến sau khi **mọi trang** thành công, lỗi giữ mốc cũ. | Cao | Hoàn thành |
| FR-06.4 | Tham số incremental từng entity theo `server/kiotviet/API_ENDPOINTS.md` (đã kiểm chứng): `lastModifiedFrom` cho phần lớn; `purchases` đối soát toàn bộ từ mốc sàn đứt hàng 01/02/2026; `order_suppliers` và snapshot tồn kho quét toàn bộ; `cash_flows` dùng `startDate/endDate`. | Cao | Hoàn thành |
| FR-06.5 | Retry exponential backoff khi KiotViet trả 429/5xx/lỗi mạng; token OAuth cache và làm mới trước hạn. | Cao | Hoàn thành |
| FR-06.6 | `dashboardRollupRefresh.js`: rollup "nóng" 7 ngày ngay sau mỗi lượt fast (rồi phát SSE), rollup đầy đủ 400 ngày mỗi 30 phút, `product_first_purchase` quét đầy đủ lúc khởi động và mỗi 6 giờ; chỉ ghi dòng thật sự đổi (`IS DISTINCT FROM`) để không làm cạn Disk IO Supabase. | Cao | Hoàn thành |
| FR-06.7 | Tồn kho: entity `product_on_hands` (nhẹ) + `product_on_hands_snapshot` quét toàn bộ `/productOnHands` tối đa 10 phút/lần vì `modifiedDate` của endpoint này không bump theo bán/nhập hàng; chỉ `UPDATE` `onHand`/`reserved` trong `products.raw->'inventories'`, giữ `cost`. | Cao | Hoàn thành |
| FR-06.8 | `customerDebtReportRefresh.js`: mỗi 5 phút làm mới `customer_debt_activity_periods` (CN1/CN3/CN7) chỉ ghi dòng đổi tên/mới và xóa dòng không còn. | Cao | Hoàn thành |
| FR-06.9a | Chế độ tăng dần (`REPORTS_INCREMENTAL_ENABLED=true`, mặc định TẮT; cần migration 0055): `productReportIncremental.js` chạy sau rollup "nóng" của mỗi lượt sync fast, **ghi khác biệt** (bảng tạm → chỉ DELETE/UPDATE/INSERT dòng thật sự đổi, không TRUNCATE) vào `product_report` + `product_report_customers`. Phần rẻ (tồn, đơn Phiếu tạm khớp `idx_orders_phieu_tam`, doanh số từ `daily_product_sales`) tính mỗi lượt; phần nặng (khách lớn nhất, số khách, chi tiết khách — quét 90 ngày hóa đơn) chỉ chạy khi có hóa đơn/phiếu trả/khách vừa đồng bộ (`synced_at`), sang ngày VN mới hoặc chưa có mốc, còn lại lấy từ `product_report_customers`. Từ migration `0067`: SL bán 30 ngày HN/SG tính ở phần rẻ (cùng `sales_30d`); SL đơn 30/90 ngày (`orders_30d`/`orders_90d`) chỉ tính ở phần nặng (bảng tạm `pr_orders_new`, lượt nhẹ giữ giá trị cũ) và còn dòng `orders_90d IS NULL` thì cổng tự chạy phần nặng (lý do `thieu-so-don`). Cửa sổ gồm HÔM NAY (30 ngày = hôm nay−29..hôm nay, 90 ngày = hôm nay−89..hôm nay). Bảng chỉ giữ mã đang kinh doanh ở ít nhất một cơ sở. `product_report_state.version` chỉ tăng khi có dòng đổi; `/api/product-report` trả `reportVersion`, `/containers/meta` cũng trả `reportVersion` (client tải lại bảng khi đổi) và máy chủ cache 10,9K dòng theo version (tổng CONT theo version CONT, hàng vận chuyển TTL 60 giây). |
| FR-06.9 | `productReportRefresh.js`: kiểm tra mỗi 5 phút, tính lại `product_report` + `product_report_customers` **1 lần/đêm** (TRUNCATE + nạp một câu lệnh); chạy tay: `node kiotvietSync/productReportRefresh.js` (trong `server/`). | Cao | Hoàn thành |
| FR-06.10a | Chế độ tăng dần (`REPORTS_INCREMENTAL_ENABLED=true`, mặc định TẮT): sau mỗi lượt sync fast `refreshCustomerInvoiceLinesIncremental` chỉ dựng lại dòng của hóa đơn/phiếu trả có `synced_at` mới (chồng 2 giờ; **không** dùng `modified_date` vì 91% hóa đơn có `modified_date` NULL), cửa sổ 90 ngày gồm HÔM NAY và trượt mỗi lượt, `computed_at` = lần kiểm tra gần nhất; lượt dựng đầy đủ sau 00:10 VN giữ vai trò chốt đối soát (đổi tên/mã khách) và đánh dấu `last_full_at`. Hai lượt tuần tự qua `pg_advisory_xact_lock`. Giao diện ghi "90 ngày đến hôm nay · cập nhật lúc HH:mm" và tự tải lại ngầm khách đang xem khi nhận SSE. |
| FR-06.10 | `customerInvoiceLinesRefresh.js`: dựng `customer_invoice_lines_90d` 1 lần/đêm sau 00:10 VN (nạp bảng tạm rồi chỉ DELETE/INSERT phần khác biệt trong một giao dịch), cửa sổ 90 ngày kết thúc hôm qua; chưa dựng thì API quay về cách tính cũ. | Cao | Hoàn thành |
| FR-06.11 | `inventoryValueSnapshot.js`: kiểm tra mỗi phút, chụp giá trị tồn kho từng cơ sở lúc 23:59 VN (`INSERT … ON CONFLICT DO NOTHING`); lỡ giờ thì chụp bù trước 12:00 hôm sau. | Cao | Hoàn thành |
| FR-06.12 | `GET /api/internal/kiotviet-sync/status` (quyền `system.syncStatus`, mặc định Quản lý) báo trạng thái đồng bộ; fail-soft 503 nếu chưa có DB. | Trung bình | Hoàn thành |
| FR-06.13 | `businessMonthlyRefresh.js`: kiểm tra mỗi 5 phút; chốt doanh số tháng vừa qua vào các bảng `business_monthly_*` (migration `0036`) khi ≥ 00:10 VN ngày mùng 1, mỗi tháng 1 lần (`DELETE` + `INSERT … SELECT` theo tháng trong một giao dịch, không TRUNCATE); lần chạy đầu backfill từ T3/2026; dựng lại bảng sale khi hash nhóm hiệu lực khác state hoặc sau chốt/chốt lại, chỉ ghi dòng đổi; sale và hash cập nhật cùng giao dịch. Chạy tay: `node kiotvietSync/businessMonthlyRefresh.js [YYYY-MM]` (trong `server/`; có tháng = chốt lại đúng tháng đó, chỉ dùng cho tháng đã kết thúc). Xem FR-16. | Cao | Code hoàn thành |

## 3.7. FR-07: Giao diện & xuất file

| **Mã**  | **Mô tả**                                                                                                                | **Ưu tiên** | **Trạng thái** |
|---------|--------------------------------------------------------------------------------------------------------------------------|-------------|----------------|
| FR-07.1 | Sidebar dùng chung (`shared-nav.js`) dựng từ danh sách quyền server trả về (`GET /api/auth/me`): nhóm Báo cáo tổng hợp, Quản lý đơn hàng, Vị trí hàng, Quản lý nhân sự, Quản lý tài khoản; mục không có quyền không hiện. | Cao | Hoàn thành |
| FR-07.2 | Mỗi bảng có tìm kiếm trong bảng (không dấu), sắp xếp trên mọi cột, phân trang chuẩn (`table-controls.js` / 100 dòng/trang trên toàn bộ dữ liệu đã lọc, áp dụng cho Báo cáo, Vòng đời đơn hàng, Sổ quỹ, Nhân sự, Tài khoản); cho phép tùy chỉnh độ rộng cột và hiển thị/ẩn cột (ngoại trừ các bảng tài liệu tĩnh như quy định công ty và bảng tính cước vận chuyển; bảng trong hộp chi tiết cũng có đủ sắp xếp, kéo cột, Cột hiển thị — xem FR-07.13). | Cao | Hoàn thành |
| FR-07.3 | Thanh điều hướng có bộ chọn cơ sở Hà Nội / Sài Gòn / Cả hai (cookie `tks_branch`, xác thực lại ở server), đổi theme sáng/tối, chuông thông báo (hỏi số chưa đọc mỗi 30 giây; thông báo mới bung toast góc màn hình, tab ẩn thì bung thông báo hệ điều hành nếu người dùng đã bật — xem FR-07.3a), lịch nghỉ phép, hộp hồ sơ cá nhân. | Cao | Hoàn thành |
| FR-07.3a | Thông báo chuông mới (chưa từng thấy trên máy này, nhớ theo tài khoản trong localStorage) bung **toast góc dưới trái** (điện thoại: mép trên) — tối đa 3 + 1 toast gộp "thêm N", tự tắt 7 giây, bấm vào đánh dấu đã đọc và mở trang liên quan. Vào web (máy tính, quyền chưa hỏi) tự hiện popup mời bật thông báo; "Để sau" thì 2 giờ sau hỏi lại (kể cả khi vẫn mở trang). Khi tab ẩn/cửa sổ mất focus và người dùng đã cho phép, bung **thông báo hệ điều hành** (Notification API, Trung tâm thông báo Windows); cần trình duyệt còn mở tab. Lần đầu dùng không bung thông báo cũ. | Trung bình | Hoàn thành |
| FR-07.4 | `/api/debug`: kiểm tra kết nối Postgres (đếm hóa đơn theo `branch = ANY($1)`), quyền như API báo cáo; `/health` trả `{"status":"ok"}` cho health check Render. | Thấp | Hoàn thành |
| FR-07.5 | Mỗi bảng xuất được có nút `Xuất Excel` (tùy trang có thêm `Xuất HTML`): file giữ bộ lọc/sắp xếp hiện tại và bỏ giới hạn phân trang. Các bảng: Chi tiết giao dịch, Danh sách mã mới, Sản phẩm bán chạy, Tất cả mã hàng, Hàng mới nhập, Chi tiết tồn kho theo sản phẩm, Doanh thu theo khách, Chi tiết khách nợ, Bảng chi tiết sản phẩm theo khách, Báo cáo hàng hóa, Quản lý công nợ, Hàng đứt gần đây, Kiểm tra đứt hàng 90/30 ngày (`TABLE_TITLES` trong `exportService.js`). Quyền `reports.export` (mặc định Quản lý + Trợ lý). Ba bảng của Báo cáo kinh doanh xuất qua endpoint riêng `GET /api/business-report/export` (cột tháng động, xem FR-16.7). | Cao | Hoàn thành |
| FR-07.6 | `POST /api/export/fields` trả danh sách worksheet/trường ngay từ từ điển tĩnh (`rowCount = null`), không chạm DB (bảng `search.results` đã gỡ 2026-10-05). `POST /api/export` lấy mã dòng từ `getDashboardData()` rồi `readRowsByCodes()` đọc đúng các mã đó từ Postgres (5 nguồn: Hàng hóa, Hóa đơn, Đặt hàng, Trả hàng, Khách hàng; nguồn khác → `400 EXPORT_SOURCE_NOT_ALLOWED`); danh sách > 20.000 mã chia lô 5.000. Body `format: 'html'` tạo báo cáo HTML tự chứa. | Cao | Hoàn thành |
| FR-07.7 | Modal xuất hủy được mọi lúc (X, Hủy, Esc, bấm nền) bằng `AbortController`; timeout 30 giây (danh sách trường) / 180 giây (tạo file); lỗi hiện thông báo tiếng Việt + `Thử lại`; phản hồi trễ của yêu cầu cũ bị bỏ qua; ngắt kết nối thì server hủy việc và nhả chỗ xuất. | Cao | Hoàn thành |
| FR-07.8 | Nhãn trường xuất tiếng Việt chuẩn hóa (có dấu, không viết tắt/snake_case, ≤ 40 ký tự, duy nhất trong worksheet) tại `exportFieldCatalog.js`; cột dashboard tính thêm khai báo trong `exportService.js`. | Cao | Hoàn thành |
| FR-07.9 | **Đã gỡ 2026-10-05:** `GET /api/search` (tìm chung / `mode=codes`), `GET /api/customer-product-top` và bảng xuất `search.results` — giao diện không còn thanh tìm kiếm chung nên không còn nơi gọi. | — | Đã gỡ |
| FR-07.10 | Chart.js có animation gating (không animate lại khi chuyển tab, đổi theme hay cập nhật nền); bộ test chặn hiệu ứng 3D và `backdrop-filter` ở màn hình chờ toàn màn hình của dashboard (`no-3d-effects.test.js`). | Cao | Hoàn thành |
| FR-07.11 | Giao diện hỗ trợ điện thoại/máy tính bảng; Light/Dark; `prefers-reduced-motion`. | Cao | Hoàn thành |
| FR-07.12 | Khung xem chi tiết dùng chung (`detail-panel.css`, `.dp-*`): áp dụng cho các hộp Chi tiết giao dịch, Báo cáo hàng hóa theo khách, Báo cáo kinh doanh (Sale/Khách/Mã hàng), Chi tiết đơn Vòng đời, Chi tiết nghỉ phép và Chi tiết Marketing. Thiết kế gồm hàng chỉ số tổng quan (`.dp-stats`), 1 khung cuộn duy nhất, tiêu đề dính; bảng trong hộp dùng điều khiển bảng chung (xem FR-07.13). | Cao | Hoàn thành |
| FR-07.13 | **Quy ước tiêu đề sắp xếp + bảng trong hộp chi tiết (16/10/2026):** mọi bảng dùng một quy ước ở `shared/shared.css` — biểu tượng **▲▼** khi chưa sắp xếp, **▼** tăng dần, **▲** giảm dần, nằm ở **mép phải ô tiêu đề** (không theo đuôi chữ; kéo hẹp cột thì nhãn xuống dòng, biểu tượng đứng yên); bấm lần 3 bỏ sắp xếp. Bảng trong hộp chi tiết (`.dp-table`) có sắp xếp tại chỗ (số/tiền/%/ngày so theo giá trị, ô trống luôn cuối, dòng cộng ở chân bảng đứng yên), kéo độ rộng cột và nút Cột hiển thị ở đầu khối; chỉ bảng tính cước vận chuyển (có dòng tổng nối tiếp) tắt điều khiển. | Cao | Hoàn thành |
| FR-07.14 | **Chọn vùng ô kiểu Excel (08/11/2026):** mọi bảng dữ liệu (kể cả bảng trong hộp chi tiết, bảng không bật "Cột hiển thị" và file HTML xuất ra) chọn được vùng ô như Excel: kéo chuột qua nhiều ô để chọn khối hàng × cột, **Shift + bấm** nối dài khối, **Ctrl/⌘ + kéo** (hoặc + bấm) thêm khối khác rời nhau, **Ctrl+A** chọn cả thân bảng, **Esc** hoặc bấm ra ngoài bảng để bỏ chọn; chọn từ 2 ô trở lên hiện thanh **Tổng · Trung bình · Đếm** ở góc dưới phải (cột % và ô chữ không cộng; ô trống / "—" không đếm; cột ẩn bị bỏ qua); **Ctrl+C** chép dạng TSV dán thẳng sang Excel/Sheets. Kéo trong MỘT ô vẫn bôi đen chữ như thường; nút, ô nhập, liên kết, dòng kéo-thả không bắt đầu chọn; sau cú kéo nhiều ô trang không bị bấm nhầm vào dòng. Tự cuộn khung khi kéo sát mép. Trang vẽ lại / lọc / sắp xếp dòng thì vùng chọn bị bỏ. Bảng nào cần bộ chọn riêng đặt `data-table-select="off"` (bảng Kiểm kê). Mã: `public/shared/table-controls.js` + `table-controls.css` (lớp `.tks-cell-selected`, `.tks-sel-sum`); test `server/test/frontend/table-select.test.js` (22 ca). Chỉ giao diện, không migration/API. | (FR-07.14a) **Xóa / Cắt / Dán như Excel (08/11/2026, chưa commit/deploy, không migration):** trên vùng ô đang chọn, **Delete / Backspace** xóa nội dung, **Ctrl+X** chép TSV rồi xóa, **Ctrl+V** dán khối TSV từ Excel/Sheets bắt đầu ở ô trên-trái của vùng chọn (dán 1 giá trị vào vùng nhiều ô thì điền đầy cả vùng; cột ẩn bị bỏ qua; ô bọc ngoặc kép nhiều dòng được hiểu đúng). Chỉ ô sửa được mới đổi: ô có sẵn input / textarea / select / contenteditable được ghi thẳng và bắn input + change để trang tự lưu; ô chữ thuần bị bỏ qua và thanh góc dưới phải báo "Đã xóa/dán N ô · bỏ qua M ô không sửa được" (bảng chỉ xem báo "chỉ để xem"). Hơn 20 ô thì hỏi xác nhận vì thay đổi lưu ngay. Trang có kiểu sửa riêng (ô mở input khi bấm) đăng ký qua sự kiện `tks:cells-edit` (nổi bọt từ ô, `detail = { action, table, edits, pending }`, ô nào xử lý thì đặt `edit.handled = true`, `edit.cancelled = true` nếu người dùng từ chối, đẩy Promise vào `pending` để thanh thông báo đợi). Đã nối bảng **VT Hà Nội / VT Sài Gòn**: Ghi chú / Ngày về / Vị trí, mỗi dòng một PATCH gộp kèm version, Vị trí chuẩn hóa như khi gõ tay, xóa Ghi chú (= hết hàng, dòng bị xóa khỏi bảng) hỏi một lần cho cả đợt. Mã `public/shared/table-controls.js`, `public/vt-positions/vt-positions.js`; test `table-select-edit.test.js` (16 ca) + 5 ca trong `vt-positions-inline-edit.test.js`. Cache-bust `table-controls.js?v=20261108-2`, `vt-positions.js?v=20261108-1`.

## 3.8. FR-08: Tài khoản, đăng nhập & phân quyền

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|--------|-----------|-------------|----------------|
| FR-08.1 | Đăng nhập `POST /api/auth/login` (tên tài khoản/email/SĐT + mật khẩu bcrypt), JWT cookie `tks_auth` (`httpOnly`, phiên trượt: hết hạn sau 7 ngày không dùng — `AUTH_SESSION_IDLE_DAYS`, tự gia hạn tối đa 1 lần/ngày); sai mật khẩu 5 lần liên tiếp khóa 5 phút (HTTP 423, trả thời gian đếm ngược); tài khoản bị khóa → 403 `ACCOUNT_LOCKED`. | Cao | Hoàn thành |
| FR-08.2 | Đăng nhập Google (`POST /api/auth/google`, Google Identity ID token; `GOOGLE_CLIENT_ID` tùy chọn): chỉ liên kết/đăng nhập tài khoản **đã có** (theo email hoặc dòng nhân sự); email lạ không tạo tài khoản khi tự đăng ký đang khóa. | Cao | Hoàn thành |
| FR-08.3 | **Tự đăng ký bị khóa từ 03/10/2026** (`ALLOW_SELF_REGISTRATION`, mặc định tắt): `POST /api/auth/register` trả 403 `REGISTRATION_DISABLED`; admin cứng luôn đăng ký/đăng nhập được; `GET /api/auth/google-config` trả `{ clientId, registrationOpen }` để trang login ẩn link và trang register khóa form. Bật lại: Khách đăng ký bằng email + mật khẩu. Luồng đăng ký nhân sự bằng OTP (`/register/channels`, `/register/send-otp`, `/register/verify`) **đã gỡ 2026-10-05**. Tài khoản mới thông thường do Quản lý tạo (`POST /api/admin/users`). | Cao | Hoàn thành |
| FR-08.4 | Quên mật khẩu qua OTP 6 số: `POST /api/auth/forgot-password/channels` → `/send-otp` → `/verify` (OTP + mật khẩu mới 8–128 ký tự). OTP hiệu lực 5 phút, tối đa 5 lần nhập, gửi lại cách nhau ≥ 60 giây; định danh lạ nhận phản hồi giả (không lộ tài khoản); giới hạn 8 yêu cầu/10 phút theo định danh và 20/10 phút theo IP; thành công xóa khóa đăng nhập tạm. Email gửi qua SMTP (thiếu cấu hình thì in OTP ra console). | Cao | Hoàn thành |
| FR-08.5 | Hồ sơ cá nhân (siết 2026-10-05): `POST /api/auth/profile` chỉ đổi **họ tên** (+ ID Telegram nếu là Quản lý, FR-08.6), **không đổi email** — gửi email khác email hiện tại: tài khoản nhân sự (`hrManaged`) → 403 `EMAIL_CHANGE_LOCKED`, tài khoản thường → 409 `EMAIL_CHANGE_REQUIRES_OTP`. Email tài khoản nhân sự chỉ Quản lý đổi qua `PUT /api/admin/users/:id` (đồng bộ `hr_employees`). Tài khoản thường (Khách, nội bộ không gắn nhân sự) đổi email bằng OTP gửi tới **email mới**: `POST /api/auth/profile/contact-change` `{ field: 'email', value }` → `{ challengeId, targetMasked }`, rồi `POST /api/auth/profile/contact-change/verify` `{ challengeId, otp }`; thành công đặt `verifiedEmail = true`, chỉ ghi `app_users`; email trùng tài khoản khác bị từ chối; giới hạn 5 lần gửi mã/giờ, 10 lần nhập sai/giờ qua mọi lần xin mã, 20 yêu cầu/người dùng + 60/IP mỗi 10 phút — vượt thì 429 kèm `waitSeconds`; email mới khớp nhân sự đã có tài khoản khác hoặc xung đột với SĐT hiện có → 409 không ghi; danh bạ nhân sự lỗi → 503; `field: 'phone'` → 403 `PHONE_CHANGE_LOCKED`. Trang quản trị người dùng: chặn gán định danh admin cứng (`PROTECTED_IDENTITY`), tự đổi email/SĐT của mình (`SELF_CONTACT_CHANGE`), và người không phải Quản lý gán định danh trùng nhân sự cấp cao hơn (`HR_ROLE_ESCALATION`). Đăng nhập Google chỉ tự liên kết vào tài khoản chưa gắn khớp **theo email**; còn lại 409 `HR_IDENTITY_CONFLICT`. `POST /api/auth/recovery` chỉ đổi **email khôi phục** (xác nhận mật khẩu hiện tại); body có `soDienThoai` → 400 `PHONE_CHANGE_NOT_ALLOWED` — SĐT chỉ Quản lý đổi ở trang quản trị. `POST /api/auth/change-password`. Giao diện `/account/#profile` và hộp hồ sơ chung (`shared-nav.js`) hiển thị email chỉ đọc: tài khoản nhân sự thấy gợi ý "liên hệ Quản lý", tài khoản thường có "Đổi email" mở hộp OTP 2 bước. | Cao | Hoàn thành |
| FR-08.6 | **ID Telegram** (`app_users.telegram_id`, chuỗi số nguyên dương ≤ 20 chữ số, rỗng = hủy liên kết): lưu trong một giao dịch (khóa advisory theo ID) thu hồi liên kết cũ, tạo liên kết `manual` và đồng bộ `hr_employees.telegram_id`; trùng với tài khoản/liên kết bot/nhân sự đang hoạt động khác → 409 `TELEGRAM_ID_EXISTS`. Chỉ **Quản lý** (hoặc admin cứng) được thêm/sửa ID ở hồ sơ của chính mình (`telegramEditable`); vai trò khác gửi ID thay đổi → 403 `TELEGRAM_ID_LOCKED`. Quản lý đổi ID người khác qua `PUT /api/admin/users/:id`. | Cao | Hoàn thành |
| FR-08.7 | Quản trị người dùng `/api/admin/users*` (quyền `account.users`, `account.users.manage`, `account.permissions`): danh sách, tạo, sửa, đặt lại mật khẩu, xóa, xem/ghi đè quyền từng tài khoản (`/api/admin/permissions/catalog`, `/api/admin/users/:id/permissions`). Danh mục quyền trả `requires` và `forbiddenRoles` để form khóa đúng ô. | Cao | Hoàn thành |
| FR-08.8 | Chống leo thang (`accountPolicy.js`): người không phải Quản lý chỉ được thêm quyền chính mình có và không đụng tài khoản Quản lý/admin cứng; **Quản lý thường** không đặt lại mật khẩu, đổi email/SĐT/ID Telegram, hạ vai trò, rút quyền, khóa hay xóa **Quản lý khác** (403 `ACCOUNT_POLICY_DENIED`, vẫn thao tác được với nhân viên thường và chính mình); chỉ **Quản lý cấp cao** (admin cứng, `isSeniorAdmin` trong `GET /api/auth/me`) giữ đủ quyền. | Cao | Hoàn thành |
| FR-08.9 | Yêu cầu đổi vai trò tự thân: `POST /api/role-requests`, danh sách/chi tiết, Quản lý duyệt/từ chối `PATCH /api/role-requests/:id/status` (kèm kiểm tra `accountPolicy`); lưu ở `server/data/roleChangeRequests.json`. | Trung bình | Hoàn thành |
| FR-08.10 | Phân quyền theo **tính năng** (`featureRegistry.js`), giải lại mỗi request (không nằm trong JWT): quyền mặc định theo vai trò + ghi đè từng tài khoản (`feature_permissions` chỉ lưu phần lệch); `alwaysOn` (`account.profile`); `requires` (quyền phụ bị loại khi thiếu quyền gốc); `forbiddenRoles` + `GUEST_ALLOWED_KEYS` (Khách chỉ được `account.profile`, `hr.rules`, `hr.leave`, `hr.leave.submit`, `stockLocationsV2.view`, `stockLocationsV2.export`; mọi khóa khác bị chặn cứng). Admin cứng luôn đủ mọi quyền. | Cao | Hoàn thành |
| FR-08.11 | Bảo vệ trang HTML nội bộ ở server (`pageGuard.js`, bảng `PAGE_FEATURES`: `/reports`, `/shipment/lifecycle`, `/humanresources`, `/vt-positions`, `/account`); link cũ `/stock-locations*` chuyển 302 sang `/vt-positions/` (`legacyPageRedirect`, gắn trước `pageGuard`); thiếu quyền → chuyển tới trang đầu tiên được phép hoặc `/login/?next=`; fail-soft với lỗi 5xx. `shared-nav.js` là lớp UX thứ hai. | Cao | Hoàn thành |
| FR-08.12 | Danh bạ nhân sự: tài khoản đối chiếu với `hr_employees` theo email/SĐT; nhân sự có trong danh sách thì vai trò suy từ BỘ PHẬN (trừ khi có `vaiTroOverride`). Cơ chế tự khóa `hr_removed` đã bỏ; không khớp dòng nhân sự thì giữ vai trò/quyền hiện có. Từ 2026-10-05 tài khoản **đã gắn** một dòng nhân sự (`hr_employee_id`) không tự gắn sang dòng khác khi email/SĐT đổi hoặc trỏ sang nhân sự khác: giữ ràng buộc cũ và ghi log cảnh báo. | Trung bình | Hoàn thành |
| FR-08.13 | Chuông thông báo `/api/notifications*` (danh sách, số chưa đọc, đánh dấu đã đọc, xóa): lưu ở `server/data/notifications.json`; thông báo nghỉ phép mới/duyệt và thêm/gỡ tài liệu quy định gửi tới mọi tài khoản có quyền liên quan. | Trung bình | Hoàn thành |

## 3.9. FR-09: (đã thu hồi)

Lớp hiệu ứng 3D và giám sát hiệu năng thích ứng đã gỡ bỏ vì hiệu năng; không còn yêu cầu FR-09.x.

## 3.10. FR-10: Nghỉ phép & Telegram

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-10.1 | Đơn nghỉ lưu bằng `DATE` + buổi (`Sáng`/`Chiều`) cho mốc bắt đầu/kết thúc, `tong_buoi_nghi`, `tong_ngay_nghi` = buổi / 2 (cột GENERATED); `request_id` dạng `NP-YYYYMMDD-NNNN` do DB sinh. Web dựng lại chuỗi `"Sáng 22/08/2026"` khi trả API. | Cao | Hoàn thành |
| FR-10.2 | Phép tính buổi tính từ đầu buổi bắt đầu đến hết buổi kết thúc (Sáng–Sáng cùng ngày = 1 buổi; Chiều hôm trước–Sáng hôm sau = 2 buổi; Sáng–Chiều cùng ngày = 2 buổi). CHECK DB chặn kết thúc trước bắt đầu và "Chiều → Sáng" cùng ngày. | Cao | Hoàn thành |
| FR-10.3 | Nhân viên HR hoạt động tự gửi web (`/self`), danh tính lấy từ FK HR, ngày/buổi+lý do bắt buộc+bàn giao tùy chọn+tổng thời gian. Bot ngoài repo tiếp tục ghi hợp đồng cũ. Tự ý nghỉ dùng `hr.leave.absence.manage`, mặc định Quản lý. | Cao | Code hoàn thành |
| FR-10.4 | Trạng thái đơn: `Chưa duyệt`, `Đã duyệt`, `Từ chối`, `Vi phạm` (`Vi phạm` do quy định giờ gửi của CSNS-NP-01: gửi sau 07:45 ca sáng / 12:30 ca chiều ngày bắt đầu). Trạng thái `Tạm duyệt` **đã gỡ** (migration `0030`, đơn cũ về `Chưa duyệt`). Loại yêu cầu: `Xin nghỉ phép`, `Tự ý nghỉ (HR ghi nhận)`. | Cao | Hoàn thành |
| FR-10.5 | Tab Nghỉ phép (`hr.leave`): bảng có cột Thời gian gửi, lọc cơ sở/phòng ban/tên/khoảng ngày (mặc định chỉ lịch nghỉ giao với hôm nay), phân trang chọn số dòng/trang, huy hiệu cảnh báo nghỉ gấp (`HR_URGENT_LATE_NIGHT_HOUR`, `HR_URGENT_FLAG_MONTHLY_THRESHOLD`), xuất Excel. Tab Danh sách nhân sự (`hr.employees`) có xuất Excel. | Cao | Hoàn thành |
| FR-10.6 | **Lịch nghỉ phép** cạnh chuông ở mọi trang (tài khoản có `hr.leave`): chọn ngày để xem ai nghỉ buổi sáng/chiều/cả ngày; đơn `Từ chối` không hiện. | Trung bình | Hoàn thành |
| FR-10.7 | Đơn mới thông báo tất cả người duyệt đúng phạm vi hoặc senior dự phòng; thiếu dự phòng giữ chờ/cảnh báo. Nút chuông chỉ hiện khi canManage, PATCH gửi version đã hiển thị. Quyết định tăng decision_version. | Cao | Code hoàn thành |
| FR-10.8 | Bot Telegram riêng cho quản lý chạy cùng Express, chỉ hội thoại riêng tư; `POST /api/telegram/manager-leave/webhook` kiểm tra `X-Telegram-Bot-Api-Secret-Token`; gọi Telegram bằng `fetch` native, không thêm thư viện bot. Mặc định tắt (`HR_MANAGER_TELEGRAM_ENABLED`). | Cao | Hoàn thành |
| FR-10.9 | Quét DB mỗi `HR_MANAGER_TELEGRAM_SCAN_INTERVAL_MS` (mặc định 5000 ms, giới hạn 1.000–60.000): gửi mọi đơn `Xin nghỉ phép` mới kể cả `Vi phạm`, bù đơn `Chưa duyệt`/`Vi phạm` chưa gửi; không gửi `Tự ý nghỉ (HR ghi nhận)`; lịch sử kết thúc trước mốc bật lần đầu không gửi lại. | Cao | Hoàn thành |
| FR-10.10 | Người hoạt động có hr.leave.manage và grant phòng ban/cơ sở đúng, hoặc quản trị dự phòng khi không có ai phù hợp; self-approve được phép. Telegram phải có ID/Start; thiếu ID không làm đổi tuyến duyệt web. Quyền/tài khoản kiểm tra lại mỗi thao tác; phòng ban snapshot bất biến. | Cao | Code hoàn thành |
| FR-10.11 | Telegram chỉ có hai nút **Phê duyệt** (lưu `Đã duyệt`) và **Từ chối**; callback `Chưa duyệt`/`Vi phạm` của tin cũ bị từ chối; khởi động lại làm mới nút trên tin của đơn chưa kết thúc. `Đã duyệt`/`Từ chối` khóa Telegram; web vẫn đổi/mở lại. `hrLeaveDecisionService` + `decision_version` chặn nút/phiên cũ và đua web–Telegram. | Cao | Hoàn thành |
| FR-10.12 | Mini App cùng origin “Từ chối <tên nhân viên>”, OK/Hủy, lý do trim tùy chọn tối đa 500 ký tự. initData bot quản lý hợp lệ trong 15 phút + version, không login web. Lỗi giữ nội dung. Phiên reply cũ được hỗ trợ đến hết hạn. | Cao | Code hoàn thành |
| FR-10.13 | Đồng bộ người duyệt, thời điểm, trạng thái và lý do giữa web và mọi tin đã gửi. Migration `0029`: sự kiện tạo/đổi đơn, giao tin có lease/retry, phiên từ chối, inbox idempotent theo `update_id` (tuần tự trong cùng chat) và singleton mốc bật lần đầu. `decision_notified_at` chỉ phục vụ bot xin nghỉ. | Cao | Hoàn thành |
| FR-10.14 | Cầu `hrLeaveDbRealtime.js` đưa đơn tạo/đổi từ nguồn DB ngoài vào SSE HR bằng bản chụp/phiên bản dùng chung; kết nối/kết nối lại SSE làm mới danh sách; `HR_LEAVE_DB_REALTIME_ENABLED` mặc định true, độc lập công tắc bot. | Cao | Hoàn thành |
| FR-10.15 | Tab **Quy định công ty** (`hr.rules`): 2 tài liệu dựng sẵn (Giờ giấc làm việc, Quy định nghỉ phép) và PDF do Quản lý (`hr.rules.manage`) tải lên (lưu `hr_rule_documents.content BYTEA`); gỡ được mọi tài liệu, có "Khôi phục tài liệu mặc định"; mọi tài liệu có "Tải về PDF"; thêm/gỡ báo lên chuông. API `/api/hr/rules/documents*`. | Trung bình | Hoàn thành |

| FR-10.16 | `/donnghi`: đơn còn cần xử lý trong phạm vi, bộ lọc phòng ban, 10 đơn/trang; không đổi thông báo. Thẻ đồng bộ quyết định/mở lại qua sự kiện bền vững. | Cao | Code hoàn thành |
| FR-10.17 | Inbox độc lập giao tin, ACK sau enqueue bền vững; log enqueue/queue/database/telegram/ack. Nghiệm thu staging p95 tiếp nhận <1 giây, kết quả thường <2 giây và thử chậm/429/restart/dedupe. | Cao | Chờ đo môi trường thật |

## 3.11. FR-11: Quản lý công nợ

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-11.1 | (2026-10-13) Công nợ tính từ KiotViet trong Postgres, không còn đọc workbook Google Sheets / quy tắc 1-3-7-Hàng tuần. Mỗi dòng là **khách + cơ sở** (cột Cơ sở ghi tắt HN/SG); Sale = nhóm khách KiotViet; khách, mã, Sale và Lịch TT đọc trực tiếp lúc xem nên luôn khớp KiotViet / bản sửa mới nhất. | Cao | Hoàn thành |
| FR-11.2 | **Lịch TT** = số ngày nợ tối đa (1–30) lưu trong `debt_payment_schedules` theo (cơ sở, khách). Nhập lần đầu bằng `debtSchedule/importDebtSchedules.js` (file mẫu KiotViet, cột "Mã khách hàng" + "Lịch TT"); sau đó sửa trên web (`reports.debt.schedule`, mặc định Quản lý). Khách chưa có lịch hoặc lịch không hợp lệ = 1 ngày. Mỗi lần sửa ghi `debt_payment_schedule_log` (giữ vĩnh viễn) và tính lại công nợ ngay. | Cao | Hoàn thành |
| FR-11.3 | Chốt số liệu **mỗi ngày lúc 15:00** (giờ VN) bằng job `debtSchedule/debtCycleSnapshot.js` (đồng bộ khách KiotViet ngay trước khi chốt): nợ hiện tại (`customers.debt`), nợ đầu kỳ (= nợ hiện tại của bản chốt 15:00 hôm trước), doanh số TB 4 tháng (cùng số "TB 4 tháng" của Báo cáo kinh doanh, theo cơ sở + mã KH) và tổng hóa đơn chưa hủy / phiếu trả "Đã trả" theo từng ngày trong 90 ngày tới 15:00. | Cao | Hoàn thành |
| FR-11.4 | **Nợ trong lịch** = Σ(hóa đơn − trả hàng) của các ngày từ (ngày chốt − N + 1) tới 15:00 ngày chốt (vd 15:00 thứ 6 8/8: lịch 1 → 8/8; lịch 3 → 6, 7, 8/8; lịch 7 → 2..8/8), không tính tiền khách đã trả, không âm. **Nợ quá hạn** = max(0, nợ hiện tại − nợ trong lịch). %Nợ/DS và %Quá hạn/DS chia cho doanh số TB 4 tháng (DS = 0 thì hiện "—"). | Cao | Hoàn thành |
| FR-11.5 | Cảnh báo duy nhất **Quá hạn** khi nợ quá hạn > 0đ (bỏ ngưỡng 400.000đ và cảnh báo "Chưa thu"). Dashboard 4 KPI, biểu đồ theo sale / lịch TT (theo số ngày thực tế), top nợ; bảng 13 cột: **Cơ sở**, Khách hàng, Sale, Lịch TT, Nợ hiện tại, **DS trong kỳ** (= nợ hiện tại − nợ quá hạn = hóa đơn − trả hàng trong lịch TT), Nợ quá hạn, %Nợ/DS, %Quá hạn/DS, Cảnh báo (mặc định ẩn), **Sale phản hồi**, **QL phản hồi**, Trạng thái. Hàng chờ: Còn nợ (mặc định) / Quá hạn / Tất cả (đã bỏ "Cần xử lý"); đã bỏ cột Nợ đầu kỳ. Xuất file cũng bỏ Nợ đầu kỳ, thêm "Doanh số trong kỳ". | Cao | Hoàn thành |
| FR-11.6 | Sale phản hồi / QL phản hồi / Trạng thái lưu trong `debt_cycle_feedback` gắn với chu kỳ chốt (`cycle_date`): điền sau 15:00 hôm nay thì tự trống ở bản chốt 15:00 hôm sau. Mỗi cột một quyền: `reports.debt.saleFeedback` (mặc định Nhân viên sale), `reports.debt.managerFeedback` và `reports.debt.edit` (trạng thái, mặc định Quản lý); Quản lý cấp thêm từng tài khoản. | Cao | Hoàn thành |
| FR-11.7 | **Lịch sử chỉnh sửa** (nút trên bảng): mọi thay đổi trên giao diện công nợ — Sale phản hồi, QL phản hồi, Trạng thái, Lịch TT — ghi `debt_feedback_history` (người sửa, thời điểm, cột, cũ → mới) và cũng reset theo chu kỳ 15:00; dữ liệu cũ hơn 7 ngày tự dọn. | Cao | Hoàn thành |
| FR-11.8 | Ghi luôn vào chu kỳ hiện tại; client gửi kèm `cycleDate` đang xem — đã sang bản chốt mới thì trả `409 DEBT_CYCLE_CHANGED` và tải lại tab. | Cao | Hoàn thành |
| FR-11.9 | (2026-10-14) Bảng thưởng/phạt sale trong Chỉ số then chốt có Hạng, Sale, Điểm, Phạt/điểm, Ngày bị phạt, Khách phạt gần nhất, Phạt gốc, Phạt phải nộp và Tiền thưởng; chọn tháng, quy tắc, quỹ và phần công ty bù. Điểm theo từng khách (cơ sở + mã): số hóa đơn Hoàn thành và doanh số sau trừ trả hàng trong tháng; >=30 điểm mới xếp hạng chung HN + SG theo phạt gốc/điểm tăng dần, điểm giảm dần; bằng tỷ lệ và điểm thì đồng hạng kiểu 1–2–2–4, tên chỉ dùng sắp dòng hiển thị. Top 1–20 miễn phạt; Top 10 nhận quỹ max(80% phạt phải nộp, 3 triệu), 50% theo trọng số hạng 19–17–15–13–11–9–7–5–3–1 và 50% theo tỷ trọng điểm; thiếu 10 người chuẩn hóa trọng số, chia hết quỹ đến đồng. Sửa phạt chỉ thay phạt gốc từng khách; miễn phạt áp ở mức sale. GET /api/debt-management/penalty-board?month=YYYY-MM trả bảng từ backend (mặc định tháng chu kỳ đang mở), lọc cơ sở sau khi tính hạng/quỹ toàn công ty. Giao diện, hộp chi tiết và xuất Excel/HTML dùng cùng kết quả; context.debtRewardMonth chọn tháng xuất. Kết quả tháng cũ lưu bất biến trong debt_reward_months sau bản chốt 15:00 đầu tháng mới, khi đã chốt hết sổ phạt và doanh số tháng. Lỗi chốt thử lại mỗi phút; thiếu lịch sử phạt có cảnh báo rõ, không bù thành 0. Điều chỉnh 15/10/2026: trong tháng hiển thị điểm/hạng, thưởng tạm tính và tổng phạt từ các ngày ĐÃ CHỐT, không cộng chu kỳ đang mở. Lúc 14:59 giờ Việt Nam lưu bản cuối của chu kỳ 15:00 hôm trước–14:59 hôm sau, mỗi chu kỳ đúng một lần và không ghi đè; 15:00 mới reset. Nhiều lần Tính lại trong chu kỳ chỉ cập nhật bản đang mở, không cộng thành nhiều ngày. Tiền thưởng hiện mỗi ngày với nhãn Thưởng tạm tính, thay đổi theo điểm và tổng phạt đã chốt ngày; chỉ chốt/lưu thưởng chính thức một lần khi kết thúc tháng. Web, hộp chi tiết và file xuất đều phân biệt tạm tính/đã chốt. | Cao | Hoàn thành |
| FR-11.11 | (2026-11-02) **Lịch sử công nợ 7 ngày theo khách:** bấm một dòng ở "Danh sách thao tác" mở hộp lịch sử công nợ 7 ngày của khách + cơ sở; người có quyền `reports.debt.edit` đổi được trạng thái từng ngày cũ (`PATCH /api/debt-management/status` với `historical: true`), các ngày sau tự tính lại số phiên và tiền phạt theo quy chế và đồng bộ sổ phạt đã chốt; ngày thuộc tháng đã chốt thưởng/phạt vẫn sửa được (đổi lịch sử và sổ phạt; bảng thưởng đã chốt `debt_reward_months.result` giữ nguyên). Đã bỏ phạt tay (gỡ `PATCH /api/debt-management/penalty` và quyền `reports.debt.penalty`). Xem `GET /api/debt-management/customer-history`. | Cao | Hoàn thành |
| FR-11.10 | (2026-10-17) Tab Công nợ — mục 3 **Tuổi nợ theo hóa đơn** (migration `0059`, chưa áp DB): bảng tra cứu mọi khách (kể cả nợ 0) với Cơ sở · Khách hàng · Sale · Lịch TT · Nợ hiện tại · Nợ quá hạn · Ngày hết nợ (ẩn mặc định) · Ngày nợ tương đương · Còn hạn. **Ngày hết nợ** = trừ dần nợ hiện tại bằng tổng hóa đơn Hoàn thành theo ngày từ hôm nay lùi về (không trừ trả hàng), ngày đầu tiên phần còn lại ≤ 0; **Ngày nợ tương đương** = hôm nay − Ngày hết nợ; **Còn hạn** = Lịch TT − Ngày nợ tương đương, ≤ 0 bôi đỏ; nợ ≤ 0 để trống 3 cột ngày; tra cứu tối đa 30 ngày hóa đơn (vượt → "≥"/"≤", ngày hết nợ ghi "trước …"). Nợ quá hạn tính như bảng thao tác nhưng mốc là hôm nay. Số liệu sống theo lần đồng bộ KiotViet, không chờ chốt 15:00: job `debtSchedule/debtAgingRefresh.js` tính sẵn từ các bảng chung `customers` + `invoices` + `debt_payment_schedules` vào `debt_aging_customers` / `debt_aging_state` sau mỗi lượt đồng bộ hóa đơn (7 phút), khi đồng bộ khách (20 phút) và khi sửa Lịch TT; chỉ ghi dòng thay đổi (LEFT JOIN + IS DISTINCT FROM, lượt nhàn rỗi ghi 0 dòng). Web chỉ ĐỌC bảng kết quả qua `GET /api/debt-management/aging` (quyền `reports.debt`, lọc theo cơ sở đang xem, cache 60 giây); xuất Excel/HTML `debt.aging` theo bộ lọc/sắp xếp đang xem. Đo trên DB thật (giao dịch chỉ đọc, 17/10/2026): 8.132 khách, 12.935 dòng hóa đơn-ngày, ~1 s/lượt tính; đối chiếu tay 2 khách khớp. | Cao | Hoàn thành (chưa áp 0059/deploy) Cập nhật cùng ngày: mục được **đổi tên "Kiểm tra công nợ" và đặt đầu tab Công nợ** (trước các khung Chỉ số then chốt / Danh sách thao tác, đánh lại số 1–3); bấm 1 dòng khách mở **hộp chi tiết hóa đơn** (hộp `#docModalBackdrop` dùng chung, kind `debtAgingInvoices`) liệt kê hóa đơn Hoàn thành của khách từ ngày hết nợ đến nay (Mã hóa đơn · Khách hàng · Nhân viên bán hàng · Ngày · Số tiền, tối đa 500, mới nhất trước) kèm hàng chỉ số tổng quan, sort cột và "Cột hiển thị"; API `GET /api/debt-management/aging/invoices?branch=&customerId=` (quyền `reports.debt`, chặn cơ sở ngoài quyền, đọc `invoices` trực tiếp, không migration mới). |

| FR-11.11 | (2026-10-17) Tuổi nợ — Ngày nợ tương đương = hôm nay − ngày hết nợ + 1; Còn hạn = Lịch TT − Ngày nợ tương đương; cột Còn hạn tô màu âm đỏ / 0 vàng / dương xanh lá ở bảng web, hộp chi tiết, Excel và HTML; cột số căn phải. | Cao | Đã triển khai |

## 3.12. FR-12: Phạm vi dữ liệu "Cả hai" cơ sở

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-12.1 | **Cơ sở chỉ là bộ lọc xem** (từ 2026-09-29): `allowedBranches(user)` luôn trả cả hai cơ sở vật lý, `selectableBranches(user)` luôn thêm `Cả hai`; cơ sở gán cho tài khoản chỉ là cơ sở **mặc định** lúc đăng nhập (rỗng = Cả hai). `POST /api/branch` từ chối giá trị ngoài danh sách chọn được; cookie `tks_branch` chỉ là gợi ý và luôn xác thực lại. | Cao | Hoàn thành |
| FR-12.2 | Mọi lớp truy vấn dữ liệu nhận cơ sở vật lý: route quy `req.branch` qua `resolveBranchScope` trước khi gọi repository. `branchLabelToCode('Cả hai')` trả chuỗi rỗng nên `Cả hai`/`both` không bao giờ xuống cột `branch` của database (chỉ `hanoi`/`saigon`; riêng `app_users.co_so` nhận thêm `both`/rỗng). | Cao | Hoàn thành |
| FR-12.3 | `GET /api/dashboard` ở `Cả hai` cộng KPI/bucket hai cơ sở. **Giao dịch cùng mã ở hai cơ sở là hai dòng riêng, khóa `(cơ sở, mã)`**; **khách gộp theo tên** (mã khách khác nhau giữa hai cơ sở, không còn cột mã khách); mọi bảng có cột "Cơ sở". Riêng bảng Cơ cấu tồn kho và Báo cáo hàng hóa gộp 1 dòng/mã. Khóa cache kết quả `Cả hai` chứa phiên bản nguồn của cả hai cơ sở. | Cao | Hoàn thành |
| FR-12.4 | `/api/customer-product-revenue`, `/api/customer-suggest`, `/api/product-report*` ở `Cả hai` chạy trên dữ liệu đã gộp theo cùng quy tắc; phản hồi ở một cơ sở giữ nguyên hình dạng, chế độ gộp chỉ **thêm** trường. | Cao | Hoàn thành |
| FR-12.5 | Xuất file ở `Cả hai` thêm cột `Cơ sở` cho worksheet giao dịch, ghép dữ liệu theo `(cơ sở, mã)`, dùng tiền tố tên file `TKS_` thay `HN_`/`SG_`. Bảng Quản lý công nợ lọc/sắp xếp trên dòng gộp rồi tách một dòng cho mỗi cơ sở. | Cao | Hoàn thành |
| FR-12.6 | PATCH trạng thái công nợ ở `Cả hai` ghi cùng `(customer_key, trạng thái)` cho mọi cơ sở trong phạm vi bằng một transaction (`BEGIN`/`COMMIT`, lỗi → `ROLLBACK` toàn bộ). Chỉ ghi cơ sở thực sự có khách trong nguồn công nợ; không cơ sở nào có → `404 DEBT_CUSTOMER_NOT_FOUND`; cơ sở không đọc được nguồn vẫn được ghi để hai cơ sở không lệch. Cache workflow/dashboard chỉ bị xóa **sau** COMMIT. | Cao | Hoàn thành |
| FR-12.7 | Mỗi cơ sở được ghi **chữ ký cảnh báo của chính nó** (tính lại bằng đúng hàm/nguồn mà `/api/dashboard` dùng); nếu chữ ký client gửi không khớp chữ ký hiện tại của dòng gộp (màn hình đã cũ) thì giữ chữ ký client cho mọi cơ sở để trạng thái tự hết hiệu lực ở lần đọc sau; cơ sở không đọc được nguồn dùng tạm chữ ký client. | Cao | Hoàn thành |
| FR-12.8 | HR hiển thị cả hai cơ sở kèm cột `Cơ sở` và bộ lọc cơ sở độc lập với bộ chọn ở thanh điều hướng; SSE và thông báo dùng cơ sở vật lý của bản ghi. | Cao | Hoàn thành |
| FR-12.9 | Quét đứt hàng ở `Cả hai` chạy tuần tự hai cơ sở như job con rồi gộp (mỗi dòng kèm cơ sở); một cơ sở lỗi thì job cha báo lỗi. | Trung bình | Hoàn thành |

**Giới hạn đã biết:** (a) dòng công nợ gộp hiển thị **trạng thái** của cơ sở xuất hiện trước (Hà Nội trước Sài Gòn) và không tính lại — nếu về sau chỉ một cơ sở đổi số nợ, trạng thái kết thúc của riêng cơ sở đó hết hiệu lực trong khi pill trên dòng gộp vẫn hiện trạng thái cũ (khách quay lại hàng chờ — an toàn); (b) quét đứt hàng ở `Cả hai` tốn gấp đôi thời gian quét so với một cơ sở.

## 3.13. FR-13: Vị trí hàng

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-13.1 | ~~Nguồn Google Sheets `Vị trí HN`/`Vị trí SG` (workbook `STOCK_LOCATIONS_SPREADSHEET_ID`)~~ — **đã gỡ 30/10/2026.** Vị trí hàng chỉ còn trong Postgres (FR-13.6); job `sheetSnapshots` không còn nguồn `stock_locations_hn/sg`, chỉ giữ sheet `CÂN ĐO`. Biến `STOCK_LOCATIONS_SPREADSHEET_ID` giữ làm tên di sản (workbook CÂN ĐO). Bảng `stock_location_lines` còn trong DB nhưng không còn job ghi (chưa DROP). | Cao | Đã gỡ |
| FR-13.2 | ~~`GET /api/stock-locations?branch=HN\|SG`~~ — **đã gỡ 30/10/2026**, nay trả 404. Thay bằng `GET /api/stock-positions?branch=HN\|SG` (FR-13.6), trả `canEdit`/`canExport`/`canDeleteHistory` theo quyền. | Cao | Đã gỡ |
| FR-13.3 | ~~Trang `/stock-locations/#hn\|sg`~~ — **đã gỡ 30/10/2026**; `/stock-locations`, `/stock-locations/`, `/stock-locations/index.html` chuyển 302 sang `/vt-positions/`. Nhóm sidebar "Vị trí hàng" chỉ còn mục VT Hà Nội / VT Sài Gòn theo cơ sở người dùng (Cả hai hiện hai mục, mặc định HN). | Cao | Hoàn thành (30/10/2026) |
| FR-13.4 | ~~Giữ từng dòng nguồn sheet kể cả mã trùng/SL = 0~~ — **đã gỡ cùng module cũ.** Quy tắc tương ứng của module mới: dòng trùng (mã, vị trí) tự cộng ghi chú, SL = 0 tự xóa (FR-13.7). | Cao | Đã gỡ |
| FR-13.5 | ~~Khóa `stockLocations.view`~~ — **đã bỏ khỏi `featureRegistry.js` 30/10/2026**; khóa cũ còn trong `app_users.feature_permissions` bị `sanitizeOverrides` bỏ qua, không cần migration. Phân quyền hiện hành xem FR-13.9. | Cao | Đã gỡ |
| FR-13.6 | Trang `/vt-positions/#hn\|sg` (mục "VT Hà Nội"/"VT Sài Gòn" trong nhóm Vị trí hàng) đọc bảng `stock_positions` (migration `0095`, sao chép một lần từ `stock_location_lines`, không còn đồng bộ Google Sheets). `GET /api/stock-positions?branch=HN\|SG` trả mỗi dòng: mã, tên (tra theo mã từ `products`, dự phòng `stock_positions.name`), SL kho (tính từ ghi chú bằng `public/shared/carton.js`, null khi sai định dạng), SL KiotViet (tồn thực), ghi chú, ngày về (text), vị trí, người và thời gian cập nhật cuối, cảnh báo (nhiều quy cách, trừ lẻ, sai định dạng, số thùng sai, mã SP lạ; dòng cảnh báo đổi chữ đỏ) | Cao | Đã làm, chưa deploy |
| FR-13.7 | Bấm vào một dòng của bảng mở **hộp chi tiết** (28/10/2026: đầu hộp icon + chip cơ sở + chip Vị trí nổi bật; 4 chỉ số SL thùng, SL chiếc, Có thể bốc, SL Kiot; khối "Thông tin vị trí" với ô Vị trí nổi bật, Ghi chú/Ngày về; mục "Lịch sử thay đổi" riêng của dòng; chân hộp Xóa dòng, Hủy, Lưu thay đổi; người chỉ có quyền xem không thấy Lưu/Xóa; không còn cột Thao tác và sửa tại chỗ). Sửa Ghi chú/Ngày về/Vị trí (`PATCH /api/stock-positions/:id` kèm `version`, 409 khi sửa chồng), thêm dòng (trùng mã + vị trí thì tự cộng ghi chú vào dòng cũ, cùng SL/thùng thì gộp thùng), xóa dòng có xác nhận, trừ số lượng (`POST …/:id/deduct`). Ghi chú tự chuẩn hóa khi lưu (`1t100 + 2T*100` → `3T x 100`; trừ 200 → `1T x 100`; trừ thông minh trọn thùng từ nhiều quy cách: `3T x 200 + 1T x 50` trừ 250 → `2T x 200`, không ghép được thì ghi phần trừ lẻ ` - N`). SL tính ra bằng 0 thì dòng **tự xóa** và ghi lịch sử | Cao | Đã làm, chưa deploy |
| FR-13.8 | Import file `.xlsx/.xls/.csv` (≤ 8 MB, 4 cột Mã, Ghi chú, Ngày về, Vị trí; cột thừa bỏ qua, thiếu cột thì báo): chế độ **thay toàn bộ** hoặc **bổ sung thêm SL** (dòng trùng mã + vị trí thì cộng ghi chú; dòng trùng ngay trong file cũng tự cộng), xem trước (`commit=0`) rồi xác nhận (`commit=1`); modal 3 bước có kéo thả, Tải file mẫu (CSV) và bảng chuẩn hóa cũ → mới. Xem trước cho thêm/sửa/xóa dữ liệu nhập, kể cả dòng lỗi/bỏ qua/không đổi; sửa từng dòng nguồn trước cộng dồn, **Giữ dòng** dự kiến xóa khi Thay toàn bộ. Cảnh báo/lỗi lên đầu; tìm mã/tên/vị trí/ghi chú không dấu kết hợp bộ lọc cảnh báo và loại thao tác, 100 dòng/trang trên toàn bộ kết quả. API trả đầy đủ `inputRows`, `rows`/`rowsTotal`, mỗi kết quả có `sourceIndexes`, `warnings`, lỗi có `message`; không còn giới hạn 300 dòng. Trường multipart `rows` (JSON) gửi dữ liệu đầu vào đã sửa; máy chủ kiểm kiểu, chuẩn hóa và lập lại kế hoạch. Khóa xác nhận khi đang sửa/gửi, còn lỗi, danh sách trống hoặc chưa kiểm tra lại thành công; lỗi mạng giữ bản sửa và cho kiểm tra lại. Không ghi trước khi xác nhận; ghi trong một giao dịch có khóa theo cơ sở và ghi lịch sử; quyền xem/sửa/phạm vi cơ sở giữ nguyên | Cao | Đã làm, chưa deploy |
| FR-13.9 | Quyền `stockLocationsV2.view` (xem), `stockLocationsV2.edit` (sửa/thêm/xóa/import) và `stockLocationsV2.export` (xuất Excel; `GET /api/stock-positions/export?branch=` trả `.xlsx` 10 cột như bảng: Mã hàng, Tên hàng, SL kho, Có thể bốc (= SL kho − giữ chỗ của đơn Đang bốc, tối thiểu 0; API trả thêm `held`/`available`, chưa áp `0096` thì Có thể bốc = SL kho), SL Kiot, Ghi chú số thùng, Ngày về, Vị trí, Người cập nhật, TG cập nhật giờ VN; `GET /api/stock-positions/history/export?branch=&action=&q=` xuất lịch sử theo bộ lọc, tối đa 50.000 dòng mới nhất, header `X-History-Truncated`, 9 cột Thời gian, Người thực hiện, Hành động, Mã hàng, Vị trí, Trường, Giá trị cũ, Giá trị mới, Tóm tắt), `.view` và `.export` mặc định bật cho **mọi vai trò kể cả Khách** (30/10/2026; `GUEST_ALLOWED_KEYS`, `escalationExempt`); Quản lý vẫn tắt được từng tài khoản, tắt xem thì xuất/sửa/xóa lịch sử mất theo (`requires`). `.edit` và `.historyDelete` (cần xem) mặc định chỉ Quản lý, cấp thêm từng tài khoản; Khách bị cấm tường minh hai quyền này. Khách xem được toàn bộ cột VT (SL Kiot, giữ chỗ, ghi chú, lịch sử chỉnh sửa kèm tên người sửa) theo phạm vi cơ sở cookie; `/vt-positions` thuộc `PAGE_FEATURES` | Cao | Đã làm, chưa deploy |
| FR-13.10 | **Đã sửa** (28/10/2026, migration `0099`): nút "Đánh dấu Đã sửa"/"Bỏ đánh dấu Đã sửa" trong hộp chi tiết (`POST /api/stock-positions/:id/ack`, quyền `stockLocationsV2.edit`) cho mọi loại cảnh báo, giữ mãi, sửa ghi chú không tự bỏ; bảng hiện nhãn xanh "Đã sửa" không bấm được; lịch sử ghi `ack`/`unack` | Trung bình | Đã làm, chưa migrate/deploy |
| FR-13.11 | Lượt trừ tồn do đơn (xác nhận tay hoặc job Kiot) ghi **mã đơn** làm người sửa trong lịch sử và "Người sửa cuối"; tên người xác nhận ở `summary.confirmedBy` | Trung bình | Đã làm, chưa deploy |
| FR-13.12 | **Xóa lịch sử** (quyền `stockLocationsV2.historyDelete`, mặc định Quản lý): hộp thoại Từ ngày/Đến ngày (giờ VN, gồm hai đầu, trống = tất cả), cảnh báo "Bạn có chắc chắn muốn xóa? Hãy lưu dữ liệu lịch sử trước khi xóa."; `DELETE /api/stock-positions/history`; để lại 1 dòng `history_purged`; trigger chỉ cho DELETE khi `app.history_purge = 'on'` | Trung bình | Đã làm, chưa migrate/deploy |
| FR-13.13 | **Bảo vệ giữ chỗ khi sửa ghi chú** (31/10/2026, không migration): `PATCH /api/stock-positions/:id` từ chối hạ ghi chú dưới tổng phần các đơn **Đang bốc** đang giữ (409 `BELOW_HELD {orders, held}`) và đổi quy cách làm phiếu đã in của các đơn đó không còn trừ được (409 `HELD_SPEC_CONFLICT {orders}`) — trước đây chỉ lộ ra lúc Xác nhận nhặt (`STOCK_CHANGED`). Lịch sử (trang + Excel lịch sử) hiện cũ → mới kèm "Chỉ định đơn <mã>" cho thao tác từ hộp Chỉ định vị trí (FR-PK.23). | Cao | Đã làm, chưa commit/deploy |

## 3.14. FR-14: Vòng đời đơn hàng

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-14.1 | Trang `/shipment/lifecycle/` (quyền `shipment.lifecycle`) hiển thị **mọi đơn đặt hàng KiotViet** của HN + SG (Phiếu tạm, Đã xác nhận, Đang giao hàng, Hoàn thành, Đã hủy; ~60 nghìn đơn) ghép Google Sheet `DonHang_HN`/`DonHang_SG` theo (cơ sở, mã đơn). Đơn có trên sheet lấy trạng thái vòng đời của sheet; đơn chỉ có ở Kiot nhận "Đơn chưa gửi kế toán" (thấp nhất, chỉ đọc); dòng sheet không khớp đơn Kiot nào bị bỏ. Postgres lỗi → `kiot.ok = false`, trang vẫn trả đơn sheet kèm cảnh báo. | Cao | Hoàn thành |
| FR-14.2 | `GET /api/shipment/lifecycle?branch&status&kiotStatus&dateField&from&to&mode&q&sort&dir&page&pageSize`: lọc, sắp xếp, phân trang ở máy chủ (`shipment/orderLifecycleQuery.js`), trả 1 trang (mặc định 100, tối đa 200 dòng); tham số sai → 400 kèm mã. Cache đơn Kiot 2 phút kiểu stale-while-revalidate (`kiotOrdersRepository.js`). Kèm `kpis` (chỉ số tổng quát đầu trang): số đơn Chưa gửi kế toán (chỉ Phiếu tạm) / Đã gửi kế toán / Đang giao và số đơn vi phạm theo từng loại cảnh báo, đếm theo bộ lọc hiện tại (thẻ trạng thái bỏ lọc `status`, thẻ cảnh báo bỏ lọc `warning`); bấm thẻ để lọc nhanh bảng. | Cao | Hoàn thành |
| FR-14.3 | Cột **Trạng thái KiotViet** (+ bộ lọc), **Ghi chú** (mô tả đơn), **Giá trị đơn** (mọi đơn) và **Giá trị có bán** (chỉ đơn Phiếu tạm) = Σ từng mặt hàng `min(SL đặt, max(0, tồn kho cơ sở của đơn)) × đơn giá sau chiết khấu` (bỏ dòng mã `VAT*`; không cộng hàng đang vận chuyển). Nút "Cột hiển thị" ẩn/hiện cột (nhớ theo trình duyệt, "Mã đơn" luôn hiện). | Cao | Hoàn thành |
| FR-14.4 | `GET /api/shipment/lifecycle/order-detail?code=&branch=HN\|SG`: chi tiết đơn + từng dòng hàng kèm tồn kho / **Điều chuyển SG** (hàng đang vận chuyển, chỉ tham khảo) / có bán (404 `ORDER_NOT_FOUND`, 400 `INVALID_CODE`/`INVALID_BRANCH`). | Cao | Hoàn thành |
| FR-14.5 | Hộp chi tiết đơn tự tính **thể tích (m³)**, cân nặng và số thùng theo SL đặt từ sheet `CÂN ĐO` (đọc lại khi mở hộp) và **giá cước** theo nhà xe người dùng chọn: Đức Mạnh (max của 550k/m³ và kg×1.833, tối thiểu 350k) hoặc Việt Linh (max của 465k/m³ (≤0,6 m³ tính 500k) và kg×1.550; phụ thu 200k khi dưới 2 m³; tùy chọn tick "Giao ra chành": đơn giá thể tích 490k/m³ và +70k vé chành). Còn mã thiếu dữ liệu trong `CÂN ĐO` thì không tính cước; lỗi đọc sheet không làm hỏng hộp chi tiết. | Trung bình | Hoàn thành |
| FR-14.5 | Tra cứu theo mã `GET /:orderCode` (quyền `shipment.lookup`; tra nhiều mã `POST /lookup` đã gỡ 2026-10-05), Lịch sử `GET /history` (`shipment.history`), Ghi đè `POST /:orderCode/override` (`shipment.override`, mặc định chỉ Quản lý; ghi 1 dòng vào tab `Lịch sử cập nhật`). Từ 2026-10-03 cả bốn quyền `requires: 'shipment.lifecycle'`. Tám trạng thái: 6 tính từ mốc thời gian (Đơn chưa gửi kế toán → Đã gửi kế toán → Đang được giao → Đã giao thành công → Đã nhận (Tại kho) → Đã nhận (Đi giao xong)) + `Sự cố`, `Đã hủy` (chỉ qua ghi đè). Bộ lọc trạng thái của bảng "Toàn bộ đơn hàng" và "Lịch sử cập nhật" đều có đủ tám trạng thái (bảng "Toàn bộ đơn hàng" thêm "Sự cố", "Đã hủy" từ 2026-10-05). | Cao | Hoàn thành |
| FR-14.6 | Xuất Excel `POST /api/shipment/lifecycle/export` (quyền `shipment.export`, mặc định chỉ Quản lý) nhận chính bộ lọc/sắp xếp của GET (không `page`), xuất mọi dòng khớp, tối đa 20.000 dòng (vượt → 400 `TOO_MANY_ROWS`), có cột Ghi chú và Trạng thái KiotViet. | Cao | Hoàn thành |
| FR-14.7 | Mặc định vai trò có `shipment.lifecycle`: mọi vai trò nội bộ trừ Nhân viên kho, marketing, mua hàng; Khách không có. Mục sidebar "Vòng đời đơn hàng" chỉ hiện khi có quyền này. | Cao | Hoàn thành |
| FR-14.8 | **Đơn Bắc-Nam** (12/10/2026): ngoài `DonHang_HN`/`DonHang_SG`, hệ thống đọc thêm tab `DonHang_MienNam` của cùng workbook. Đây là đơn của Kiot Hà Nội: cơ sở = Hà Nội, dùng chung bộ lọc, không thêm nhãn/luồng riêng. Chỉ đọc 4 mốc (Mã đơn hàng, Sale gửi đơn cho kế toán, Kế toán duyệt đơn, Đơn đã ký nhận); các cột lái xe/tài xế/kế toán duyệt giao hàng/ship nhận đơn bị bỏ qua. Trạng thái chỉ gồm: Đơn chưa gửi kế toán, Đơn đã gửi kế toán (kể cả khi đã có giờ Kế toán duyệt đơn, giờ này chỉ hiện trong chi tiết), Đã nhận (Đi giao xong); ghi đè thủ công vẫn áp dụng. Không cảnh báo quá 24h. Tab bị lỗi/đổi tên thì bỏ qua và ghi log, không làm hỏng trang. | Cao | Hoàn thành |
| FR-14.9 | **5 luồng & cảnh báo** (12/10/2026): đọc thêm tab `Khách_HN`/`Khách_SG` (khách/ship lấy tại kho, mốc cuối Ship nhận đơn); `DonHang_HN/SG` không đọc cột Ship nhận đơn. Mỗi đơn hiện mọi cảnh báo đang đúng, tự mất khi điều kiện hết: Kế toán sót đơn (mọi tab: Sale gửi KT, KT chưa duyệt, đủ 30 phút tính trong giờ 6h–18h; CHỈ khi trạng thái hiệu lực còn là "Đơn đã gửi kế toán" — đơn đã sang Đang giao / Đã nhận / Đã ký nhận hoặc ghi đè thủ công thì bỏ cảnh báo), Lái xe chưa chụp đơn (DonHang_HN/SG: Sale gửi >24h, chưa Tài xế gửi xác nhận, chưa ký nhận), Lái xe quên chụp (DonHang_HN/SG: đã ký nhận mà chưa Tài xế gửi xác nhận), Chưa nhận đơn quá 6 giờ (DonHang_HN/SG: Tài xế gửi xác nhận >6h chưa ký nhận), Khách/Ship chưa lấy (Khách_HN/SG: Sale gửi >2 ngày chưa Ship nhận đơn), Chưa chụp bill tàu (DonHang_MienNam: Sale gửi >24h chưa ký nhận). Đơn hủy/sự cố không cảnh báo. Bộ lọc "Cảnh báo" theo từng loại. |
| FR-14.10 | **Hộp chi tiết theo luồng** (13/10/2026): khung "Tiến trình xử lý" chỉ hiện node của luồng đơn — DonHang_HN/SG (và đơn chưa có trong sheet nào): Sale gửi đơn cho kế toán → Kế toán duyệt đơn → Lái xe → Tài xế gửi xác nhận giao hàng → Kế toán duyệt giao hàng → Đơn đã ký nhận; DonHang_MienNam: Sale gửi → Kế toán duyệt đơn → Đơn đã ký nhận; Khách_HN/SG: Sale gửi → Kế toán duyệt đơn → Kho (cột Lái xe) → Ship/Khách nhận đơn. Hai bảng có nút "Bỏ sắp xếp" đưa về thứ tự mặc định. | Cao | Hoàn thành |

## 3.15. FR-15: Sổ quỹ

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-15.1 | `/cashbook/` gộp phiếu HN/SG, quỹ ngân hàng và Tiền mặt; số dư từ mốc chốt gần nhất cộng phiếu sau mốc, bỏ phiếu hủy, quỹ chưa chốt hiện `Chưa chốt`. Không dùng cookie cơ sở. | Cao | Code/kiểm thử hoàn tất, migration `0033` đã áp; chờ deploy production |
| FR-15.2 | Quản lý có `cashbook.view`/`cashbook.manage` mặc định; bộ lọc ngày giờ VN, phiếu, nhóm, trạng thái, hạch toán, người tạo, nhân viên, đối tác/SĐT; sổ chi tiết phân trang và số dư lũy kế khi đủ điều kiện. | Cao | Code/kiểm thử cục bộ hoàn tất |
| FR-15.3 | Chốt số dư trong transaction, xem lịch sử và số chênh lệch; xuất ba bảng Excel/HTML với cột chọn trước, tối đa 20.000 dòng. Migration `0033` và đồng bộ `cash_book_accounts` phải hoàn tất trước khi chốt ban đầu. | Cao | Migration `0033` đã áp; chờ deploy production |
| FR-15.4 | **Đọc qua view (19/10/2026, migration `0070`, không đổi quy tắc nghiệp vụ):** mọi truy vấn của `/cashbook/` đọc view `v_cash_book_transactions` (khóa quỹ, số TK/chủ TK và các trường rút từ `cash_flows.raw` gom một chỗ); trang dữ liệu không còn trả cột `raw` (payload 100 dòng ~96 KB → ~21 KB). Thiếu view thì tự lùi về subquery cùng nội dung (fail-soft) và thử lại view sau 5 phút; kết quả hai đường giống hệt nhau. | Trung bình | Code/kiểm thử hoàn tất; áp DB/deploy chưa xác nhận |

## 3.16. FR-16: Khách hàng (trước đây là Báo cáo kinh doanh)

Tab cấp 2 `#business` của `/reports/` (mục cuối nhóm Báo cáo tổng hợp trên sidebar). Thay báo cáo tăng trưởng Sale / Khách / Mã hàng trước đây làm tay trên Google Sheets. Spec: `docs/superpowers/specs/2026-10-07-business-report-design.md`.

| **Mã** | **Mô tả** | **Ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-16.1 | Quyền xem `reports.business` (mặc định Quản lý, Trợ lý, Nhân viên sale — như các tab báo cáo khác). Số liệu **luôn gộp Hà Nội + Sài Gòn**, không theo bộ chọn cơ sở. Các tháng hiển thị từ **T3/2026** tới tháng hiện tại (bỏ T2 vì dữ liệu DB chỉ có từ 05/02). Ba mục: Tăng trưởng Sale, Tăng trưởng Khách hàng, Tăng trưởng Mã hàng; mỗi mục có KPI đầu mục (Doanh số tháng này, Quy đổi 30 ngày, Tháng trước, Tăng trưởng chung, TB 4 tháng, số sale / khách hoạt động / mã hoạt động). | Cao | Code hoàn thành |
| FR-16.2 | **Doanh số tháng** = Σ `invoices.total` (đã trừ giảm giá cả đơn) của hóa đơn `Hoàn thành` (điều kiện giống cột Trạng thái tab Hóa đơn: theo `raw->>'statusValue'`, trống thì suy từ mã trạng thái) có ngày bán trong tháng − Σ `|returns.total|` (đã trừ giảm giá trả) của phiếu trả `Đã trả` có ngày trả trong tháng. Tháng tính theo giờ Việt Nam. Hóa đơn `Đang xử lý`, `Đã hủy` không tính. | Cao | Code hoàn thành |
| FR-16.3 | **Định danh:** khách = (cơ sở, mã KH) — cùng mã ở HN và SG là hai khách khác nhau; chứng từ không có mã KH thì tìm mã theo tên khách chuẩn hóa trong danh mục khách cùng cơ sở (trùng tên lấy mã lớn nhất), không tìm thấy thì là Khách lẻ (mã rỗng). Mã hàng = mã hàng, gộp hai cơ sở. **Doanh số theo mã hàng** lấy từ dòng chi tiết: tổng chứng từ được phân bổ cho từng dòng theo tỷ lệ thành tiền dòng, nên tổng theo mã bằng tổng theo khách (lệch vài xu do làm tròn); chứng từ có tổng thành tiền dòng = 0 không phân bổ, dòng không có mã hàng không tính. | Cao | Code hoàn thành |
| FR-16.4 | **Sale = nhóm khách hàng trên KiotViet** (`customers.raw->>'groups'`), không lấy tên người bán trên hóa đơn. Toàn bộ lịch sử của khách đi theo **nhóm hiện tại**: khách đổi nhóm thì doanh số các tháng trước cũng chuyển sang sale mới. Khách không có nhóm, Khách lẻ, mã khách không có trong danh mục → dòng **"Chưa phân nhóm"** (không tính vào KPI "Số sale"). | Cao | Code hoàn thành |
| FR-16.5 | **Chỉ số mỗi dòng:** *Tháng hiện tại* = doanh số từ ngày 1 đến hôm nay; *Quy đổi 30 ngày* = tháng hiện tại × 30 / số ngày đã qua của tháng (gồm hôm nay); *Tăng trưởng* = quy đổi / doanh số tháng trước × 100%, tháng trước ≤ 0 thì hiện "—"; *TB 4 tháng* = (doanh số 3 tháng liền trước + quy đổi tháng này) / 4. **Khách hoạt động** = TB 4 tháng > 0; "SL Khách" của sale = số khách hoạt động thuộc nhóm đó. Tính ở server (`businessReport/businessMonths.js`), API trả sẵn. | Cao | Code hoàn thành |
| FR-16.6 | **Bảng:** Sale (Sale, SL Khách, TB 4 tháng, Tăng trưởng, Tháng hiện tại (đến dd/mm), rồi các tháng trước giảm dần tới T3); Khách hàng (Mã KH, Tên, Cơ sở, Sale, Level giá = email KiotViet `customers.raw->>'email'` (phần trước @: vip / lớn / vừa; trống hoặc khác => vừa), rồi các cột số liệu); Mã hàng (Mã, Tên, rồi các cột số liệu). Sắp xếp mặc định theo TB 4 tháng giảm dần. Bảng khách mặc định chỉ hiện khách hoạt động, có tìm kiếm, lọc theo Sale, lọc theo cơ sở và công tắc "Hiện cả khách không hoạt động". Mọi bảng có tìm kiếm, sắp xếp, phân trang như FR-07.2. | Cao | Code hoàn thành |
| FR-16.7 | **Panel chi tiết** (bấm dòng): thẻ tổng quan (Tháng này, Quy đổi 30 ngày, Tháng trước, Tăng trưởng, TB 4 tháng, Tổng từ T3/26) và biểu đồ cột theo tháng; panel Sale liệt kê khách của sale (bấm khách mở panel khách); panel Khách có top mã hàng 4 tháng gần nhất; panel Mã hàng có top khách 4 tháng gần nhất (tối đa 50 dòng). **Xuất file** từng bảng: một nút `Xuất file` mở hộp thoại chọn trường dùng chung của tab Báo cáo (mặc định chọn hết các cột đang hiện, có nút Xuất Excel / Xuất HTML có biểu đồ), theo bộ lọc đang chọn (cần `reports.business` và `reports.export`, tối đa 20.000 dòng). | Cao | Code hoàn thành |
| FR-16.8 | **Chốt tháng:** doanh số các tháng đã qua được chốt cứng vào bảng `business_monthly_*` (migration `0036`) bởi job FR-06.13 lúc ≥ 00:10 VN ngày mùng 1; tháng hiện tại và tháng chưa chốt tính trực tiếp bằng cùng câu SQL (cache 60 giây). Bảng sale dựng lại theo nhóm khách hiện tại khi hash hiệu lực thay đổi hoặc sau chốt/chốt lại; hash lưu bền qua restart. Nút **"Tính lại tháng"** (quyền `reports.business.refreeze`, mặc định chỉ Quản lý) chốt lại một tháng đã qua từ T3/2026 (`POST /api/business-report/refreeze`). Chưa áp migration → API trả 503 `BUSINESS_REPORT_NOT_READY`, giao diện báo "Đang dựng dữ liệu tháng cũ…". | Cao | Code hoàn thành; chưa áp migration `0036` / chưa deploy |
| FR-16.9 | **Sửa Team của sale:** ở bảng Tăng trưởng Sale, tài khoản có quyền `reports.business.editTeam` (mặc định chỉ Quản lý, cần `reports.business`) thấy cột Team là dropdown (các team hiện có, "Chưa có team", "+ Team mới…"); chọn xong lưu vào `sale_teams` (`PUT /api/business-report/sale-team`) và bảng tải lại ngay. Người không có quyền chỉ thấy chữ. Dòng "Chưa phân nhóm" không sửa được. | Trung bình | Code hoàn thành (16/10/2026); chưa deploy |
| FR-16.10 | **Tháng hiện tại tính sẵn (19/10/2026, migration `0068`, không đổi công thức):** job `businessCurrentMonthRefresh.js` ghi doanh số khách và khách × mã hàng của tháng đang chạy vào `business_current_month_*` sau mỗi lượt sync fast (tối đa 1 lượt/10 phút, chỉ khi có chứng từ/khách mới; chạy đầy đủ mỗi đêm sau 00:10 VN và khi sang tháng) bằng đúng câu SQL chốt tháng nên số tính sẵn = số live. Độ trễ khoảng 7–14 phút cộng cache 60 giây. Bảng cũ hơn 30 phút hoặc thiếu bảng thì báo cáo tính live như trước; tắt job bằng `BUSINESS_CURRENT_MONTH_ENABLED=false`. | Trung bình | Code/kiểm thử hoàn tất; áp DB/deploy chưa xác nhận |
| FR-16.11 | **Ghi chú và Tiếp khách lần cuối theo khách (22/10/2026, migration `0080`, mã cục bộ, chưa deploy):** bảng Doanh số theo khách thêm 2 cột sau Level giá, chỉ hiện với `reports.business.customerNotes` (Quản lý, Trợ lý, Nhân viên sale; cần `reports.business`): **Ghi chú** (nút Chi tiết kèm số note, không mở hộp chi tiết số liệu) và **Tiếp khách lần cuối** (`dd/mm/yyyy` = ngày lớn nhất trong tập ngày "đã đi", chữ mờ khi chưa có). Hộp **Chi tiết khách** gồm Thông tin chung (định vị kho; số lượng kho ≥ 0; ảnh kho ≤ 5 MB, tối đa 10 ảnh / khách, nén ở trình duyệt, dán Ctrl+V; quy mô kho Chưa có/Nhỏ/Vừa/To; đối thủ; hình thức bán hàng chọn nhiều: Bán sàn, Bán cửa hàng, FB ads, FB live, Sang tay, Kho buôn) và Note kiểu tin nhắn (mới nhất ở trên; tối đa 1 note / khách / ngày theo giờ VN, 2000 ký tự; chỉ sửa trong ngày tạo, qua ngày chỉ đọc). **Quyền sửa** = `reports.business.customerManage` (mặc định chỉ Quản lý) hoặc (`customerNotes` và được Quản lý gán vào `customer_editors` của khách đó); chỉ `customerManage` sửa Tiếp khách lần cuối (lịch chọn nhiều ngày, không ngày tương lai) và gán người sửa (chỉ tài khoản nội bộ đang hoạt động). Người không có quyền sửa thấy hộp ở chế độ chỉ-đọc. Khóa khách `customer_key = nameKey(tên)` — khách đổi tên mất liên kết. Xuất Excel/HTML bảng khách thêm cột Tiếp khách lần cuối khi người xuất có `customerNotes` (không xuất note/ảnh). Thiếu migration: đọc trả rỗng, ghi trả 503 `MIGRATION_PENDING`. Spec: `docs/superpowers/specs/2026-10-22-customer-notes-design.md`. | Trung bình | Code/kiểm thử hoàn tất; áp DB/deploy chưa xác nhận |

## 3.17. FR-17: Báo cáo Marketing

Tab cấp 2 `/reports/#marketing`; nguồn và nghiệm thu tại [marketing-report-setup.md](../marketing-report-setup.md). Các yêu cầu dưới đây thuộc bản bổ sung ngày 08/10/2026; trạng thái triển khai production và cấp quyền nguồn được kiểm tra riêng.

| Mã | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-17.1 | Quyền `reports.marketing` mặc định Quản lý, Trợ lý, Nhân viên Marketing; kiểm tra menu, trang và API. Xem toàn bộ page, không dùng cơ sở chung để suy diễn phạm vi. | Cao |
| FR-17.2 | Đọc ba workbook cấu hình qua `MARKETING_REPORT_SPREADSHEET_ID`, `MARKETING_PHONES_SPREADSHEET_ID`, `MARKETING_ADS_SPREADSHEET_ID`; service account Viewer, không ghi ngược vào Sheets nguồn (riêng chi phí ADS được sao vào bảng `marketing_ads_costs`, xem FR-17.9). Giữ kết quả công thức và định dạng SĐT. | Cao |
| FR-17.3 | Bốn phần BC tháng, Check tỷ lệ nhận số, Sao lưu SĐT, Chi phí; bộ lọc riêng, mục lục chuyển nhanh. Báo cáo tháng mặc định tháng hiện tại giờ Việt Nam; không có tháng thì dữ liệu rỗng. SĐT mặc định toàn bộ sáu tab CHUẨN, không khử trùng xuyên page. Chi phí phân biệt hai khối Hữu Nghị/Quảng Châu và dòng tổng/dòng ngày để tránh cộng trùng. | Cao |
| FR-17.4 | Bấm dòng tổng quan hoặc Enter/Space mở hộp chi tiết hình chữ nhật theo mẫu Báo cáo kinh doanh. Theo cùng bộ lọc/snapshot, đóng X/Esc/nền, giữ focus. Số tổng nguồn và số dòng tìm thấy không khớp phải báo rõ, không điều chỉnh nguồn. Không dựng lịch sử từ THÔ hoặc đọc KiotViet. | Cao |
| FR-17.5 | GET `/api/marketing-report/metadata`, `/monthly`, `/receipt-check`, `/phones`, `/costs`, `/detail`; `Cache-Control: no-store`, cache nguồn tối đa 5 phút, gộp đọc trùng và nguồn tải độc lập. Làm mới 5 phút khi tab đang hiển thị; lỗi giữ bản cũ/thời điểm cũ. Hộp chi tiết giữ snapshot tới khi cập nhật, bỏ phản hồi lỗi thời. | Cao |
| FR-17.6 | Tái sử dụng Design System, Chart.js, KPI, panel/bảng sáng/tối; tìm kiếm không dấu, sắp xếp trước phân trang 100 dòng, ẩn/hiện cột; bảng cuộn trong khung trên điện thoại. Ô lỗi/thiếu hiện `—`, không đổi 0. | Cao | Hoàn thành |
| FR-17.7 | **Sửa trực tiếp Khách mới / Ghi chú ngược lại Google Sheets:** người dùng có quyền `reports.marketing.edit` (mặc định Quản lý, Marketing) có thể bấm sửa trực tiếp ô Khách mới và Ghi chú trên bảng Báo cáo tháng; dữ liệu đồng bộ thẳng về tab nguồn trên Google Sheets qua `PUT /api/marketing-report/monthly/row`. | Cao | Hoàn thành |
| FR-17.8 | **Đối chiếu doanh số KiotViet & Xuất file:** bảng Báo cáo tháng bổ sung cột Doanh số KiotViet lấy theo tên khách chuẩn hóa; hỗ trợ xuất báo cáo định dạng XLSX và HTML qua `GET /api/marketing-report/export/fields` và `GET /api/marketing-report/export` (yêu cầu thêm `reports.export`). | Cao | Hoàn thành |
| FR-17.9 | **Tính sẵn trong Postgres (19/10/2026, migration `0069`, không đổi quy tắc nghiệp vụ, chỉ đổi độ tươi và hiệu năng):** (a) chi phí ADS được `marketingAdsSync.js` đồng bộ từ Google Sheets vào `marketing_ads_costs` mỗi 30 phút (job chạy cùng `pancakeScheduler`, tức khi `PANCAKE_MARKETING_SYNC_ENABLED=true`); khi bảng đã có dữ liệu và lần đồng bộ thành công cách đây ≤ 3 giờ thì báo cáo Chi phí **không còn gọi Google Sheets lúc request**, ngược lại đọc Sheets như trước, nên số chi phí có thể chậm tới ~30 phút so với sheet; (b) doanh số KiotViet ghép theo tên khách chuẩn hóa bằng SQL (`tks_name_key()` + view `v_marketing_customer_revenue`), tháng hiện tại lấy từ bảng của FR-16.10 khi còn mới ≤ 30 phút, thiếu thì lùi về đường RAM cũ; (c) kết quả gộp SĐT Pancake được dựng sẵn vào `marketing_phone_summary` ở cuối mỗi lượt đồng bộ Pancake, bảng thiếu hoặc lệch quan sát thì lùi về gộp JS. | Trung bình | Code/kiểm thử hoàn tất; áp DB/deploy chưa xác nhận |

## 3.18. FR-18: Lịch sử chỉnh sửa tài khoản

| **Mã** | **Yêu cầu chi tiết** | **Mức ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-18.1 | Tab `/account/#history` (quyền `account.users`) hiển thị nhật ký bất biến mọi thao tác quản trị tài khoản: tạo tài khoản, cập nhật thông tin, đặt lại mật khẩu, xóa tài khoản, thay đổi phân quyền tính năng. Dữ liệu lưu trong bảng `account_audit_log` (migration `0040`). | Cao | Hoàn thành |
| FR-18.2 | Bảng ghi nhận `actor_username`, `target_username`, loại thao tác `action` và danh sách chi tiết thay đổi `changes` (trường, giá trị trước/sau; phân quyền ghi rõ quyền thêm/bớt). Tuyệt đối không lưu mật khẩu thô hoặc mật khẩu đã băm. Quyền `SELECT` bị thu hồi khỏi vai trò `reporting_readonly`. | Cao | Hoàn thành |

## 3.19. FR-19: Lịch làm việc và hạn đăng ký nghỉ phép

| **Mã** | **Yêu cầu chi tiết** | **Mức ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-19.1 | Lịch làm việc theo ngày và nhân viên lưu trong `hr_leave_work_schedules` (migration `0038`); giờ bắt đầu ca làm việc mặc định toàn công ty là sáng **07:45** và chiều **12:30**. Giao diện chỉnh lịch theo ngày (nút "Lịch làm việc") đã gỡ từ 2026-10-15. | Cao | Hoàn thành |
| FR-19.2 | Hệ thống tính toán hạn nộp đơn tự động và gán nhãn `timing_status` (`Đúng hạn`, `Xin muộn`, `Vi phạm`) độc lập với trạng thái phê duyệt. Lịch sử các lần gửi đơn được lưu bất biến trong `hr_leave_submissions`. | Cao | Hoàn thành |
| FR-19.3 | Cho phép mọi tài khoản nội bộ đang hoạt động (trừ Khách) dù chưa được liên kết với hồ sơ `hr_employees` vẫn có thể tự gửi đơn xin nghỉ phép qua web (migration `0042`); cơ sở lấy từ đơn và áp dụng giờ làm việc mặc định. | Cao | Hoàn thành |

## 3.20. FR-20: Trạng thái nhân sự và quy định phúc lợi

| **Mã** | **Yêu cầu chi tiết** | **Mức ưu tiên** | **Trạng thái** |
|---|---|---|---|
| FR-20.1 | Phân biệt trạng thái làm việc `employment_status` (`active` = Đang làm việc / `resigned` = Đã nghỉ việc) trong `hr_employees` (migration `0041`) khỏi cơ chế xóa mềm `is_active`. Chuyển sang `resigned` tự động khóa tài khoản liên kết (`lock_reason = 'hr_resigned'`); chuyển lại `active` tự động mở khóa. | Cao | Hoàn thành |
| FR-20.2 | Tài liệu quy định công ty bổ sung tài liệu dựng sẵn thứ 3: "Chi tiêu & Phúc lợi" (`phuc-loi`, migration `0039`) hiển thị đầy đủ quy định chế độ phúc lợi và chi tiêu công đoàn. | Cao | Hoàn thành |
| FR-20.3 | Tài liệu quy định công ty bổ sung tài liệu dựng sẵn thứ 4: "Quy định treo hàng" (`treo-hang`, migration `0049`) gồm quy định đơn treo chờ hàng, treo giữ hàng và mức phạt 100.000đ / 500.000đ / cân nhắc thôi việc. | Cao | Hoàn thành |

# 4. Yêu cầu phi chức năng (Non-functional Requirements)

| **Mã** | **Hạng mục**         | **Mô tả yêu cầu**                                                                                                                               |
|--------|----------------------|-------------------------------------------------------------------------------------------------------------------------------------------------|
| NFR-01 | Hiệu năng            | Mỗi tab báo cáo tải riêng (payload Tổng quan ~10 KB thay vì ~5 MB); cache hit phản hồi tức thì; Vòng đời đơn hàng trả 1 trang (~8 KB) thay vì cả ~60K đơn. |
| NFR-02 | Khả dụng             | Render.com, mục tiêu uptime ≥ 99% trong giờ hành chính; chỉ một instance (trạng thái tiến trình).                                               |
| NFR-03 | Bảo mật              | HTTPS; secret (Service Account, DB URL, JWT, KiotViet, Telegram) chỉ ở biến môi trường; cơ sở và quyền luôn xác thực ở server; workbook công nợ/vị trí hàng chỉ Viewer; webhook xác thực bằng secret; mật khẩu bcrypt; PII nghỉ phép thu hồi `SELECT` khỏi `reporting_readonly`. |
| NFR-04 | Khả năng mở rộng     | Kiến trúc mô-đun; thêm quyền/trang theo `featureRegistry.js`; schema đổi bằng migration.                                                         |
| NFR-05 | Usability            | Thao tác lọc/tìm/sắp xếp trong 1–2 thao tác; bảng lớn phân trang không đơ UI; hỗ trợ desktop/tablet/điện thoại; Light/Dark.                     |
| NFR-06 | Bảo trì              | Mã nguồn theo mô-đun, comment tiếng Việt; tài liệu khớp code (README, SCHEMA, BRD/SRS/BPMN).                                                    |
| NFR-07 | Giới hạn IO DB       | Rollup/job tổng hợp chỉ ghi dòng thật sự đổi hoặc dựng 1 lần/đêm (bài học sự cố Disk IO Supabase 2026-09-28); `PG_POOL_MAX` mặc định 7 vì 2 instance × max ≤ 15 của session pooler. |
| NFR-08 | Nhật ký & debug      | Log chi tiết lỗi API; `/api/debug` kiểm tra kết nối Postgres, không lộ secret.                                                                  |
| NFR-09 | Độ trễ đồng bộ       | Dữ liệu KiotViet vào Postgres theo nhịp polling (fast 7 phút, slow 20 phút) + rollup nóng ngay sau lượt fast; tồn kho quét toàn bộ tối đa 10 phút/lần; báo cáo hàng hóa và chi tiết hóa đơn 90 ngày cập nhật theo đêm. |
| NFR-10 | Nhất quán thời gian  | Ngày hôm nay, bucket ngày và `updatedAt` theo Asia/Ho_Chi_Minh, độc lập timezone máy chủ.                                                       |
| NFR-11 | An toàn xuất dữ liệu | API xuất chỉ nhận khóa bảng/trường hợp lệ (`EXPORT_TABLE_NOT_ALLOWED`, `EXPORT_FIELD_NOT_ALLOWED`), kiểm tra trước khi nạp dữ liệu, mã truyền vào SQL bằng tham số, vô hiệu hóa chuỗi có thể bị Excel hiểu là công thức. |
| NFR-12 | Kiểm thử tự động     | `node:test` (177 file, 1.704 test tại 05/10/2026) bao phủ auth, HR, Telegram, dashboard, export, đồng bộ, migration (PGlite) và frontend (JSDOM); migration integration chỉ chạy với `SUPABASE_TEST_DB_URL` tách biệt. |
| NFR-13 | Tải xuất file        | Tối đa 2 file xuất đồng thời, hàng đợi tối đa 8; vượt → `503 EXPORT_BUSY`; yêu cầu bị hủy khi đang chờ bị bỏ khỏi hàng đợi.                      |
| NFR-14 | Độ trễ lấy danh sách trường | Với bảng cố định, `POST /api/export/fields` dưới 1 giây vì không truy vấn nặng.                                                           |
| NFR-15 | Chuẩn nhãn trường xuất | Nhãn theo FR-07.8, bị test (`exportFieldCatalog.test.js`, `exportService.test.js`) chặn khi vi phạm.                                         |
| NFR-16 | Bot quản lý nghỉ phép | Token/secret chỉ ở môi trường; webhook xác thực secret, quyền và cơ sở kiểm tra lại khi thao tác; quét 5 giây cần máy chủ chạy liên tục; sự kiện/inbox/giao tin bền vững tiếp tục khi máy chủ hoạt động lại; migration `0029` và `0030` phải áp trước bản web mới dù bot tắt. |
| NFR-17 | Đồng bộ Thu mua nhiều người | Sau snapshot ban đầu, client hiển thị dùng cursor lịch sử và lấy delta thay vì tải lại toàn bộ dòng sau mỗi sự kiện. Delta đọc cùng snapshot repeatable-read, tối đa 500 order IDs; cursor sai/quá mới/không nhất quán hoặc vượt mức phải trả reset để client lấy snapshot đầy đủ. Giữ nguyên draft, kiểm version/conflict và idempotency. Đo p50/p95 và payload trên staging trước khi đặt mục tiêu độ trễ production. |

# 5. Yêu cầu giao diện người dùng (UI Requirements)

## 5.1. Bố cục tổng thể

- **Sidebar trái:** logo, nhóm điều hướng theo quyền, thu gọn được; trên điện thoại là drawer.
- **Header:** tên trang, bộ chọn cơ sở, chuông thông báo, lịch nghỉ phép, theme, hồ sơ.
- **Mỗi tab báo cáo** chia thành các mục đánh số; đầu mỗi mục có KPI then chốt; mỗi bảng có thanh công cụ gồm tìm kiếm, bộ lọc Từ–Đến (nếu có), nút Xuất.
- **Quản lý công nợ:** 4 KPI, biểu đồ sale/lịch thanh toán, top 10 nợ hiện tại/quá hạn và bảng thao tác 10 cột; mặc định lọc `Còn nợ`; hỗ trợ bàn phím, Light/Dark, reduced motion.
- **Báo cáo kinh doanh:** 3 mục Tăng trưởng Sale / Khách hàng / Mã hàng, không có bộ lọc Từ–Đến (cột theo tháng từ T3/2026); bấm dòng mở panel chi tiết có biểu đồ cột theo tháng; nút "Tính lại tháng" chỉ hiện với người có quyền (FR-16).

## 5.2. Trạng thái giao diện cần xử lý

- **Loading** khi tải tab lần đầu; **làm mới nền** (SSE/tab quay lại) không che giao diện.
- **Lỗi API:** thông báo tiếng Việt kèm nội dung lỗi từ server; **dữ liệu trống:** empty state.
- **Không có quyền:** mục/tab bị ẩn; truy cập trực tiếp trang không có quyền bị chuyển hướng.
- **Khách:** chỉ thấy trang Tài khoản/hồ sơ.

# 6. Đặc tả API

Mọi API (trừ `health`, webhook, `auth/login`, quên mật khẩu, `google-config`) yêu cầu cookie `tks_auth`. Lỗi thường có dạng `{ "error": "...", "code": "..." }`.

## 6.1. GET /api/dashboard

**Quyền:** ít nhất một `reports.*`; mỗi tab cần quyền tương ứng (`reports.overview|products|invoices|customers|debt`), phần ngoài quyền bị cắt (`dashboardPermissionFilter.js`).

**Query:** `view` (xem FR-05.1); bộ lọc theo tiền tố — chỉ còn `inMode|inDays|inFrom|inTo` (Hóa đơn và doanh thu theo ngày ở Tổng quan; `ov*` đã bỏ 2026-10-05; `pr*`/`np*`/`ni*`/`cu*` đã bỏ 16/10/2026, tham số cũ bị bỏ qua); `mode` ∈ `days` | `range` | `all`; `days` dự phòng cho client cũ.

**Response (HTTP 200, rút gọn — mỗi `view` chỉ trả lát cắt tương ứng, khai báo ở `dashboardViews.js` `VIEW_PAYLOAD`):**
```json
{
  "updatedAt": "05/10/2026 15:30:00",
  "filters": { "products": {}, "invoices": {}, "customers": {}, "newProducts": {}, "newlyImported": {} },
  "kpi": {
    "totalProducts": 0, "totalStock": 0, "inStockCodes": 0, "lowStockCount": 0, "totalInventoryValue": 0,
    "totalCustomers": 0, "customersWithDebt": 0, "totalDebt": 0
  },
  "overview":  { "revenueByDay": [], "periodRevenue": 0, "periodGrossRevenue": 0, "periodReturnAmount": 0, "periodInvoices": 0, "periodCancelledInvoices": 0 },
  "products":  { "newProducts": {}, "topSellingProducts": [], "topSellingParentCategories": [], "allSellingProducts": [], "allSellingParentCategories": [],
                 "newlyImported": { "label": "", "count": 0, "products": [], "salesRevenue": 0, "salesQty": 0 } },
  "invoices":  { "revenueByDay": [], "periodRevenue": 0, "periodReturnAmount": 0, "periodInvoices": 0, "periodCancelledInvoices": 0, "transactionsReport": {} },
  "customers": { "topDebt": [], "topRevenue": [] },
  "allProducts": [],
  "debtManagement": { "available": true, "sourceSheet": "Công nợ HN", "dataWarnings": [], "kpi": {}, "bySale": [], "byPaymentSchedule": [], "topCurrentDebt": [], "topOverdueDebt": [], "customers": [] }
}
```
Đã gỡ khỏi payload 2026-10-05 (giao diện không dùng): `kpi.revenueToday`/`invoicesToday`/`cancelledToday`/`activeProducts`/`inventoryValueCategoryCount`, `filters.overview`, `invoices.returnsCount`/`totalReturns`/`periodGrossRevenue` (`overview.periodGrossRevenue` vẫn còn), `stockByCategory`, `stockValueByCategory`, `products.newlyImported.topByRevenue`/`salesByCategory`/`countByCategory`.

`debtManagement.customers[]` gồm `customerKey`, `customerName`, `sale`, `paymentSchedule`, `openingDebt`, `currentDebt`, `overdueDebt`, các tỷ lệ, `alertCodes` (`uncollected`/`overdue`), `dataIssues`, `workflowStatus`, `needsAction`, `canEditStatus`, `alertSignature`, `updatedBy`, `updatedAt`.

**Lỗi:** 400 `INVALID_VIEW`; 500 `{ error, detail, code }`.

`GET /api/dashboard/events` — SSE, sự kiện `dashboard-updated`, heartbeat `:heartbeat` mỗi 25 giây (xem FR-05.3).

## 6.2. Các API báo cáo phụ

| **Endpoint** | **Quyền** | **Mô tả** |
|---|---|---|
| `GET /api/customer-suggest?q&limit` | `reports.overview` | Gợi ý mã/tên khách (bảng `customers` nhẹ). |
| `GET /api/customer-product-revenue?code&name` | `reports.business` (trước 16/10/2026: `reports.overview`; cùng áp cho `/api/customer-suggest`) | Doanh thu 90 ngày theo sản phẩm của 1 khách (`customer_invoice_lines_90d`, đã trừ hàng trả). |
| `GET /api/expected-arrivals`, `GET /api/expected-arrivals/export/fields`, `GET /api/expected-arrivals/export` | `reports.products.expected` (20/10/2026; không cần `reports.products`/`reports.export`) | Bảng Dự kiến hàng về đọc từ `product_container_expected` (tính sẵn bởi job `expectedRefresh.js`); lọc `source` (tên sheet), `container`, `status` (cột B), `q`; export nhận `format=xlsx|html`, `columns`. Từ 21/10/2026: JSON thêm `fullAccess`, dòng thêm `status`/`listedAt`/`unitPriceCny`/`vietnamPrice` (ba trường giá bị bỏ khi thiếu `reports.overview.containers.full`); xuất file thêm cột giá theo quyền. |
| `GET /api/product-report`, `GET /api/product-report/customers?code=` | `reports.products` | Bảng Báo cáo hàng hóa (34 cột; bóc Giá trị có bán + Đơn giá HN/SG khi thiếu `reports.products.price`) và khung Chi tiết doanh số khách theo mã. |
| `GET /api/inventory-value-history?from&to` | `reports.overview` | Giá trị tồn kho theo ngày theo cơ sở đang xem; bảng chưa migrate → trả rỗng. |
| `GET /api/invoice-detail?code&branch` | `reports.invoices` | Chi tiết hóa đơn; `branch` bắt buộc khi đang xem "Cả hai" và phải thuộc phạm vi đang xem. |
| `PATCH /api/debt-management/sale-feedback`, `/manager-feedback` | `reports.debt.saleFeedback` / `reports.debt.managerFeedback` | Body `{ branch: 'hanoi'\|'saigon', customerId, cycleDate, value }` (≤1000 ký tự); ghi phản hồi + 1 dòng lịch sử nếu nội dung đổi. 409 `DEBT_CYCLE_CHANGED`, 404 `DEBT_CUSTOMER_NOT_FOUND`. |
| `PATCH /api/debt-management/status` | `reports.debt.edit` | Body `{ branch, customerId, cycleDate, status }`; trạng thái thuộc 4 giá trị cố định. Sửa ngày cũ: thêm `historical: true` + `cycleDate` (trong 7 ngày). |
| `PATCH /api/debt-management/schedule` | `reports.debt.schedule` | Body `{ branch, customerId, scheduleDays }` (1–30); ghi nhật ký lịch TT + lịch sử chu kỳ. |
| `GET /api/debt-management/feedback-history`, `GET /api/debt-management/schedule-log` | `reports.debt` | Lịch sử chỉnh sửa của chu kỳ hiện tại (theo cơ sở đang xem); nhật ký lịch TT (lọc `branch` + `customerId`). |
| `GET /api/debt-management/cycles` | `reports.export` | Các bản chốt công nợ còn lưu (7 ngày gần nhất, mới nhất trước) cho ô "Bản chốt công nợ" trong hộp thoại Xuất file. Xuất bảng `debt.management` nhận thêm `context.debtCycleDate` (`YYYY-MM-DD`); bỏ trống = bản mới nhất; ngày ngoài 7 ngày → 404 `DEBT_CYCLE_NOT_FOUND`, sai định dạng → 400 `INVALID_CYCLE_DATE`. |
| `GET /api/business-report/sales`, `/customers`, `/products` | `reports.business` | Ba bảng Báo cáo kinh doanh, gộp HN + SG: `months`, `kpis`, `rows` (mỗi dòng có `series` theo tháng, `current`, `normalized`, `prev`, `growth`, `avg4`, `active`) — FR-16. |
| `GET /api/business-report/detail?kind=sale\|customer\|product&key=` | `reports.business` | Panel chi tiết; `key` = tên sale / `<branch>:<mã KH>` / mã hàng; 404 khi không tìm thấy, 400 khi `kind` sai. |
| `PUT /api/business-report/sale-team` | `reports.business.editTeam` | Body `{ saleName, teamName }`; đổi team của 1 sale (bảng `sale_teams`), team rỗng/"Chưa có team" = bỏ khỏi team; 404 sale không có trong bảng, 400 "Chưa phân nhóm" hoặc team > 60 ký tự. |
| `POST /api/business-report/refreeze` | `reports.business.refreeze` | Body `{ month: 'YYYY-MM' }`; chốt lại một tháng đã qua (từ T3/2026), 400 nếu tháng không hợp lệ hoặc là tháng hiện tại. |
| `GET /api/business-report/customer-meta` | `reports.business.customerNotes` | `{ customers: { [key]: { lastVisit, noteCount } } }` cho 2 cột mới của bảng khách; thiếu bảng → `{}` |
| `GET /api/business-report/customer-profile?key=` | `reports.business.customerNotes` | Dữ liệu hộp Chi tiết khách: `profile`, `images`, `notes` (mới → cũ, có `editable`), `visitDays`, `lastVisit`, `editors`, `canEdit`, `canManage`, `today`; 404 `CUSTOMER_NOT_FOUND` nếu `key` không có trong bảng khách |
| `PUT /api/business-report/customer-profile` | `customerNotes` + là người sửa của khách (hoặc `customerManage`) | Lưu Thông tin chung; 403 `CUSTOMER_EDIT_FORBIDDEN`, 400 `INVALID_PROFILE` |
| `POST /api/business-report/customer-profile/notes`, `PUT .../notes/:id` | như trên | Tạo / sửa note (1 note / khách / ngày, chỉ sửa trong ngày VN): 409 `NOTE_EXISTS_TODAY`, 409 `NOTE_LOCKED`, 400 `INVALID_NOTE` |
| `POST /api/business-report/customer-profile/images?key=`, `DELETE .../images/:id?key=` | như trên | Thêm (multipart `file`, ≤ 5 MB, PNG/JPEG/GIF/WebP, ≤ 10 ảnh / khách: 413 `IMAGE_TOO_LARGE`, 409 `IMAGE_LIMIT`) / xóa ảnh kho |
| `GET /api/business-report/customer-profile/images/:id` | `reports.business.customerNotes` | Nội dung ảnh, `ETag` sha256, cache dài `private, immutable`, hỗ trợ 304 |
| `PUT /api/business-report/customer-profile/visits`, `PUT .../editors`, `GET .../assignable-users` | `reports.business.customerManage` | Thay tập ngày "đã đi" (`dates`), thay danh sách người được sửa (`userIds`), liệt kê tài khoản có thể gán |
| `GET /api/business-report/export/fields?kind&q&sale&branch&inactive` | `reports.business` + `reports.export` | Danh sách trường cho hộp thoại Xuất file (cùng dạng `/api/export/fields`, kèm số dòng theo bộ lọc). |
| `GET /api/business-report/export?kind&format=xlsx\|html&columns&q&sale&branch&inactive` | `reports.business` + `reports.export` | Xuất bảng theo bộ lọc, chỉ các cột trong `columns` (khóa cách nhau dấu phẩy, whitelist theo bảng — sai/rỗng → 400 `INVALID_COLUMNS`; bỏ tham số = tất cả cột), tối đa 20.000 dòng (400 `TOO_MANY_ROWS`). Mọi API `/api/business-report/*` trả 503 `BUSINESS_REPORT_NOT_READY` khi chưa áp migration `0036`. |
| `GET /api/debug`, `GET /health` | `reports.*` / công khai | Kiểm tra kết nối Postgres / health check. |

`GET /api/search` và `GET /api/customer-product-top` đã gỡ 2026-10-05 (FR-07.9).

## 6.3. Xuất file — `POST /api/export/fields` và `POST /api/export`

**Quyền:** `reports.export`. **Body:** `tableKey` (một trong các khóa ở FR-07.5), `filters`, `context`, `tableSearch`, `columns` (ánh xạ khóa worksheet → danh sách khóa trường; chỉ `/api/export`), `format` (`xlsx` mặc định | `html`).

- `/api/export/fields` trả `{ tableKey, title, selectionMode: 'custom'|'all-only', worksheets: [{ key, name, rowCount, fields: [{ key, label, type, description, selected }] }] }`.
- `/api/export` trả file kèm `Content-Disposition` (`<HN|SG|TKS>_<tên bảng không dấu>_<yyyymmdd_hhmm>.xlsx`). Luồng: kiểm tra hợp lệ → xin chỗ xuất (2 đồng thời, hàng đợi 8) → mã dòng từ `getDashboardData()` → `readRowsByCodes()` → ExcelJS/HTML.
- **Lỗi:** `400 EXPORT_TABLE_NOT_ALLOWED | EXPORT_FIELD_NOT_ALLOWED | EXPORT_FIELDS_REQUIRED | EXPORT_NO_FIELDS_SELECTED | EXPORT_NO_CUSTOMER_SELECTED | EXPORT_SOURCE_NOT_ALLOWED`; `404 EXPORT_NO_DATA`; `503 EXPORT_BUSY`; `499 EXPORT_ABORTED`.

## 6.4. Kiểm tra đứt hàng & Trả NCC (`/api/products/*`, quyền `reports.products`)

`POST /api/products/supplier-returns/import` (multipart, file Excel + cơ sở), `GET /api/products/supplier-returns/import-status`; `POST /api/products/stockout-{recent|30d|90d}/scan` → `{ jobId }`, `GET …/:jobId/progress`, `GET …/:jobId/result`.

## 6.5. API xác thực & tài khoản

| **Endpoint** | **Mô tả** |
|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Đăng nhập (xem FR-08.1) / đăng xuất / thông tin phiên: `permissions`, `pageFeatures`, `branches`, `isSeniorAdmin`. |
| `POST /api/auth/google`, `GET /api/auth/google-config` | Đăng nhập Google; cấu hình công khai `{ clientId, registrationOpen }`. |
| `POST /api/auth/register` | Tự đăng ký — hiện trả 403 `REGISTRATION_DISABLED` (FR-08.3). `/register/channels`, `/register/send-otp`, `/register/verify` đã gỡ 2026-10-05. |
| `POST /api/auth/forgot-password/channels`, `/send-otp`, `/verify` | Quên mật khẩu bằng OTP (FR-08.4). |
| `GET/POST /api/auth/profile` | Xem hồ sơ (`hrManaged`, `telegramEditable`…) / đổi họ tên (+ ID Telegram nếu là Quản lý); không đổi email: 403 `EMAIL_CHANGE_LOCKED` (TK nhân sự) hoặc 409 `EMAIL_CHANGE_REQUIRES_OTP` (TK thường) (FR-08.5, FR-08.6). |
| `POST /api/auth/profile/contact-change` `{ field: 'email', value }`, `POST /api/auth/profile/contact-change/verify` `{ challengeId, otp }` | Đổi email tài khoản thường bằng OTP gửi tới email mới; TK nhân sự 403 `EMAIL_CHANGE_LOCKED`; `field: 'phone'` 403 `PHONE_CHANGE_LOCKED`; vượt giới hạn gửi/nhập sai → 429 (FR-08.5). |
| `POST /api/auth/recovery`, `POST /api/auth/change-password` | Đổi email khôi phục (body có `soDienThoai` → 400 `PHONE_CHANGE_NOT_ALLOWED`) / đổi mật khẩu (FR-08.5). |
| `GET/POST /api/admin/users`, `PUT/DELETE /api/admin/users/:id`, `POST /api/admin/users/:id/reset-password`, `GET /api/admin/permissions/catalog`, `GET/PUT /api/admin/users/:id/permissions` | Quản lý người dùng và phân quyền (FR-08.7, FR-08.8). |
| `POST/GET /api/role-requests`, `GET /api/role-requests/:id`, `PATCH /api/role-requests/:id/status` | Yêu cầu đổi vai trò (FR-08.9). |
| `GET/POST /api/branch` | Xem/đổi cơ sở đang xem (cookie `tks_branch`). |
| `GET /api/notifications`, `/unread-count`; `PATCH /api/notifications/:id/read`, `/read-all`; `DELETE /api/notifications/:id`, `DELETE /api/notifications` | Chuông thông báo. |

## 6.6. API Nhân sự (`/api/hr/*`)

| **Endpoint** | **Quyền** | **Mô tả** |
|---|---|---|
| `GET /api/hr/leave-requests` (+ `/:id`, `/summary/urgent-flags`) | `hr.leave` | Danh sách/chi tiết đơn nghỉ, bộ lọc cơ sở/phòng ban/tên/ngày; tổng hợp nghỉ gấp. |
| `GET /api/hr/leave-requests/stream` | `hr.leave` | SSE đơn nghỉ phép theo thời gian thực. |
| `POST /api/hr/leave-requests/export` | `hr.leave` | Xuất Excel đơn nghỉ phép. |
| `POST /api/hr/leave-requests` | `hr.leave.absence.manage` | Nhập tay "Tự ý nghỉ (HR ghi nhận)". |
| `PATCH /api/hr/leave-requests/:id/status` | `hr.leave.manage` + phạm vi | Đổi trạng thái kèm `expectedVersion`, xung đột 409; web sửa/mở lại. |
| `GET /api/hr/leave-requests/self/context`, `POST /api/hr/leave-requests/self` | Tài khoản + HR hoạt động | Hồ sơ tin cậy và tự gửi đơn. |
| `POST /api/telegram/manager-leave/miniapp/context`, `/reject` | Telegram initData | Hạn15 phút và phiên bản hiện tại. |
| `GET /api/hr/employees`, `GET /api/hr/employees/export` | `hr.employees` | Danh sách nhân sự và xuất Excel. |
| `POST /api/hr/telegram/link-code[/assign]` | `hr.leave` (`/assign`: `hr.leave.manage`) | Trả 410 `TELEGRAM_SHEET_LINK_DISABLED`. `GET /api/hr/telegram/link-status` đã gỡ 2026-10-05 (ID Telegram xem ở hồ sơ, FR-08.6). |
| `GET /api/hr/rules/documents`, `GET …/:id/file` | `hr.rules` | Danh sách và tải tài liệu quy định. |
| `POST /api/hr/rules/documents`, `POST …/restore-defaults`, `DELETE …/:id` | `hr.rules.manage` | Tải PDF lên, khôi phục mặc định, gỡ. |
| `POST /api/telegram/manager-leave/webhook` | secret | Webhook bot quản lý (xem FR-10.8); không dùng phiên JWT. |

## 6.7. API Vòng đời đơn hàng, Vị trí hàng, Đồng bộ

- `/api/shipment/lifecycle/*` — xem FR-14 (GET `/`, GET `/history`, GET `/order-detail`, GET `/:orderCode`, POST `/:orderCode/override`, POST `/export`).
- `/api/cashbook/*` — xem FR-15 (GET `summary`, `entries`, `filter-options`, `checkpoints`, `export`; POST `checkpoints`).
- `/api/stock-positions/*` — xem FR-13.6 đến FR-13.13 (`GET /api/stock-locations` đã gỡ 30/10/2026, trả 404).
- `POST /api/stock-positions/import?branch=HN|SG&mode=add|replace&commit=0|1` — multipart `file` và `rows` JSON tùy chọn; xem FR-13.8. `rows` thay dữ liệu nhập từ file, không truyền kế hoạch ghi đáng tin cậy; máy chủ tính lại trước mỗi lần xem trước/xác nhận.
- `POST /api/kiotviet/webhook/:secret` (và đường dẫn cũ không secret) — xem FR-06.2; `GET /api/internal/kiotviet-sync/status` (`system.syncStatus`).
- `POST /api/client-log` — nhận log lỗi từ trình duyệt.

# 7. Đặc tả dữ liệu

## 7.1. Postgres là nguồn chính

Schema chi tiết, khóa chính, ràng buộc và quy tắc từng migration nằm ở `server/db/SCHEMA.md` — tài liệu bắt buộc đọc trước khi đụng DB. Quy ước chính: `branch` ∈ `hanoi`/`saigon` đứng đầu khóa chính; tiền và số lượng `NUMERIC`; bảng KiotViet giữ `raw JSONB`; **không lọc theo số `status`** mà theo `raw->>'statusValue'` (chuỗi thật từ KiotViet); bảng chứa PII/nội dung nội bộ phải `REVOKE SELECT` khỏi `reporting_readonly`.

## 7.2. Rollup và bảng tổng hợp

| Bảng | Nguồn / công thức chính | Làm mới |
|---|---|---|
| `daily_invoice_summary` | Doanh thu/số hóa đơn theo ngày (`statusValue` = `Hoàn thành`/`Đã hủy`); doanh thu thực tế trừ phiếu trả lúc đọc | rollup nóng/đầy đủ |
| `daily_product_sales` | SL/doanh thu theo ngày từng mã (mọi hóa đơn ≠ `Đã hủy`), đã **trừ** dòng hàng khách trả | như trên |
| `product_first_purchase` | Ngày nhập đầu tiên của mã (cho "Hàng mới nhập") | quét đầy đủ lúc khởi động và mỗi 6 giờ |
| `customer_debt_activity_periods` | Khách có phát sinh trong 1/3/7 ngày (CN1/CN3/CN7) | 5 phút |
| `product_report`, `product_report_customers` | Báo cáo hàng hóa gộp 2 cơ sở và doanh số 90 ngày từng khách | 1 lần/đêm |
| `product_stockout_days` | Số ngày đứt hàng 30 ngày theo mã và cơ sở (cột Đứt HN/SG) | Sau mỗi lần chạy "Quét đứt hàng 30 ngày" (không có lịch) |
| `customer_invoice_lines_90d` (+`_state`) | Chi tiết hóa đơn 90 ngày gắn mã khách, cộng dòng âm của phiếu trả | 1 lần/đêm sau 00:10 VN |
| `inventory_value_snapshots` | Giá trị tồn kho mỗi cơ sở mỗi ngày | chụp 23:59 VN |
| `business_monthly_customer_sales`, `business_monthly_customer_product_sales`, `business_monthly_product_sales` (+`business_monthly_state`) | Doanh số tháng đã chốt theo khách / khách × mã hàng / mã hàng (FR-16.2–16.3); 1 dòng state cho mỗi tháng đã chốt | chốt tháng vừa qua ≥ 00:10 VN ngày mùng 1 |
| `business_monthly_sale_sales` | Doanh số tháng theo sale = nhóm khách hiện tại, dựng lại từ bảng khách | mỗi 5 phút, chỉ ghi dòng đổi |

## 7.3. Định dạng ngày

Ngày hiển thị `dd/MM/yyyy HH:mm` hoặc `dd/MM/yyyy` theo Asia/Ho_Chi_Minh (UTC+07:00). Cột TIMESTAMPTZ của KiotViet giữ "giờ treo tường VN mang nhãn UTC"; mọi mốc "hôm nay", bucket ngày và `updatedAt` tính theo giờ Việt Nam, không dùng múi giờ máy chủ. Bộ sắp xếp phía client đọc `dd/MM/yyyy[ HH:mm[:ss]]` và `yyyy-MM-dd[ HH:mm[:ss]]`.

## 7.4. Google Sheets còn dùng

- **Bảng Công nợ:** không còn dùng từ 13/10/2026 (tab Công nợ tính từ KiotViet + lịch TT trong Postgres, FR-11). Biến `DEBT_MANAGEMENT_SPREADSHEET_ID` và `sheets/debtManagementSheetsClient.js` còn trong mã nhưng không được gọi.
- **Vòng đời đơn hàng:** `DonHang_HN`, `DonHang_SG`, `DonHang_MienNam` (đơn Bắc-Nam, tính như đơn HN), `KeToan_ChungTu` (đơn kế toán/chứng từ dùng chung HN+SG: mã đơn, người gửi, thời gian gửi; có dòng = trạng thái Hoàn thành, cơ sở theo đơn Kiot cùng mã) (mã đơn, các mốc gửi kế toán/giao/nhận/ký nhận…) và tab `Lịch sử cập nhật` do server ghi khi ghi đè.
- **CÂN ĐO:** sheet `CÂN ĐO` của workbook `STOCK_LOCATIONS_SPREADSHEET_ID` (tên biến di sản) hoặc `SHIPPING_MEASURE_SPREADSHEET_ID`, đồng bộ vào `shipping_measures` bởi `sheetSnapshots`. Hai sheet `Vị trí HN`/`Vị trí SG` không còn được đọc từ 30/10/2026 (Vị trí hàng lưu trong Postgres).

# 8. Ma trận truy vết yêu cầu (Traceability Matrix)

| **Yêu cầu BRD**                          | **Yêu cầu SRS liên quan**           |
|------------------------------------------|-------------------------------------|
| Nguồn dữ liệu & cache (5.1)              | FR-01.x                             |
| KPI (5.2)                                | FR-02.x                             |
| Biểu đồ & bảng chi tiết (5.3)            | FR-03.x                             |
| Bộ lọc thời gian (5.4)                   | FR-04.x                             |
| Cập nhật dữ liệu (5.5)                   | FR-05.x, FR-06.x                    |
| Truy cập & bảo mật (5.6)                 | FR-08.x, NFR-03                     |
| Phạm vi theo cơ sở (5.7)                 | FR-12.x                             |
| Bot Telegram quản lý nghỉ phép (5.8)     | FR-10.x, NFR-16                     |
| Vị trí hàng (5.9)                        | FR-13.x                             |
| Vòng đời đơn hàng (5.10)                 | FR-14.x                             |
| Giao diện, phân trang & xuất file        | FR-07.x                             |
| Quản lý công nợ theo cơ sở               | FR-11.x                             |
| Báo cáo kinh doanh (tăng trưởng Sale/Khách/Mã hàng) | FR-16.x, FR-06.13              |
| ~~Lớp hiệu ứng 3D~~                      | FR-09 đã thu hồi                    |

# 9. Rủi ro kỹ thuật & phương án giảm thiểu

| **Rủi ro**                                                                           | **Phương án giảm thiểu**                                                                                            |
|--------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| Cạn Disk IO Budget Supabase do job ghi đè hàng loạt (sự cố 2026-09-28)               | Rollup/CN1/3/7 chỉ ghi dòng đổi; job nặng dựng 1 lần/đêm; không đổi lại thành `ON CONFLICT DO UPDATE` vô điều kiện. |
| KiotViet `modifiedDate` không bump theo biến động tồn kho/phiếu nhập                 | Snapshot tồn kho toàn bộ mỗi 10 phút; `purchases`/`order_suppliers` đối soát toàn bộ danh sách (API_ENDPOINTS.md).   |
| Webhook KiotViet không cập nhật dữ liệu nghiệp vụ (chỉ lưu thô)                     | Dựa vào polling; theo dõi `GET /api/internal/kiotviet-sync/status`; chạy `reconcile` khi nghi ngờ lệch.            |
| Google Sheets lỗi/hết hạn mức/đổi tên tab hoặc header                                | Lỗi ảnh hưởng đúng tính năng (vòng đời, CÂN ĐO, marketing) và báo mã lỗi rõ ràng; nhận diện cột theo header.     |
| Service Account mất quyền trên workbook                                              | Kiểm tra share Viewer/Editor đúng workbook; đặt lại `GOOGLE_SERVICE_ACCOUNT_JSON`.                                  |
| Trạng thái trong tiến trình (OTP, job đứt hàng, SSE, bộ đếm đăng nhập) mất khi restart hoặc chạy nhiều instance | Chỉ chạy một instance; người dùng yêu cầu lại OTP/quét lại khi restart.                                  |
| File JSON cục bộ (`notifications.json`, `roleChangeRequests.json`) mất khi container Render ephemeral | Dùng volume bền (VPS) hoặc chấp nhận mất lịch sử thông báo/yêu cầu đổi vai trò.                                |
| Migration áp sai thứ tự (0026 phải sau code mới; 0029/0030 phải trước bản web mới)   | Làm theo thứ tự trong `server/README.md` và hướng dẫn thiết lập bot.                                                |
| Tài khoản dự phòng in-memory khi Postgres không kết nối được                         | Rủi ro đã biết; cấu hình đúng `SUPABASE_DB_URL`, không dùng cấu hình dự phòng ở production.                         |
| Múi giờ máy chủ khác Việt Nam làm lệch mốc ngày lọc/bucket ngày                      | Mọi phép tính ngày dùng `Asia/Ho_Chi_Minh`.                                                                         |
| Render.com free tier ngủ → cold start                                                | `/health` được ping định kỳ; prewarm cache lúc khởi động; bot quản lý chỉ gần thời gian thực khi máy chủ chạy liên tục. |

*— Hết tài liệu SRS v3.0 —*


## Bổ sung 05/10/2026 — nghỉ phép và tài khoản

Người duyệt đang hoạt động, có `hr.leave.manage`, phòng ban được cấp và cơ sở được gán phù hợp với đơn; nhân viên được cấp quyền cũng được duyệt và được tự duyệt. Gửi tất cả người phù hợp, một quyết định thành công chốt phiên bản. Nếu không có người phù hợp, dùng quản trị cao nhất đang hoạt động; thiếu cả dự phòng thì giữ chờ và cảnh báo. Telegram ID/Start chỉ quyết định khả năng giao tin, không quyết định có người duyệt web.

Nhân viên HR hoạt động tự gửi đơn web bằng danh tính server, giữ phòng ban lúc gửi, tính thời gian Việt Nam. Quản lý mới chọn phòng ban; quản lý cũ mọi phòng ban một lần; cấp nhân viên lần đầu mặc định phòng ban mình, grant không đổi theo chuyển phòng ban. Tự ý nghỉ có quyền riêng. Web/Telegram version chống ghi đè; web sửa/mở lại. Mini App có tên nhân viên,lý do tùy chọn500 ký tự,OK/Hủy; `/donnghi`10 đơn/trang. Bảng người dùng chọn trường theo danh mục Excel,tên cố định,lưu riêng tài khoản,mặc định lọc hoạt động. [Hợp đồng](../hr-leave-upgrade.md). Migration `0031` và staging trước production.

## Bổ sung 09/10/2026 — ngày đặc biệt

| Mã | Yêu cầu |
|---|---|
| FR-20.1 | Hệ thống có danh mục ngày đặc biệt dùng chung server và trình duyệt: Tết Dương lịch 1/1, 8/3, 30/4, 1/5, 2/9, 20/10, 20/11, Giáng sinh 25/12, Giao thừa, mùng 1–3 Tết, Giỗ Tổ 10/3 âm lịch, Trung thu 15/8 âm lịch và sinh nhật 27/10. Ngày luôn tính theo giờ Việt Nam. |
| FR-20.2 | Đúng ngày đặc biệt, hệ thống gửi đúng một thông báo vào chuông cho mỗi tài khoản đang hoạt động có quyền `hr.leave`; quét lặp hoặc khởi động lại không gửi trùng; gửi lỗi thì lần quét sau thử lại. |
| FR-20.3 | Ngày 27/10 thông báo có nội dung "Chúc mừng sinh nhật Nguyễn Ngọc Việt Thắng BA! Chúc bạn tuổi mới luôn tràn đầy năng lượng, đam mê sáng tạo, luôn là điểm tựa vững vàng và chạm tới những mục tiêu tuyệt vời nhất!". |
| FR-20.4 | Trong ngày đặc biệt, click vào vùng không phải điều khiển tương tác tạo pháo hoa nhiều màu thay cho sao băng; ngày thường giữ sao băng. Pháo hoa có nhiều kiểu nổ (cầu, vòng, tim, sao, xoáy ốc, hành tinh, liễu, cọ dừa…), nhiều bảng màu và các kiểu nổ 2 cấp (tia tách thành chữ thập, tia nổ tiếp thành chùm nhỏ khác màu, nổ lách tách, quả thứ hai nổ từ cùng tâm). Hiệu ứng nằm cùng tầng nền, hỗ trợ giao diện Sáng/Tối, giảm chuyển động theo `prefers-reduced-motion` và tự dừng khi không còn hạt. |
| FR-20.5 | Lịch nghỉ phép không hiển thị thêm ngày lễ; chỉ thông báo chuông và hiệu ứng thay đổi. Cờ `SPECIAL_DAYS_NOTIFY_ENABLED=false` tắt việc gửi thông báo. |

## Marketing Pancake — cập nhật yêu cầu 12/10/2026

Nguồn DB sau công tắc: sáu Facebook page; ngày ghi nhận khác thời điểm tạo; tổng quy đổi lần đầu + chào lại/5; tỷ lệ chốt chia tổng quy đổi và mẫu số 0 hiển thị —. Quản lý tạo/sửa BC tháng bằng ID/version, chọn khách KiotViet; Marketing chỉ xem và không thể được cấp quyền ghi qua override. Sửa ánh xạ tính lại cả tháng cũ. ADS giữ Sheets; xuất/chi tiết giữ bộ lọc. Mã T3–T6 đã triển khai và qua kiểm thử; nguồn chính thức vẫn là Sheets. Ngày 12/10/2026 đã khôi phục ID tin nhắn từ sáu bản xuất đầy đủ (migration 0046): 18.304 dòng lịch sử thật đều có liên kết (18.294 duy nhất, 7 chỉ khác cách viết số +84/0 thừa đã kiểm cùng giây-cùng nhân viên, 3 dòng thuộc cặp tin tương đương = 6 liên kết); chỉ còn dòng tiêu đề lặp BL THÔ!1950 (không phải quan sát). 3.148 tin trong kỳ nằm ngoài nền Sheets được ghi sổ riêng, không tính. Đồng bộ thật đủ sáu page đạt (slot 12/10): 11.797 fact, 2.478 quan sát cùng ngày ghi nhận 12/10 (thay đổi nhân viên tích lũy từ lúc dán Sheets và 861 tin mới), 0 mục chưa giải quyết, 0 dòng lịch sử chưa liên kết; nền lịch sử khớp CHUẨN (11.942 nhóm SĐT); tổng khớp chi tiết 100/100 (T10) và 80/80 (T9). Công tắc job vẫn TẮT và nguồn vẫn Sheets: chưa có ba đợt hằng đêm đối soát, chưa cấu hình token trên Render. Lưu ý nghiệm thu: lần đồng bộ đầu dồn các thay đổi nhân viên cũ vào ngày 12/10 nên "chào lại" tháng 10 tăng mạnh (179 → 1.660); cần Quản lý xác nhận cách tính trước khi chuyển nguồn.

## Bổ sung 15/10/2026 — Hàng dự kiến (FR-CONT)

| Mã | Yêu cầu |
|---|---|
| FR-CONT.1 | Đọc A:X của đúng 7 sheet YIWU, VK-DUNG, HÀ BẮC, SD, GDONG, KHÁC, CONT TKS1 trong `PRODUCT_CONTAINER_SPREADSHEET_ID`, client chỉ đọc. A bắt đầu bằng từ CONT mở khối, B là trạng thái 1–5, C ngày về nguyên văn; CONT mới đóng khối cũ, END dừng sheet, 20 dòng A:X trống liên tiếp đóng khối rồi tiếp tục tìm CONT. Bỏ dữ liệu trước CONT và tiêu đề lặp. |
| FR-CONT.2 | Mã lấy A dòng sản phẩm, trim và không phân biệt hoa/thường, giữ số 0 đầu. Chỉ dùng O hữu hạn không âm (gồm 0/thập phân), không thay bằng M×N. CONT trạng thái lạ/dòng O lỗi bị bỏ kèm cảnh báo nguồn; M/N/X lỗi chỉ để trống trường. Mỗi dòng nguồn độc lập, không gộp/trừ trùng. |
| FR-CONT.3 | Chưa bốc = O thuộc trạng thái 1/2, Đã bốc = O thuộc 3; ngay sau Tên sản phẩm (trước Tồn thực HN), tổng toàn công ty không phụ thuộc cơ sở. Danh mục mã đang kinh doanh giữ nguyên. Snapshot hợp lệ không có mã = 0, chưa có snapshot = —. Xuất tổng hợp Excel/HTML cùng nguồn và thứ tự, kèm mốc/trạng thái cập nhật, không xuất chi tiết CONT. |
| FR-CONT.4 | *(Cập nhật 21/10/2026: phần Hàng dự kiến của modal Báo cáo hàng hóa đã chuyển sang hộp chi tiết của bảng Dự kiến hàng về, xem FR-03.5B; `GET /api/product-report/containers` và quyền `reports.overview.containers.full` giữ nguyên.)* Một modal cùng hiện Doanh số theo khách và Hàng dự kiến, tải/lỗi độc lập và chặn phản hồi cũ. Quyền thường nhận đầy đủ trạng thái 1–5 và tên CONT, trạng thái, ngày về, màu E, ghi chú sale F, số lượng O. `reports.overview.containers.full` mặc định Quản lý, phụ thuộc `reports.overview`, override theo tài khoản; nhận ngay 1–5 và thêm người đặt H, ngày lên list L, số cái/kiện M, số kiện N, giá VN X. Backend whitelist dữ liệu, chỉ quyền đầy đủ nhận cảnh báo sheet/dòng. |
| FR-CONT.5 | Snapshot hiện hành PostgreSQL (`product_container_lines`, `product_container_sync`, migration 0053), số lượng NUMERIC. Đồng bộ mỗi 600.000 ms độc lập KiotViet; mốc thử bền vững, khóa advisory chống chồng. Chỉ thay snapshot + metadata thành công trong transaction sau khi đủ 7 sheet; lỗi giữ bản trước. Không lưu lịch sử snapshot; giữ dòng 4/5 phục vụ tra cứu cho mọi tài khoản có quyền báo cáo. |
| FR-CONT.6 | `GET /api/product-report` thêm `unloadedQty`, `loadedQty`, `containerSync` và giữ `computedAt` doanh số. `GET /api/product-report/containers?code=` dùng quyền báo cáo hiện hành: thiếu mã 400, mã ngoài danh sách 404, chưa có snapshot 503. `GET /api/product-report/containers/meta` chỉ đọc DB; kiểm tra 60 giây khi Tổng quan hiện và khi quay lại trang, tải lại khi version đổi, giữ tìm kiếm/sắp xếp/phân trang. Hiển thị mốc CONT riêng và thông báo khi đang giữ dữ liệu cũ. |

NFR-CONT: không cấp quyền đọc trực tiếp hai bảng cho `reporting_readonly`; log thời gian/số dòng/kết quả/lỗi, không log toàn bộ ghi chú hoặc giá. Kiểm thử parser ranh giới 19/20 dòng, END, mã nhiều CONT/sheet, O khác M×N; kiểm thử transaction rollback, khóa đồng bộ, quyền API, hai phần modal và xuất file. Nghiệm thu ít nhất một mã nhiều CONT và một mã nhiều sheet với hai mức quyền.

Trạng thái 15/10/2026: migration 0053 đã áp DB dùng chung lúc 16:26 ngày 15/10/2026, đã kiểm chứng nguồn thật và Chrome trên DB PGlite cục bộ, toàn bộ 2.463 kiểm thử đạt, 3 skipped, 0 lỗi; chưa kích hoạt website đang triển khai; chưa push/deploy.

## Chi tiết bổ sung 12/10/2026 — FR-21

| Mã | Yêu cầu |
|---|---|
| FR-21.1 | **Khung xem chi tiết dùng chung (`detail-panel.css`):** Áp dụng đồng bộ cho các hộp Chi tiết giao dịch, Báo cáo hàng hóa theo khách, Báo cáo kinh doanh (Sale/Khách/Mã hàng), Chi tiết đơn Vòng đời, Chi tiết nghỉ phép và Chi tiết Marketing. Mỗi hộp có hàng chỉ số tổng quan (`.dp-stats`), 1 khung cuộn thống nhất, tiêu đề dính; bảng trong hộp có sắp xếp, kéo cột và Cột hiển thị (từ 16/10/2026, FR-07.13). |
| FR-21.2 | **Cảnh báo Kế toán sót đơn:** Cảnh báo "Kế toán sót đơn" chỉ áp dụng khi trạng thái hiệu lực của đơn là "Đơn đã gửi kế toán" (`SENT_TO_ACCOUNTANT`); đơn đã chuyển sang Đang giao / Đã nhận / Đã ký nhận hoặc được ghi đè thủ công sẽ tự động gỡ bỏ cảnh báo này. |
| FR-21.3 | **Phân trang Nhân sự & Tài khoản:** Bổ sung điều khiển phân trang chuẩn (`table-controls.js`) cho bảng nhân sự, chấm công, nghỉ phép (`/humanresources/`) và bảng người dùng (`/account/`). |
| FR-21.4 | **Giảm egress Supabase (migration 0044):** Thêm `purchases.raw_hash` để đối soát phiếu nhập KiotViet bằng băm thay vì tải lại toàn bộ cột raw; cache Hóa đơn/Chi tiết hóa đơn hết hạn theo sự kiện `invoicesChanged` (dự phòng 15 phút); bot Telegram quản lý nạp lazy và cache 5 phút; realtime nghỉ phép HR chỉ poll `getLeaveVersions`. |
| FR-21.5 | **Xuất bản chốt công nợ cũ (14/10/2026):** Hộp thoại Xuất file của bảng Quản lý công nợ có ô chọn bản chốt 15:00; mặc định là bản mới nhất, có thể tải bản của tối đa 7 ngày gần nhất (đúng thời hạn lưu `debt_cycle_*`). Chỉ ảnh hưởng xuất file, màn hình công nợ vẫn là chu kỳ hiện tại. Lịch TT/tên khách/Sale lấy theo dữ liệu hiện tại. |

Đồng hạng (15/10/2026): bằng Phạt gốc/Điểm và tổng điểm thì cùng hạng, xếp 1–2–2–4. Tất cả đồng hạng 10 nhận thưởng, đồng hạng 20 miễn phạt. Nhóm đồng hạng gộp trọng số các vị trí chiếm trong Top 10 rồi chia đều, các vị trí ngoài 10 không thêm trọng số; giữ nguyên tổng quỹ, thưởng theo điểm chia trong toàn bộ nhóm nhận thưởng. Bản tháng đã chốt giữ nguyên quy tắc cũ; bản mới dùng debt-reward-2026-10-v2-shared-ranks.

Cùng khách ở 2 cơ sở (15/10/2026): ở bảng tổng thưởng/phạt sale, cùng 1 khách (cùng tên, không phân biệt hoa/thường và khoảng trắng thừa) bị phạt ở cả HN và SG trong cùng 1 ngày chốt chỉ tính mức phạt cao nhất ở 1 cơ sở, không cộng dồn (bằng nhau lấy Hà Nội); khách đó đếm 1 lần trong "Khách phạt", tổng các dòng ngày ở hộp chi tiết sale khớp Phạt gốc. Chỉ đổi lúc đọc (`debtRewardService.DAYS_SQL`); sổ `debt_penalty_daily`, bảng chi tiết khách và tháng đã chốt giữ nguyên, không migration. Quy tắc mới debt-reward-2026-10-v4-cross-branch-max.


Khách và mã hàng hoạt động (15/10/2026): các tab ngoài Công nợ cũng chỉ tính khách `isActive=false` bị loại khỏi tổng khách, xếp hạng doanh thu theo khách, gợi ý tìm khách, top khách theo mã hàng, doanh số theo khách của Báo cáo hàng hóa và Báo cáo kinh doanh; mã hàng ngừng kinh doanh bị loại ở các bảng theo mã hàng. Doanh thu công ty theo ngày không đổi. Không migration.

Khách hoạt động (15/10/2026): toàn bộ tính năng Công nợ chỉ dùng khách đang hoạt động, kể cả khách đã hết nợ khi tính điểm. Lọc danh sách/KPI/bản chốt đang xem, phạt theo ngày và tháng, điểm thưởng, hộp chi tiết, xuất file và nhập lịch TT; khách không còn hồ sơ không được chuyển thành điểm Chưa phân nhóm. Lọc trước bước chọn khách mới nhất theo cơ sở+mã. Đồng bộ chuẩn hóa raw.isActive, xử lý removedIds và đối soát toàn bộ lần đầu/mỗi ngày; chỉ đánh dấu khách vắng mặt sau một lượt đầy đủ đã kiểm tra tổng/trang/ID. Không xóa dữ liệu nguồn hoặc sổ phạt; kết quả thưởng tháng đã chốt vẫn bất biến. Quy tắc mới debt-reward-2026-10-v3-active-customers; không migration.


21/10/2026 — FR-03.3 (Báo cáo hàng hóa): thêm cột **YC điều chuyển** (`transferRequest`; nhãn xuất "Yêu cầu điều chuyển") đứng giữa Có bán HN và Điều chuyển SG. Giá trị = tổng số lượng theo mã hàng của đơn đặt hàng Kiot Hà Nội trạng thái `Phiếu tạm` của khách `KH010020` "Điều chuyển SG", mọi thời gian. Được cộng vào Tổng có bán + ĐC và Tổng tồn thực + ĐC (Ngày cần đặt, Ngày 2 miền đổi theo). Bảng và Excel/HTML 35 cột; hồ sơ Quản lý ẩn mặc định, Sale hiện. Lỗi đọc nguồn → cột = 0, báo cáo vẫn hiển thị.
16/10/2026 — Theo yêu cầu, Báo cáo hàng hóa (Tổng quan) thêm cột **Điều chuyển SG** giữa **Tồn HN** và **Tồn SG**, giữ Chưa bốc/Đã bốc. API và Excel/HTML dùng chung inTransitSource: tổng số lượng Đặt hàng nhập Đã xác nhận NCC của Kiot Sài Gòn trong DB, ghép mã trim/không phân biệt hoa thường. Theo yêu cầu tiếp theo, Tồn có bán = Có bán HN + Có bán SG + Điều chuyển SG, áp dụng riêng Báo cáo hàng hóa; hai cột Chưa bốc/Đã bốc không cộng vào công thức. Snapshot DB giữ số nền HN+SG đã trừ phiếu tạm, repository cộng điều chuyển đúng một lần khi đọc cho web/xuất file. Không migration, không sửa nguồn Sheets.

16/10/2026 — Gỡ tab Khách hàng cũ (Top khách theo doanh thu, Chi tiết khách nợ, quyền `reports.customers`, `view=customers`); tab Báo cáo kinh doanh đổi tên thành **Khách hàng** (giữ khóa quyền `reports.business`), Báo cáo tổng hợp còn 6 tab.

16/10/2026 — Tab Hàng hóa còn Báo cáo hàng hóa (từ Tổng quan) + Tăng trưởng mã hàng (từ tab Khách hàng); các mục cũ của tab Hàng hóa và quyền `reports.products.cost` đã gỡ.

16/10/2026 — **Báo cáo hàng hóa cơ cấu lại theo file HÀNG HÓA.xlsx (migration `0057`)**: bảng (tab Hàng hóa, `/reports/#products`) còn 19 cột — Mã sản phẩm, Tên sản phẩm, Chưa bốc, Đã bốc, Tồn thực HN, Có bán HN, Điều chuyển SG, Tồn thực SG, Có bán SG, Mô tả HN, Mô tả SG, Tổng tồn thực + ĐC, Tổng có bán + ĐC, SL bán 30 ngày, Ngày cần đặt, DS 90 ngày, SL khách bán, Khách lớn nhất, Tỉ trọng khách lớn nhất. **Có bán HN/SG** = tồn thực từng cơ sở trừ phiếu tạm của chính cơ sở đó (cộng hai cột = cột Tổng có bán đã lưu trừ phần Điều chuyển SG); **Mô tả HN/SG** = trường Mô tả sản phẩm trên KiotViet từng cơ sở (nhân viên ghi bảng giá cho sale tra cứu); **Ngày cần đặt** = (Tổng có bán + Chưa bốc + Đã bốc) × 30 ÷ SL bán 30 ngày, 1 số thập phân, để trống khi không bán được trong 30 ngày hoặc chưa có snapshot hàng dự kiến. **Khung nhìn mặc định**: Nhân viên sale hiện cột 1–11 + DS 90 ngày; Quản lý (và mọi vai trò khác) ẩn Tồn thực HN → Mô tả SG; chỉ là mặc định hiển thị, ai cũng đổi lại được bằng "Cột hiển thị". **Hộp chi tiết** đảo thứ tự: Hàng dự kiến lên đầu, sau đó Doanh số theo khách (kèm bảng Khách hàng); bấm số Chưa bốc/Đã bốc mở hộp ở mục Hàng dự kiến, bấm Tỉ trọng khách lớn nhất mở hộp và cuộn tới Doanh số theo khách. Migration `0057` thêm 4 cột nullable vào `product_report` (`available_hanoi`, `available_saigon`, `description_hanoi`, `description_saigon`; NULL = chưa tính lại, hiện "—"); job đêm và job tăng dần cùng ghi các cột này nên cận thời gian thực khi bật `REPORTS_INCREMENTAL_ENABLED`. Xuất Excel/HTML theo cùng thứ tự cột (nhãn viết đủ chữ). **Triển khai: áp `0057` TRƯỚC khi deploy mã mới**; sau khi áp, job đêm tự tính lại ở lượt kiểm tra 5 phút kế tiếp (hoặc chạy tay `node kiotvietSync/productReportRefresh.js` trong `server/`).

## Marketing 16/10/2026
Phương án B đã duyệt: tập SĐT/KPI Pancake riêng trong PostgreSQL, ngày tạo tin UTC+7, assignment chỉ từ nhật ký quan sát; không phụ thuộc đối soát hay baseline Sheets. BC chốt nhập web/DB có nguồn riêng, chưa đủ thì —. Doanh số KiotViet; chi phí ADS/VAT/phí thuê Sheets. Xem docs/marketing-report-setup.md về nguồn, coverage và trạng thái kích hoạt.

## Bổ sung 17/10/2026 — Kế toán – Nháp VAT (FR-VAT)

- **FR-VAT-1 (phạm vi)**: trang `/vat-draft/` gồm 2 tab: 🧾 Xử lý hóa đơn, 💳 Tạo QR (🔎 Tra cứu nguồn của app cũ đã gỡ 17/10/2026). Thuật toán giữ nguyên 1:1 (phân bổ SL theo TỒN CÓ THỂ NHÁP: một nguồn tự đủ thì dùng một nguồn ưu tiên nguồn xuất hiện nhiều nhất; không nguồn nào đủ thì lấy tối đa nguồn xuất hiện nhiều nhất rồi các nguồn còn lại theo tồn giảm dần; tổng tồn < SL thì "Thiếu tồn"; không trừ tồn giữa các dòng; GIÁ NHÁP = round(Giá bán/(1+%VAT), 2) kiểu Python).
- **FR-VAT-2 (đầu vào)**: (a) chứng từ từ Postgres — từ 22/10/2026 chỉ còn dán nhiều mã HD/DH + chọn Cơ sở rồi bấm Xử lý (xem FR-VAT-12; bảng chọn có lọc ngày / loại / tìm / phân trang đã gỡ), dán nhiều mã HD/DH (tối đa 300; báo mã không tìm thấy, mã trùng HN/SG, đơn đã xuất hóa đơn, chứng từ hủy); (b) dán dữ liệu tay theo đúng quy tắc 2 trang cũ. Bỏ upload .xlsx. Mỗi lần xử lý ≤ 200 chứng từ / 5.000 dòng; không chạy chung 2 chứng từ trùng mã ở 2 cơ sở.
- **FR-VAT-3 (ánh xạ dữ liệu)**: mỗi dòng chứng từ = Mã hàng, Tên hàng, Số lượng, Giá bán (đơn giá − giảm giá/đơn vị), Ghi chú hàng hóa (ghi chú dòng), Mã hóa đơn (mã chứng từ), Thành tiền (subTotal của hóa đơn; (đơn giá − giảm giá) × SL của đơn đặt hàng) — đúng các cột app cũ đọc từ file "Danh sách chi tiết hóa đơn".
- **FR-VAT-4 (kết quả)**: bảng gộp Trạng thái (OK/Thiếu tồn/Không có mã) với thứ tự cột: Trạng thái, MÃ SP, TÊN SP, Mã VAT, TÊN VAT, Mã hóa đơn, Ghi chú hàng hóa, **Ghi chú tổng** (ghi chú cả đơn — mới), NGUỒN, TỒN CÒN NHÁP, Giá bán, TÊN KẾ TOÁN, ĐVT, SL, GIÁ NHÁP, %VAT, Thành tiền (dán tay: không có Mã hóa đơn/Ghi chú tổng/Thành tiền). Lý do của dòng "Không có mã" hiện khi rê chuột. 4 thẻ số liệu như app cũ; sắp xếp bằng tiêu đề cột; tải Excel và CSV (UTF-8 BOM, định dạng số như pandas) theo thứ tự đang hiển thị.
- **FR-VAT-5 (QR)**: nội dung chuyển khoản mặc định = các mã chứng từ đã chọn; "Hóa đơn có VAT" một QR mỗi nguồn theo Σ GIÁ NHÁP × SL (tài khoản mặc định theo nguồn), "Hóa đơn không VAT" một QR theo Σ Giá bán × SL; số tiền mặc định làm tròn kiểu Python. Tab Tạo QR: tải ảnh (JPG/PNG/WebP) hoặc PDF hóa đơn GTGT → AI vision đọc Đơn vị bán/Tổng thanh toán (xem FR-VAT-10), gợi ý tài khoản (⭐), hoặc nhập tay mã ngân hàng + số tài khoản (chỉ chữ/số).
- **FR-VAT-6 (master data, sửa 10/11/2026)**: 2 tab "Gộp VAT" và "Khớp mã" của file trung gian "cúc cu test" (IMPORTRANGE giá trị từ file VAT TKS, tránh việc Sheets API phải tính lại cả file VAT TKS) đọc bằng service account (Sheets API, chỉ đọc; tab xác định theo sheetId) theo chữ cái cột; file chưa chia sẻ cho service account → 503 `SHEET_FORBIDDEN`; cache 10 phút, nút 🔄 tải lại; Sheets lỗi thì dùng bản cũ ≤ 6 giờ kèm cảnh báo, không có bản cũ thì báo lỗi 503 rõ ràng. Dự phòng (12/11/2026): tab trung gian lỗi (`#REF!`/`Loading...`, thiếu cột, Sheets API lỗi) → đọc tab tương ứng của file gốc VAT TKS (cùng bố cục cột), dòng trạng thái Sheets ghi rõ tab nào đọc từ file gốc (màu cảnh báo); cả hai cùng lỗi → 503.
- **FR-VAT-7 (quyền)**: `accounting.vatDraft` mặc định chỉ Quản lý (+ admin cứng); tài khoản Kế toán được Quản lý bật riêng; Khách không thể được cấp. Trang bị `pageGuard` chặn, API trả 403 `FEATURE_FORBIDDEN`.
- **FR-VAT-8 (Tạo QR cho sale, 17/10/2026)**: quyền `accounting.qr` mặc định Quản lý + Nhân viên sale (Khách bị cấm; không tính leo thang khi Trợ lý tạo TK Sale). Có `accounting.qr` mà không có `accounting.vatDraft` → trang `/vat-draft/` chỉ hiện Tạo QR (ẩn tab Xử lý hóa đơn và trạng thái Sheets/KiotViet, không tải chứng từ), menu Kế toán chỉ có mục Tạo QR; API chỉ cho `/meta` (chỉ `vietqr`), `/qr/url`, `/qr/parse-image`, các route khác 403.
- **FR-VAT-14 (Chặn QR thiếu thông tin, 13/11/2026)**: danh sách tài khoản nhận tiền tải riêng (`GET /meta`), không chờ Google Sheets; lỗi thì tự thử lại 3 lần rồi hiện nút Thử lại. Mã QR chỉ được tạo khi: đã chọn tài khoản (tài khoản cấu hình, hoặc nhập tay với mã ngân hàng có trong danh sách đầy đủ 76 ngân hàng VietQR và số TK 1–19 chữ/số); nội dung chuyển khoản sau khi bỏ dấu và ký tự đặc biệt không quá 50 ký tự (quá thì chặn, không tự cắt; trang hiện "Nội dung trong QR: … (n/50)"); số tiền để trống (người chuyển tự nhập) hoặc tối đa 13 chữ số. Ảnh QR không tải được thì báo lỗi, ẩn nút Sao chép/Tải. Máy chủ dựng URL ảnh đuôi `.svg` (VietQR nay trả SVG); nút Sao chép / Tải mã QR chuyển SVG sang ảnh PNG thật trên trình duyệt (tải xuống file `.png`, lỗi chuyển đổi thì mở ảnh ở tab mới). Tab Xử lý: nguồn không có trong `sourceAccountMap` và chế độ gộp không VAT để trống ô tài khoản, bắt chọn tay.
- **FR-VAT-10 (đọc hóa đơn bằng AI, 19/10/2026)**: ảnh hóa đơn gửi AI; **PDF có lớp chữ đọc chữ mọi trang trước** (`/qr/parse-text`, regex, không qua AI, cùng đối chiếu tổng), PDF scan / không đúng mẫu mới gửi AI với ảnh trang đầu + trang có dòng Tổng cộng tiền thanh toán. Đầu vào: dán ảnh từ clipboard (Ctrl+V khi đang mở tab Tạo QR), kéo thả, hoặc chọn file (bấm/Enter/Space trên vùng tải); trong lúc đang đọc bỏ qua file mới; dán chữ vào ô nhập không bị chặn. Trình duyệt chuyển file thành JPEG cạnh dài ≤ 2000px (PDF: trang đầu + trang cuối ghép ngang) và gửi `POST /api/vat-draft/qr/parse-image`; máy chủ gọi model vision qua xKiro (`XKIRO_API_KEY`, mặc định `qwen/qwen3.8-max:free`, dự phòng `qwen/qwen3-vl-plus:free`). AI chỉ trích tên đơn vị bán + số tiền; tài khoản luôn lấy từ cấu hình (`sellerAccountMap`). Tổng thanh toán phải khớp (±2đ) Cộng tiền hàng + Thuế hoặc Số tiền viết bằng chữ (máy chủ tự đổi chữ → số); hai nguồn kia khớp nhau mà lệch tổng → dùng số bằng chữ và cảnh báo; không đối chiếu được → không tự tạo QR, ô Số tiền viền cam. Khi số tiền đã sửa hoặc chưa đối chiếu được: hiện ô Xác nhận số tiền (chọn 1 trong các số đọc được, gộp theo giá trị kèm nguồn và câu chữ gốc; nút Đối chiếu ảnh hóa đơn; Xác nhận & tạo mã QR). Ảnh đã nạp: bấm để xem cỡ lớn (phóng to/thu nhỏ, Esc đóng, trả focus), Xóa ảnh để dán ảnh khác (xóa luôn số tiền/tài khoản/QR của ảnh đó; khóa trong lúc AI đang đọc). Khớp tài khoản và có số tiền → tự tạo QR; không khớp/AI lỗi/chưa cấu hình → báo nhập tay, đồng thời xóa số tiền/tài khoản/QR của hóa đơn trước.
- **FR-VAT-11 (workspace Tạo QR, 19/10/2026)**: bảng Mã QR bên phải (dính khi cuộn; ≤900px nằm dưới, nút chính cố định đáy màn hình) có trạng thái rõ ràng và tóm tắt Người nhận / Tài khoản / Số tiền (kèm bằng chữ) / Nội dung trước khi tạo; một nút chính "Tạo mã QR" (Enter trong ô nhập). Sửa tài khoản, số tiền hoặc nội dung sau khi tạo → QR cũ bị đánh dấu không còn đúng (mờ, ẩn Tải/Sao chép) cho tới khi tạo lại. Mặc định chưa chọn tài khoản; lỗi nhập tay chỉ hiện sau khi rời ô hoặc bấm tạo. Ô tài khoản nhóm Gợi ý từ hóa đơn / Công ty / Cá nhân / Khác (nhập tay) + dòng chi tiết chủ TK · ngân hàng · số TK. Sau khi tạo: Tải mã QR, Sao chép ảnh vào clipboard, Phóng to, Tạo QR mới (xóa ảnh, số tiền, tài khoản, nội dung). Ô trạng thái Google Sheets/KiotViet chỉ hiện ở tab Xử lý hóa đơn.
- **FR-VAT-9 (bố cục Tạo QR, 17/10/2026; thay bởi FR-VAT-11)**: form bên trái, mã QR bên phải chiếm gần hết cột (tối đa ~480px), cột phải dính khi cuộn; chưa tạo hiện "Mã QR sẽ hiện ở đây"; màn hình < 900px QR nằm dưới form.
- **NFR**: danh sách 7 ngày ~0,2 s trên DB thật; migration `0058` (index `orders(branch, order_date)`) cho khoảng ngày dài.

- **FR-VAT-SEL (17/10/2026):** bảng kết quả Danh sách sản phẩm cho chọn vùng ô bằng chuột như Google Sheet (bấm, kéo, Shift+click); Ctrl+C chép giá trị đang hiển thị dạng TSV, không kèm tiêu đề, bỏ cột đang ẩn; Esc hoặc bấm ra ngoài để bỏ chọn.

17/10/2026 — Báo cáo hàng hóa thêm hai cột **Đơn giá HN / Đơn giá SG** sau Tên sản phẩm (giá bán chung KiotViet từng cơ sở, migration `0063`), mặc định hiện cho Quản lý/Trợ lý (19/10/2026) và có trong file Excel/HTML xuất, chỉ Quản lý và Trợ lý (quyền `reports.products.price`) được thấy; API không trả giá cho tài khoản khác. *(Từ 19/10/2026 hai cột này nằm cuối bảng 34 cột, xem mục dưới.)*

19/10/2026 — Báo cáo hàng hóa mở rộng thành **34 cột theo sheet BC CHUNG** (migration `0067`, đã tạo, chờ áp DB): thêm Giá trị có bán HN/SG, SL bán 30 ngày HN/SG, Đứt HN/SG, Ngày SG + ĐC, Ngày HN, Ngày 2 miền, SL đơn 90/30 ngày, Tăng trưởng và DS khách lớn nhất (giao diện); Đơn giá HN/SG dời xuống cuối bảng; Giá trị có bán + Đơn giá chỉ Quản lý/Trợ lý; cột mới ẩn mặc định; Đứt HN/SG lưu trong `product_stockout_days` sau mỗi lần "Quét đứt hàng 30 ngày" (không có lịch tự chạy, chưa quét = 0). Xem FR-03.3, FR-03.12, FR-06.9a.

19/10/2026 — Tính sẵn báo cáo (migration `0068`–`0070`): xem FR-16.10 (tháng hiện tại Báo cáo kinh doanh), FR-17.9 (chi phí ADS, doanh số theo tên, gộp SĐT của Marketing), FR-15.4 (view đọc Sổ quỹ). Không đổi quy tắc nghiệp vụ.

## Bổ sung 20/10/2026 — Kế toán – ORDER VAT (FR-VR)

- **FR-VR-1 (phạm vi)**: trang `/vat-request/` trong nhóm Kế toán thay Google Form + sheet ORDER VAT 1; API `/api/vat-requests`; dữ liệu `vat_requests` / `vat_request_history` (migration 0076).
- **FR-VR-2 (quyền)**: `accounting.vatRequest` (mặc định Nhân viên sale, Kế toán, Quản lý; Khách bị cấm) xem toàn bộ bảng, tạo yêu cầu, sửa/xóa yêu cầu của mình; `accounting.vatRequestProcess` (mặc định chỉ Quản lý, cấp riêng theo từng tài khoản Kế toán tại `/account/`; cần quyền gốc) mới sửa trường KT và cập nhật hàng loạt. Kế toán chưa được cấp không xử lý được dù gọi API trực tiếp; Quản lý sửa được mọi trường. Kiểm tra ở server, giao diện chỉ ẩn nút.
- **FR-VR-3 (trường)**: sale nhập Mã SP (chọn từ `product_report`; từ 26/10/2026 mã không có ở đó nhưng có trong sheet Khớp mã cột Mã SP hoặc Gộp VAT cột B Mã kiot đại diện / cột D MÃ VAT KIOT cũng được nhận, tên SP lấy từ sheet; sheet lỗi thì chỉ còn mã `product_report`), Khách hàng (gõ tự do + gợi ý KiotViet và tên trong ORDER VAT; tìm không dấu, theo mã hoặc đảo thứ tự từ; lưu mã khách nếu chọn gợi ý), Số lượng (nguyên > 0), Giá chưa VAT (> 0; không còn ô "giá đã gồm VAT"), Full VAT / Không full VAT, Ghi chú. Giá chưa VAT được gợi ý từ yêu cầu VAT gần nhất của cùng mã SP, chỉ điền khi người dùng bấm; không đọc giá từ sheet và không ghi đè giá hiện tại khi sửa. KT nhập KT phản hồi, KT note cho sale, Ngày về. Hệ thống gán Thời gian, Tên sale (từ tài khoản), Tên SP, Tổng tiền. Bỏ cột Email và Tên mã KT.
- **FR-VR-4 (trạng thái & khóa)**: pending (mặc định) / 0 Không khai được / 1 Đã xong / 2 Đã khai chờ về / 3 Chờ khai chèn / 4 Chờ cont về, tăng slg. 0/1/2 khóa sale (không sửa, không xóa). Sale sửa yêu cầu ở 3/4 → tự về pending. KT đổi trạng thái mọi chiều; lùi về 3/4/pending thì sale được sửa lại.
- **FR-VR-5 (đồng thời & lịch sử)**: mọi lần lưu gửi `version`; lệch → 409 kèm bản mới nhất, giao diện báo và nạp lại dòng. Mỗi trường đổi ghi 1 dòng lịch sử (người, thời điểm, cũ → mới); bảng lịch sử không sửa/xóa được. Xóa là xóa mềm.
- **FR-VR-6 (cột tính live)**: Tồn VAT = Σ `TỒN ĐẦU NGÀY` tab Gộp VAT (trước 23/10/2026: GỘP MỚI) theo mã VAT tra qua Khớp mã (xem chi tiết theo công ty); SLG tổng cần khai = Σ SL yêu cầu cùng mã ở 3/4; Dự kiến hàng về = **Tên Cont** và Dự kiến ngày về gần nhất = **Lịch/Trạng thái** (cột B + C, như trang Dự kiến hàng về) của CONT chưa về (trạng thái 1–3) có ngày về sớm nhất; không đọc được ngày thì lấy CONT đầu tiên trên sheet có ghi ngày về (từ 21/10/2026, trước đó là Σ SL và ETA sớm nhất). Không lưu vào bảng yêu cầu. Chỉ người có `accounting.vatRequestProcess` thấy 4 cột này (FR-VR-15).
- **FR-VR-7 (màn KT)**: bảng phẳng, mặc định lọc "Cần xử lý" (pending, 3, 4), lọc theo trạng thái / sale / khoảng ngày / từ khóa; sửa nhanh trên dòng; chọn nhiều dòng để đổi trạng thái + ghi cùng KT note / ngày về (1 dòng lệch version → hủy cả lô); chế độ gom theo mã SP hiện O/P/Q/R ở đầu nhóm.
- **FR-VR-8 (màn sale)**: mặc định lọc "Của tôi"; form hiện tên SP và giá gần nhất ngay khi chọn mã (không còn O/P/Q/R từ 21/10/2026, FR-VR-15); dòng đã khóa có biểu tượng khóa, không có nút Sửa/Xóa.
- **FR-VR-9 (import)**: `npm run vat-requests:import-order-vat` nhập toàn bộ sheet cũ (`is_legacy`), map sale theo email, ô "X"/trống → NULL, Full VAT theo ghi chú; chạy thử mặc định, `--apply` để ghi; idempotent.
- **FR-VR-10 (thao tác trên dòng, 20/10/2026)**: nháy đúp (hoặc Enter) vào một dòng mở hộp sửa gọn giữa màn hình (rộng 640px, cao tối đa 85vh, header/footer cố định, chỉ thân form cuộn; Lưu có trạng thái đang lưu và chặn gửi trùng; nút "Xóa yêu cầu" viền đỏ ở chân hộp). Nút "Lịch sử" (đồng hồ + số hoạt động) ở header mở khung chat lịch sử nổi bên phải hộp (320px, cao tối đa 480px, cuộn riêng, mỗi sự kiện là 1 bong bóng có icon/màu theo loại, người thực hiện, thời gian, mới nhất trước); mặc định thu gọn, bật/tắt không đổi kích thước form. Màn 1028–1359px trượt cả cụm về giữa khi mở; < 1028px thành drawer bám mép phải; điện thoại thành bottom sheet. Esc đóng lịch sử trước rồi mới đóng hộp; yêu cầu không sửa được nữa (đã khóa / của người khác / KT) thì chỉ hiện lịch sử. Chuột phải (hoặc phím menu) mở menu "Sửa yêu cầu" / "Xem lịch sử". Cột Thao tác chỉ còn 1 nút (Sửa hoặc Lịch sử). Hai nút tròn nhỏ ‹ › trong khung bảng nhảy về cột đầu / tới cột cuối (tự ẩn khi đã ở mép hoặc không cuộn ngang). Độ rộng cột mặc định theo tỉ lệ đã chốt (~1.840px tổng, khung rộng hơn thì giãn đều); thu hẹp cột thì chữ xuống dòng theo cả từ, số / mã / ngày không xuống dòng (dài quá thì "…", rê chuột xem đủ mã).
- **FR-VR-11 (nguồn tồn và gợi ý, 20/10/2026)**: mặc định Tồn VAT đọc tab Gộp VAT (sheetId `950697804`; trước đó tab GỘP MỚI `1753209460`) của file VAT TKS `1f1vglJwshMF5Ol7mGk3Ll2p8cxoZ_UhevRkzqzknBzU` bằng service account (sửa 23/10/2026, trước đọc CSV công khai file trung gian), đối chiếu tab Khớp mã; cho phép cấu hình nguồn khác bằng `VAT_REQUEST_STOCK_*` / `VAT_REQUEST_MAPPING_*`. Gợi ý khách từ danh bạ KiotViet và lịch sử yêu cầu VAT, gợi ý giá từ yêu cầu gần nhất cùng mã (chỉ dùng khi bấm).
- **FR-VR-12 (tạo nhiều mã một lần, 21/10/2026)**: nút "Tạo yêu cầu" mở form nhiều dòng thay form Apps Script "Nhập ORDER VAT" cũ — mỗi dòng là 1 yêu cầu (Khách hàng, Mã SP, Số lượng, Giá chưa VAT, Full VAT, Ghi chú), gửi tất cả qua `POST /api/vat-requests/batch` trong 1 transaction, tối đa 200 dòng; có dòng sai thì trả `BATCH_INVALID` kèm lỗi theo dòng/ô và không ghi dòng nào. Dòng mới tự chép khách của dòng trên; dán từ Excel (Khách hàng · Mã SP · Tên SP · Số lượng · Giá · Ghi chú, nhận số kiểu `12.500` / `12,500`; có nút + ô "Dán từ Excel", Ctrl+V ở vùng trống của form cũng nhận; copy kèm dòng tiêu đề thì khớp cột theo tên, kể cả từ sheet ORDER VAT 1 cũ) vào ô nào cũng được; **Full VAT / Không full VAT bắt buộc sale tự chọn từng dòng** (không lấy từ dữ liệu dán, server trả lỗi nếu thiếu); mỗi dòng tự hiện tên SP, Tồn VAT, đang về / ngày về, chờ khai và nút điền "Giá gần nhất" (`POST /lookup`, 1 lần cho cả bảng); Enter ở dòng cuối thêm dòng, Ctrl+Enter gửi; nháp tự lưu theo trình duyệt. `submissionId` chống gửi trùng 6 giờ (bộ nhớ tiến trình, cùng tài khoản). Hộp sửa 1 yêu cầu giữ nguyên cho sửa / lịch sử.
- **FR-VR-14 (xuất Excel, 21/10/2026)**: nút **Xuất Excel** ở góc phải hàng chip trạng thái, cạnh **Cột hiển thị**; chỉ Kế toán có quyền xử lý và Quản lý thấy nút (server chặn 403 người khác). File gồm mọi dòng khớp bộ lọc hiện tại (trạng thái, tìm kiếm, Sale, khoảng ngày) trên mọi trang, đủ mọi cột của bảng kể cả cột đang ẩn, luôn mỗi yêu cầu một dòng kể cả khi đang gom theo mã SP; vượt 5.000 dòng thì báo vàng. "Gom theo mã SP" là nút bật/tắt dạng viên; "Tải lại" là nút icon, xoay và khóa khi đang tải.
- **FR-VR-13 (21/10/2026)**: mọi vai trò mở trang mặc định lọc Sale = "Tất cả sale" (KT vẫn mặc định trạng thái "Cần xử lý"); mọi cột (trừ Chọn, Thao tác) bấm tiêu đề để sắp xếp tăng dần → giảm dần → về thứ tự gốc, sắp trên TOÀN BỘ danh sách đã lọc (không chỉ trang đang xem), ô trống luôn cuối; "Xóa yêu cầu" trong hộp sửa xóa ngay, không hỏi xác nhận (xóa mềm, còn trong lịch sử).
20/10/2026 — Tab Hàng hóa thêm mục 2 **Dự kiến hàng về** (migration `0075`, quyền `reports.products.expected`): xem FR-03.5A và bảng API.

## Bổ sung 20/10/2026 — Kiểm tra giá bán (FR-PA)

*Trạng thái: code + test xong, **đã hoàn thiện, merge vào `main` và push cả 2 remote GitHub (`origin` và `tks_web`)**; chuẩn hóa 10 khách bao cước HN sang tên KiotViet mới (giữ dấu), đọc bậc giá theo chiếc (`CT`, `lẻ`) trực tiếp, khóa 4 mức giá Vừa - Lớn - VIP - Cắt lỗ, email 'mới' tính khách Lớn; 24/24 unit test đạt; giao diện và xuất Excel/HTML (FR-PA-6) hoàn chỉnh; bước tiếp theo: áp migration 0077 lên DB production, deploy và bật cờ `INVOICE_PRICE_AUDIT_ENABLED`.*

- **FR-PA-1 (phạm vi)**: một bảng trong tab Hóa đơn (`/reports/#invoices`) cho HN/SG; mỗi dòng hóa đơn Hoàn thành là một dòng kết quả. Dữ liệu `invoice_price_audit_*` (migration 0077), API `/api/invoice-price-audit`.
- **FR-PA-2 (luật giá)**: giá min = nhỏ nhất của giá theo bậc số lượng (tổng SL cùng mã trong cùng hóa đơn) và giá theo cấp khách Vừa/Lớn/VIP/Cắt lỗ (email KiotViet; khách không có email hoặc email chứa 'mới' = Lớn, email lạ = Vừa) đọc từ mô tả hàng hóa từng cơ sở; các mã có bậc `CT`/`lẻ` (ví dụ `100CT -2800`, `le T-`) tính trực tiếp theo số chiếc, không nhân `units_per_package`; khóa 4 bậc giá (Vừa → Lớn → VIP → Cắt lỗ; thiếu Cắt lỗ thì sàn là VIP); cộng VAT khi có `Full Vat`; bậc trống không thành 0đ; giá thực bán = đơn giá − giảm giá dòng. Khách giao HN chuẩn hóa danh sách 10 khách bao cước KiotViet: `min(HN + cước, SG)`, cước từ cột O CÂN ĐO. Hàng `(OD)`/`(PK)` vẫn kiểm tra như hàng thường (từ 2026-10-23); chỉ không có giá quy định → Đúng giá. Tiền tính NUMERIC.
- **FR-PA-3 (chụp 23:00)**: job 23:00 Asia/Ho_Chi_Minh (`INVOICE_PRICE_AUDIT_ENABLED`) chụp hóa đơn chưa quét của ngày chạy và 6 ngày trước; bản đã chụp bất biến trước thay đổi giá/mô tả/VAT/cước; hóa đơn đến muộn được bổ sung nếu còn trong cửa sổ; hết cửa sổ xóa cùng giải thích/Chốt. Chạy trong transaction, khóa chống chạy trùng, lỗi giữ bản cũ.
- **FR-PA-4 (giải thích)**: Nhân viên sale (quyền `reports.invoices.priceAudit.explain`) điền giải thích cho dòng Sai giá của khách thuộc nhóm mình phụ trách hiện tại; kiểm tra ở máy chủ, khóa lạc quan `expectedVersion`.
- **FR-PA-5 (Chốt)**: quyền `reports.invoices.priceAudit.decide` (mặc định Quản lý) Chốt Ok (thành Đúng giá, giữ số gốc) hoặc Phạt (SL × chênh/đơn vị gốc); sửa/xóa Chốt được trong cửa sổ; có nhật ký.
- **FR-PA-6 (hiển thị/xuất)**: bộ lọc Tất cả/Đúng/Sai × Chưa chốt/Ok/Phạt, chỉ số theo hóa đơn không trùng, 16 cột mặc định; `GET /api/invoice-price-audit/export/fields` và `/export?format=xlsx|html` (cần thêm `reports.export`, tối đa 50.000 dòng) xuất toàn bộ tập lọc theo đúng cột đã chọn. Mục 1 chia hai phần: bên trái 5 khối KPI xếp dọc, bên phải bảng **Tiền phạt theo sale** (Tên sale | Tiền phạt chưa chốt | Tiền phạt đã chốt, dùng cùng bộ lọc với KPI nên tổng mỗi cột khớp "Tiền chênh chưa chốt" và "Tiền đã chốt Phạt"; có tìm theo tên sale, sắp xếp cột, Cột hiển thị, dòng Tổng đang hiển thị; xuất qua `/export/sales/fields` và `/export/sales`, cần `reports.export`); trên điện thoại hai phần xếp chồng. Chữ trạng thái Chốt trong bảng chi tiết: Ok xanh lá, Phạt đỏ.
- **FR-PA-8 (nguồn chưa sẵn sàng)**: dòng SL > 0 có đơn giá NULL, tiêu đề cột O CÂN ĐO sai (đồng bộ m3/kg vẫn chạy, cước = NULL, ghi `freight_error`), Cân đo chưa đồng bộ, thiếu sản phẩm/khách → job báo lỗi rõ ràng và giữ bản công bố cũ. Hóa đơn chưa có dòng chi tiết không ghi sổ để lượt sau chụp lại. Bậc ghi giá 0 bị bỏ qua.
- **FR-PA-7 (quyền xem)**: `reports.invoices.priceAudit` (Quản lý, Trợ lý, Nhân viên sale; Khách bị chặn); lỗi job không ảnh hưởng tab Giao dịch hiện có.
- **FR-PA-9 (Bảng giá duyệt, 24/10/2026)**: mục 2 của tab Hóa đơn (`/reports/#invoices`; thứ tự mục mới: 1 Kiểm tra giá bán, 2 Bảng giá duyệt, 3 Giao dịch) lưu giá đặc biệt Quản lý đã duyệt cho một khách + một mã hàng, thấp hơn giá min trong mô tả KiotViet. Bảng có 8 cột: Khách hàng, Cơ sở (Hà Nội/Sài Gòn), Mã SP, Tên SP (tự điền từ KiotViet theo mã), Giá không VAT, Giá có VAT (hai giá tùy chọn, ô trống hiện "—", cùng sắp xếp được; giá trống xếp cuối), Người duyệt (chọn Anh Quân / Anh Duy / Anh Duy Khánh), Ngày duyệt (chọn ngày, sửa được, mặc định hôm nay theo giờ Việt Nam). Bộ lọc: Người duyệt, Ngày duyệt Từ–Đến; mọi cột sắp xếp được ở máy chủ; chỉ số theo mục: số bản ghi, số khách, số mã hàng, ngày duyệt gần nhất. Dữ liệu `invoice_approved_prices` (cột `price_no_vat`, `price_with_vat`) + `invoice_approved_price_changes` (migration `0091` + `0092`), API `/api/invoice-approved-prices` (trường `priceNoVat`, `priceWithVat`). Tiền tính NUMERIC. Mỗi bản ghi phải có ít nhất 1 trong 2 giá (trống cả hai: 400 `PRICE_REQUIRED`) và mỗi giá điền vào phải là số > 0 (400 `INVALID_PRICE`; có ràng buộc CHECK ở DB); form Tạo/Sửa có 2 ô giá cạnh nhau kèm gợi ý "Nhập ít nhất 1 trong 2 giá; hóa đơn Full VAT dùng giá có VAT, hóa đơn không VAT dùng giá không VAT; loại để trống thì không áp giá duyệt cho loại hóa đơn đó". Xuất Excel có cột Khách hàng, Cơ sở, Mã SP, Tên SP, Giá không VAT, Giá có VAT, Người duyệt, Ngày duyệt.
- **FR-PA-10 (kiểm tra khi lưu)**: khách và mã hàng phải đang hoạt động trên KiotViet của đúng cơ sở đã chọn, nếu không thì không tạo/sửa được; ô Khách hàng và Mã SP chỉ chọn từ gợi ý và lưu theo id KiotViet. Khách đổi tên hoặc hàng đổi mã/tên trên KiotViet thì bảng tự hiện tên mới, không cần sửa bản ghi. Mỗi bộ (cơ sở, khách, mã hàng, ngày duyệt) chỉ có một bản ghi.
- **FR-PA-11 (tác dụng lên kiểm tra giá)**: giá duyệt thay thế giá min (coi là giá cuối đã gồm VAT/cước như đã nhập, không cộng thêm) cho dòng hóa đơn cùng cơ sở + khách + mã hàng có ngày bán >= Ngày duyệt. Loại giá theo dòng: dòng đánh dấu Full VAT (ghi chú có VAT, `hasFullVat`) dùng Giá có VAT (`price_with_vat`), dòng không Full VAT dùng Giá không VAT (`price_no_vat`); nếu loại giá cần dùng để trống thì KHÔNG áp giá duyệt cho dòng đó (quay về giá min theo mô tả). Mỗi loại giá được chọn riêng: trong các bản ghi cùng bộ khóa có Ngày duyệt không sau ngày hóa đơn, lấy bản mới nhất CÓ loại giá cần dùng (bản mới hơn để trống loại đó bị bỏ qua, dùng bản cũ hơn). `calculation.approvedPrice` có thêm `kind` = `vat` | `no_vat`. Giá dòng >= giá duyệt → "Đúng giá"; thấp hơn → "Sai giá", tiền chênh tính từ giá duyệt; nhãn nguồn giá "Giá duyệt", lý do "Theo giá duyệt". Lần chụp (`buildCaptureInputs` trong `priceAuditRepository.js`, CTE trong `priceAuditSql.js`) đọc bảng giá duyệt.
- **FR-PA-12 (tính lại ngay)**: sau khi tạo/sửa/xóa, các dòng đã chụp (cửa sổ 16 ngày) của khách + mã hàng đó từ Ngày duyệt trở đi được tính lại ngay, giữ nguyên giải thích tay, Chốt và `version`. Nếu chưa tính lại được (chưa công bố lượt kiểm tra, job đang chạy, nguồn chưa sẵn sàng) thì bản ghi vẫn được lưu và có hiệu lực ở lượt chạy kế tiếp.
- **FR-PA-13 (quyền, nhật ký, xuất)**: xem cần quyền riêng `reports.invoices.approvedPrice` (mặc định chỉ Quản lý, người khác ẩn cả mục lẫn API nếu không được cấp, không đi theo quyền Kiểm tra giá bán); tạo/sửa/xóa cần thêm quyền `reports.invoices.approvedPrice.manage` (mặc định chỉ Quản lý, cấp riêng được ở trang Tài khoản); Xóa có hộp xác nhận. Xuất Excel (`reports.export`) xuất đúng tập đang lọc/sắp xếp. Mọi thay đổi ghi nhật ký bất biến (người, thời điểm, giá trị trước/sau). Mã: `approvedPrice{Rules,Repository,Routes,Export}.js`, giao diện `public/invoice-approved-prices.js/.css`.

Cập nhật gần nhất: 24/10/2026.


21/10/2026 — **CONT TKS1 và cột Nguồn (mã cục bộ trên main, chưa deploy):** nguồn thứ bảy `CONT TKS1` sau KHÁC dùng chung snapshot, số Chưa bốc (1+2), Đã bốc (3) và chi tiết CONT; trạng thái 4 giữ trong Dự kiến hàng về, không cộng hai số tổng. Tên SP vẫn tra `product_report` theo mã. Bảng Dự kiến hàng về có 11 cột; Nguồn (`sheetName`) đứng đầu, mặc định hiện và được chọn khi xuất Excel/HTML; chọn riêng các cột cũ vẫn hợp lệ. Giữ tìm kiếm, ba bộ lọc Nguồn/Cont/Trạng thái, quyền, phân trang và cấu hình cột trong phiên. Đọc thiếu/lỗi bất kỳ nguồn nào giữ snapshot thành công gần nhất. Không thêm migration, dependency hoặc endpoint; bộ lọc Nguồn được bổ sung theo phê duyệt tiếp theo cùng ngày; không ghi Sheets hay chạy job ghi DB production trong lượt triển khai này.


21/10/2026 — **Dropdown Nguồn cho Dự kiến hàng về (main cục bộ, chưa deploy):** thêm dropdown trước Cont với Tất cả nguồn và đủ bảy tên YIWU, VK-DUNG, HÀ BẮC, SD, GDONG, KHÁC, CONT TKS1. Chọn một nguồn lọc chính xác sheetName, kết hợp Cont/Trạng thái/tìm kiếm; cập nhật KPI, số dòng, về trang 1, giữ lựa chọn khi render lại. Xuất Excel/HTML và số dòng trong hộp chọn trường áp cùng tham số source; HTML ghi bộ lọc Nguồn. Không đổi API đọc, DB/job, schema, dependency, endpoint hoặc quyền. Đây là bổ sung đã duyệt, thay điều kiện không thêm bộ lọc nguồn trong đợt CONT TKS1 trước đó. **Phân quyền cột Nguồn (21/10/2026):** cột Nguồn, dropdown Nguồn, cột Nguồn của file xuất và bộ lọc `source` chỉ dành cho người có quyền `reports.overview.containers.full` (Quản lý + người được phân quyền). Thiếu quyền này: `/api/expected-arrivals` trả `sheetName` ẩn danh `#1`, `#2`… (JSON không chứa tên nguồn thật); tham số `source` bị bỏ qua ở `/export` và `/export/fields`; file xuất không có cột Nguồn (10 trường thay vì 13) và HTML không có ghi chú lọc Nguồn; giao diện ẩn tiêu đề cột và dropdown.


21/10/2026 — **Chuyển Hàng dự kiến sang bảng Dự kiến hàng về + cột giá (mã cục bộ trên main, migration `0078` chưa áp DB, chưa commit/push/deploy):** mục "Hàng dự kiến" (bảng CONT theo mã SP) bị gỡ khỏi hộp "Chi tiết hàng hóa" của Báo cáo hàng hóa (hộp chỉ còn "Doanh số theo khách") và chuyển sang bảng **Dự kiến hàng về** (tab Hàng hóa, mục 2). Bấm một dòng bảng Dự kiến hàng về mở hộp chi tiết mới (loại `expectedArrival`, cỡ rộng, dùng chung `.dp-*`) liệt kê **mọi CONT của cùng mã SP**, kèm các chỉ số tổng số lượng theo từng trạng thái 1–5; hộp lọc từ dữ liệu bảng đã tải, không gọi API riêng. Bảng thêm hai cột **Giá SP (tệ)** và **Giá hàng về VN** (tổng 13 cột, colspan 13), chỉ hiện với quyền `reports.overview.containers.full` (Quản lý, Trợ lý); với quyền này **Màu sắc** và **Ghi chú sale** ẩn mặc định và bật lại bằng "Cột hiển thị"; không có quyền thì giữ nguyên 11 cột như cũ (không cột giá). Migration `0078_product_container_expected_prices.sql` thêm `listed_at`, `unit_price_cny`, `vietnam_price` vào `product_container_expected`; `expectedRefresh.js` sao ba cột từ `product_container_lines`. `GET /api/expected-arrivals` trả thêm `fullAccess` và bỏ `listedAt`, `unitPriceCny`, `vietnamPrice` khỏi từng dòng khi thiếu quyền (lọc ở lớp route trên bản sao, cache giữ bản đầy đủ); xuất Excel/HTML chỉ có hai cột giá khi có quyền. API `GET /api/product-report/containers` và `getContainerDetails` được giữ nguyên (Vòng đời đơn hàng còn dùng), chỉ bỏ lời gọi từ hộp Báo cáo hàng hóa. **Thứ tự triển khai:** áp `0078` (`npm run db:migrate`) → deploy → chạy tay MỘT LẦN `node productContainers/expectedRefresh.js` trong `server/` để đổ giá vào các dòng đã có; chưa áp migration thì hai cột giá trống, không lỗi (bắt `42703`).


### Cập nhật 21/10/2026 — Nhóm sale trong Công nợ

Ba bảng chính Công nợ hiển thị Nhóm sale, lọc độc lập theo nhóm và kết hợp bộ lọc hiện có. Nhóm hiện tại dùng chung Khách hàng, chưa gán hiển thị Chưa có team. Excel/HTML phản ánh bộ lọc; HTML có biểu đồ theo nhóm trên các dòng đang hiển thị. Bảng chi tiết không thay đổi.


21/10/2026 — **Tìm kiếm gần đúng theo từ + tìm ngay khi gõ + chỉ số theo bộ lọc (không migration; mã đã commit trên `codex/debt-sale-teams`, chưa deploy):** mọi thanh tìm kiếm văn bản thường dùng một luật chung — bỏ dấu và phân biệt hoa/thường không còn ảnh hưởng, tách câu tìm thành từng từ: 1 từ thì từ đó phải khớp; 2 từ thì khớp cả 2; từ 3 từ trở lên khớp quá nửa; kết quả xếp theo số từ khớp, khớp nguyên cụm đứng đầu. Ví dụ "combo 100 set" ra cả dòng "combo set". Ô tìm theo mã chính xác (mã hàng, mã đơn…) giữ nguyên. Frontend dùng `public/shared/fuzzy-search.js` (UMD, `window.TKSFuzzySearch`: `fold/tokens/score/matches/filter`, kiểm thử `fuzzy-search.test.js`); server dùng `shared/fuzzySearch.js` (CommonJS, `createMatcher`) và `shared/fuzzySql.js` (cùng luật ngay trong SQL, tham số hóa, dùng cho bảng lớn cần lọc + phân trang + tổng ở Postgres). Áp ở Vòng đời đơn hàng (`orderLifecycleQuery` — `filterRows`, `sortExplicit`, xếp hạng), Sổ quỹ, Nhân sự/Nghỉ phép, lịch sử tài khoản và xuất người dùng, Kiểm tra giá bán, Dự kiến hàng về (xuất), Nháp VAT (chứng từ), Báo cáo tổng hợp, Marketing, Vị trí hàng. **Sửa lỗi:** xóa hết từ khóa (Backspace) không làm mới kết quả — nay lọc lại ngay qua sự kiện `input`. **Tìm ngay khi gõ, gỡ nút "Tìm kiếm" thừa:** Vòng đời đơn hàng (`bulkSearchInput` debounce 300ms phía máy chủ, `historySearchInput` lọc phía client); ORDER VAT (`vat-request`) lọc client trên dữ liệu đã tải (tối đa `LIST_LIMIT` 5000) thay vì gửi `q` lên máy chủ. **Chỉ số/thẻ KPI nhảy theo từ khóa + bộ lọc** của bảng trên toàn bộ dòng đã lọc (không chỉ trang hiện tại): hook `afterRender` trong `renderPaginatedRows` (`index.html`, Sổ quỹ, Tài khoản, Nhân sự, Marketing); Vòng đời đơn hàng tính qua `countSummary` phía máy chủ. **Vòng đời đơn hàng:** chế độ tìm mặc định đổi sang "Theo tên khách" (`parseParams` phía máy chủ vẫn mặc định `mode='code'`). **Kiểm thử:** có 3 test đỏ nền từ trước, không do thay đổi này — quyền marketing `/api/product-report*` trong `test/overview-endpoints-access.test.js`. Không migration nên `SCHEMA.md` không đổi.
### Cập nhật 21/10/2026 — ORDER VAT: cột hàng về theo cont, ẩn 4 cột số liệu với sale

- **FR-VR-15 (21/10/2026)**: Tồn VAT, SLG tổng cần khai, Dự kiến hàng về, Dự kiến ngày về gần nhất chỉ dành cho tài khoản có `accounting.vatRequestProcess` (Kế toán được cấp quyền, Quản lý). Người khác (sale, Kế toán chưa cấp quyền) không nhận các số này từ API (`metrics: {}`, `stockStatus: null`; `/metrics` và `/lookup` chỉ trả tên SP và giá gần nhất), nên không thấy cột trong bảng hay trong nút Cột hiển thị, không có số liệu ở dòng đầu nhóm và trong form, và file Excel bỏ 4 cột này.

### Cập nhật 21/10/2026 — ORDER VAT thao tác kiểu Google Sheet

- **FR-VR-16 (21/10/2026)**: bảng ORDER VAT thao tác như Google Sheet (`public/vat-request/vat-request-grid.js`).
  - Mọi người: chọn vùng ô chữ nhật bằng kéo chuột, Shift+click, phím mũi tên / Shift+mũi tên; Ctrl+C chép TSV không kèm tiêu đề, bỏ cột ẩn (số trơn, ngày dd/mm/yyyy, trạng thái theo nhãn); Esc bỏ chọn.
  - Người có `accounting.vatRequestProcess`, ở 3 cột KT phản hồi / KT note cho sale / Ngày về: ô hiện chữ / nhãn màu; nháy đúp, Enter, F2 hoặc gõ ký tự mở ô sửa, Esc bỏ; thiết bị cảm ứng chạm là sửa. Kéo chấm vuông góc vùng chọn để nhân bản lên / xuống (nhiều dòng nguồn lặp theo chu kỳ, ngày chép nguyên không tăng). Ctrl+V dán bảng từ ô đầu vùng chọn đi xuống theo các dòng đang hiện (1 giá trị + vùng nhiều ô → điền mọi ô). Trạng thái nhận mã (`3`), nhãn hoặc số đầu; ngày nhận dd/mm/yyyy, d/m/yy, yyyy-mm-dd; ô sai hoặc tràn ngoài cột KT / trang hiện tại bị bỏ và báo số ô. Delete xóa note / ngày.
  - Lưu ngay 1 lần qua `PATCH /api/vat-requests/bulk` (thay đổi riêng từng dòng, 1 transaction, lệch version → 409 hủy cả lô), mỗi trường đổi ghi lịch sử; thanh trạng thái báo số yêu cầu đã cập nhật kèm nút **Hoàn tác** (gửi lại giá trị cũ, chỉ cho lần kéo / dán gần nhất).

### Cập nhật 22/10/2026 — ORDER VAT kéo dòng đổi thứ tự ưu tiên chung

- **FR-VR-17 (22/10/2026)**: người có `accounting.vatRequestProcess` kéo dòng ORDER VAT (tay nắm ⋮⋮ cạnh ô tick; bàn phím Alt+↑/↓) để xếp thứ tự ưu tiên. Thứ tự **dùng chung** cho mọi người (sale thấy, không kéo được), lưu ngay qua `PATCH /api/vat-requests/position`, áp cho danh sách và file Excel. Yêu cầu mới tự lên đầu; các dòng đã xếp giữ thứ tự giữa chúng. Chỉ kéo ở thứ tự gốc: đang sắp xếp theo cột, gộp theo mã SP hoặc tìm kiếm thì không có tay nắm (cách xem tạm); đang lọc bằng chip / Sale / ngày thì kéo xếp lại giữa các dòng đang hiện; chỉ kéo trong trang đang xem; không hỗ trợ kéo bằng cảm ứng. Kéo dòng không đổi phiên bản yêu cầu, không ghi lịch sử. Migration `0079`.

### Cập nhật 22/10/2026 — ORDER VAT kéo nhiều dòng một lúc

- **FR-VR-18 (22/10/2026)**: mở rộng FR-VR-17. Chọn dòng kiểu đầu dòng Google Sheet: bấm tay nắm ⋮⋮ chọn cả dòng (tô xanh, đồng thời tick ô Chọn nên thanh hàng loạt dùng được ngay), Shift+bấm chọn đoạn liền, Ctrl/⌘+bấm thêm / bỏ từng dòng; bấm không kéo vào 1 dòng trong vùng nhiều dòng thì chỉ còn dòng đó. Kéo tay nắm của 1 dòng đang chọn: cả nhóm (các dòng đang chọn trên trang này) đi theo, dòng rời nhau gom thành 1 khối liền tại chỗ thả, giữ thứ tự giữa chúng, lưu 1 lần. Alt+↑/↓ vẫn dời từng dòng. API `PATCH /api/vat-requests/position` `{ ids, belowId | aboveId }`, tối đa 500 dòng.

### Cập nhật 22/10/2026 — Ghi chú và Tiếp khách lần cuối theo khách

FR-16.11: bảng Doanh số theo khách thêm cột Ghi chú và Tiếp khách lần cuối, hộp Chi tiết khách (Thông tin chung + Note), quyền `reports.business.customerNotes` / `reports.business.customerManage`, migration `0080` (5 bảng, đã áp DB dùng chung 22/10/2026), 11 route mới dưới `/api/business-report` (mục 6.2). Code chạy được trước migration (đọc rỗng, ghi 503 `MIGRATION_PENDING`). Hạn chế đã biết: khóa khách là `nameKey(tên)` nên khách đổi tên mất liên kết ghi chú.
### Cập nhật 22/10/2026 — ORDER VAT giữ dòng vừa sửa, lọc nhiều trạng thái, Ctrl+Z / Ctrl+Y, bỏ thanh hàng loạt

- **FR-VR-19 (22/10/2026)**: thay thế phần "chọn nhiều dòng để đổi trạng thái + ghi KT note / ngày về hàng loạt" của FR-VR-7 và lọc 1 trạng thái. (1) Bỏ thanh "N dòng đã chọn / Áp dụng" (ô tick vẫn giữ để chọn dòng khi kéo đổi thứ tự; sửa nhiều dòng bằng kéo chấm / dán). (2) Dòng KT vừa sửa (sửa ô, kéo chấm, dán, Delete, hoàn tác) ở lại bảng đúng chỗ dù không còn khớp bộ lọc: giao diện gửi `keep=id,…` khi tải danh sách, máy chủ trả các dòng đó kèm theo; bỏ khi bấm chip, đổi Sale, đổi ngày, bấm tải lại ⟳ hoặc F5 (tìm kiếm / sắp xếp / chuyển trang vẫn giữ; file Excel không áp `keep`). (3) Chip trạng thái chọn nhiều cái cùng lúc; "Cần xử lý" và "Tất cả" chỉ chọn một mình; tắt hết → "Tất cả". (4) Hoàn tác / làm lại nhiều bước (tối đa 20, mất khi tải lại trang): Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z cho mọi thay đổi của KT — sửa 1 ô, kéo chấm, dán, Delete, kéo dòng; thông báo nổi góc dưới màn hình kèm nút Hoàn tác / Làm lại (tự ẩn sau 8 giây). Đang gõ trong ô sửa thì Ctrl+Z là của ô nhập.

### Cập nhật 22/10/2026 — ORDER VAT: thông báo chuông cho sale sau khi kế toán sửa

- **FR-VR-20 (22/10/2026)**: khi người có `accounting.vatRequestProcess` sửa KT phản hồi / KT note cho sale / Ngày về trên yêu cầu của một sale, sale đó nhận **1 thông báo chuông** sau khi kế toán ngừng sửa yêu cầu của sale đó đủ 10 phút (mỗi lần sửa thêm đếm lại từ đầu): tiêu đề "Kế toán đã cập nhật N yêu cầu ORDER VAT", mỗi yêu cầu 1 dòng với giá trị **cuối cùng** của các cột đã đổi (tối đa 5 dòng, còn lại "… và N yêu cầu khác"), bấm vào mở trang ORDER VAT. Không báo: giá trị cuối giống đầu đợt (sửa rồi hoàn tác), kéo dòng, sale tự sửa, yêu cầu không gắn tài khoản sale, người sửa là người tạo, tài khoản sale không hoạt động. Không gửi trùng. Migration `0080`, cờ `VAT_REQUEST_NOTIFY_ENABLED`.

### Cập nhật 22/10/2026 — ORDER VAT: trạng thái "VAT sẵn nhiều", Trạng thái / Ngày về hàng

- **FR-VR-21 (22/10/2026)**: thêm trạng thái `'5'` **VAT sẵn nhiều** (KT chọn được, khóa sale như "0. Không khai được", không thuộc "Cần xử lý"); migration `0083` chuyển 1 lần các yêu cầu "0" có KT note đúng nguyên văn "sẵn" / "sẵn nhiều" / "tồn nhiều" / "còn" / "còn tồn nhiều" (khớp nguyên note, không phân biệt hoa thường) sang trạng thái này, ghi lịch sử người sửa "Hệ thống", không gửi thông báo chuông cho sale.
- **FR-VR-22 (22/10/2026)**: người có quyền xử lý thấy cột **Trạng thái** + **Dự kiến ngày về gần nhất** (nguyên văn) lấy từ Hàng dự kiến của cont chưa về sớm nhất; mã không còn cont chưa về thì lấy cont "4. Đã về" gần nhất. Bỏ cột lịch ghép cũ. Xuất Excel theo cùng 2 cột.
- **FR-VR-23 (22/10/2026)**: bảng hiển thị cột Thời gian không kèm năm (kéo rộng cột thì hiện năm), tiêu đề "SL", Full VAT hiện pill "Full VAT" / "Chưa VAT"; chip "Tất cả" đứng trước "Cần xử lý".


### Cập nhật 22/10/2026 — Nháp VAT: dán mã hóa đơn là xử lý luôn

- **FR-VAT-12 (22/10/2026)**: tab **Xử lý hóa đơn → Chọn chứng từ** bỏ hẳn bảng tick chọn chứng từ (bộ lọc Loại / Từ–Đến ngày / ô tìm / Xuất file danh sách / phân trang / thanh chip "Đã chọn"). Chỉ còn ô dán mã HD/DH + ô **Cơ sở** (Cả hai / Hà Nội / Sài Gòn, mặc định theo cơ sở ở header) + nút **Xử lý** (hoặc Ctrl+Enter): tra mã rồi phân bổ luôn các chứng từ hợp lệ. Danh sách **Hóa đơn đã dán** (đúng thứ tự dán: Mã · Cơ sở · Khách hàng · Thời gian · Trạng thái · Tổng tiền) hiện trên phần Kết quả; mã không tìm thấy / sai định dạng / đã hủy là dòng đỏ có lý do và bị bỏ qua, các mã khác vẫn xử lý; mã có ở cả HN lẫn SG thì dừng, không phân bổ, nhắc chọn Cơ sở rồi bấm lại. Bấm 1 dòng (hoặc Enter) mở **hộp chi tiết** giống "Chi tiết giao dịch" ở dashboard (thẻ Tổng tiền hàng / Khách đã trả / Còn phải thu, thông tin chung, bảng hàng hóa; DH mở "Chi tiết đơn đặt hàng").
- **FR-VAT-13 (22/10/2026)**: hộp chi tiết lấy dữ liệu qua `GET /api/vat-draft/documents/detail` theo quyền `accounting.vatDraft` (kế toán không cần quyền Báo cáo hóa đơn); đóng bằng Esc / nút × / bấm nền, trả focus về dòng vừa bấm; lỗi tải hiện trong hộp kèm nút Thử lại.

## Cập nhật FR-16.11 — 23/10/2026

Thiết kế hiện hành: `docs/superpowers/specs/2026-10-23-customer-profile-refinement-design.md` (thay mô tả giao diện/quy mô FR-16.11 ngày 22/10). Thêm Diện tích text ≤500 ký tự; hình thức bán hàng nhiều lựa chọn thêm Khác; quy mô chỉ Quản lý sửa riêng, thêm Rất to. API mới `PUT /api/business-report/customer-profile/scale` body `{key, warehouseScale}` trả `{warehouseScale}`, yêu cầu customerNotes + customerManage. PUT profile nhận thêm area và không được thay quy mô.

Hai cột thông tin/Note; Note cuộn riêng 360px, chữ dài xuống dòng. Ba nhóm người sửa/quy mô/lịch nằm cạnh nhau desktop, xếp dọc mobile. Lịch gọn, chỉ ngày chọn có viền vuông bo góc, giữ Lưu/Hủy. Cột ngày ngoài bảng không có lịch chọn. Gallery chuyển ảnh chỉ sau khi mở ảnh lớn, hỗ trợ phím và Esc. Migration 0084 chưa áp DB dùng chung; chưa deploy.


23/10/2026: Dự kiến hàng về bổ sung **Ghi chú khác** từ cột G của 7 nguồn CONT; quyền riêng `reports.products.expected.otherNote`, mặc định Quản lý, cho phép cấp riêng từng tài khoản; áp dụng bảng, chi tiết, API và xuất Excel/HTML. Migration 0086 đã áp DB, đã nạp 5.839 ghi chú trên 13.044 dòng; code chưa deploy.

## Bổ sung 23/10/2026 — Kế toán – Tra cứu VAT (FR-VL)

- **FR-VL-1 (phạm vi)**: trang `/vat-lookup/` trong nhóm Kế toán (ngay trên ORDER VAT) thay app Apps Script "Tra cứu VAT"; API `/api/vat-lookup`; quyền `accounting.vatLookup` mặc định Quản lý, Kế toán, Nhân viên sale; Khách bị cấm.
- **FR-VL-2 (nguồn, sửa 10/11/2026)**: đọc 3 tab của file trung gian "cúc cu test" (IMPORTRANGE giá trị từ file VAT TKS) bằng service account (Sheets API, chỉ đọc) — Gộp VAT, Khớp mã, DK về 2 = tab DK VỀ (MUA VAT SIDA của VAT TKS) cột A:E; tab xác định theo sheetId; đọc theo tên cột, tự dò dòng tiêu đề; cache 10 phút, nút "Cập nhật" ép đọc lại; Sheets lỗi thì dùng bản cũ tối đa 6 giờ và ghi rõ trên trang. Không lưu DB. Dự phòng (12/11/2026): tab trung gian lỗi → đọc tab tương ứng của file gốc VAT TKS (Gộp VAT, Khớp mã, MUA VAT SIDA cho DK về 2); ô kết quả ghi "File trung gian đang lỗi, … đọc từ file gốc VAT TKS".
- **FR-VL-3 (tìm kiếm)**: một mã/tên hoặc dán tối đa 100 dòng (tách dòng hoặc `;`, bỏ trùng); khớp không dấu theo mã Kiot hoặc tên Kiot, thứ tự: trùng mã → trùng tên → bắt đầu bằng → chứa; sản phẩm khác dùng chung mã VAT với kết quả cũng hiện (chỉ các dòng VAT chung); liệt kê từ khóa không tìm thấy. Enter tìm, Ctrl+Enter xuống dòng.
- **FR-VL-4 (Hàng VAT có sẵn)**: mỗi dòng VAT (gom theo mã Kiot đại diện + mã VAT + Tên hàng + ĐVT + Tên VAT, cộng tồn qua các CTY): Mã Kiot, Tên Kiot, Mã/Tên VAT Kiot, Tên hàng, ĐVT, Tổng thuế mất, Tồn đầu ngày, Tồn có thể nháp, Trạng thái (Còn VAT khi tổng Tồn có thể nháp của mọi dòng cùng **Mã VAT Kiot** trên toàn sheet Gộp VAT > 0 — sửa 27/10/2026, xem FR-VL-10; thêm "Chuẩn bị về" khi có dòng DK về 2 trạng thái 1–3).
- **FR-VL-5 (Hàng sắp về)**: dòng DK về 2 trạng thái 1, 2, 3 (số đứng đầu chuỗi; "10." không tính là 1), gộp theo CONT + mã Kiot và cộng số lượng; mã chỉ có ở DK về 2 vẫn tìm được. Không có dòng nào thì liệt kê các dòng DK về 2 của mã đã khớp kèm trạng thái để thấy lý do.
- **FR-VL-6 (lỗi nguồn)**: DK về 2 chỉ còn 1 ô lỗi công thức (IMPORTRANGE mất quyền) ở cả file trung gian lẫn file gốc dự phòng → 503 `DK_VE_REF_ERROR`, trang hiện thông báo thay vì bảng rỗng.
- **FR-VL-7 (liên kết, sửa 23/10/2026)**: ba trang Kế toán (Nháp VAT, Tra cứu VAT, ORDER VAT) dùng chung thanh tab "Xử lý hóa đơn · Tạo QR · Tra cứu VAT · ORDER VAT" dưới tiêu đề trang, mỗi mục hiện theo quyền như sidebar (Sale: Tạo QR · Tra cứu VAT · ORDER VAT), mục đang mở được gạch chân. Tồn ở Tra cứu VAT đọc tab Gộp VAT, có thể khác cột Tồn VAT của ORDER VAT (tab GỘP MỚI) — đã thống nhất chấp nhận.
- **FR-VL-8 (bảng)**: trên máy tính, lần đầu hiển thị các cột được co / giãn cho vừa khung (không có thanh cuộn ngang); tiêu đề cột dính khi cuộn và có nền đặc; điện thoại cuộn ngang trong khung bảng.
- **FR-VL-9 (bố cục gọn, 23/10/2026)**: không hiển thị dòng tóm tắt kết quả, dòng nguồn dữ liệu (số sản phẩm, giờ cập nhật) và nút "Cập nhật" — số dòng xem ở 2 tab, dữ liệu tự làm mới sau 10 phút (thay cho câu "nút Cập nhật ép đọc lại" ở FR-VL-2); Sheets lỗi mà đang dùng bản đã lưu thì báo ngay trên kết quả; nút "Cột hiển thị" ở góc phải hàng tab (ẩn khi chưa có bảng); cỡ chữ bảng theo app Apps Script cũ — thân bảng 13.5px, tiêu đề cột 11.5px đậm.
- **FR-VL-10 (trạng thái theo mã VAT, 27/10/2026)**: trạng thái từng dòng = SUMIF(Gộp VAT, Mã VAT Kiot = mã VAT của dòng, Tồn có thể nháp) > 0 → "Còn VAT", ngược lại "Không còn VAT". Cộng trên toàn sheet (không phụ thuộc kết quả tìm, kể cả dòng không có Mã kiot đại diện); mã Kiot không có dòng Gộp VAT riêng nhưng khớp mã VAT còn tồn (VD TBVC200, HDLCNL → VAT10680) hiện "Còn VAT"; dòng không có mã VAT → "Không còn VAT"; bỏ điều kiện bắt buộc có Khớp mã. Cột Tồn đầu ngày / Tồn có thể nháp vẫn là số riêng của dòng; "Chuẩn bị về" không đổi. Thiết kế: `docs/superpowers/specs/2026-10-27-vat-status-by-vat-code-design.md`.
- **FR-VL-11 (cột tên lấy từ Gộp VAT, 10/11/2026)**: ở tab Hàng VAT có sẵn, dòng có trong Gộp VAT hiện Mã Kiot, Tên Kiot, Mã VAT Kiot, Tên VAT Kiot đúng cột B–E của Gộp VAT (Mã/Tên kiot đại diện, MÃ VAT KIOT, TÊN VAT KIOT — tiêu đề cột E có thể kèm "(giá chưa vat tham khảo)"), không lấy Mã SP/Tên SP/Tên VAT của Khớp mã. Dòng chỉ có ở Khớp mã (chưa có dòng Gộp VAT) vẫn hiện theo Khớp mã. Tìm kiếm theo mã/tên Kiot vẫn dựa trên Khớp mã như FR-VL-3.

Cập nhật gần nhất: 27/10/2026.

# Cập nhật yêu cầu 23/10/2026 — bộ lọc khách và level nội bộ

Bảng Doanh số theo khách có lọc Hình thức bán hàng (khớp thành viên của nhiều lựa chọn) và Quy mô khách do quản lý đánh giá; hai điều kiện kết hợp AND với các bộ lọc hiện có trước phân trang và khi xuất. Excel thêm thông tin chung, quy mô, người được sửa, lịch tiếp khách và URL ảnh, loại Note; quyền xem Chi tiết kiểm tra tại server. Level giá chọn trực tiếp Vừa/Lớn/VIP theo dòng gộp HN/SG; quyền sửa là quản lý khách hoặc người được gán sửa khách, kèm quyền xem Chi tiết. Ghi có phiên bản chống xung đột và lịch sử người/thời gian/giá trị. Sao lưu toàn bộ level suy từ email trước chuyển sang level nội bộ; sau chuyển đổi khách mới mặc định Lớn. Chụp hóa đơn mới dùng level lúc chụp, hóa đơn đã chụp không thay đổi. Migration 0087 và khởi tạo nguồn chưa áp DB thật; đặc tả chi tiết tại `docs/superpowers/specs/2026-10-23-customer-filters-local-price-level-design.md`.

**Tải lên cập nhật khách hàng (05/11/2026):** người có quyền `reports.business.customerManage` tải file `.xlsx` xuất từ bảng Doanh số theo khách lên (`POST /api/business-report/customer-import`, mặc định chỉ xem trước, `?apply=1` mới ghi). Level mới lấy từ cột Sheet chuẩn/Level mới nếu hợp lệ, không thì Level giá; Khách mới trống giữ nhãn cũ; SĐT/địa chỉ chỉ điền ô trống; khách ngoài hệ thống bị bỏ qua; lịch sử level ghi tên người upload.

Cột **Khách mới** (nhãn đợt tự do như T10/26, Cũ; tối đa 50 ký tự) nằm cạnh Level giá trong bảng Doanh số theo khách, dùng chung version/quyền sửa/409/lịch sử với level; **SĐT** và **Địa chỉ** là trường sửa tay trong Chi tiết (thông tin chung). Script `server/scripts/import-customer-levels-from-excel.js <file.xlsx> [--apply|--parse-only]` nạp level + Khách mới + SĐT/địa chỉ từ "DS khách" (mặc định xem trước; --apply cần 0087 đã khởi tạo; không đè SĐT/địa chỉ đã nhập tay). Migration 0089 và 0090 chưa áp DB thật.

24/10/2026 — **Dự kiến hàng về:** bỏ các chỉ số tổng quan, bảng Tổng hợp CONT và cột Nguồn trên bảng dòng hàng. Ba ô lọc Nguồn / CONT / Trạng thái giới hạn lựa chọn theo các ô còn lại; từ khóa tìm kiếm chỉ lọc dòng, không thay đổi danh sách lựa chọn. Ô Nguồn vẫn theo quyền fullAccess; xuất file tiếp tục áp dụng các bộ lọc đang chọn. Không migration hoặc API mới.

# 24/10/2026 — Chuông thông báo lưu Postgres

Thông báo chuông của mọi tài khoản phải được lưu bền vững qua deploy / khởi động lại (bảng Postgres `notifications`, migration `0093`). Hành vi chuông không đổi: mỗi tài khoản chỉ thấy, đánh dấu đọc và xóa thông báo của chính mình; mới nhất trước; đếm chưa đọc 30 giây/lần.

# 24/10/2026 — Báo cáo hiển thị tên hiện tại của khách/hàng

Mọi báo cáo phải hiển thị tên khách và tên hàng hóa HIỆN TẠI trong danh mục (không dùng tên ghi trên chứng từ), nên đổi tên trên KiotViet lan sang báo cáo mà không cần đồng bộ lại hóa đơn. Báo cáo hàng hóa gộp khách cùng tên (đã chuẩn hóa) thành một khách dù khác mã. Bảng tháng đã chốt của báo cáo kinh doanh giữ tên tại thời điểm chốt. Hạn chế đã biết: chứng từ cũ không có mã khách có thể không khớp lại với khách đã đổi tên trong báo cáo kinh doanh tháng.

Cập nhật gần nhất: 27/10/2026.

## Bổ sung yêu cầu hủy đơn cá nhân — 26/10/2026

Chỉ chủ đơn hoạt động được hủy đơn Xin nghỉ phép của mình từ web/Telegram, mọi trạng thái, trước `first_session_start_at` đã lưu. Xóa hẳn đơn và lịch sử trong giao dịch; thiếu snapshot, hết giờ, sai chủ/loại hoặc phiên bản cũ phải từ chối. DELETE self nhận expectedVersion, capability canCancel/cancelBlockedReason. Xác nhận xóa vĩnh viễn trên web; không lý do, không duyệt hủy. Chuông hủy cho người liên quan, queue Telegram độc lập để retry và vô hiệu hóa thẻ; SSE xóa giới hạn theo chủ đơn cho người chỉ xem cá nhân. Migration 0094; thiết kế chi tiết ở `docs/superpowers/specs/2026-10-26-own-leave-cancellation-design.md`.

## Bổ sung 27/10/2026 — Chỉ định vị trí trên Vòng đời đơn hàng (FR-PK)

- **FR-PK.1** Chỉ người có quyền `shipment.pick` (mặc định Quản lý, yêu cầu `shipment.lifecycle`, cấp riêng được từng tài khoản) thấy và dùng nút **Chỉ định vị trí** ở khối “Hàng hóa trong đơn” của chi tiết đơn. Chỉ đơn trạng thái `SENT_TO_ACCOUNTANT` được chỉ định; máy chủ tự lấy dòng đơn Kiot và trạng thái, không tin dữ liệu từ trình duyệt.
- **FR-PK.2** Chỉ định theo mã hàng (trim + lowercase; dòng cùng mã được gộp, bỏ dòng `isService` và mã bắt đầu `VAT`) trên vị trí của đúng cơ sở của đơn (`stock_positions`). Popup 6 cột: Mã, Tên, Cần nhặt, ST, Tồn kho, Vị trí kho; gợi ý thùng nguyên; chỉ xác nhận được khi phân bổ hợp lệ (`public/shared/pick-rules.js`), máy chủ kiểm lại.
- **FR-PK.3** Giữ chỗ lưu Postgres: tồn khả dụng của vị trí = SL tính từ ghi chú − Σ giữ chỗ của đơn khác đang **Đang nhặt**. Tối đa một chỉ định hoạt động mỗi `(branch, lower(btrim(order_code)))` khi picking/confirmed; vị trí khớp `lower(btrim(code))`, tách HN/SG. Thao tác chạy trong một giao dịch có khóa theo cơ sở và khóa lạc quan `version`.
- **FR-PK.4** *(hoàn tác đơn Đã bốc đã bị bỏ từ 27/10/2026 tối: Đã bốc là trạng thái cuối, xem FR-PK.13)* Trạng thái: **Đang nhặt** (`picking`, đã giữ chỗ, in phiếu nhặt 9 cột), **Xác nhận nhặt** (`confirmed`, trừ thùng thật trong `stock_positions`, lịch sử action `pick`), **Hủy nhặt** (`cancelled`). Hủy (kể cả sau xác nhận) hoàn tác: khôi phục đúng chuỗi ghi chú; nếu vị trí đã bị đổi tiếp thì cộng trả bằng `carton.restore`; nếu dòng đã tự xóa khi trừ hết thì tạo lại (lịch sử `pick_revert`). Từ 27/10/2026 khuya không còn nút **Chỉ định lại**: Đang nhặt/Đã hủy sửa ngay trong hộp, xem FR-PK.18.
- **FR-PK.5** Danh sách Vòng đời có `pickStatus` của chỉ định mới nhất (`picking|confirmed|cancelled|null`) và bộ lọc `pickStatus` áp dụng trước phân trang/KPI và khi xuất Excel; nhãn trạng thái cạnh mã đơn (không thêm cột); cột ST trong bảng hàng hóa chỉ hiện khi đơn đã có chỉ định.
- **FR-PK.6** Lỗi nghiệp vụ trả 409 với mã `ORDER_NOT_ELIGIBLE`, `ALREADY_ASSIGNED`, `INSUFFICIENT_AVAILABLE`, `VERSION_CONFLICT`, `STOCK_CHANGED`; `INVALID_STATE` cũng trả 409. Dữ liệu không hợp lệ trả 400 `VALIDATION` (lỗi hỗn hợp vượt tồn/tổng sai cũng có thể thuộc nhóm này). Confirm/cancel bắt buộc `{version}`; không ghi/trả tồn lần hai khi gọi lại, mà trả lỗi version/trạng thái.
- **Hợp đồng triển khai:** `GET /api/shipment/pick/candidates?branch&order` → `{order,candidates,assignment}`, `GET /api/shipment/pick?branch&order` → `{assignment}` mới nhất kể cả cancelled hoặc null, `POST /api/shipment/pick` nhận `{branch,orderCode,allocations:[{productCode,positionId,qty}]}`; `POST /api/shipment/pick/:id/confirm` và `POST /api/shipment/pick/:id/cancel`. Nguồn thật: `pick-assign.js/.css`, `invoice.js`, `print-tools.js`, `order-template.tpl` trong `public/shipment/lifecycle/pick/`.
- **FR-PK.7 — Số chiếc nguyên:** kiểm từng dòng hàng nguồn trước gộp, từng phân bổ và tổng phải là số nguyên an toàn; số thùng ST được lẻ. API trực tiếp cũng chặn lượng 0.4/0.6, không làm tròn. Giữ luật lấy dư tròn thùng hiện hành. Candidates trả `order.validationErrors` và `eligible:false` khi lượng nguồn không hợp lệ; vẫn xem/hủy được chỉ định cũ.
- **FR-PK.8 — Đúng phiếu dưới khóa:** migration `0097_order_pick_assignment_snapshots.sql` thêm `allocation_snapshot` lúc giữ chỗ; xác nhận so mã/vị trí chuẩn hóa, quy cách/cách lấy và tồn đủ dưới khóa. Đổi vị trí/quy cách làm phiếu sai trả `STOCK_CHANGED`, rollback toàn bộ. Version tăng do giảm tồn hợp lệ không tự làm phiếu mất hiệu lực.
- **FR-PK.9 — Tiền và in lại:** snapshot v2 giữ dòng hàng gốc, thành tiền từng dòng và tổng do máy chủ tính thập phân chính xác, không tính ngược từ giá bình quân. Phiếu A4 theo mẫu kho vẫn giữ cột ST; mã trùng chỉ trình bày phân bổ/ST một lần, dòng sau tham chiếu dòng đầu. Snapshot cũ được đọc/in với thông báo thiếu dòng gốc, không thay tiền bằng dữ liệu Kiot mới.
- **FR-PK.10 — Phục hồi mạng:** mọi thao tác bỏ trạng thái bận trong `finally`; lỗi ghi chưa rõ kết quả phải đọc lại trạng thái/version/khả dụng trước bật ghi. Đọc lại lỗi cho đóng/thử tải lại nhưng khóa ghi, không tự lặp POST; phản hồi cũ không ghi đè đơn vừa mở khác.
- **FR-PK.11 — Dữ liệu cũ:** thiếu snapshot chỉ định thì chặn confirm, cho hủy giữ chỗ/chỉ định lại; chỉ định đã confirmed (Đã bốc) là trạng thái cuối từ 27/10/2026 tối: hủy trả 409 `ALREADY_CONFIRMED`, không hoàn thùng; sai lệch phải xử lý bằng chứng từ/điều chỉnh tồn riêng.
- **Kết quả rà soát bản trước khi sửa 2026-10-27:** xem [báo cáo](../superpowers/reviews/2026-10-27-pick-assign-review.md). Đợt sửa đang kiểm chứng cục bộ theo [spec đã duyệt](../superpowers/specs/2026-10-27-pick-assign-hardening-design.md); chưa coi là nghiệm thu vận hành.
- **Ngoài phạm vi đợt 1:** kiểm kê/khóa vị trí, kho nhặt thực/lấy bù, chuông thông báo; bản thử `public/prototypes/order-picking/` giữ làm demo.

### Bổ sung 27/10/2026 (tối) — Trạng thái bốc, phiếu in mới, Có thể bốc (FR-PK.12 – FR-PK.17, đợt này không migration mới; đợt khuya thêm `0098`, xem FR-PK.20)

- **FR-PK.12 — Trạng thái bốc:** Vòng đời đơn hàng có cột **Trạng thái bốc**: Chưa bốc (không có chỉ định hoạt động; hiện cả khi Kiot hủy làm lượt bị hủy, `reason: kiot_cancelled`), Đang bốc (`picking`), Đã bốc (`confirmed`), Đã hủy (`cancelled`, chỉ hiện sau khi từng Đang bốc và bị hủy thủ công). Đã hủy xử lý như Chưa bốc: trả giữ chỗ, in lại được, không cảnh báo lệch SL. Bộ lọc `pickStatus` thêm giá trị `none` (Chưa bốc). Chỉ người có `shipment.pick` nhận `pickStatus`/`pickMismatch`, áp bộ lọc và thấy cột (danh sách và xuất Excel); người khác không nhận trường nào, cột bị ẩn.
- **FR-PK.13 — Chuyển trạng thái:** in đơn → Đang bốc + giữ chỗ, tồn thực chưa đổi. In lại đơn Đang bốc (`POST /api/shipment/pick` với `reassign: true`, `version` tùy chọn) = hủy lượt cũ + tạo lượt mới trong một giao dịch (lượt mới lỗi thì lượt cũ giữ nguyên); đơn đã Đã bốc → 409 `ALREADY_CONFIRMED` (`POST /api/shipment/pick/:id/cancel` cũng trả 409 `ALREADY_CONFIRMED` với chỉ định Đã bốc, không hoàn thùng); thiếu `reassign` mà đã có chỉ định → 409 `ALREADY_ASSIGNED`. Dropdown (`POST /api/shipment/pick/status` `{branch, orderCode, status}`) chỉ cho Đang bốc → Đã bốc (trừ thùng, cập nhật ghi chú vị trí) hoặc Đang bốc → Đã hủy; Đã bốc là trạng thái cuối; đặt lại đúng trạng thái đang có không trừ thùng hai lần; đơn không ở Đang bốc → 409 `INVALID_STATE`.
- **FR-PK.14 — Tự động theo Kiot:** job `pickAssignments/pickKiotReconcileJob.js` (mặc định bật, 2 phút; `PICK_KIOT_RECONCILE_ENABLED`, `PICK_KIOT_RECONCILE_INTERVAL_MS`) đọc trạng thái từ bảng `orders` đã đồng bộ (không gọi API KiotViet): Đang bốc + Kiot "Hoàn thành" → Đã bốc (lúc đó mới trừ thùng và cập nhật ghi chú vị trí); Đang bốc + Kiot "Đã hủy" → Chưa bốc, trả giữ chỗ. Chỉ đụng chỉ định `picking`, nên đơn Đã bốc không bị Kiot hủy/đổi; chạy lặp an toàn nhờ khóa `version`. Xác nhận gặp `STOCK_CHANGED` thì đơn vẫn Đang bốc, job log một lần và cần người có quyền xử lý tay.
- **FR-PK.15 — (ĐÃ GỠ 02/11/2026) Cảnh báo chỉ định:** không còn cảnh báo chỉ định nào; Vòng đời đơn hàng chỉ có 6 cảnh báo giao hàng. `PICK_KIOT_DIFF`/`PICK_ORDER_DIFF` đã bỏ khỏi máy chủ (`pickWarnings()`/`withPickWarnings`), ô lọc cảnh báo, thẻ KPI, tô đỏ dòng đơn và xuất Excel. Mô tả cũ (30/10/2026, thay “Lệch SL bốc”) giữ làm lịch sử: đơn Đang bốc hoặc Đã bốc có thể mang 2 cảnh báo trong `warnings` (chỉ người có `shipment.pick`): `PICK_KIOT_DIFF` “Lệch Kiot” (SL cần nhặt trong snapshot ≠ SL đơn Kiot hiện tại) và `PICK_ORDER_DIFF` “Lệch SL trong đơn” (tổng SL chọn theo mã ≠ SL cần nhặt). Dòng đơn tô đỏ, tự hết khi khớp lại; có trong ô lọc cảnh báo, thẻ KPI “Đơn vi phạm theo loại cảnh báo” và xuất Excel.
- **FR-PK.16 — Phiếu in và thẻ gợi ý:** phiếu in thứ tự cột TT, Tên hàng, SL, Đơn giá, Thành tiền, Ghi chú, Vị trí, Thùng (tên mới của cột ST), Thực nhặt. Ô Vị trí: 1 vị trí chỉ ghi tên vị trí; từ 2 vị trí mỗi vị trí một dòng `VT: SL` với SL in đậm (cột đủ rộng cho mã dạng `A01:200000`). Thẻ gợi ý trong hộp chỉ định: tên vị trí đậm, có màu, ở góc trái; tổng SL góc phải; ghi chú thùng dòng dưới. Hộp chỉ định và hộp chi tiết đơn vẫn ghi cột "ST".
- **FR-PK.17 — Ghi chú thùng và Có thể bốc:** `public/shared/carton.js` hiểu `a*B`, `aXB`, `axB`, `a×B` (không T) là `aTxB` (ví dụ `9*12` = `9T x 12`); thiếu cả T lẫn dấu nhân (`912`) vẫn sai định dạng. Số hạng cùng SL/thùng được cộng gộp kể cả khi không liền kề (`9X12+1Tx20+1TX12` → `10T x 12 + 1T x 20`, thứ tự theo lần xuất hiện đầu). Trang `/vt-positions/` thêm cột **Có thể bốc** (xem FR-13.9).

### Bổ sung 27/10/2026 (khuya) — Sửa ngay khi Đang nhặt, phiếu theo kho, Đã xử lý lệch SL (FR-PK.18 – FR-PK.20, migration `0098`)

- **FR-PK.18 — Hộp chỉ định không khóa khi đang nhặt:** không còn nút **Chỉ định lại**. Đơn **Đang nhặt** hiện đúng bản đã chỉ định và sửa được ngay vị trí/số lượng; nút lưu là **Cập nhật chỉ định & In phiếu**, chỉ bật khi có thay đổi chưa lưu, lưu bằng `POST /api/shipment/pick` `reassign: true` kèm `version` (hủy lượt cũ + lượt mới một giao dịch). Khi có thay đổi chưa lưu, **Xác nhận nhặt** và **In đơn** bị khóa để không xác nhận/in bản cũ. Đơn **Đã hủy** chỉ định mới ngay (không `reassign`); đơn **Đã bốc** chỉ xem. Sau Hủy nhặt hộp tải lại và gợi ý mới.
- **FR-PK.19 — Chỉ định lại đơn Đã bốc (09/11/2026):** khi người dùng bấm **Chỉ định lại** ở đơn Đã bốc, tồn các vị trí hiển thị như thể thùng đã bốc được trả lại (kể cả dòng VT đã bị xóa vì hết hàng) để chọn lại; chỉ khi lưu mới hoàn thùng thật và tạo chỉ định Đang bốc mới. Đơn Đang bốc không cần bước này (chỉ treo số lượng, tồn thật chưa trừ).
- **FR-PK.19 — Thứ tự hiển thị:** thẻ vị trí của mỗi dòng xếp theo ưu tiên của thuật toán (không theo tên kho): vị trí được gợi ý trước (SL gợi ý giảm dần), rồi vị trí còn hàng đủ SL cần (dư ít nhất trước), rồi còn hàng nhưng thiếu SL (nhiều hàng trước), hết hàng/chưa rõ SL cuối; thứ tự chỉ đổi khi gợi ý lại. Phiếu in sắp các dòng hàng theo tên vị trí đầu tiên (chữ cái đầu cột Vị trí; các vị trí trong cùng dòng cũng sắp theo tên), dòng chưa có vị trí xuống cuối, cùng vị trí giữ thứ tự đơn; cột **TT** đánh lại 1, 2, 3… sau khi sắp.
- **FR-PK.20 — (đã bỏ 30/10/2026):** nút Đã xử lý và route `POST /api/shipment/pick/mismatch-ack` không còn; migration `0098` giữ nguyên nhưng không dùng.
- **FR-PK.22 — Sửa tay SL cần nhặt (30/10/2026):** trong hộp chỉ định, ô Cần nhặt sửa được (số nguyên dương; hiện “Kiot: N” khi khác SL Kiot); dòng bôi đỏ khi tổng SL chọn ≠ Cần nhặt, hết đỏ khi khớp. `POST /api/shipment/pick` nhận `needs`; snapshot lưu SL đã sửa (`quantity`) và SL Kiot (`kiotQuantity`), phiếu in ghi SL đã sửa và giữ đúng thứ tự dòng đơn Kiot (từ 02/11/2026: theo thứ tự đang hiện trong hộp, xem FR-PK.24; SL sửa chỉ lưu nội bộ, không ghi lên Kiot).
- **FR-PK.21 — Có thể bốc và ST đầy đủ trong hộp chỉ định (28/10/2026, không migration):** Cột **Tồn kho** thêm dòng nhỏ vàng **Có thể bốc: X** (tồn khả dụng cùng mã trừ SL đang chọn nhặt, tối thiểu 0; ẩn khi chưa xác định tồn); cột **ST** ghi đầy đủ quy cách đã gộp mọi vị trí của mã (ví dụ `5T x 100 + 2T x 50 - 30`: cùng SL/thùng cộng thùng, quy cách lớn trước, phần thiếu cộng dồn; mỗi số hạng một dòng, kèm "Tổng N thùng", đỏ khi có phần thiếu). `data-st` vẫn là tổng số thùng, thêm `data-st-text`. Hàm mới `PickingCarton.parseStText`/`mergeSt` (`shared/carton.js`); cột ST rộng 11%. Phiếu in (`invoice.js`) cũng gộp ST theo cùng quy tắc (cột Thùng in một chuỗi đã gộp; chuỗi không đọc được thì giữ cách nối cũ). Không migration; test thêm ở `carton.test.js`, `lifecycle-pick.test.js`; toàn bộ `npm test` 3934 đạt/0 lỗi; chưa commit/deploy.

Trạng thái: đang làm trên nhánh `feat/lifecycle-pick-assign`, **chưa merge, chưa migrate (`0096`, `0097`, `0098`), chưa deploy**; phần 27/10 (tối và khuya) chưa commit và chưa kiểm trên trình duyệt thật.

Cập nhật gần nhất: 28/10/2026.
## Bổ sung yêu cầu phiếu in — 28/10/2026

Vòng đời đơn hàng / Chỉ định vị trí: chọn Phiếu đặt hàng hoặc Phiếu xác nhận giao hàng; mẫu giao hàng gồm Nhặt, STT, Tên hàng, SL, Vị trí, Ghi chú, Thực tế nhặt (trống để ghi tay), thông tin người gửi theo cơ sở, khách hàng và ba phần ký nhận. Cả hai mẫu chỉ in tên hàng; mã chỉ dùng nội bộ để ghép dòng/vị trí. Cấm sửa nội dung trên giao diện in và HTML xuất; cho chỉnh font, cỡ chữ, độ rộng cột và khôi phục định dạng. In/đổi mẫu/đổi định dạng không cập nhật đơn hay tồn kho.

28/10/2026 — **Form phiếu in dùng chung:** kéo viền chỉnh độ rộng cột/chiều cao hàng, bôi đen và Ctrl+] / Ctrl+[ chỉnh cỡ chữ (7–36pt), bỏ ô chọn định dạng. Lưu PostgreSQL theo mẫu `order`/`delivery` cho mọi người, mọi phiên/máy; GET/PUT `/api/shipment/pick/print-layout/:template` cần `shipment.pick`; kiểm tra version chống ghi đè (409). Chỉ lưu định dạng, không sửa text/số liệu. Migration `0100_shared_print_layouts.sql` chưa áp DB; chưa deploy.

28/10/2026 — Phiếu in: UI thanh công cụ theo ảnh demo (mã đơn, trạng thái form chung, khôi phục, phím tắt; responsive sáng/tối), kéo viền chỉnh cột/hàng; Thùng căn giữa, gộp quy cách chỉ trong cùng khu và nối cộng giữa khu. Lời lưu ý theo sát khối ký, bỏ đẩy đáy/min-height gây trang lẻ khi in 120%; Edge/PDF xác nhận phiếu ngắn còn 1 trang. Không đổi API/migration/tính SL nguồn.

Cập nhật gần nhất: 28/10/2026 (chỉnh sửa khi xem trước import VT).

28/10/2026 — Phiếu in: đồng bộ chiều cao và cỡ chữ mọi hàng dữ liệu trong bảng, tiêu đề chỉnh riêng. Ctrl+L/R/E căn trái/phải/giữa và Ctrl+B/I đậm/nghiêng cho các cột bôi chọn ở mọi hàng cùng nhóm; ngoài bảng định dạng vùng chữ/đoạn chọn. Form chung JSONB thêm `groups.body/header` (height/size/columns: align/bold/italic), `blocks` (căn đoạn); `fonts` hỗ trợ đậm/nghiêng vùng chữ. Cấu hình áp dụng cả phiếu số dòng khác, qua tài khoản/máy/phiên; giữ kiểm tra version, chỉ lưu khi báo thành công. Không migration/API mới; nội dung chỉ đọc.

- **FR-PK.ghi-ngược (30/10/2026; ĐÃ GỠ 02/11/2026, thay bằng FR-PK.24)** Chỉ định vị trí: người có quyền chỉ định kéo-thả (nhấn giữ) để đổi thứ tự dòng hàng trong hộp và trên phiếu in (chỉ trong lần mở hộp, không lưu); xóa dòng hàng khỏi đơn và sửa số lượng cần nhặt đều **ghi ngược lên đơn KiotViet** ở mọi trạng thái đơn, có hộp xác nhận, đối chiếu sau khi ghi, tự khôi phục nếu Kiot ghi lệch và nhật ký người thao tác. Không cho xóa dòng hàng cuối cùng của đơn.

## Bổ sung 02/11/2026 — Kiểm kê (FR-ST)

- **FR-ST.1** Người có `stocktake.edit` tạo đợt kiểm kê (cơ sở, tên, từ ngày–đến ngày). Số đếm của đợt = tổng số lượng các dòng đơn đặt hàng của khách tên bắt đầu "TEAM" có ngày đặt (giờ VN) trong khoảng, chỉ nhận trạng thái Phiếu tạm; khu = ghi chú đơn, quy cách = ghi chú dòng.
- **FR-ST.2** Bảng đối chiếu theo mã gồm đủ 23 cột T10 theo đúng thứ tự: Mã hàng, Tên hàng, Tổng kiểm, Tồn KIOT (tồn hiện tại khi đợt mở), SL chênh, Giá trị chênh (= SL chênh × giá vốn), Trạng thái, Chi tiết lý do, Trang in, Giờ in, Người kiểm lại, KK trước sai (SL chênh của đợt đã đóng gần nhất), Kiểm SG/HN, Cụm SP, Count, Chênh cụm, Do KK trước, Lẫn + KK trước, Do kiểm SG/HN, Quên KK, Combo, Vị trí kho gần nhất (bỏ từ 03/11/2026, xem FR-ST.11), Giá vốn; thêm cột ẩn "Cập nhật". Các tỷ lệ được tính và hiển thị dạng % số nguyên, để trống khi mẫu số trống hoặc bằng 0. Bấm tiêu đề cột để sắp xếp trên toàn bộ dòng đã lọc. Danh sách mã gồm cả mã có tồn mà không ai đếm (Quên KK).
- **FR-ST.3** Sửa từng dòng đếm (SL, quy cách, khu, bỏ dòng) hoặc thêm dòng quên đếm; số gốc từ KiotViet luôn được giữ để so; mỗi lần sửa ghi người và giờ, có lịch sử theo mã.
- **FR-ST.4** Nhiều người sửa chung: mỗi bản ghi có số phiên bản; lưu đè bản cũ bị từ chối và báo tên người vừa sửa + giờ; bảng tự làm mới khi người khác sửa, không xóa ô đang nhập.
- **FR-ST.5** Đóng đợt (`stocktake.close`, chỉ Quản lý) chụp tồn, giá vốn, chênh từng mã; đợt đóng chỉ xem. Nạp tab KIỂM KÊ HN T10 (và tab KIỂM SG) thành đợt đã đóng để có KK trước.
- **FR-ST.6** Xuất Excel bảng đối chiếu theo bộ lọc đang chọn: 24 cột (23 cột T10 + Cập nhật) đúng thứ tự T10, tên cột M/S theo cơ sở, tỷ lệ dạng `0%`.
- **FR-ST.7** Sài Gòn + đối chiếu chéo: đợt kiểm kê có thể thuộc Hà Nội hoặc Sài Gòn; mỗi đợt gắn một đợt đối chiếu của cơ sở kia (`counterpart_session_id`, đổi bằng `PATCH /api/stocktake/sessions/:id`, nối hai chiều) để ra cột Kiểm SG / Kiểm HN và Do kiểm SG/HN. Nạp tab KIỂM KÊ HN T10 và KIỂM SG (`POST /api/stocktake/import-sheet {source: t10|sg}`) tự nối đợt đối chiếu hai chiều.
- **FR-ST.8** **(Đã thay bằng FR-ST.9 từ 03/11/2026 — bỏ hộp Dán cột; `POST /api/stocktake/sessions/:id/paste` và hàm `pasteColumn` đã bỏ, dán bằng Ctrl+V trên bảng qua `/cells`; lịch sử cũ "Dán cột …" vẫn hiển thị.)** Dán cột: người có `stocktake.edit` dán một cột từ Google Sheets (mã + giá trị) vào Trạng thái, Chi tiết lý do, Trang in, Giờ in, Người kiểm lại, Cụm SP, Combo, KK trước sai hoặc Kiểm SG/HN (`POST /api/stocktake/sessions/:id/paste {column, mode, rows}`); dùng chung bộ phân tích `public/stocktake/stocktakePaste.js` ở trình duyệt và server; đợt đóng không cho dán; mỗi lần dán ghi lịch sử `paste`.
- **FR-ST.9 Sửa trên bảng như sheet (03/11/2026):** 9 cột nhập tay (Trạng thái, Chi tiết lý do, Trang in, Giờ in, Người kiểm lại, KK trước sai, Kiểm SG/HN, Cụm SP, Combo) sửa ngay trong ô: chọn ô rồi gõ (phím mũi tên di chuyển ô; Enter/F2 sửa nội dung, Enter lưu + xuống, Tab lưu + sang phải, Esc hủy), Delete xóa vùng chọn, Ctrl+V dán khối từ Google Sheets (1 ô vào vùng nhiều ô = điền cả vùng), kéo nút vuông góc vùng chọn để nhân bản lên/xuống (lặp mẫu; riêng cột KK trước sai và Kiểm SG/HN chỉ chép số nhập tay, ô đang là số tự động thì bỏ qua), Ctrl+Z hoàn tác tối đa 50 bước của chính mình. Ô người khác vừa sửa không bị ghi đè (báo xung đột). Thứ tự dòng giữ nguyên sau khi sửa cho tới khi đổi sort/lọc/tìm/đợt. Sửa trên bảng cần quyền `stocktake.edit`. Nhấp đúp mở hộp chi tiết. Tìm kiếm theo thuật toán tool tra-cuu-vi-tri: bỏ dấu, tách số khỏi chữ, đủ mọi từ là khớp (không cần thứ tự), xếp theo mức khớp, thêm khớp mờ Fuse.js tới 100 kết quả. **Siết lại 03/11/2026:** theo tên hàng, mỗi từ gõ là một cụm phải liền nhau và bắt đầu ở đầu từ; số ở cuối cụm khớp trọn số ("10" không khớp "100", "10kg" không khớp "11KG"), chữ được là tiền tố ("ke" khớp "keo"); tìm mờ chỉ chạy khi không có mã khớp đúng và trang hiện dòng "Không có mã khớp đúng, đang hiện mã gần giống."; trên dữ liệu thật "băng keo 10kg" ở Hà Nội ra đúng 6 mã đều là băng keo 10KG. Cột **Vị trí kho gần nhất** đã bỏ khỏi bảng và file Excel (23 cột); ô dữ liệu của bảng xuống dòng khi dài (tiêu đề vẫn một dòng, cắt ở mép ô).
- **FR-ST.10 Bộ lọc và tiêu đề bảng (03/11/2026):** bộ lọc chính có 5 lựa chọn: Tất cả mã, Quên KK, Chỉ có trạng thái (Trạng thái có chữ, Trang in trống), Chỉ có trang in (Trang in có chữ, Trạng thái trống), Không có cả hai; màu trạng thái và Giờ in không tính. Tiêu đề bảng một dòng, cột hẹp hơn chữ thì cắt ở mép ô (ô dữ liệu xuống dòng từ 03/11/2026, xem FR-ST.11); độ rộng mặc định nhỏ hơn (cấu hình cột lưu trong trình duyệt được đặt lại một lần).
- **FR-ST.11 Trạng thái 7 loại và thẻ tổng (03/11/2026, không migration):** Trạng thái của mã chỉ chọn trong 7 loại cố định, màu tự động theo loại: Mất (đỏ), KK trước (vàng nâu), OK (vàng neon), Nhầm SG (tím; đợt Sài Gòn hiện là Nhầm HN), Thừa (hồng), Lẫn (xanh cyan), Chưa XL (trắng, là ô trống). Chữ cũ của đợt đã nạp được giữ nguyên và xếp loại theo từ khóa xuất hiện sớm nhất trong chữ (ok, mất, thiếu, kk trước, nhầm, thừa, lẫn; "thiếu" tính là Mất); không có từ khóa nào thì thuộc "Khác" (không tô màu). Trên bảng, ô Trạng thái mở danh sách chọn 7 dòng có chấm màu (↑/↓ đổi dòng, Enter hoặc bấm chuột để lưu, gõ chữ để nhảy tới lựa chọn, Esc hoặc bấm ra ngoài thì không lưu); hộp chi tiết dùng ô chọn (chữ cũ giữ làm lựa chọn đầu). Dán Ctrl+V và kéo nhân bản cột Trạng thái xếp chữ về loại tương ứng; chữ không thuộc loại nào bị bỏ qua và trang báo số ô bị bỏ qua, các ô khác vẫn lưu. Máy chủ chỉ nhận trạng thái rỗng hoặc tên chuẩn theo cơ sở của đợt (chữ cũ không đổi vẫn nhận); không còn chọn màu thủ công. **Thẻ tổng** phía trên bảng, mỗi loại một thẻ (thêm thẻ "Khác" khi có): số mã và tổng giá trị chênh có dấu trên toàn bộ đợt (không theo tìm kiếm hay bộ lọc khác); bấm thẻ để lọc theo loại, bấm lại để bỏ lọc; ô lọc Trạng thái cũng lọc theo loại và đồng bộ với thẻ. Xuất Excel tô ô Trạng thái theo loại. Bỏ cột Vị trí kho gần nhất và cho ô dữ liệu xuống dòng; riêng ô số và cột Mã hàng luôn một dòng, cột hẹp hơn giá trị thì hiện "…" (kéo rộng cột để xem đủ), cột chữ vẫn xuống dòng (xem FR-ST.9, FR-ST.10).
- **FR-ST.12 Bảng gọn, lưu nhanh (04/11/2026):** độ rộng mặc định của các cột vừa khung bảng ở màn 1920px (không thanh cuộn ngang); cột số / mã đủ cho giá trị thường gặp, giá trị hiếm dài hơn hiện "…"; Giá vốn và Giá trị chênh hiển thị làm tròn đồng. Thẻ tổng theo trạng thái nằm trong khung đợt, bên phải các ô tổng. Gõ / dán / kéo nhân bản / hoàn tác hiện giá trị ngay và chỉ tải lại bảng khi sửa cột làm đổi số tính (Cụm SP, Combo, KK trước sai, Kiểm SG/HN); thay đổi của người khác vẫn tự cập nhật qua tín hiệu SSE.
- **FR-ST.13 Giao diện tập trung vào bảng (04/11/2026):** trang không còn khối tiêu đề; khung đợt gồm 1 hàng điều khiển (chọn đợt, ngày, Tổng chênh, đợt đối chiếu, nút Tạo/Đóng đợt) và 1 hàng thẻ tổng theo trạng thái; không hiện ô số mã trong đợt / mã lệch / Quên KK và không gắn chữ "Quên KK" cạnh Mã hàng (xem bằng cột Quên KK và bộ lọc). Tên cột của Bảng đối chiếu xuống dòng theo từ để luôn đọc đủ.
- **FR-ST.14 Thanh tổng vùng chọn (04/11/2026):** khi chọn từ 2 ô trở lên trên Bảng đối chiếu, góc dưới phải màn hình hiện Tổng và Trung bình của các ô số (không tính ô trống, ô chữ, cột tỷ lệ %) và Đếm số ô có giá trị, giống thanh trạng thái Excel; cột đang ẩn không tính. Thông báo hành động vừa làm hiện bên phải hàng gợi ý.
- **FR-ST.15 Dán theo mã hàng (04/11/2026):** khi khối dán (Ctrl+V) có từ 2 cột và cột đầu là mã hàng có trong đợt (ít nhất một nửa số dòng), hệ thống ghi giá trị theo mã hàng thay vì theo thứ tự dòng: cột giá trị đầu tiên vào cột đang chọn (hoặc cột ngay sau Mã hàng nếu chọn ô Mã hàng), các cột tiếp theo sang phải theo cột đang hiện; bỏ qua dòng tiêu đề; mã khớp không phân biệt hoa/thường; ghi cả mã đang bị lọc khỏi bảng; mã lặp lấy dòng cuối; thông báo số mã khớp và các mã không có trong đợt. Các khối khác dán theo vị trí như FR cũ.

- **FR-PK.23 — Thêm/sửa/xóa vị trí VT ngay trong hộp chỉ định (31/10/2026, không migration, chưa commit/deploy):** vì tồn thực tế kho hay lệch, người có **cả** `shipment.pick` và `stockLocationsV2.view` + `stockLocationsV2.edit` sửa được dòng VT HN/SG (`stock_positions`) của các mã hàng trong đơn ngay trong hộp: mỗi thẻ vị trí có ✎ (sửa ghi chú số thùng) và 🗑 (xóa), mỗi dòng hàng có **+ Thêm vị trí** (Vị trí + Ghi chú). Ghi chú gõ kiểu `3T x 100 - 20`; gõ `+1T x 50` = cộng thêm vào ghi chú hiện có (`PickingCarton.mergeNotes`); gõ `0` hoặc để trống = hết hàng → hỏi xác nhận rồi xóa vị trí; SL xem trước ngay khi gõ. Bấm Lưu ghi VT **ngay** (lịch sử VT ghi người bấm và mã đơn, trang VT tự cập nhật); hộp tải lại ứng viên và chỉ gợi ý lại mã vừa sửa, các mã khác giữ phân bổ tay; chỉ định của đơn vẫn chỉ lưu khi bấm "Xác nhận & In"/"Cập nhật chỉ định & In phiếu". API: `POST /api/shipment/pick/positions {branch, orderCode, productCode, location, notes}` → 201 `{row, merged:false}` | 200 `{row, merged:true}` (trùng mã+vị trí thì cộng dồn); `PATCH /api/shipment/pick/positions/:id {branch, orderCode, notes, version, confirmEmpty?}` → `{row}` | `{deleted:true,id}`; `DELETE /api/shipment/pick/positions/:id?branch&order&version` → `{deleted:true,id}`; `GET /api/shipment/pick/candidates` trả thêm `canEditPositions`. Lỗi: 400 `VALIDATION` (mã không trong đơn, thiếu `version`…), 403 `NOT_IN_ORDER`/`FEATURE_FORBIDDEN`, 404 `NOT_FOUND`, 409 `VERSION_CONFLICT{latest}`/`WOULD_AUTO_DELETE`/`BELOW_HELD{orders,held}`/`HELD_SPEC_CONFLICT{orders}`/`POSITION_HELD{orders}`/`INVALID_STATE`. Quy tắc giữ chỗ: vị trí do đơn Đang bốc **khác** giữ vẫn sửa được nhưng SL mới ≥ tổng phần giữ và quy cách mới vẫn trừ được phiếu đã in của các đơn đó; không xóa được. Vị trí chính đơn này giữ (Đang nhặt) sửa/xóa được, hộp chuyển "chưa lưu" (khóa Xác nhận nhặt/In đơn) tới khi bấm Cập nhật chỉ định & In phiếu. Đơn **Đã bốc**: hộp chỉ xem, không sửa VT. Áp kèm FR-13.13 cho trang VT.

- **FR-PK.24 — Chỉ định vị trí không ghi lên KiotViet (02/11/2026, không migration, chưa commit/deploy):** hệ thống **không sửa đơn đặt hàng KiotViet** từ hộp chỉ định (đã gỡ `kiotviet/kiotOrderEditor.js`, biến `KIOT_ORDER_WRITE_ENABLED`, `POST /api/shipment/pick/order-lines/remove`; bảng `order_kiot_edit_log` giữ nhưng không còn ghi). (1) **Xóa dòng** chỉ bỏ mã khỏi chỉ định và phiếu in: `POST /api/shipment/pick` nhận `removed: [mã hàng]` tùy chọn; mã không có trong đơn hoặc bỏ hết mọi dòng → 400 `VALIDATION` (`field: 'removed'`). Mở lại chỉ định, mã có trên đơn Kiot nhưng vắng trong snapshot hiện dòng “Đã bỏ: MÃ ↺”, bấm ↺ để đưa lại. (2) SL cần nhặt sửa tay (FR-PK.22) chỉ lưu trong snapshot (`quantity` + `kiotQuantity`) và in trên phiếu; không có hộp hỏi “Ghi lên đơn KiotViet?”. (3) Phiếu in theo đúng thứ tự dòng đang hiện trong hộp: thứ tự kéo-thả **hoặc** sort cột; không sort thì theo thứ tự đơn Kiot. (4) Không có cảnh báo chỉ định (xem FR-PK.15). Job dọn dòng chỉ định của mã không còn trên đơn Kiot (`kiot_line_missing`, migration `0103`) giữ nguyên.

- **FR-VT.30 — Đơn xuất kho và số lượng âm (02/11/2026, migration `0104` chưa áp DB, chưa commit/deploy):** mỗi cơ sở có một Đơn xuất kho tạm dùng chung (mã `XK-<cơ sở>-<số>`); người có quyền sửa VT thêm dòng theo tên hàng (gợi ý), vị trí thật và ghi chú thùng, import Excel, sửa/xóa dòng; đơn tạm không trừ tồn và không gộp dòng. **Chốt đơn** (có hộp xác nhận) trừ tồn VT trong một giao dịch theo (mã, vị trí), cho phép số âm (ghi chú `-2T x 100`, tự bù khi nhập thêm hàng vào vị trí), ghi lịch sử `stock_out` kèm mã đơn; bấm mã đơn trong Lịch sử cập nhật xem chi tiết đơn. Chốt chặn khi ghi chú VT/dòng đơn không đọc được.
- **FR-VT.31 — Chặn chốt đơn xuất kho vượt số có thể bốc (14/11/2026, không migration):** "Chốt đơn" chỉ thành công khi mọi nhóm (mã, vị trí) có SL xuất ≤ Có thể bốc (SL kho − giữ chỗ của đơn Đang bốc; chưa có dòng VT = 0). Giao diện báo đỏ dòng vượt kèm mức tối đa và khóa nút; máy chủ từ chối 400 `ORDER_OVER_AVAILABLE`, không trừ tồn. Đơn tạm vẫn lưu được; dòng âm cũ không bị đổi. Tab Xuất kho Excel áp cùng quy tắc theo từng dòng file: dòng vượt bị bỏ qua kèm lý do "Vượt số có thể bốc (tối đa X)", dòng hợp lệ vẫn trừ.

- **FR-ST.14 Chọn đợt KK trước, hủy / khôi phục đợt, nạp lại sheet (04/11/2026, migration `0109`):** (a) Đợt đang mở có ô *KK trước*: Tự động (đợt đã đóng gần nhất cùng cơ sở, chưa hủy, kết thúc trước ngày bắt đầu) hoặc chọn tay một đợt cùng cơ sở đã đóng, chưa hủy; cột KK trước sai lấy SL chênh của đợt đó; đóng đợt thì chụp cứng. Đợt chọn tay bị hủy → dùng tự động và báo. (b) Quản lý hủy được đợt mở hoặc đã đóng (bắt buộc lý do): đợt bị ẩn, chỉ đọc, không làm KK trước / đối chiếu; trước khi hủy thấy danh sách đợt đang dùng nó; khôi phục đưa đợt về như cũ. Không xóa dữ liệu. (c) Quản lý nạp lại đợt nạp từ sheet: phải xem trước số mã thêm / bỏ / đổi; nạp thay số liệu + ghi chú, giữ đợt, đổi được tên + ngày kiểm; Cụm SP / Combo trên web không bị ghi đè.

- **FR-ST.16 Gom đơn TEAM và giá vốn (05/11/2026, không migration):** (a) Tổng kiểm gom đơn của khách tên `TEAM` + số, mọi trạng thái kể cả đã hủy, theo ngày đặt giờ VN trong khoảng ngày của đợt. (b) Đợt đang mở sửa được ngày (quyền `stocktake.edit`, kiểm phiên bản, có lịch sử); phần sửa dòng đếm được giữ. (c) Trang hiện số đơn đã gom, cảnh báo đơn TEAM chưa hủy nằm ngoài khoảng ngày (cách tối đa 14 ngày) và tự tải lại bảng khi có đơn mới, không đè ô đang gõ. (d) Giá vốn lấy đủ số lẻ, đồng bộ từ KiotViet mỗi 20 phút; Giá trị chênh tính từ giá vốn đủ số lẻ, làm tròn đồng; đợt đã đóng giữ nguyên bản chụp.

- **FR-ST.17 Cập nhật đơn KiotViet thủ công (05/11/2026, không migration):** đợt đang mở có nút lấy ngay đơn TEAM vừa thêm hoặc sửa trên KiotViet và tải lại bảng; người có quyền xem đợt đều bấm được. Không có đơn mới, bấm lặp trong 15 giây, hoặc lỗi KiotViet thì báo rõ; lỗi không làm mất dữ liệu đang hiện. Trang hiện giờ cập nhật gần nhất. Đợt đã đóng hoặc đã hủy không có nút.

- **FR-ST.18 Chống đóng đợt nhầm (05/11/2026, chỉ frontend):** Đóng đợt và Hủy đợt nằm trong menu Thao tác đợt, phải mở menu rồi xác nhận mới chạy. Thoát hộp xác nhận bằng Esc tương đương không đồng ý và không ảnh hưởng các lần xác nhận sau.

- **FR-ST.19 Hiện đủ sản phẩm (05/11/2026):** bảng gồm mọi hàng đang hoạt động trên KiotViet, cộng hàng ngừng còn tồn, có số đếm hoặc có ghi chú. Mã có Tổng kiểm dương và Tồn = 0 hiện với SL chênh dương. Mã 0/0 chưa có trạng thái không tính vào Chưa XL.
- **FR-ST.20 Hộp chi tiết và dòng đếm (05/11/2026):** hộp chi tiết chỉ gồm dòng đếm và lịch sử. Sửa được Khu, Quy cách, SL, bỏ dòng; sort được Team, Khu, Quy cách, SL, Đơn, Sửa bởi.
- **FR-ST.21 File thống kê (05/11/2026):** xuất cả đợt, mỗi dòng đếm một dòng: Tên khách hàng, Ghi chú, Mã hàng, Tên hàng, Ghi chú hàng hóa, Số lượng, Kiểm quy cách, Trang in; cộng theo mã bằng Tổng kiểm. Kiểm quy cách để trống khi khớp, báo lệch, không nhân được hoặc thiếu quy cách.

- **FR-ST.22 Đóng đợt chốt dữ liệu, vẫn sửa được (05/11/2026, migration `0114`):** đóng đợt web chốt dòng đơn, tồn, giá vốn; không đọc KiotViet nữa. Sau khi đóng sửa được SL, Khu, Quy cách, bỏ dòng, thêm dòng, các cột nhập tay; Tổng kiểm, SL chênh, Giá trị chênh tính lại với tồn và giá vốn đã chốt. Không mở lại được; đợt nạp từ sheet chỉ đọc.
- **FR-ST.23 Luật gom đơn và file xuất (05/11/2026):** gom đơn của khách có từ `team` trong tên, không phân biệt hoa thường. Số nguyên trong file xuất không có dấu chấm thừa. File thống kê có cột Đơn: mã đơn hoặc `Thêm tay`.

Cập nhật gần nhất: 05/11/2026 (Kiểm kê FR-ST.22–23 đóng đợt vẫn sửa được, luật tên, file xuất; FR-ST.19–21 đủ sản phẩm, hộp chi tiết, file thống kê; FR-ST.18 chống đóng đợt nhầm; FR-ST.17 nút Cập nhật đơn Kiot; FR-ST.16 gom đơn TEAM + số, sửa ngày đợt, giá vốn; trước đó 04/11/2026: Kiểm kê FR-ST.14 KK trước chọn tay, hủy đợt, nạp lại sheet; trước đó 04/11/2026: Kiểm kê FR-ST.12 bảng gọn vừa màn hình, lưu nhanh; trước đó 03/11/2026: Kiểm kê FR-ST.11 trạng thái 7 loại + thẻ tổng, FR-ST.9 tìm kiếm chặt, bỏ cột Vị trí kho, ô dữ liệu xuống dòng; trước đó 03/11/2026: Kiểm kê FR-ST.10 bộ lọc 5 lựa chọn + tiêu đề bảng một dòng, bỏ Dán cột; trước đó 03/11/2026: Kiểm kê FR-ST.9 sửa trên bảng như sheet + tìm kiếm kiểu tra-cuu-vi-tri; trước đó 02/11/2026: Kiểm kê FR-ST.1–8, đủ cột T10, Sài Gòn, dán cột; trước đó: Chỉ định vị trí: kéo-thả, xóa dòng, ghi ngược Kiot; trước đó: gỡ module Vị trí hàng cũ; VT Đơn xuất kho + số lượng âm, migration 0104; FR-PK.24 Chỉ định vị trí không ghi lên KiotViet, Xóa dòng nội bộ `removed`, phiếu in theo thứ tự trong hộp; FR-PK.15 và FR-PK.ghi-ngược đánh dấu đã gỡ) — trước đó 31/10/2026 (FR-PK.23 thêm/sửa/xóa vị trí VT trong hộp Chỉ định vị trí, FR-13.13 trang VT chặn hạ dưới phần Đang bốc giữ; trước đó 30/10: Chỉ định vị trí kéo-thả, xóa dòng, ghi ngược Kiot; gỡ module Vị trí hàng cũ).
## 03/11/2026 — Tăng tốc chỉ định và in phiếu (cục bộ, chưa deploy)

Đường chỉ định tra đúng mã đơn HN/SG và dùng lại quy tắc gộp Vòng đời/Accounting, không tải toàn bộ đơn hoặc tính cước/điều chuyển. Ghi dòng chỉ định theo lô trong cùng giao dịch/khóa PostgreSQL; bản in tiếp tục dùng snapshot sau commit. Tải trước tài nguyên phiếu và QR song song; chỉ cho in khi form chung đọc mới thành công và không còn lượt lưu form đang chạy.

Redis/Valkey dùng cho SĐT sale (fresh 5 phút, last-good tối đa 30 phút, worker hiện có làm mới 4 phút) và nguồn Sheets/lịch sử Vòng đời (15 giây, generation token chống ghi cache cũ kể cả eviction). Không cache tồn, giữ chỗ, auth hoặc form in. Redis lỗi thì đọc nguồn, lệnh cache tối đa 150ms, hàng đợi client tối đa 100 lệnh; cold SĐT chỉ chờ 1 giây. `REDIS_ENABLED=false` hoặc thiếu `REDIS_URL` dùng cache RAM; khi bật cần `REDIS_NAMESPACE` riêng môi trường và private URL cùng vùng trên web/worker.

Server-Timing cho `/api/shipment/pick/*`; browser measures `tokosi.pick.assets/render/layout/preview-ready/submit-ready` không chứa dữ liệu đơn. Monitor bổ sung eventLoopP95/Max, poolTotal/Idle/Waiting, cacheHit/Miss/Error/Bypass bên cạnh RSS/heap.

Kiểm chứng/triển khai: xem [kế hoạch Redis](../../tasks/redis-performance/plan.md), [benchmark cục bộ](../../tasks/redis-performance/benchmark.md) và [runbook](../../tasks/redis-performance/rollout.md). Giữ worker Singapore hiện có; tạo web Singapore thay thế Oregon sau kiểm chứng. Chưa thay đổi dịch vụ Render/domain hoặc xác nhận p95 production; không migration. Integration Redis thật đang chờ TEST Redis; công cụ browser dừng vì không xác định chắc chắn URL Windows.

Sau khi gộp PR in phiếu nhặt nhanh: Redis là tầng L2 dưới cache L1 trong tiến trình của `sheets/sheetValuesCache.js` (trả bản cũ + làm mới nền); `appendRow` xóa L2 rồi L1. SĐT sale giữ bản Redis (`pickKiotData.createSellerPhoneLookup`: last-good 30 phút, worker làm mới 4 phút) thay cho cache trong RAM của PR; `shapeAssignment` bỏ bổ sung SĐT khi đang trong giao dịch.

Cập nhật gần nhất: 03/11/2026 (Kiểm kê FR-ST.10 bộ lọc 5 lựa chọn + tiêu đề bảng một dòng, bỏ Dán cột; trước đó 03/11/2026: Kiểm kê FR-ST.9 sửa trên bảng như sheet + tìm kiếm kiểu tra-cuu-vi-tri; trước đó 02/11/2026: Kiểm kê FR-ST.1–8, đủ cột T10, Sài Gòn, dán cột; trước đó: Chỉ định vị trí: kéo-thả, xóa dòng, ghi ngược Kiot; trước đó: gỡ module Vị trí hàng cũ; VT Đơn xuất kho + số lượng âm, migration 0104; FR-PK.24 Chỉ định vị trí không ghi lên KiotViet, Xóa dòng nội bộ `removed`, phiếu in theo thứ tự trong hộp; FR-PK.15 và FR-PK.ghi-ngược đánh dấu đã gỡ) — trước đó 31/10/2026 (FR-PK.23 thêm/sửa/xóa vị trí VT trong hộp Chỉ định vị trí, FR-13.13 trang VT chặn hạ dưới phần Đang bốc giữ; trước đó 30/10: Chỉ định vị trí kéo-thả, xóa dòng, ghi ngược Kiot; gỡ module Vị trí hàng cũ).

## FR-PRODUCT-HISTORY — Lịch sử giao dịch 90 ngày (03/11/2026)

Hộp chi tiết hàng hóa giữ phần hiện có và thêm bảng Thời gian / Đối tượng / Loại giao dịch / Số lượng / Giá vốn. Chỉ hóa đơn Hoàn thành và phiếu trả Đã trả của hai cơ sở, 90 ngày gồm hôm nay. Tìm tên khách không dấu ngay khi nhập và lọc Tất cả/Hóa đơn/Trả hàng; bốn chỉ số Số lượng mua / Số lượng trả hàng / Số lượt mua / Số lượt trả hàng theo cả hai điều kiện trên toàn bộ kết quả trước phân trang. Một chứng từ có mặt hàng lặp chỉ tính một lượt, cộng số lượng; mua/trả hiển thị riêng số dương. Mặc định 25 giao dịch/trang, mới nhất trước. Cho chọn cột và kéo độ rộng, hỗ trợ Light/Dark/mobile. Giá vốn một đơn vị tại giao dịch; nguồn hiện chưa có trường xác minh được nên hiện “—”, không dùng giá bán hoặc giá vốn hiện tại. Quyền xem reports.products + reports.products.sales, cột giá vốn reports.products.price. Có trạng thái rỗng/lỗi/thử lại độc lập với doanh số theo khách, phản hồi cũ không ghi đè khi đổi hàng/đóng hộp. Không migration.

Cập nhật gần nhất: 03/11/2026.

## FR-PRODUCT-90D — Hàng hóa 90 ngày (04/11/2026)

Bảng 26 cột: Mã hàng, Tên hàng, rồi 6 chỉ số SL / DS / Giá TB / SL khách / Lượt mua / Top 3 khách cho bốn kỳ T.trc nữa (-90..-61), T.trc (-60..-31), T.này (-30..-1), Tổng 90 ngày (-90..-1). Danh mục hai miền gộp theo mã, chỉ mã hàng đang hoạt động (is_active IS NOT FALSE ở ít nhất một cơ sở); không phát sinh vẫn có dòng. Nguồn duy nhất là hóa đơn thành công và trả hàng thành công trong PostgreSQL. SL/DS trừ trả theo ngày trả; DS là thành tiền dòng, không tự tính thêm VAT/chiết khấu toàn hóa đơn; Giá TB=DS/SL, SL=0 để trống. Khách gộp theo tên hiện tại; SL khách/lượt mua chỉ đếm hóa đơn, không giảm bởi trả. Lượt mua đếm một lần mỗi hóa đơn/mã/cơ sở, khách tổng 90 ngày đếm DISTINCT lại. Top 3 xếp DS thuần, mỗi khách một dòng Tên + %DS + DS + SL; %DS chia tổng DS thuần toàn kỳ của mã, mẫu số=0 để trống.

Đã triển khai phần DB: migration 0106, product_90d_report và state, nạp 11.135 mã cho 06/08–03/11/2026. Job dựng sẵn một lần/ngày lúc 02:00 VN, giữ bản cũ khi lỗi, không chạy tính toán theo lượt mở web; worker cần deploy code mới để bật lịch. API đọc `GET /api/product-report/90d` và giao diện mục 4 đã làm xong (cùng ngày), chưa deploy. Công thức/ngoại lệ và hợp đồng JSON Top 3 xem server/db/SCHEMA.md mục 0106.

**Yêu cầu giao diện/API (mục 4 tab Hàng hóa):**
- FR-PRODUCT-90D.1 — Web chỉ đọc hai bảng tính sẵn `product_90d_report` + `product_90d_report_state` qua `GET /api/product-report/90d`; không quét chứng từ, không tính lại, không có nút làm mới dữ liệu nguồn. Hiển thị “Dữ liệu cập nhật lúc” theo `computed_at` giờ Việt Nam.
- FR-PRODUCT-90D.2 — Phân quyền ở API (không chỉ ẩn UI): cần `reports.products` và `reports.products.sales`; thiếu quyền trả 403 và giao diện ẩn mục, không gọi API.
- FR-PRODUCT-90D.3 — Bảng 26 cột gộp HN + SG, không có bộ lọc cơ sở; kỳ suy ra từ `as_of_date` (A): T.trc nữa = A−90..A−61, T.trc = A−60..A−31, T.này = A−30..A−1, 90 ngày = A−90..A−1.
- FR-PRODUCT-90D.4 — Tìm theo mã/tên (luật fuzzy chung), sắp xếp theo cột (whitelist) và phân trang (mặc định 50, tối đa 200 dòng/trang) thực hiện ở máy chủ trên toàn bộ kết quả; `q` tối đa 200 ký tự.
- FR-PRODUCT-90D.5 — NULL hiển thị “—”, số 0 giữ 0, số âm giữ dấu; mọi số (SL, DS, Giá TB, SL khách, Lượt mua) HIỂN THỊ không phần thập phân trên màn hình, HTML (bảng, KPI, trục/tooltip) và Excel (giá trị ô giữ số gốc, định dạng `#,##0`), làm tròn nửa ra xa 0, không hiện “-0”; sắp xếp/tìm/cộng dồn và Giá TB gia quyền dùng số gốc. Top 3 rỗng “—”; số định dạng en-US. Phân biệt rõ bốn trạng thái: đang tải, không có kết quả, chưa nạp báo cáo (chưa có dòng state), lỗi + nút “Thử lại”; lỗi/chưa nạp không bao giờ hiển thị thành bảng số 0.
- FR-PRODUCT-90D.6 — Dùng table-controls (ẩn/hiện cột, kéo độ rộng), 2 cột Mã/Tên cố định khi cuộn, Light/Dark và responsive (cuộn ngang trong khung). Tiêu đề (kể cả nhóm kỳ) căn giữa; nhãn nhóm kỳ không bao giờ khuất khi cuộn ngang.
- FR-PRODUCT-90D.7 — Top 3 khách: mỗi khách đúng 1 dòng `Tên|%DS|DS` (vd `HN C Vương Ninh HN|10%|45000000`: % = tỷ lệ × 100 tối đa 1 chữ số lẻ, DS là số nguyên không phân cách nghìn), không ghi SL, bỏ khách có SL = 0 (giữ SL âm = trả hàng); không còn ai → “—”. Cùng một chữ trên màn hình, Excel và HTML.
- FR-PRODUCT-90D.8 — Xuất file (nút "Xuất file" của mục, hộp thoại xuất chung, `tableKey: products.product90d`): quyền `reports.export` + `reports.products` + `reports.products.sales` kiểm ở API (thiếu → 403); file chứa TOÀN BỘ dòng khớp từ khóa + thứ tự sắp xếp đang áp dụng (không giới hạn trang); chưa có snapshot hoặc không khớp → báo lỗi rõ, không ra file rỗng/0. Excel: 26 cột cùng thứ tự màn hình, nhãn phẳng có ngày thật của kỳ, ô số là số thật (NULL = ô trống, hiện số nguyên bằng định dạng, giữ dấu âm), sheet ghi chú "Dữ liệu cập nhật lúc"/kỳ/từ khóa.
- FR-PRODUCT-90D.9 — Báo cáo HTML: biểu đồ đường "Xu hướng 3 kỳ" (T.trc nữa → T.trc → T.này, nhãn trục có khoảng ngày; kỳ 90 ngày chỉ làm KPI), chọn chỉ số Doanh số / Số lượng / Giá TB (tổng DS ÷ tổng SL, trống khi SL = 0) / Lượt mua (cộng theo mã); biểu đồ + KPI tính lại ngay theo từ khóa trong file (chỉ mã/tên, không dấu được), trạng thái trống rõ ràng khi không khớp, về toàn bộ khi xóa từ khóa; tooltip/bảng số chính xác, trục tự co giãn (không ép từ 0).

Cập nhật gần nhất: 04/11/2026.

Cập nhật gần nhất: 04/11/2026.

## Bổ sung 04/11/2026 — Hộp Chi tiết hàng hóa

- Tổng quan bố trí 2 chỉ số mỗi hàng cạnh biểu đồ tỷ trọng; bảng khách toàn chiều ngang; responsive và Sáng/Tối. Bảng khách: Khách hàng, DS 90 ngày, T.này, T.trước, T.trước nữa, % của SP; 3 kỳ là 30 ngày nối tiếp, có tooltip ngày thật. Giữ doanh số ròng và quy tắc khách của báo cáo hiện hành; thiếu kỳ hiển thị “—”.
- Lịch sử 90 ngày gồm hôm nay: Thời gian, Loại giao dịch, Mã giao dịch kèm HN/SG, Khách hàng, Số lượng; giá vốn tùy chọn theo quyền. Bao gồm hóa đơn Hoàn thành, trả hàng Đã trả và đơn đang Phiếu tạm; gộp các dòng trùng mã trong cùng chứng từ. Tổng SL/lượt mua, trả và đặt tính riêng theo toàn bộ kết quả khớp tìm khách/lọc loại.
- Sort theo 5 cột trên toàn bộ dữ liệu trước phân trang; ẩn/hiện và chỉnh độ rộng bằng table-controls. Xuất Excel lấy toàn bộ kết quả đúng bộ lọc, sort và các cột được chọn, giữ số lượng dạng số; quyền xem sản phẩm + doanh số + xuất file, giá vốn theo quyền riêng.
- Migration 0108 lưu các kỳ trong bảng tổng hợp và ngày chốt; không cập nhật chứng từ KiotViet. Chưa migrate DB thật/chưa deploy; hợp đồng kỹ thuật trong server/README.md.

Cập nhật gần nhất: 04/11/2026.


## Thu mua — PR production 05/11/2026

Thêm /thu-mua/dat-hang/ và /api/purchase-orders với quyền purchase.view/edit/import/export/depart/arrive; mặc định chỉ Quản lý, quyền mở rộng qua cơ chế cấp quyền hiện có. Module có bảng Chỉ số cont và Đặt hàng sửa trực tiếp, lọc riêng theo tài khoản, dropdown NV/cont/trạng thái, tách .01/.02 đệ quy, sửa hàng loạt, undo/xóa mềm/khôi phục, import toàn bộ hợp lệ mới ghi, audit/realtime và bộ công thức dùng chung. Source gate ngăn job Sheet và web ghi đè nhau.

Migrations Thu mua được đổi sang 0110–0116 vì main đã dùng 0101–0109 và 0114 (0114_stocktake_frozen_lines.sql). db/ensurePurchaseSchema.js đăng ký các migration Thu mua 0110–0113, 0115–0128 khi web startup (0119 seed riêng danh mục NV từ buyer hiện có; 0126 công thức cước cont; 0127 m³ giả định; 0128 đổi Thuế thành Phụ phí %), transaction/advisory lock/rollback, không chạy migration khác. Nguồn mặc định Sheets được giữ nguyên; không seed đơn hàng/cutover hay thay dữ liệu đọc cũ trong lần deploy code. Backup và đối soát dữ liệu thật là bước riêng được mô tả tại server/purchaseOrders/ROLLOUT.md. Mockup/fixture dữ liệu thử không đưa lên production. Luồng phát hành: branch → PR → CI/review → merge main → Render auto-deploy; không thao tác Render dashboard.



### Thu mua — hợp đồng chuẩn bị triển khai, 03/11/2026
ID nội bộ bất biến khác khóa hiển thị thay đổi khi tách; import khóa đã nghỉ phải báo lỗi và yêu cầu xuất lại. Bộ lọc/sắp xếp/chọn/bản nháp theo phiên; cập nhật dữ liệu chung chỉ sau xác nhận. Chi phí VC trước/VC sau/Tiền VC không tự chia khi tách, hai nhánh cần nhập lại; cước cont không tái tính giá vốn dòng. Ghi nhận Đã về gồm ngày/kho/người, không khóa giá hay cộng tồn. Đối chiếu phiếu nhập Kiot để sau. Kiểm thử mockup tại server/public/prototypes/thu-mua/workflows.test.cjs; chưa kiểm đa tài khoản/SSE production.


03/11/2026 — Thu mua: mockup đọc .xlsx thật, sửa lỗi ở preview, chọn sheet, tải mẫu và xuất Excel theo bộ lọc. Khóa dòng luôn ở cột đầu, Mã SP được giữ để nhập lại; cột công thức/tra cứu/cont không ghi đè. File có lỗi/xung đột không ghi một phần. Vẫn chỉ lưu trong bộ nhớ, chưa API/DB hay kiểm nhiều tài khoản.


03/11/2026 — Thu mua: thêm purchaseOrders/purchaseOrdersImport.js phía server để lập kế hoạch import toàn bộ hoặc không ghi. Dùng chung public/shared/purchase-columns.js và public/shared/purchase-workbook.js với mockup; module Excel cũ chuyển khỏi thư mục prototype. Kiểm khóa nhánh/khóa đã tách, trùng khóa, trường chỉ đọc, ô trống, số/ngày và phiên bản; trả diff và kiểm lại preview trước giao dịch. Chưa có route/API ghi, repository, migration hay thay đổi dữ liệu thật.


03/11/2026 — Thu mua: chuẩn bị migration 0101_purchase_orders.sql, API /api/purchase-orders, giao dịch ghi và projection chung sang product_container_lines/product_container_expected. Cont chuẩn là product_containers; ID dòng bất biến khác khóa nhánh .01/.02. Import giữ preview ở DB, gắn người tải, kiểm phiên bản, ghi cả đợt và chống xác nhận lặp. Phân quyền purchase.view/edit/import/export/depart/arrive mặc định chỉ Quản lý, có thể cấp riêng; Khách bị chặn. Nguồn mặc định vẫn sheets; chưa chạy migration, chưa seed/chuyển nguồn hay deploy, chưa nối giao diện production.


### 03/11/2026 — Giao diện Thu mua thật và làm việc đồng thời (chưa deploy)
- Trang production: server/public/thu-mua/dat-hang/{index.html,purchase.js,purchase.css}, URL /thu-mua/dat-hang/. Dùng shared-nav/quyền purchase.view và danh mục cột chung; mockup giữ riêng để thử dữ liệu.
- UI gọi API thật cho đặt lại từ lần lên list gần nhất, thêm mã mới vào hàng chờ, sửa ô, xác nhận thay thế, sửa hàng loạt (gom các thay đổi giống nhau thành batch audit), tạo/sửa cont, đặt lịch, chuyển/tách .01/.02, thực xuất, trạng thái 4, lịch sử và Excel. Import sửa toàn bộ preview hoặc tải lại, chỉ ghi khi toàn bộ hợp lệ; export POST chọn ID theo bộ lọc riêng và cột hiện tại, lấy giá trị đã lưu từ server.
- Bộ lọc/tìm/sắp xếp, trang, cột, độ rộng, lựa chọn và bản nháp không phát sang người khác. Bản nháp/filter/cột/độ rộng lưu sessionStorage theo ID tài khoản, sống qua reload trong cùng tab. Không tự gửi lại thao tác ghi sau mất mạng; import confirm có token chống lặp.
- SSE /api/purchase-orders/events yêu cầu auth + view, báo hiện diện và thay đổi sau commit. purchaseOrdersRealtime.js dùng lease DB 45 giây, gia hạn/đối chiếu history mỗi 3 giây để hỗ trợ nhiều tiến trình; ngắt kết nối xóa lease, chết tiến trình tự hết hạn. Event không chứa dòng hàng, bộ lọc hay bản nháp. Browser có đọc dự phòng mỗi 30 giây, giữ ô đang nhập, lấy lại dữ liệu khi SSE nối lại.
- Ô trùng thay đổi được đánh dấu, popup đối chiếu trước/hệ thống/bản nháp, chọn giữ bản nháp hoặc dùng hệ thống rồi xác nhận lưu lại. Sửa trường khác vẫn kiểm before/version phía server. Mọi cont được chọn sửa; không khóa theo trạng thái.
- Migration 0101 chưa áp dụng, bổ sung purchase_presence (connection_id UUID, actor_id/name, expires_at, index expiry), không bật source_mode. Bảng mới cũng không cấp quyền reporting_readonly.
- Kiểm tra tuần tự (--test-concurrency=1): 155 ca, 154 đạt, 0 lỗi, 1 PostgreSQL thật bỏ qua do chưa cấu hình SUPABASE_TEST_DB_URL; gồm DOM/API/quyền/page guard/nav và DDL/giao dịch/lease trên PGlite. Chưa kiểm nhiều kết nối PostgreSQL thật hoặc giao diện bằng trình duyệt production. Lượt song song từng thiếu bộ nhớ V8 ở expectedRefresh; chạy riêng và chạy toàn bộ tuần tự đều đạt. Kiểm thêm ô đang focus giữ đúng baseline cũ khi SSE tới, và chuẩn hóa DATE PostgreSQL theo ngày địa phương.
- Còn vận hành: chọn nguồn Sheet chuẩn, seed/đối chiếu, kiểm staging PostgreSQL và nhiều tài khoản, cấp quyền, duyệt migration/cutover/deploy. Trang hiện không ghi khi nguồn còn sheets. Graphify CLI vẫn chưa có trong môi trường.

03/11/2026 — Chuẩn hóa cột ngày Thu mua: Lên list / Đặt / Phát / DK đến / Đến / Ngày đo dùng metadata datetime; form và ô sửa dùng datetime-local, nhãn ngày hiển thị dd/MM/yyyy HH:mm khi có giờ. Ngày cũ không có giờ vẫn giữ ngày, không suy diễn giờ hay ngày từ ghi chú. Mockup chuyển nội dung tự do cũ của Đặt/Phát/DK đến/Đến nguyên văn sang Ghi chú 2; không chỉnh nguồn Sheet. Import server/preview kiểm ngày-giờ hợp lệ, Excel xuất kiểu số ngày với định dạng ngày/giờ và đọc lại giữ giờ-phút. listed_at ở migration 0101 chưa áp DB đổi từ DATE thành TIMESTAMP WITHOUT TIME ZONE để lưu giờ địa phương UTC+7; bốn trường *_note cũ giữ tên khóa API/TEXT nhưng giá trị phải ISO ngày hoặc ngày-giờ. Chưa seed/migrate/deploy. Kiểm tra DOM+Excel 33 đạt, service 19 đạt, import/live UI liên quan đạt.


### 03/11/2026 — Chốt lại thao tác phương án cont ngay trong Đặt hàng
- Yêu cầu mới thay thế khung Xếp cont hai bảng: ẩn hoàn toàn khung/nút chọn–so sánh cont, giữ các helper nghiệp vụ cũ để tương thích lịch sử; production đưa + Tạo cont về thanh tác vụ Đặt hàng.
- Mockup thêm public/prototypes/thu-mua/planning.js: sửa ô số lượng, mã, cont trên bảng tạo bản nháp; Chỉ số cont/KPI phản ánh ngay cả cont nguồn và đích, không lấy bộ lọc bảng dưới làm tập dữ liệu tính cont. Hiển thị tấn/m³ so giới hạn xe, phần còn/vượt và cảnh báo thiếu số đo. Thiếu số đo không được coi là phù hợp; cảnh báo tham chiếu không khẳng định chắc chắn xếp vừa thực tế.
- Thêm mã bất kỳ qua form lấy lại dữ liệu lần đặt gần nhất; chọn cont để thử, chưa cấp khóa chính thức đến khi xác nhận. Có Hủy bản nháp, kiểm trước/phiên bản khi lưu, không đưa dòng mới chưa lưu vào export. Production lưu draft/newRows riêng theo user trong sessionStorage; bản nháp không phát SSE.
- API tạo dòng nhận contId tùy chọn; PATCH dòng nhận contId cùng số lượng trong một giao dịch, kiểm khóa lạc quan của cùng trường. Không còn bắt buộc mã mới phải đi qua hàng chờ nếu người dùng đã chọn cont trong form.
- Trạng thái cont là dropdown 1–4 trực tiếp, cho sửa lại, không mở wizard bốc/xác nhận về. POST /api/purchase-orders/status vẫn yêu cầu view + edit; đích 3 cần depart, đích 4 cần arrive; kiểm version, audit status_edit, projection nguyên tử. Không tự cộng tồn, không tự ghi nhận đã nhận đủ, không bịa ngày/kho hoặc ảnh chụp thực xuất. Luồng depart/arrive có manifest cũ vẫn tồn tại ở API, không phải điều kiện dropdown mới.
- Nút Việt/中文 chỉ áp dụng #mainHead / #orderTable th (43 nhãn gồm khóa dòng); không đổi bảng Chỉ số cont, bộ lọc, tác vụ, popup hay dữ liệu.
- Chưa migrate/seed/chuyển nguồn/deploy; source_mode=sheets vẫn chặn ghi. Kiểm DOM/mockup/Excel/API/service/quyền/scoped headers bằng bộ kiểm tra liên quan; PostgreSQL thật/nhiều tài khoản thực vẫn là bước staging.

03/11/2026 — Cột Trạng thái cont ở từng dòng Đặt hàng là dropdown dùng chung trạng thái của cont, đồng bộ ngay bảng Chỉ số cont và mọi dòng cùng cont; không tạo trạng thái riêng cho mã hàng. Bản nháp đổi tên cont dùng trạng thái của cont đích đang xem thử. Dòng Cont chờ xếp chưa có cont thực nên cần chọn cont trước. UI thật dùng chung handler/API /status với bảng trên, giữ kiểm quyền/phiên bản/audit và không mở wizard. Kiểm 13 ca live UI và 2 ca mockup tương tác trọng điểm đạt.


03/11/2026 — Thu mua: hoàn thiện 5 thao tác trên bảng đặt hàng. Tách / Chuyển ở từng mã cho nhập số thùng và tìm cont đích; chuyển toàn bộ giữ khóa, tách một phần xem trước .01/.02, chi phí hai nhánh cần nhập lại. Thanh ghim theo cont hiển thị tải trọng/thể tích theo bản nháp, cảnh báo vượt/thiếu số đo. Có đếm, tìm và xem riêng dòng chưa lưu, giữ bộ lọc cá nhân, lưu nháp theo phiên và nhắc khi đóng trang. Bộ chọn cont có tìm kiếm/trạng thái/tấn/m³. Xác nhận nhóm theo cont với chênh lệch tải/khối và chi tiết thu gọn. Phương án có tách gửi một giao dịch /api/purchase-orders/plan gồm sửa/tách/thêm; phiên bản cũ hủy cả giao dịch. Dùng chung public/shared/purchase-tasks.{js,css}; mockup tích hợp qua public/prototypes/thu-mua/tasks.js, giao diện thật qua purchase.js. Chưa migration/seed/deploy.


04/11/2026 — Tên cont ở bảng Đặt hàng dùng dropdown trực tiếp tại ô, bỏ popup chọn cont. Chọn cont vẫn tạo bản nháp và cập nhật chỉ số cont nguồn/đích, chỉ ghi sau xác nhận. Áp dụng mockup và giao diện thật; kiểm tra dropdown mockup và 14 ca live UI đạt.


04/11/2026 — Quy tắc tách mã mới thay luồng tự chia thùng: bấm Tách dòng tạo nhánh .01/.02 trong bản nháp, cha giữ số thùng, con để trống và cùng cont ban đầu. Nhân viên sửa số thùng hai nhánh độc lập và chọn cont bằng dropdown. Con chưa nhập số nguyên dương thì chặn xác nhận/lưu; ô trống chưa cộng vào tải/khối. Không ràng buộc tổng mới bằng số thùng trước tách theo yêu cầu nhập tay. API plan manual lưu số lượng cha/con đã nhập trong một giao dịch; vẫn giữ kiểm phiên bản, khóa lịch sử và xóa chi phí cần nhập lại. Chưa migration/deploy.


04/11/2026 — Đơn giản hóa thao tác Thu mua theo xác nhận: nút dòng là Tách dòng; loại luồng popup tách số lượng cũ khỏi shared helper. Thanh ghim chỉ chọn tên cont bằng dropdown và hiển thị tấn/m³/cảnh báo. Nút Lưu thay đổi và Xem các dòng đã sửa đặt ở thanh công cụ bảng, toggle chuyển sang Xem tất cả dòng khi bật. Không còn nút Áp dụng vào bản nháp/Lưu phương án/Tìm dòng chưa lưu. 17 kiểm tra UI liên quan đạt, chưa deploy.


04/11/2026 — Làm mới giao diện toàn module Thu mua bằng public/shared/purchase-workspace.css, dùng chung mockup và trang thật. Đồng bộ panel/bộ lọc/thanh công cụ/dialog, KPI gọn và số tabular; giữ độ rộng cột và kéo giãn. Màu số liệu theo ý nghĩa: số lượng xanh dương, tấn/m³ xanh ngọc, thành tiền tím, cảnh báo vàng; trạng thái vẫn có nhãn chữ, bản nháp/xung đột có dấu riêng. Có palette sáng/tối và bố cục màn hình hẹp. 17 kiểm tra hành vi liên quan đạt; chưa xác minh hình ảnh trên trình duyệt, chưa deploy.


04/11/2026 — Theo phản hồi UI: bỏ balanceBar và thanh chỉ số phụ trong mockup. balance.js chỉ quản lý cont theo dõi: chọn từ bảng Chỉ số cont, bộ lọc đặt hàng giữ độc lập; sao chép nguyên dòng chỉ số + tiêu đề vào vùng sticky khi dòng nguồn cuộn khuất phía trên. Dòng ghim cập nhật từ renderConts theo bản nháp, có Bỏ ghim; không nhân bản control chỉnh sửa. Cuộn trở lại dòng gốc thì ẩn vùng ghim. Kiểm tra 3 ca chọn/ghim/cập nhật và sửa/tách đạt trong DOM; chưa kiểm trực quan trình duyệt.


04/11/2026 — Mockup chỉ mở lịch sử dòng khi nháy đúp ô Mã SP; các ô khác và nút trong ô mã không mở popup. Cập nhật hướng dẫn và kiểm tra DOM đạt.


04/11/2026 — Mockup: bấm một lần ô nhập tay để sửa ngay, tự focus và chọn nội dung hiện có để nhập thay. Cột công thức vẫn chỉ đọc, dropdown giữ nguyên; nháy đúp Mã SP mở lịch sử. Hai kiểm tra tương tác đạt.


04/11/2026 — Sửa ô số thùng mã con bị cắt do input số chưa theo kích thước cột: dùng cell-input text/inputmode numeric, rộng 100%, min-width 0, căn phải. Enter hoặc rời ô cập nhật bản nháp và số liệu tính toán. Kiểm tra nhập 77 giữ giá trị, tổng SL 23,100 và chặn lưu trống đạt.


04/11/2026 — Bỏ spinner tăng/giảm của ô nhập số trên giao diện Thu mua (mockup và trang thật) qua shared CSS; giữ type number và kiểm hợp lệ số. Ô sửa bảng luôn nằm gọn trong cột.


05/11/2026 — Hoàn thiện năng suất trên mockup Thu mua bằng public/prototypes/thu-mua/productivity.js: dán vùng Excel kiểm cả vùng trước staging; Enter/Tab điều hướng; đặt lại từ lần lên list gần nhất; chuyển cont nhiều dòng; bộ lọc nhanh riêng; danh sách lỗi có điều hướng ô. Thêm hoàn tác từng thao tác và từng lần lưu với so sánh trạng thái dòng trước khi khôi phục, tách xử lý hai nhánh; xóa mềm có xác nhận/lưu, khôi phục và audit, stale delete chặn cả lần lưu. Dữ liệu thử/lịch sử/undo giữ theo sessionStorage; menu Tác vụ tránh thêm quá nhiều nút. Hướng dẫn public/prototypes/thu-mua/USAGE.md. Đây là mở rộng mockup, chưa có API/DB cho xóa/khôi phục/undo và chưa triển khai các tiện ích này vào trang production.


05/11/2026 — Cột NV trên mockup đổi thành dropdown ngay tại ô, danh sách tên từ nhân viên/dữ liệu hiện có. Chọn NV tạo bản nháp, hỗ trợ hoàn tác và lưu như ô thường; kiểm tra dropdown đổi/hoàn tác đạt.


05/11/2026 — Chuẩn bị production Thu mua: chuyển các tiện ích dán bảng/bàn phím/đặt lại/chuyển cont/lọc nhanh/soát lỗi sang purchase.js; dropdown NV theo mô tả HR/ID cũ (được thay bằng danh mục Thu mua độc lập và snapshot buyer từ 07/11/2026, xem hợp đồng 0119 bên dưới). Thêm migration 0102_purchase_operations.sql (chưa chạy): xóa mềm và snapshot thao tác máy chủ, API trash/delete/restore/operations/undo có quyền edit/view, actor ownership, CAS và projection trong cùng transaction. Hoàn tác nhiều bước và hai nhánh tách được kiểm trước khi đảo; import/xuất/nhận không hoàn tác bằng endpoint này. Có công cụ purchaseOrdersReconcile.js đọc hai JSON chuẩn hóa, không ghi DB. Chi tiết schema/giới hạn/cách đối chiếu tại server/purchaseOrders/ROLLOUT.md. Chưa seed/chạy migration/cutover/deploy; chưa đối chiếu nguồn thật hay kiểm nhiều trình duyệt/máy chủ thật.


05/11/2026 — Đợt hoàn thiện trước nghiệm thu: thêm 0103_purchase_requests.sql chưa áp dụng, mã Idempotency-Key theo tài khoản/fingerprint và kết quả ghi chung transaction; UI outbox giữ request qua mất mạng/reload, chỉ dọn đúng draft đã gửi khi xác nhận lại, không mất draft khác. Đồng bộ ghim dòng cont live với mockup (chọn theo dõi không tự lọc), lịch sử theo họ khóa và chỉ dblclick Mã SP. Hoàn tác có preview trường/giá trị, audit có liên kết operation. Tối ưu lookup và không dựng packing ẩn; có test 5,001 dòng UI và 5,000 dòng/500 sửa service. Bảng phạm vi server/purchaseOrders/READINESS.md ghi 38/40 tiêu chí đã triển khai/kiểm cục bộ (95% triển khai), không phải nghiệm thu production; nguồn thật và staging nhiều tài khoản là hai cổng bắt buộc còn lại. Chưa migrate/seed/cutover/deploy.


05/11/2026 — Sửa chồng lấn dòng cont ghim và tiêu đề cột Đặt hàng: tính offset theo đáy khối ghim và vị trí viewport bảng, cập nhật khi cuộn/resize/đổi chiều cao; giữ sticky tiêu đề bên dưới và reset offset khi bỏ ghim. Áp dụng mockup và live; kiểm tra hình học DOM cả hai đạt.


05/11/2026 — Theo công thức nguồn mới: Tiền VC cont tự tính = freight_base / freight_capacity × tổng m³ bản nháp (mặc định 202,000,000 / 170), làm tròn đồng; VC/m³ lấy cùng định mức. Có nhập đè trực tiếp (mode manual), Dùng tự tính và sửa tiền/m³ chuẩn; dòng chờ xếp có ước tính. Không tự phân bổ hay sửa chi phí/giá NET từng mã. Shared purchase-freight.js dùng chung mock/live; mock freight.js, xuất Excel cont dùng số hiển thị. Migration 0104 chưa chạy giữ cước hiện có ở manual; cont tạo mới chọn formula. API cập nhật mode/định mức kiểm phiên bản/quyền/audit và giá trị hợp lệ. Kiểm tra mẫu 120 m³=142,588,235; 170 m³=202,000,000.


05/11/2026 — Quyết định mới thay thế quy tắc VC dòng nhập tay: Tiền VC từng mã = tổng m³ mã × VC/m³ cont. Tính lại khi đổi số thùng, số đo, cont hoặc cước cont; Tiền VC dòng là cột suy ra, không nhập/import đè. Giá NET và projection dùng cùng phân bổ. Cước cont nhập tay chia cho tổng m³ cont; thiếu số đo thì chưa phân bổ để tránh tính sai. Giữ độ chính xác đơn giá khi tính, làm tròn đồng khi hiển thị. Dòng cont ghim cho sửa Tiền VC và công thức qua cùng luồng kiểm tra/lưu của bảng gốc. Chưa áp migration hoặc deploy.


### Thu mua — chuẩn công thức 05/11/2026 (thay quy tắc VC dòng nhập tay cũ)

Nguồn kiểm chứng: công thức Sheet đã ghi nhận trong memory phiên d23eeb66 và các quyết định mới của người dùng. Lần rà này đối chiếu code, bộ kiểm thử và PostgreSQL cục bộ; chưa nghiệm thu dữ liệu Sheet hiện hành/staging.

| Chỉ số | Công thức / đơn vị |
|---|---|
| Tổng SL | SL/thùng × số thùng |
| Tổng tệ | Tổng SL × giá tệ + VC trước (CNY) |
| Tiền hàng | Tổng tệ × tỉ giá VND/CNY |
| Tổng tấn | kg/thùng × số thùng / 1,000 |
| Tổng m³ | m³/thùng × số thùng |
| VC cont tự tính | 202,000,000 / 170 × tổng m³ (hoặc định mức đã sửa) |
| VC/m³ | (Đơn giá cont − tổng phụ phí cont) / m³ mẫu số; m³ giả định ưu tiên, nếu trống dùng tổng m³ xếp |
| Tiền VC mã | Tổng m³ xếp mã × VC/m³ cont |
| Giá NET VND/cái | (Tiền hàng + phụ phí mã + Tiền VC mã + VC trả sau × tỉ giá cont hoặc 3,900 mặc định) / Tổng SL |
| L/c TQ; g/c TQ | m³/thùng × 1,000 / SL/thùng; kg/thùng × 1,000 / SL/thùng |
| Lệch số đo | (Số đo TQ − số đo kho) / số đo kho; hiển thị % |
| Tỉ lệ | Tổng tấn / tổng m³; hiển thị % |

Ô trống = chưa biết, không mặc định bằng 0. Giá/chi phí 0 hợp lệ; tỉ giá phải >0 hoặc trống. Số thùng và SL/thùng là số nguyên dương; chặn số không hữu hạn, âm, nhóm phẩy sai và tích vượt Number.MAX_SAFE_INTEGER. Kg/m³/số đo kho 0 được coi là chưa có số đo sử dụng được. Không chia cho 0 và không xuất NaN/Infinity. Thiếu dữ liệu thì kết quả phụ thuộc để trống; tổng tải/khối chỉ cộng phần biết và giữ cảnh báo thiếu số đo. Cont nhập cước tay mà còn mã thiếu m³/số thùng thì chưa phân bổ cho mọi mã, tránh dồn cước sai cho số mã còn lại.

Chuẩn nhập/xuất: 1,234.56; số Excel thật giữ nguyên độ chính xác. Giá tệ hiển thị 2 chữ số thập phân; Tổng tệ hiển thị làm tròn đến đơn vị và bấm/nhấn Enter hoặc Space để hiện 3 chữ số thập phân ngay trong ô; khi mất focus trở về số làm tròn. VND hiển thị đồng. Không làm tròn giữa chừng hoặc lấy số đã hiển thị làm đầu vào phép tính. Tổng các dòng đã làm tròn hiển thị có thể chênh vài đồng với tổng làm tròn một lần; dữ liệu gốc không bị điều chỉnh để bù chênh. Xóa tiền cont khôi phục chuẩn 202,000,000 / 170; nhập 0 là cước 0. Tách mã con chưa nhập số thùng thì chưa cộng vào tải/khối/cước. Đổi cont cập nhật cả nguồn và đích.

Mã dùng chung: public/shared/purchase-calculations.js và purchase-freight.js; mockup/live/export dùng cùng phép tính, SQL projection kiểm chéo với export qua PGlite. Bộ đối soát bổ sung FX, VC sau, Thuế và số đo kho. Chưa migrate/cutover/deploy.

05/11/2026 — Thu mua: bổ sung trang dùng thử dữ liệu mẫu tách biệt (`?trial=1`), cùng giao diện/nghiệp vụ/quyền purchase.*; cho thử thêm/sửa/cont/import/hoàn tác trên schema riêng, không chuyển nguồn chính hoặc cập nhật Dự kiến hàng về/tồn kho. Thay thế giới hạn trước đây chỉ có thể xem dữ liệu mẫu ở production; dữ liệu nghiệp vụ thật chưa được nạp hoặc cutover.

05/11/2026 — Thu mua: khóa dòng cấp ngay khi tạo. `POST /api/purchase-orders/next-key` (quyền `purchase.edit`) trả khóa kế tiếp từ `purchase_order_key_seq`; popup Thêm mã gọi endpoint này nên dòng mới hiện khóa thật thay cho "MỚI". Khi lưu, server nhận lại đúng khóa đó qua `claimKey`: chỉ chấp nhận khóa đúng dạng `D` + 5 chữ số, đã thực sự phát ra từ sequence (`<= last_value`) và chưa có trong `purchase_orders` lẫn `purchase_key_history`; khóa lạ, khóa trùng hoặc khóa đã nghỉ đều báo `ROW_KEY_UNKNOWN` chứ không tự cấp khóa khác. Không gửi khóa thì vẫn tự sinh như cũ nên đường import không đổi. `nextval` không quay lui khi rollback, nên mở popup rồi hủy sẽ bỏ trống một số — đúng quy tắc không tái sử dụng khóa. Không migration.

05/11/2026 — Thu mua (giao diện): bảng Đặt hàng và Chỉ số cont phủ kín bề ngang với mọi số cột, cuộn ngang khi vượt khung; cột số không còn cắt chữ (đệm đủ, tính cả bề rộng tiêu đề). Ô Mã SP: một nhấn mở hộp xác nhận chọn cont rồi mới tách, hai nhấn xem lịch sử, bút chì hoặc F2 mới sửa mã; bỏ nút "Tách dòng". Cột ngày hiển thị ngày/tháng, bấm vào mở ô ngày đầy đủ. Bảng Chỉ số cont bỏ cột rỗng chứa nút "Sửa", còn 14 cột, nút đồng cỡ chữ. Form Thêm mã có gợi ý mã kèm tên và NCC, chọn xong tự điền. Sidebar Thu mua có mục con Đặt hàng / Lịch sử. Không migration, không đổi API.

06/11/2026 — **Vòng đời đơn hàng: tìm theo hàng:** chế độ tìm "Theo hàng" (`mode=product`) trả các đơn chứa mã/tên hàng đã nhập (bỏ dấu, ≥ 2 ký tự), kết hợp được với mọi bộ lọc và xuất Excel. Không migration.

## FR-PRODUCT-CUSTOMER-GROWTH — Hàng hóa 90 ngày: Khách hàng theo sản phẩm + Tăng trưởng (06/11/2026)

Mục 4 tab Hàng hóa hiển thị bảng mỗi dòng một cặp sản phẩm × khách hàng của 90 ngày gần nhất (toàn công ty, hai cơ sở gộp theo mã hàng; khách gộp theo tên chuẩn hóa).

- FR-PRODUCT-CUSTOMER-GROWTH.1 — Cột: Sản phẩm, Khách hàng, DS 90 ngày, T.này, T.trước, T.trước nữa, % của SP, Tăng trưởng. Ba kỳ là ba khoảng 30 ngày liên tiếp kết thúc ở ngày chốt (`customer_window_end`): T.này (−30..−1), T.trước (−60..−31), T.trước nữa (−90..−61). Kỳ chưa tính hiển thị "—", không coi là 0.
- FR-PRODUCT-CUSTOMER-GROWTH.2 — Tăng trưởng = T.này ÷ trung bình(T.trước, T.trước nữa) − 1, chỉ tính được khi trung bình hai kỳ trước lớn hơn 0; ngưỡng so sánh dùng số thập phân chính xác. Ô Tăng trưởng chỉ hiện % (màu không thay thế số) với ba mức: **đỏ** khi giảm hết 100% (hai kỳ trước có doanh số, T.này ≤ 0, kể cả âm do trả hàng), **cam** khi giảm hơn 50% (−100% đến −50%), **vàng** khi giảm dưới 50% (−50% đến 0; đúng −50% là vàng); không có nhãn "Cần check". Khách có tổng hai kỳ trước ≤ 0 (kể cả âm do trả hàng) và T.này > 0 là **"Mới"**. Lý do: kỳ là 30 ngày cuốn chiếu nên T.này = 0 là tín hiệu mạnh nhất.
- FR-PRODUCT-CUSTOMER-GROWTH.3 — Lọc theo tên/mã sản phẩm, tên khách (bỏ dấu) và nhóm: Tất cả, Giảm hết 100%, Giảm hơn 50%, Giảm dưới 50%, Đang tăng, Khách mới (các nhóm loại trừ nhau; muốn xem cả đỏ lẫn cam thì chọn lần lượt hai mục). Sắp xếp theo mọi cột; dòng không tính được tăng trưởng luôn ở cuối. Bảng sắp xếp được nhiều cấp (tối đa 4 cấp, 10/11/2026): bấm thường vào tiêu đề cột nào cũng thêm một cấp (tăng dần), bấm lại để đổi sang giảm dần rồi gỡ cấp; khi đã đủ 4 cấp thì bấm cột mới sẽ thay cấp cuối; tiêu đề hiện số cấp, có nút "Xóa sắp xếp (N)" và file xuất sắp đúng thứ tự nhiều cấp đang hiển thị. Lọc, sắp xếp, phân trang áp trên toàn bộ kết quả; trạng thái hiển thị "N dòng khớp · A giảm hết 100% · B giảm hơn 50%" (A, B đếm trên toàn bộ kết quả đã lọc). Xuất file: cột "Trạng thái" và ghi chú đầu file dùng cùng các nhãn này.
- FR-PRODUCT-CUSTOMER-GROWTH.4 — Quyền xem: `reports.products` + `reports.products.sales`. Quyền xuất: thêm `reports.export`; xuất Excel/HTML đúng bộ lọc đang chọn, tối đa 50.000 dòng (vượt thì báo thu hẹp bộ lọc, không cắt ngầm).
- FR-PRODUCT-CUSTOMER-GROWTH.5 — Chỉ đọc dữ liệu đã tính sau mỗi lượt đồng bộ KiotViet; không migration, không thêm biến môi trường.

07/11/2026 — Kiểm kê: chỉ gom đơn TEAM có `raw.statusValue = "Phiếu tạm"` ở cả hai cơ sở; số đếm, chi tiết, xuất thống kê, bộ đếm và cảnh báo ngoài khoảng ngày dùng cùng điều kiện. Đơn hủy/hoàn thành/trạng thái khác hoặc thiếu trạng thái bị loại, kể cả dòng đã sửa trên web. Đợt đã chốt giữ nguyên ảnh chụp lịch sử; không migration, chưa deploy.

Cập nhật gần nhất: 07/11/2026.

07/11/2026 — Kiểm kê: bảng đối chiếu hỗ trợ sắp xếp nhiều cột. Bấm tiêu đề để chọn một cột; Shift + bấm để thêm/đổi lớp, tăng → giảm → bỏ. Tiêu đề hiển thị hướng và số ưu tiên; hòa mới xét cột kế tiếp, ô trống luôn cuối. Sắp xếp toàn bộ kết quả sau lọc/tìm kiếm trước khi vẽ; xuất Excel đối chiếu giữ thứ tự mã đang hiển thị. Không đổi schema/API.

Cập nhật gần nhất: 07/11/2026.

07/11/2026 — Kiểm kê: số trên giao diện làm tròn đến số nguyên; ô số lượng khi sửa giữ đầy đủ phần thập phân. Tính toán/sắp xếp/lưu trữ và xuất Excel dùng giá trị gốc. Kiểm thử liên quan 76/76 đạt, kiểm Edge đạt; chưa deploy.

Cập nhật gần nhất: 07/11/2026.

## 07/11/2026 — Sắp xếp nhiều cột dùng chung

Quy tắc đã được người dùng yêu cầu áp dụng cho mọi bảng: bấm thường chọn một cột; Shift + bấm thêm/đổi lớp theo thứ tự ưu tiên; mỗi lớp tăng → giảm → bỏ, đánh lại số 1/2/3 khi bỏ lớp. Tiêu đề hiển thị hướng và số ưu tiên, tên nút hỗ trợ đọc màn hình; ô trống cuối mỗi lớp. So sánh ngày/số theo giá trị gốc; chỉ xét lớp kế khi bằng nhau. Bỏ hết lớp trả lại thứ tự mặc định của từng bảng. Ngoại lệ có chủ ý: bảng "Khách hàng theo sản phẩm" (tab Hàng hóa, mục 4) cho bấm thường cộng dồn các cấp, không cần phím Shift để dùng được trên điện thoại (xem FR-PRODUCT-CUSTOMER-GROWTH.3).

Thiết kế triển khai: public/shared/table-controls.js cung cấp nextSorts / compareValues / syncSortHeaders và áp dụng cho các bảng chi tiết/sort local; cấu hình tài khoản user_table_prefs.prefs thêm mảng sorts, tương thích sort đơn cũ, không migration. server/shared/multiSort.js và multiSort.test.js chuẩn hóa/kiểm whitelist khóa và hướng, tạo ORDER BY chỉ từ biểu thức do máy chủ định nghĩa. Bảng phân trang sort toàn bộ kết quả trước LIMIT/OFFSET; luồng xuất/in dùng cùng ưu tiên hoặc thứ tự mã/ID đã được phân quyền.

Kế hoạch kiểm chứng: (1) test hồi quy nhiều lớp, bằng nhau/NULL, chu kỳ/bỏ lớp và lưu-khôi phục; (2) tích hợp nhóm Dashboard/Nhân sự/Tài khoản, nhóm báo cáo phân trang, nhóm Thu mua/VAT/VT/Marketing và chi tiết kiểm kê; (3) chạy test toàn bộ liên quan, kiểm trình duyệt sáng/tối, cập nhật graphify và CURRENT. Không thay nguồn dữ liệu hoặc chạy migration.

## 08/11/2026 — Phân trang bảng phía máy chủ

Yêu cầu: bảng danh sách bền phải lọc, tìm kiếm và sắp xếp nhiều cột trên toàn bộ kết quả được phép xem rồi mới phân trang; số tổng, KPI, bộ lọc liên kết và file xuất theo toàn bộ kết quả, không theo trang đang hiển thị. Quyền, cơ sở, trường ẩn giữ nguyên. Bản nháp/lựa chọn gắn theo id/phiên bản, không mất khi đổi trang; yêu cầu cũ bị bỏ qua. Màn cần đủ dòng để tính hoặc thao tác (đơn mua, kiểm kê, đơn xuất kho VT, nhân sự/nghỉ phép) không phân trang phía máy chủ. Máy chủ cũ trả đủ danh sách vẫn được hỗ trợ.

Cập nhật gần nhất: 10/11/2026.
Cập nhật gần nhất: 08/11/2026.

## Thu mua — yêu cầu hiện hành NV/cont/workspace (07/11/2026)

Mục này thay yêu cầu cũ về dropdown HR, nhập tên buyer tự do, gắn cont khi tạo mã và heartbeat 10 giây.

- **FR-PUR-NV:** danh mục NV Thu mua độc lập, thêm/đổi tên/ngừng/kích hoạt bằng quyền purchase.edit; không xóa cứng. Row lưu tên snapshot, không cần HR linkage. Chỉ chọn mới/đổi sang tên catalog active; legacy/inactive không đổi vẫn đọc và sửa các ô khác. Import snapshot có quyền `purchase.import` được đề xuất thêm tên buyer mới hoặc kích hoạt tên đã ngừng; preview chỉ đọc, thay đổi danh mục chỉ ghi cùng snapshot khi xác nhận toàn bộ. Tên trùng cách viết không phân biệt hoa/thường bị chặn. Đổi catalog không ghi lại lịch sử buyer trên đơn. Migration 0119 seed tên hiện có sau trim/khử trùng.
- **FR-PUR-WAIT:** Mọi mã hàng mới từ create trực tiếp, `plan.creates` hoặc import đều lưu `container_id=NULL` (**Chờ xếp**), kể cả request create gửi `contId`. Việc xếp/chuyển/tách cont là thao tác riêng có xác nhận và kiểm phiên bản. Tên legacy vẫn đọc được; chỉ lựa chọn buyer mới/đổi mới bắt buộc danh mục đang hoạt động.
- **FR-PUR-CONT:** `PATCH /api/purchase-orders/containers/:id` nhận `{version,changes,rows?}`; version cont đang xem là bắt buộc. Các trường trong `changes`: `name`, `assumedM3` (số dương hoặc `null` để xóa), `carrier`, `loader`, `nameCn`, `loading`, `arrivalNote`, `arrivalDate`, `maxTon`, `m3Min`, `m3Max`, `freight`, `freightMode`, `freightFormula`, `freightBase`, `freightCapacity`. Response là bản ghi cont dạng DB (ví dụ `assumed_m3`, `arrival_note`, `arrival_date`), không phải toàn bộ dòng con.

Khi có `arrivalNote` hoặc `arrivalDate`, phải gửi `rows:[{id,version}]` cho **toàn bộ dòng đã lưu, chưa xóa trong cont**, không chỉ các dòng đang lọc/hiển thị; cont rỗng gửi `rows:[]`. Ví dụ:

```json
{"version":3,"changes":{"arrivalNote":"2026-11-10T09:30","arrivalDate":"2026-11-12"},"rows":[{"id":"101","version":5},{"id":"102","version":2}]}
```

Thiếu snapshot, thay đổi thành viên cont hoặc sai version bất kỳ trả 409 `VERSION_CONFLICT`, không ghi một phần. Server khóa/kiểm cont và toàn bộ dòng, truyền `arrivalNote → etaNote`, `arrivalDate → arrivedNote`, tăng version từng dòng và cont, ghi ảnh trước/sau trong audit cùng transaction. Ngày dự kiến nhận ISO ngày hoặc ngày-giờ, ngày về nhận ISO ngày; xóa bằng arrivalNote rỗng, arrivalDate rỗng/null. Sau lưu phải tải lại snapshot để nhận version mới.

Khi tạo cont, `assumedM3` bắt buộc > 0; khi sửa có thể gửi `null` để chuyển sang m³ đang xếp thực tế. Tải trọng tối đa > 0, khối không âm và `m3Max >= m3Min`. Tấn/m³/số dòng vẫn suy ra từ hàng, không ghi đè số thùng, SL/thùng hay số đo vật lý. Tên/trạng thái cont hiển thị dùng chung cho mọi dòng thuộc cont; trạng thái vẫn qua `POST /status` và quyền depart/arrive hiện có. Cước cont đổi làm phân bổ VC/giá NET các dòng tính lại; projection chỉ chạy khi `integration_enabled=true`. Không tự sửa tồn kho.


### API danh mục NV

Tất cả endpoint bên dưới có tiền tố `/api/purchase-orders`, yêu cầu đăng nhập và `purchase.view`; ghi danh mục/cont cần thêm `purchase.edit`, đồng thời giữ source gate `source_mode='web'`.

| Endpoint | Body | Kết quả |
|---|---|---|
| GET /employees | — | `{rows:[{id,name,isActive,version}]}`, gồm cả nhân viên ngừng hoạt động; `id` là chuỗi |
| POST /employees | `{name}` | HTTP 201, `{id,name,isActive:true,version:1}` |
| PATCH /employees/:id | `{version,changes:{name?,isActive?}}` | Bản ghi hiện hành, version tăng khi có thay đổi; tên được trim, 1–200 ký tự; `isActive` phải là boolean |

Tên trùng không phân biệt hoa/thường trả 409 `EMPLOYEE_EXISTS`; thiếu version khi sửa trả 400 `VERSION_REQUIRED`, version cũ trả 409 `VERSION_CONFLICT`. Không xóa cứng nhân viên. Ghi có `employee_create`/`employee_edit` trong `purchase_history` và phát `purchase-orders-changed` sau commit qua transaction hiện có. Đổi tên/ngừng hoạt động không sửa snapshot tên đã lưu trên đơn.

Dòng hàng gửi `buyer` là **chuỗi tên được chọn** từ danh mục đang hoạt động; không gửi `buyerEmployeeId` để gán mới, không tra `hr_employees`. Tên mới/đổi không hợp lệ trả 400 `EMPLOYEE_INVALID`; tên legacy không đổi vẫn được giữ và các ô khác vẫn sửa được. Ô buyer trống cho phép chưa gán/xóa gán. Kiểm danh mục ở create/update/bulk/plan, import preview/revise và kiểm lại lúc confirm để chặn danh mục đã đổi sau preview.

### Tương tác đồng thời và mã dùng chung

- `server/public/shared/purchase-container-workspace.js`: nhóm cont cùng hàng Chờ xếp, tổng trạng thái/tấn/m³/số dòng từ dữ liệu hiệu lực (đã ghép nháp), form chỉ số cont và các chỉ số chỉ đọc.
- `server/public/shared/purchase-draft-history.js`: gom một lần sửa ô từ focus/input đến commit thành một bước hoàn tác; lưu baseline trước sửa, hỗ trợ undo thay đổi còn đang nhập, xuất/khôi phục trạng thái JSON. Caller quản lý stack và persistence; helper không tự ghi server.
- `server/public/shared/purchase-realtime.js`: gộp yêu cầu refresh, bỏ snapshot đã bị invalidation mới vượt qua, ghép nháp với dữ liệu từ xa, báo xung đột cùng ô/dòng bị xóa và giữ focus/chữ đang nhập/vùng chọn. Không đổi baseline hay version khóa lạc quan của bản nháp.
- `server/purchaseOrders/purchaseOrdersRealtime.js`: SSE `/api/purchase-orders/events`, heartbeat mặc định 3 giây, lease hiện diện 45 giây, revision `max(purchase_history.id):count(*)` để nhận thay đổi giữa nhiều tiến trình và trường hợp ID thấp commit muộn. Ngắt kết nối dọn timer/listener/lease; event không mang bản nháp, bộ lọc cá nhân hoặc toàn bộ dòng.

Migration `0119_purchase_employees.sql` đã chuẩn bị và được thêm vào `ensurePurchaseSchema.FILES`; **chưa áp DB thật trong tác vụ này**. Không tự bật nguồn web/cờ tích hợp, không seed đơn hàng, không merge/deploy. Phần UI do luồng tích hợp giao diện hoàn thiện; hợp đồng tài liệu không phải xác nhận nghiệm thu trình duyệt/production.

Cập nhật gần nhất: 07/11/2026.

## Bổ sung Thu mua: bảng nhiều người — 10/11/2026

- Gom cập nhật tự động tối đa theo nhịp3giây, không chồng lượt; tab ẩn chỉ đánh dấu, hiện lại lấy dữ liệu khi cần. Kiểm revision nhẹ trước full snapshot. Không bảo đảm thời gian mạng cố định.
- Bảng hàng hiển thị độc lập với tốc độ tải danh mục NV. Giữ dữ liệu hiện tại nếu tải danh mục lỗi.
- Shift/click hoặc Shift+mũi tên chọn vùng; copy TSV; dán theo vị trí hoặc Mã dòng chính xác trong dữ liệu đang lọc. Có header Mã dòng/rowKey để khai báo rõ kiểu dán theo mã; mã không khớp hoặc trùng bị chặn trong chế độ này.
- Một giá trị điền cả vùng; Ctrl+D lấy dòng đầu, tay kéo lặp mẫu; tổng/đếm/trung bình vùng. Escape hủy lần sửa hiện tại, không xóa bản nháp ô khác.
- Dán/kéo điền/xóa vùng kiểm toàn bộ trước khi sửa, tối đa10.000 ô; không sửa NV/cột tính/cột chỉ đọc hoặc phí cha đang tách. Chỉ tạo bản nháp, giữ xác nhận lưu.

- **Đồng bộ nhiều người:** sau snapshot đầu, client dùng `GET /api/purchase-orders/changes?after=<maxHistoryId:historyCount>` sau tín hiệu SSE/revision và sau lưu. Response gồm revision, các dòng active cuối cùng, `deletedIds`, snapshot cont, chế độ nguồn/tích hợp, `employeesChanged` và `reset`. Một snapshot `REPEATABLE READ READ ONLY` giữ revision và dữ liệu nhất quán. Trên 500 ID hoặc cursor invalid/ahead/inconsistent yêu cầu full snapshot; không làm yếu version check, draft conflict hay idempotency. Endpoint và luồng client delta đã được tích hợp trong mã hiện tại; kiểm nhiều tab/reconnect và đo staging/production còn là bước nghiệm thu.

11/11/2026 — NET theo tab VK-DUNG: cộng Thuế, nhân VC sau CNY với 3,920 (chỉ riêng phí này), giá hàng vẫn dùng tỉ giá dòng; chi phí để trống được tính là 0. Hiển thị giá tệ 2 chữ số và Tổng tệ làm tròn đơn vị; nút Tổng tệ hiện số chính xác 3 chữ số trong cùng ô tới khi mất focus, không mở popup.
11/11/2026 — Thu mua cho phép ghi đè theo dòng 9 trường thuộc nhóm Đối chiếu Cân đo. `measurement_overrides` (JSONB, migration 0122) chỉ lưu key đã sửa; bỏ key/nhập trống sẽ lấy lại số nguồn hoặc kết quả tính tự động. Không ghi thay đổi ngược vào bảng `shipping_measures` hay Google Sheet; ngày đo vẫn trống nếu nguồn không có ngày.

12/11/2026 — Import Thu mua phải tải workbook snapshot đầy đủ trước khi chọn/tải file. Workbook có hướng dẫn từng cột và revision ẩn; ô trống xóa giá trị, dòng vắng mặt được xóa mềm. UI hiển thị tiến độ tải và preview số dòng thêm/sửa/không đổi/xóa/lỗi; chỉ ghi sau khi xác nhận, theo giao dịch nguyên tử. Nếu revision đổi sau khi tải, preview/xác nhận bị từ chối và người dùng cần tải snapshot mới. Buyer mới/ngừng hoạt động được liệt kê trong preview, chỉ thêm/kích hoạt cùng transaction khi xác nhận.

Cập nhật cuối: 15/11/2026.

## Thu mua — vòng đời Mã dòng tái sử dụng (13/11/2026)

- Hệ thống chỉ bảo đảm duy nhất Mã dòng trong các đơn đang hoạt động. Mã gốc được tái sử dụng theo thứ tự số nhỏ nhất sau khi mọi nhánh tách thuộc cùng họ đơn đã xóa mềm; pool rỗng thì cấp sequence mới, không giảm/reset sequence.
- Mã được giữ chỗ theo actor tối đa 30 phút. API next-key yêu cầu `purchase.edit`; API release-key chỉ nhả giữ chỗ chưa dùng do chính actor tạo. Server kiểm tra quyền, chủ sở hữu và tình trạng reservation khi ghi.
- ID đơn và `root_order_id` là định danh nội bộ bất biến. Lịch sử theo họ phải truy vấn bằng ID đơn, không dùng Mã dòng có thể được cấp lại.
- Import Excel là snapshot đầy đủ. Trong một giao dịch, các dòng active bị bỏ khỏi snapshot được xóa mềm và giải phóng mã đủ điều kiện trước khi cấp mã cho các dòng mới để trống Mã dòng. Revision lỗi thời không tạo thay đổi một phần.
- Migration 0125 phải được áp dụng trước khi deploy code; cần xác minh backfill trên staging/copy trước rollout. Tại 13/11/2026, code ở `main`, migration chưa áp dụng staging/production và chưa deploy.

Cập nhật cuối: 13/11/2026.

## Thu mua — công thức cước vận chuyển cont (14/11/2026)
- Ô Tiền VC của Chỉ số cont nhận số tiền thủ công hoặc biểu thức mở đầu bằng `=`. Công thức là tổng cước cont, lưu theo cont; `D2` và `M3_CONT` tham chiếu tổng m³ hiện hoạt của cont, `M3_XE` tham chiếu sức chứa xe. Hỗ trợ toán tử `+ - * / ^`, dấu ngoặc và `SUM`, `ROUND`, `MIN`, `MAX`, `ABS`; giới hạn 512 ký tự và từ chối tên/hàm ngoài danh sách.
- VC/m³ = kết quả công thức / tổng m³ cont. Tiền VC mã = m³ mã × VC/m³; Giá NET và projection dùng cùng kết quả. Mọi lần sửa dòng làm đổi m³ sẽ tính lại trong projection; không thay đổi công thức đã lưu.
- Nhập số thường chuyển về chế độ cước thủ công và xóa công thức; xóa ô về chuẩn cũ 202.000.000 / 170. Các cont hiện hữu không đổi trước khi người dùng nhập công thức. Nếu lần sửa m³ làm công thức cho kết quả âm/không hợp lệ, toàn bộ thao tác bị rollback và API trả lỗi validation 400 để người dùng sửa công thức hoặc chọn cước thủ công.
- Migration `0126_purchase_container_freight_formula.sql` thêm `product_containers.freight_formula`, đăng ký trong `ensurePurchaseSchema.FILES`. Cần kiểm staging trước khi áp vào production; chưa deploy.
Cập nhật gần nhất: 16/11/2026.

22/11/2026 — Thu mua: tìm kiếm không dấu dùng index trigram với phép nối text; trường Lên list lưu dạng văn bản để bảo toàn nhiều ngày khi gộp mã. Import nhãn `Chờ`, `Chờ <vùng>` và `Chờ xếp <vùng>` đưa mã vào nhóm chờ ảo của vùng tương ứng.

Cập nhật gần nhất: 22/11/2026.

## Thu mua — tự tạo vùng/cont khi import snapshot (18/11/2026)

- `POST /api/purchase-orders/import/preview` và `/revise` chỉ lập kế hoạch danh mục mới, không tạo vùng hoặc cont.
- Tên vùng mới (tối đa 80 ký tự) và tên cont mới (tối đa 200 ký tự) được chuẩn hóa để gộp lặp trong cùng file; số dạng ID không tồn tại vẫn báo lỗi, không biến thành tên mới. Tên trùng danh mục đã ngừng hoạt động vẫn không được tự kích hoạt.
- Preview hiển thị danh sách vùng/cont dự kiến tạo cùng các dòng sẽ gán. Người dùng có thể sửa lại tên vùng/cont trước xác nhận.
- Khi xác nhận, server tải lại dữ liệu danh mục, recheck snapshot và tạo vùng/cont cùng các thay đổi dòng trong cùng transaction; lỗi bất kỳ rollback toàn bộ. Cont mới không ghi đủ các thông tin logistics thì nhận mặc định schema, trạng thái chờ xếp; vùng trống dùng AA.
- Cont trùng sau chuẩn hóa được gộp; nếu một cont mới bị gán sang nhiều vùng trong file thì preview không hợp lệ. Cont có vùng cụ thể thì các dòng thuộc cont nhận cùng vùng.
- Không thêm migration hay đổi cấu trúc DB. Đây chỉ là khả năng trên mã nguồn; cần deploy web trước khi dùng thật.

Cập nhật gần nhất: 18/11/2026.

## Thu mua — hai phạm vi quyền và tạo mã hàng loạt (16/11/2026)

- Danh mục quyền cấp theo tài khoản chỉ hiển thị **Làm việc với bảng Đặt hàng** và **Làm việc với bảng Chỉ số cont**. Quyền Đặt hàng bao gồm sửa/import/export đơn và các thao tác dòng; quyền Chỉ số cont bao gồm tạo/sửa/vòng đời cont và trạng thái cont. API kiểm tra phạm vi ở máy chủ; quyền cũ được duy trì tương thích cho đến khi tài khoản được lưu theo phạm vi mới.
- Màn hình Đặt hàng có luồng **Thêm nhiều mã** cho phép dán tối đa 500 dòng từ Excel. Cột theo thứ tự: Mã SP, Tên SP, Số thùng, SL/T, Giá Net, Kg/thùng, m³/thùng; có thể chỉ dán Mã SP nếu mã đã có dòng lịch sử để điền các giá trị gần nhất. Mã thiếu trường bắt buộc chặn cả lô; tất cả dòng mới mặc định chờ xếp ở vùng AA.
- `POST /api/purchase-orders/bulk-create` kiểm tra đầu vào, phân bổ khóa dòng theo lô, dùng batch insert và ghi một audit trong cùng transaction. Giới hạn 500 dòng/lần; không ghi một phần nếu có lỗi.

Cập nhật gần nhất: 16/11/2026.

## Thu mua — lưu liên tục, chiếu read model nền (16/11/2026)

Khi `source_mode='web'` và tích hợp được bật, một giao dịch ghi nghiệp vụ phải ghi một mục outbox bền vững cùng transaction. API chỉ xác nhận sau khi dữ liệu canonical và mục outbox cùng commit. Worker lấy mốc queue hiện có, dựng projection nhất quán từ snapshot, áp dụng cho bảng cont và Dự kiến hàng về, rồi xóa các mục đã được bao phủ. Thay đổi mới phát sinh khi worker đang chạy phải được để lại cho lượt kế tiếp. Worker lỗi không được xóa mục queue; retry và log rõ trạng thái. Công thức cước không hợp lệ vẫn phải từ chối ngay trong giao dịch người dùng.

Không dùng hàng đợi này để thay audit, kiểm phiên bản, idempotency hoặc lưu nháp người dùng. Projection dùng chung được cập nhật sau khi canonical commit; thông báo làm mới cont chỉ phát sau projection để màn hình khác không tải dữ liệu cũ. Tab Thu mua tiếp tục đồng bộ theo revision/SSE. Chỉ số nghiệm thu staging/production: p50/p95 thời gian API lưu, p95 độ trễ queue→projection, số queue tồn đọng, lỗi retry và xác nhận không mất cập nhật khi ghi đồng thời.

Cập nhật gần nhất: 16/11/2026.

## Thu mua — chi phí cont, phụ phí có dấu và vùng (14/11/2026)

- Tổng chi phí nhập ở cột Đơn giá cont là kết quả số hoặc biểu thức nhập. Đơn giá cont quy đổi = Đơn giá cont − tổng Phụ phí cont. VC/m³ = Đơn giá cont quy đổi / m³ ưu tiên (m³ giả định nếu còn, nếu trống thì m³ đang xếp). Ô chỉnh sửa vẫn cho xem biểu thức gốc; thay đổi m³ lập tức cập nhật VC/m³ và tiền vận chuyển phân bổ cho từng mã.
- Phụ phí cho phép nhập phần trăm âm hoặc dương. Phụ phí mã = phần trăm × Tiền hàng của dòng; NET cộng phụ phí riêng, không tính lặp khoản này trong tiền VC mã.
- Tiền VC mã = m³ xếp của mã × VC/m³. Chỉ số cont có Đơn giá cont, Phụ phí tổng hợp, Đơn giá quy đổi và trạng thái Chưa xếp khi chưa có lịch.
- Mỗi cont có ghi chú mở từ nút trong bảng và lưu giữa các lần mở. Danh sách vùng cho phép thêm tên/màu, gán vùng cho đơn mới và cont mới; mã chờ xếp được hiển thị riêng theo vùng. Mã SP đã có trước tự điền vùng của lần đặt gần nhất. Bộ lọc vùng có ở bảng đặt hàng và bảng chỉ số cont.
- Migrations 0129–0130 bổ sung vùng/ghi chú và cho phép phần trăm phụ phí âm. Cần xác minh staging trước khi áp vào production.

Cập nhật gần nhất: 14/11/2026.

## Thu mua — Tiền VC theo Đơn giá cont quy đổi (16/11/2026)

- Đơn giá cont quy đổi = Đơn giá cont − tổng Phụ phí của các mã trong cont.
- Tiền VC mã = m³ xếp của mã × (Đơn giá cont quy đổi / m³ mẫu số); m³ mẫu số là m³ giả định nếu đã nhập, nếu trống dùng tổng m³ xếp.
- NET cộng Tiền VC mã và Phụ phí riêng. API xuất và projection dùng chung phép tính để giá lưu trong bảng Đặt hàng khớp chỉ số cont.
- Sửa hàng loạt khóa theo lô và ghi bằng câu lệnh set-based; giữ kết quả xung đột/không hợp lệ theo từng mã và một audit cho cả thao tác.

Cập nhật gần nhất: 16/11/2026.

22/11/2026 — Thu mua: xóa cont đồng thời xóa mềm các mã gán vào cont khỏi bảng hoạt động. Mã còn trong thùng rác để khôi phục riêng; khôi phục cont không tự khôi phục mã.

Cập nhật gần nhất: 22/11/2026.

## Thu mua — Tỉ giá mã mặc định (26/11/2026)

Nếu cột Tỉ giá của một mã trống hoặc chưa có giá trị, hệ thống dùng `3900` cho tính toán và thể hiện giá trị đó trên bảng/xuất file. Quy tắc áp dụng nhất quán cho thêm mã, import mới/cập nhật, lưu sửa một ô và sửa hàng loạt; tỉ giá người dùng nhập được giữ nguyên. Số `0` vẫn không hợp lệ. Migration `0145` backfill dòng cũ còn NULL và cập nhật projection NET.

Cập nhật gần nhất: 26/11/2026.


## FR-PRODUCT-VAT-STOCK (26/11/2026)

Mục 1 tab Hàng hóa hiển thị Tồn VAT thực (Gộp VAT I) và Tồn VAT có bán (O) theo thứ tự sau Có bán SG. Cột O đã trừ đơn nháp giữ chỗ, web không trừ lần nữa. Mã được khớp theo thứ tự hiện có của ORDER VAT, gộp từng mã VAT duy nhất qua các công ty. Bấm số xem công ty/mã VAT/I/O; hỗ trợ sắp xếp toàn tập trước phân trang, chọn cột, xuất Excel/HTML với thời điểm dữ liệu. Giữ số 0/số âm, chưa biết hoặc không khớp hiển thị dấu gạch.

NFR: mọi chức năng VAT dùng snapshot PostgreSQL chung do worker hiện có làm mới 5 phút; mở/xem/tìm/sắp xếp/xuất không gọi Sheets. Request được giới hạn theo workbook và chia sẻ metadata; cập nhật thủ công coalesce/cooldown 60 giây và không vượt backoff. Lỗi giữ bản trước; cảnh báo cũ sau 5 phút hoặc lỗi; quá 6 giờ ngừng sử dụng tồn VAT. Công bố nguyên tử sau kiểm tra công thức/số/sụt dòng, bảo toàn thuật toán Nháp VAT và quyền các API hiện có. Giao diện dùng table-controls, hỗ trợ Light/Dark và màn hình nhỏ.

Cập nhật gần nhất: 26/11/2026.
### Quản lý tài sản — 30/11/2026

- `GET /api/hr/assets` tìm kiếm/phân trang theo mã, tên, serial, nhân sự; `GET /api/hr/assets/:code` đọc hồ sơ và 50 sự kiện mới nhất; `GET /api/hr/assets/:code/events` phân trang sự kiện cũ.
- Quản lý được cấp `hr.assets.manage` tạo/sửa và chuyển trạng thái, bàn giao/chuyển giao/thu hồi, đưa vào thùng rác/khôi phục. Chỉ đưa máy đã thu hồi vào thùng rác. Mọi ghi nhận có `expectedVersion`; xung đột trả 409, không ghi đè thay đổi mới.
- Mã máy không đổi, không xóa cứng thiết bị. Nhật ký sự kiện không được UPDATE/DELETE. Thông báo chuông tới tài khoản liên kết nhân sự được ghi trong cùng giao dịch với lịch sử bàn giao.
- Trang chính là bảng nhân sự toàn chiều ngang, cột nhân sự đứng đầu, ngay sau là máy tính/điện thoại/SIM với từng mã thiết bị có thể bấm (nhiều mã cùng loại nằm trong một ô). Bấm mã tải lịch sử luân chuyển của đúng thiết bị; không mở hộp nhân sự trước. Tài khoản mỗi loại hiển thị trực tiếp trong cột thường, mật khẩu chỉ hiện mặt nạ. Tìm/lọc theo người, bộ phận, mã máy, tài khoản, cơ sở, trạng thái và số thiết bị. Chọn người mở hồ sơ để quản lý thiết bị và tài khoản. Danh mục thiết bị/thùng rác là màn hình phụ. Chỉ tải lịch sử khi bấm mã máy, không gọi Google Sheets.
- `GET /api/hr/assets/people/:id/accounts` trả tối đa một tài khoản mỗi loại iCloud/Telegram/Zalo/Email/Facebook nhờ khóa `(employee_id, kind)`. `PUT` tạo/sửa với `expectedVersion`; `DELETE` xóa bản ghi nhưng giữ sự kiện lịch sử; người đang giữ thiết bị thay đổi không làm đổi tài khoản. Điện thoại/SIM chỉ có IMEI/chủ SIM; máy tính chỉ thêm tên máy ngoài các trường chung. Mật khẩu tài khoản nhân sự lưu mã hóa AES-256-GCM bằng `HR_ASSET_SECRET_KEY`. Quyền `hr.assets.secrets` dành riêng cho Quản lý; mỗi lần xem có nhật ký không chứa giá trị bí mật.
- `POST /api/hr/assets/import` nhận workbook Excel đúng mẫu, tối đa 10 MB. Mặc định trả tổng hợp xem trước; `?apply=1` ghi dữ liệu insert-only trong transaction. Tài khoản trong dòng được gắn cho cả người cầm chính và người cầm tạm; mật khẩu được mã hóa. Nhân sự khớp theo tên chuẩn hóa chính xác; không khớp, trùng mã và xung đột tài khoản không bị tự gán/ghi đè. Quyền yêu cầu cả `hr.assets.manage` và `hr.assets.secrets`. Nhập dữ liệu lịch sử không phát thông báo bàn giao.

## 05/12/2026 — Chuẩn bị bàn giao VAT sang ViVu (chưa triển khai)

`VAT_SHEETS_SYNC_ENABLED` mặc định true ở TKS; false dừng riêng poller VAT và force refresh, giữ bản lưu cũ có tuổi/stale. `VAT_REQUEST_READ_ONLY=true` chặn API/service/import ORDER VAT bằng `VAT_MOVED`; `VIVU_VAT_URL` là origin HTTPS cho link 3 màn. `/api/vat-handoff` trả trạng thái cho người đã đăng nhập; không redirect POST. Không đổi schema hoặc dừng job khác. Phải áp cờ trên mọi runtime, drain I/O/ghi trước khi bật ViVu; chưa thực hiện bước này. Giữ dữ liệu để rollback, không tự bật ghi TKS sau khi ViVu nhận yêu cầu mới. Báo cáo/diễn tập ở repo ViVu `docs/superpowers/plans/2026-12-05-vat-handoff-verification.md`.

Cập nhật gần nhất: 05/12/2026.
