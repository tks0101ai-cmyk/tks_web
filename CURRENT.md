# CURRENT — Trạng thái dự án
> 21/11/2026 — **Rà luồng Báo cáo hàng hóa:** worker dùng chung repo/nhánh main với web; entry `server/worker.js` → `server/jobs.js` → `server/kiotvietSync/scheduler.js`. Báo cáo chính đọc `product_report`/`product_report_state`, cập nhật bởi `productReportIncremental.js`; mục Khách hàng theo sản phẩm đọc `product_report_customers`, khác bảng snapshot `product_90d_report`. Phân biệt lỗi job đồng bộ với lỗi tải dữ liệu/cache phía web; cần đối chiếu mã hàng và cột cụ thể để xác định trường hợp số liệu lệch. Chưa chỉnh mã hoặc ENV trong lượt rà soát này.
> 21/11/2026 — **Hoàn tất kiểm tra cấu hình web/worker và bộ lọc đơn:** đánh giá biến môi trường theo vai trò từng tiến trình; `worker.js` gọi `startBackgroundJobs()` trực tiếp. Tra cứu mã đơn dùng chế độ Theo mã. Kết quả vận hành chi tiết đã báo trực tiếp người dùng; không thay đổi ENV/schema trong lượt kiểm tra. Bản sửa phòng ngừa đọc chồng 5 phút và log lỗi polling `32b5163a` đã triển khai web/worker; 42/42 test trực tiếp và hồi quy liên quan đạt, graphify đã cập nhật.
> 17/11/2026 — **Đơn hủy trên KiotViet vẫn hiện "Phiếu tạm" ở Vòng đời (nhánh `work/purchase-20261117`, chưa merge, không migration):** đồng bộ orders chỉ upsert theo `lastModifiedFrom` và không có đường xử lý hủy/xóa, nên đơn bị hủy không bao giờ quay lại danh sách. Thêm `server/kiotvietSync/reconcileOpenOrders.js` hỏi thẳng từng đơn chưa kết thúc qua `GET /orders/{id}` (nhịp 30 phút trong scheduler); đơn trả 404 chỉ đếm và nêu tên, không suy ra là đã hủy. **Việc tiếp theo:** chạy thật với credential KiotViet để xác nhận đường detail trả về đơn đã hủy — `.env` hiện rỗng toàn bộ `KIOTVIET_*` nên chưa probe được.

> 10/11/2026 — **Bộ canh event loop (PR #70 đã merge/deploy, không migration):** `server/lib/loopStallWatch.js` ghi request đang chạy và vừa xong khi event loop đứng ≥ `LOOP_STALL_WARN_MS` (mặc định 1000 ms, `0` tắt; bỏ qua SSE). Kiểm chứng 9 test mới và thử server thật. **Việc tiếp theo:** rà log `[loop-stall]` sau một ngày để xác định request gây khối 1–12 s.
> 10/11/2026 — **Thu mua: đồng bộ lưới (đã có trên main, commit `a4748410`):** gộp polling/revision, giữ nháp và vùng chọn, copy/paste/fill/undo trong session; kiểm thử cục bộ 288/288 và kiểm tra hai phiên IAB dữ liệu giả lập. Báo cáo `docs/04-planning/purchase-grid-sync-20261110-test-report.md`. Chưa xác minh UI trên production.

> 10/11/2026 — **Dự kiến hàng về: tên SP dự phòng cho mã ngừng kinh doanh (PR #71 đã merge vào main, commit `a7c2d58d`; chưa xác minh production):** `product_container_expected.product_name` trước chỉ lấy từ `product_report` (bảng này chỉ giữ mã ĐANG kinh doanh ở ít nhất một cơ sở, migration 0055) nên mã ngừng kinh doanh (`products.is_active=false` cả hai cơ sở) luôn ra tên rỗng dù vẫn còn dòng hàng trong sheet CONT — không phải bị chặn tìm theo MÃ (mã vẫn tìm ra bình thường, không có is_active ở bất kỳ bước đồng bộ/API nào), mà tên rỗng khiến sale khó nhận diện đúng hàng khi chỉ biết tên. Sửa `expectedRefresh.js` (`STAGE_SQL`): thêm `LEFT JOIN` dự phòng sang `products` (bảng gốc KiotViet, còn cả mã không hoạt động) theo `lower(btrim(mã))`, `min(name)`; ưu tiên `product_report` trước, không có mới lấy `products`, không có ở cả hai thì vẫn `''` như cũ. Không đổi cột/bảng/quyền/cách tính version. Test fixture `expectedRefresh.test.js` thêm migration `0001_core_master_data.sql` (bảng `products`) + 1 ca mới xác nhận mã ngừng kinh doanh lấy đúng tên; 13/13 test file này và 84/84 toàn bộ `productContainers/*.test.js` đạt. Đã đồng bộ `server/db/SCHEMA.md`. Chưa commit/deploy; chưa kiểm trên trình duyệt thật/DB production.
>
> 10/11/2026 — **Nghiên cứu Kiểm kê → Thu mua (chỉ đọc mã, không sửa chức năng):** báo cáo docs/04-planning/stocktake-purchase-lessons-20261110.md. Đã kiểm tra SSE/throttle/visibility, expected/version, editor, copy/paste/fill/undo, queue và singleflight; nhóm test nghiên cứu115/115 đạt. Ưu tiên đề xuất Thu mua: gộp tải + tabẩn, tách danh mục NV khỏi đường tải bảng, revision snapshot thống nhất, giữ vùng chọn theo rowKey/id, tái sử dụng TSV/editor; giữ drafts/outbox/idempotency và đối chiếu của Thu mua. Không sao chép auto-save/undo ghi DB hoặc bus nội bộ Kiểm kê. Chưa triển khai đề xuất, chưa kiểm production.

File này chỉ trả lời 2 câu: **đang dở gì** và **việc tiếp theo là gì**. Lịch sử chi tiết nằm trong mô tả PR / commit, không chép vào đây.

Lịch sử cũ (đến 10/11/2026): [docs/archive/CURRENT-den-2026-11-10.md](docs/archive/CURRENT-den-2026-11-10.md).

## Cách ghi

- Mỗi việc **1 dòng**: `- [ ] DD/MM — <việc> (nhánh/PR, migration nếu có) — <bước tiếp theo>`.
- Thêm dòng mới vào **cuối** mục tương ứng. Không chèn đoạn dài lên đầu file.
- Xong việc thì **xóa dòng** (git log/PR đã lưu lịch sử), không đánh `[x]` rồi để lại.
- Chi tiết (số liệu, lệnh chạy, kết quả test) để trong mô tả PR hoặc `docs/`, ở đây chỉ dẫn link.
- `.gitattributes` đặt `CURRENT.md merge=union`: merge trên máy (`git merge origin/main`) sẽ giữ dòng của cả hai phía thay vì báo conflict. Sau merge nên liếc lại xem có dòng trùng không.

## Đang dở / chờ

- [ ] 26/11 — Thu mua: để trống Giá tệ/Tỉ giá thì các công thức phụ thuộc để trống; chỉnh trường khác không ghi đè hai ô (migration 0147 gỡ default, cho phép fx_rate NULL) — review, triển khai rồi xác nhận import, chỉnh sửa và projection; chưa áp production.
- [ ] 26/11 — Thu mua: giảm độ trễ cập nhật chỉ số cont bằng cache delta từ audit và bỏ lượt tải lại sau lần sửa thường (không migration; PostgreSQL vẫn canonical) — đã push main; cần deploy và xác minh nhiều cont/vùng, phiên đồng thời trên production.
- [ ] 26/11 — Thu mua: Ctrl+Z của lần tự lưu đổi ô được hoàn tác ngay trên giao diện, đồng bộ DB nền theo operationId — đã push main; cần deploy và xác minh xung đột/reconnect trên UI production.

- [ ] 22/11 — Thu mua: import nhãn `Chờ`, `Chờ <vùng>` và `Chờ xếp <vùng>` vào đúng nhóm chờ ảo — deploy web rồi xác nhận file import không tạo cont vật lý.

- [ ] 20/11 — Thu mua: cho phép lưu đồng thời các trường cont khác nhau và chỉ báo xung đột khi cùng trường bị sửa; chưa kiểm thử hoặc deploy.
- [ ] 18/11 — Thu mua: import snapshot tự tạo vùng/cont mới đã sửa cục bộ (không migration) — chạy kiểm thử import liên quan, review rồi deploy web; chưa áp dụng lên hệ thống thật.
- [ ] 18/11 — Thu mua: import snapshot tự tạo vùng/cont mới + preview snapshot cũ có xác nhận, giữ nguyên dòng ngoài file (cục bộ, không migration) — chưa chạy test; review rồi deploy web, chưa áp dụng hệ thống thật.

- [ ] 15/11 — Thu mua: xử lý 409 snapshot confirm do Mã dòng tái sử dụng trùng bản lưu trữ; regression test mô phỏng `D00556`/`D00561` — push/deploy rồi tạo preview mới và xác nhận lại.
- [ ] 16/11 — Thu mua: outbox `0134` tách lưu canonical khỏi chiếu read model; deploy web + worker, xác nhận migration/queue trên production và đo p50/p95 thời gian lưu cùng độ trễ chiếu.

> Rà ngày 10/11/2026: web `tokosi` và worker đều đang chạy `main` mới nhất (`d5e9ceb8`); mọi migration trong repo (đến `0120`) đã áp DB thật. Các việc cũ đã xong được xóa, xem file lưu trữ nếu cần chi tiết.

- [ ] 10/11 — Nhân sự: sửa hồ sơ trùng số sổ bảo hiểm báo 500 (nhánh `fix/hr-employee-insurance-duplicate`, không migration) — merge + deploy, rồi rà `hr_employees` xem còn số bảo hiểm trùng nào do import cũ để lại
- [ ] 10/11 — Bộ canh event loop (PR #70, đã deploy 10/11) — 11/11 lọc log `[loop-stall]` trên Render để tìm request gây khối 1–12 s
- [ ] 10/11 — Nhân sự: sửa hồ sơ trùng số sổ bảo hiểm báo 500 (PR #74 đã merge, không migration) — xác minh deploy rồi rà `hr_employees` xem còn số bảo hiểm trùng nào do import cũ để lại
- [ ] 10/11 — Vòng đời đơn hàng: đo lại thời gian tải 14–16h; > 2 s thì làm cache `latestStatuses`
- [ ] 09/11 — Ổn định web, phần còn lại (kế hoạch ở nhánh local `docs/web-stability-singapore`, chưa push): đo RAM worker 3 đêm; tạo web service Singapore + chuyển tên miền (web hiện vẫn ở Oregon, DB ở Singapore)
- [ ] 05–10/11 — Rà trạng thái PR còn tồn: #47 (bảng Thu mua bị đẩy xuống), #41 (bộ lọc facet = 0 ở Vòng đời)
- [ ] 30/10 — Bảng cũ `stock_location_lines` (15.302 dòng) và 2 dòng `stock_locations_hn/sg` trong `sheet_snapshot_sync` không còn dùng (ngừng đồng bộ từ 30/10) — quyết định viết migration DROP
- [ ] 10/11 — Xuất kho Excel (`POST /stock-positions/stock-out`) cho xuất khi Đang bốc + cho xuất âm, `planStockOut` (không migration) — deploy rồi thử file có mã đang bốc và mã vượt tồn trên VT thật
- [ ] 19/10 — Quản lý rà soát 3 tài khoản sau vá phân quyền (danh sách trong file lưu trữ, mục 3)
- [ ] 10/11 — Nguồn 3 trang VAT đổi sang file trung gian "cúc cu test" (nhánh `claude/brainstorm-error-cause-fix-bb0ebf`) — merge + deploy; sau đó cân nhắc lưu bản đọc tốt gần nhất vào Postgres để deploy không mất cache
- [ ] 12/11 — 3 trang VAT đọc file gốc VAT TKS làm dự phòng khi tab trung gian lỗi `#REF!` (nhánh `claude/sheet-ref-error-3eeb99`, không migration) — merge + deploy

- [ ] 11/11 — Vị trí hàng cho xác nhận bốc âm, đổi tên vị trí đồng bộ đơn chỉ định và đối soát đơn Kiot hoàn thành (không migration) — deploy web/worker rồi kiểm số đơn chuyển và số còn lỗi đối soát
- [ ] 14/11 — Hiệu năng đợt 6: 3 trang VAT không chờ Google Sheets + xuất Excel Dự kiến hàng về chạy worker (nhánh `claude/funny-volta-vity7t`, không migration; đợt 5 PR #84 đã deploy 13/11) — merge + deploy ngoài giờ cao điểm; người quản lý sheet sửa tab `#REF!` của file "cúc cu test"; sau đó so `[timing]` `/api/vat-*` và `[loop-stall]`
- [ ] 12/11 — Thu mua: endpoint delta + client đồng bộ sau SSE/revision/lưu, giữ version/draft và reset fallback (không migration) — kiểm nhiều tab/reconnect, deploy rồi đo p50/p95 và payload production; xem [kế hoạch](docs/superpowers/plans/2026-11-12-purchase-delta-sync.md)
- [ ] 12/11 — Thu mua: import Excel snapshot đã push `main` (`725e73d5`) và Render đã phục vụ JS mới — người dùng thử workbook thật và đồng bộ giữa 2 phiên; xem [kế hoạch](docs/superpowers/plans/2026-11-12-purchase-excel-snapshot-import.md)
- [ ] 13/11 — Thu mua: phím tắt `Ctrl+Enter` và `Ctrl+Shift+Mũi tên` đã triển khai cục bộ nhưng vòng review cuối chặn vì chọn chữ do điều hướng bị nhầm là đang sửa — cần phân biệt selection do grid tạo với selection người dùng tạo; xem [báo cáo](.superpowers/sdd/2026-11-12-purchase-excel-fast-shortcuts/task-1-report.md)
- [ ] 13/11 — Thu mua: Mã dòng tái sử dụng đã triển khai cục bộ trên `main` và cập nhật docs; `npm test`/review có ghi nhận trong kế hoạch — kiểm backfill và toàn bộ split family trên staging/copy, sau đó người vận hành áp migration 0125 trước deploy; migration chưa áp staging/production, chưa deploy
- [ ] 13/11 — Phiên đăng nhập trượt 7 ngày (nhánh `claude/extend-session-timeout-63d7e1`, không migration) — merge + deploy, xóa biến `JWT_EXPIRES_IN` trên Render (web + worker) nếu có
- [ ] 11/11 — Vòng đời: trạng thái không theo kịp Google Sheet — sửa dòng trùng mã lấy dòng tiến xa nhất + Sheets lỗi dùng bản đọc gần nhất (nhánh `claude/practical-ride-ucgwap`, không migration) — merge + deploy; cần 1–2 mã đơn còn lệch để đối chiếu nếu vẫn sai

- [ ] 04/12 — Chuyển đồng bộ Sheets VAT và ORDER VAT sang ViVu (chỉ kế hoạch, không webhook): xem `D:\vivu_web\docs\superpowers\plans\2026-12-04-vat-tks-to-vivu-handoff.md` — session sau triển khai/diễn tập, cutover dừng riêng job VAT và khóa ghi ORDER VAT TKS; chưa đổi production.

## Chỉ người vận hành làm được

- Deploy Render; nhập biến môi trường/token (AI không được nhập token).
- Áp migration lên DB thật: `npm run db:migrate` ngoài giờ cao điểm.

- [ ] 12/11 — Lịch sử công nợ: hai lần sửa trạng thái liên tiếp của 1 khách chạy song song làm dòng phạt đã chốt lệch trạng thái thật (đã vá bằng khóa advisory trong `saveHistoricalStatus`, chưa commit/deploy) — deploy rồi chạy `node server/debtSchedule/debtHistoryRepair.js` (dry-run) → `--apply` để sửa 19 dòng phạt + 15 số phiên lệch (−475.000đ)
- [ ] 13/11 — Nháp VAT: tài khoản VIB QUÂN số `044345` (6 số, ngắn bất thường) — hỏi người phụ trách; sai thì sửa `server/vatDraft/vatDraftConfig.js`

---
Cập nhật: 16/11/2026
- [ ] 14/11 — Thu mua: tách tổng chi phí cont khỏi VC/m³, cho phụ phí % âm/dương; thêm Đơn giá quy đổi, ghi chú cont, danh mục/lọc vùng và cont chờ xếp theo vùng (migrations `0127`–`0130`) — kiểm thử liên quan, xác minh staging rồi người vận hành áp migration/deploy
- [ ] 16/11 — Thu mua: Nhật ký phiên bản kiểu Google Sheets (migration `0136` chỉ thêm index, chưa commit/deploy) — giao diện và API đã có khôi phục phiên bản; xác minh service/route 129/129 và test UI khôi phục riêng đạt; cần review diff rồi người vận hành áp migration/deploy
- [ ] 16/11 — Thu mua: `purchaseOrdersLive.test.js` hiện 30/79 lỗi (49 đạt; trước phần sửa quyền fixture là 54/78 lỗi trên `c66a3cc5`) — lỗi còn lại chủ yếu là test dùng selector/kỳ vọng UI cũ, cùng một số lỗi giao diện/định dạng cần phân loại; chưa hoàn tất dọn bộ test

- [ ] 17/11 — Thu mua: sửa xuất Chỉ số cont sang XLSX để giữ Unicode, kiểu số/ngày và độ rộng cột (không migration) — deploy web rồi tải lại file trong Excel thực tế.

- [ ] 17/11 — Thu mua: cấu hình hàng Chờ xếp dạng nhóm ảo trong purchase_settings (migration 0137), thao tác ô cước/m³ giả định/tỉ giá và cùng tính NET theo công thức cont; xác minh migration và sửa/xóa cước trên staging, deploy rồi kiểm tra Chờ xếp không tác động cont thật.

- [ ] 17/11 — VPS `159.195.8.95` chạy `tokosi-dash-web/worker` (cổng 3100, `deploy/`, tự cập nhật bằng cron) — mở ra ngoài bằng HTTPS (cookie `secure`; 80/443 do Docker `production-web-1` giữ); tắt job nền trên Render nếu chuyển hẳn (đang chạy trùng, cùng DB); `deploy/` chưa commit

- [ ] 21/11 — Dự kiến hàng về: sheet CONT (cả 7 tab) chèn thêm cột G "VAT: ghi chú" (chỉ nhập tay, không đọc vào hệ thống), làm lệch mọi cột từ G trở đi — sửa `productContainers/parser.js` (+1 index từ otherNote đến vietnamPrice, O→P cho quantity) và `sync.js` (đọc `A:Y` thay `A:X`); test `productContainers/*` 91/91 đạt, không migration — review rồi deploy web; chưa xác minh dữ liệu đọc đúng trên sheet thật sau khi deploy.


Cập nhật gần nhất: 21/11/2026.
> 22/11/2026 — **Thu mua: xóa cont kéo theo xóa mềm mã đang gán** — đã sửa service/UI và cập nhật tài liệu; chưa chạy kiểm thử, chưa push/deploy. Cần kiểm khi có yêu cầu xác minh hoặc trước phát hành.

- [ ] 26/11 — Tồn VAT: PR #91 đã merge; migration `0146` đã áp DB TOKOSI lúc 13:22, worker công bố snapshot lúc 13:23 VN, ba bộ đọc dùng cùng bản mới; [bàn giao](docs/superpowers/plans/2026-11-25-vat-stock.md) — xác nhận hiển thị hai cột VAT trên web production.

- [ ] 26/11 — Thu mua: thêm cột “Mã đơn” dạng text tự do cạnh “TỔNG TỆ” (migration `0148`) — áp migration và deploy web rồi xác nhận sửa, import, xuất snapshot.

- [ ] 01/12 — Quản lý tài sản: nhập workbook `TÀI KHOẢN HÀ NỘI.xlsx` qua xem trước; đẩy API/UI lên main, đối chiếu mục trùng/không khớp, rồi nhập các dòng an toàn và xác minh trên web.

Cập nhật gần nhất: 01/12/2026.
Cập nhật gần nhất: 26/11/2026.

Cập nhật tài liệu gần nhất: 04/12/2026.

- [x] 05/12 — VAT đã chuyển sang ViVu (https://vivu.click): Render + VPS đặt `VAT_SHEETS_SYNC_ENABLED=false`, `VAT_REQUEST_READ_ONLY=true`, `VAT_REQUEST_NOTIFY_ENABLED=false` (tokosi), `VIVU_VAT_URL`; ba trang VAT hiện thông báo đã chuyển. KHÔNG bật lại; chi tiết ở ViVu `apps/api/CURRENT.md`.
