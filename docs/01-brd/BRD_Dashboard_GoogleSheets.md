# TÀI LIỆU YÊU CẦU NGHIỆP VỤ

26/10/2026 — **Trải nghiệm bảng dữ liệu:** người dùng sắp xếp được các cột đang nhập/chọn thông tin theo giá trị hiện tại, gồm số, ngày và ghi chú; tiêu đề cột căn giữa thống nhất, giữ căn nội dung ô. Bấm tiêu đề lần lượt tăng dần, giảm dần rồi về thứ tự ban đầu.

23/10/2026 — Kiểm tra giá bán (Invoice Price Audit) đã hoàn thiện và push 2 remote GitHub (`origin`, `tks_web`): chuẩn hóa danh sách 10 khách bao cước HN sang tên KiotViet mới (giữ dấu), đọc bậc giá theo chiếc (`CT`, `lẻ`) trực tiếp, khóa 4 mức giá Vừa - Lớn - VIP - Cắt lỗ, email 'mới' tính khách Lớn. Gộp PR #16 (Vat Draft paste codes) và PR #17 (Vat Request no hscroll).

22/10/2026 — Quản lý bổ sung Số bảo hiểm qua Excel xuất từ Danh sách nhân sự và nhập lại theo ID nhân sự; chỉ trường bảo hiểm được cập nhật.

*(Business Requirements Document – BRD)*

**HỆ THỐNG DASHBOARD NỘI BỘ — TOKOSI**

| **Thông tin**     | **Nội dung**                                                        |
|-------------------|---------------------------------------------------------------------|
| Tên dự án         | Hệ thống Dashboard nội bộ TOKOSI (KiotViet → Supabase PostgreSQL → Web; Google Sheets bổ trợ) |
| Phiên bản         | 2.3                                                                 |
| Ngày tạo          | 27/07/2026                                                          |
| Ngày cập nhật     | 31/10/2026                                                          |
| Đối tượng sử dụng | Ban lãnh đạo, nhân viên nội bộ công ty                              |
| Trạng thái        | Nội dung nền rà soát tại HEAD `11751c4` (05/10); bổ sung Sổ quỹ đã kiểm chứng cục bộ 06/10, migration `0033` và deploy production còn chờ. |

> **Ghi chú phiên bản 2.2 (05/10/2026):** rà soát lại toàn bộ theo code. Loại các nội dung đã lỗi thời: tab `Trả NCC` đọc từ Google Sheets (nay upload Excel vào Postgres), tab Nhà cung cấp và KPI nhà cung cấp/nhập hàng (đã gỡ), bộ lọc 7/30/90 ngày và tự làm mới 10 phút (nay bộ lọc Từ–Đến theo từng bảng và cập nhật bằng SSE), đăng nhập theo tab `Users`, Khách tự đăng ký (nay khóa), workbook HR (không còn đọc). Bổ sung Vị trí hàng, Vòng đời đơn hàng hợp nhất đơn KiotViet, quản lý ID Telegram và phân quyền theo tính năng.

> **Bổ sung 12/10/2026:** Vòng đời đơn hàng theo 5 luồng (giao xe HN/SG, khách/ship lấy tại kho HN/SG, Bắc-Nam) với 6 cảnh báo có tên tự mất khi xử lý xong: Kế toán sót đơn, Lái xe chưa chụp đơn, Lái xe quên chụp, Chưa nhận đơn quá 6 giờ, Khách/Ship chưa lấy, Chưa chụp bill tàu.

# 1. Giới thiệu

## Bổ sung nghiệp vụ 15/10/2026 — Hàng dự kiến

Sale cần biết số hàng đặt theo mã đang Chưa bốc/Đã bốc và chi tiết từng CONT trong Báo cáo hàng hóa của Tổng quan. Nguồn bổ trợ là workbook TKS2 ĐẶT CONT, chỉ đọc 7 sheet YIWU, VK-DUNG, HÀ BẮC, SD, GDONG, KHÁC, CONT TKS1 mỗi 10 phút (từ 16/10/2026), độc lập đồng bộ KiotViet và doanh số chốt đêm.

- Giữ danh mục mã đang kinh doanh hiện hành. Cột Chưa bốc cộng O của CONT trạng thái 1/2, Đã bốc cộng O của trạng thái 3; không tính 4/5 vào tổng. Tổng chung công ty, trước Tồn HN/SG, đồng nhất web và xuất Excel/HTML. Không có hàng = 0 khi đã có snapshot; chưa có dữ liệu = —.
- *(Cập nhật 21/10/2026: phần Hàng dự kiến đã chuyển khỏi hộp "Chi tiết hàng hóa" sang bảng Dự kiến hàng về — bấm dòng xem mọi CONT cùng mã SP; hộp Báo cáo hàng hóa chỉ còn Doanh số theo khách.)* Hộp chi tiết đồng thời có Doanh số theo khách và Hàng dự kiến. Sale và các nhân viên có quyền báo cáo xem từng dòng CONT trạng thái 1–5: tên CONT, trạng thái, ngày về nếu có, màu, ghi chú sale, số lượng. Không lọc theo người đặt/team, không gộp dòng nguồn. Người có quyền đầy đủ thấy ngay trạng thái 1–5 và thêm người đặt, ngày lên list, số cái/kiện, số kiện, giá hàng về VN; quyền mặc định Quản lý và có thể cấp/thu hồi từng tài khoản.
- Đọc đủ 7 sheet mới công bố snapshot; lỗi giữ dữ liệu thành công gần nhất và thông báo mốc cập nhật. Lỗi cấu trúc CONT/số lượng bỏ phần lỗi và có cảnh báo cho quyền đầy đủ. Không suy đoán ngày về hoặc cảnh báo trễ; không xuất chi tiết CONT trong đợt này.

Trạng thái triển khai 15/10/2026: migration 0053 đã áp DB dùng chung lúc 16:26 ngày 15/10/2026; đã kiểm chứng nguồn thật và Chrome trên DB PGlite cục bộ, toàn bộ 2.463 kiểm thử đạt, 3 skipped, 0 lỗi; chưa kích hoạt website đang triển khai; chưa push/deploy. [Kế hoạch và prompt](../../tasks/plan-product-report-containers.md).

## 1.1. Mục đích tài liệu

Mô tả các yêu cầu nghiệp vụ của Hệ thống Dashboard nội bộ TOKOSI — website tổng hợp dữ liệu KiotViet (qua Supabase PostgreSQL) và một số Google Sheets bổ trợ, hiển thị KPI, biểu đồ, bảng chi tiết gần thời gian thực để theo dõi và ra quyết định kinh doanh, kèm các phân hệ vận hành nội bộ (công nợ, vòng đời đơn hàng, vị trí hàng, nhân sự/nghỉ phép, tài khoản).

## 1.2. Bối cảnh

TOKOSI là tổng kho sỉ phân phối hàng hóa, vận hành trên **KiotViet** (bán hàng, kho, khách hàng) với hai cơ sở **Hà Nội** và **Sài Gòn**. Dữ liệu KiotViet được đồng bộ tự động vào **Supabase PostgreSQL** bằng engine Node.js `server/kiotvietSync/` (hàng hóa, hóa đơn, đặt hàng, trả hàng, khách hàng, nhập hàng, phiếu đặt hàng nhập, thu chi) cùng các bảng tổng hợp. Ba kỳ công nợ 1/3/7 ngày (**CN1 / CN3 / CN7**) được tính từ database. Google Sheets dùng cho Bảng Công nợ, Vòng đời đơn hàng, Vị trí hàng và Báo cáo Marketing.

Trước đây việc theo dõi số liệu phải làm thủ công trên KiotViet và Google Sheets, mất thời gian tổng hợp và khó thấy xu hướng. Công ty cần một **website tập trung** hiển thị chỉ số quan trọng dưới dạng KPI, biểu đồ, bảng có lọc/tìm/xuất, cập nhật gần thời gian thực, và là nền móng để mở rộng thành nền tảng quản trị vận hành.

## 1.3. Phạm vi tài liệu

Giai đoạn 1 đến hiện tại: Báo cáo tổng hợp (6 tab, gồm Khách hàng — tăng trưởng theo tháng — và Báo cáo Marketing), Quản lý công nợ theo cơ sở, kiểm tra đứt hàng, Vòng đời đơn hàng, Vị trí hàng, Quản lý nhân sự & nghỉ phép (kèm bot Telegram), Quản lý tài khoản & phân quyền, xuất Excel/HTML; cùng định hướng mở rộng dài hạn.

# 2. Mục tiêu dự án

- Dashboard nội bộ kết nối **Supabase PostgreSQL** cho dữ liệu KiotViet và **Google Sheets API** cho Bảng Công nợ, Vòng đời đơn hàng, Vị trí hàng và Báo cáo Marketing.
- Hiển thị KPI vận hành: doanh thu thực tế (đã trừ hàng trả), số hóa đơn, giá trị và số lượng tồn kho, **Tồn có thể bán**, hàng đang vận chuyển, hàng hết, công nợ khách hàng, trả hàng, hàng mới nhập.
- Mỗi bảng/biểu đồ có bộ lọc thời gian **Từ – Đến** riêng, tìm kiếm không dấu, sắp xếp trên toàn bộ dữ liệu đã lọc và phân trang 100 dòng.
- Dữ liệu cập nhật **gần thời gian thực**: engine đồng bộ polling KiotViet (nhóm fast 7 phút, nhóm slow 20 phút), rollup tính lại ngay sau mỗi lượt fast, và trình duyệt tự tải lại tab đang xem khi nhận sự kiện SSE `dashboard-updated`.
- Báo cáo tổng hợp **tải dữ liệu theo từng tab** để phản hồi nhanh; cache hai tầng.
- Mọi ngày giờ ("hôm nay", mốc lọc, `updatedAt`) theo múi giờ **Asia/Ho_Chi_Minh (UTC+7)**, không phụ thuộc múi giờ máy chủ.
- **Xuất Excel/HTML** cho các bảng và báo cáo nghỉ phép/danh sách nhân sự, với tùy chọn trường linh hoạt. Bảng Quản lý công nợ còn cho xuất lại bản chốt 15:00 của 7 ngày gần nhất (mặc định bản mới nhất).
- Ba kỳ công nợ **CN1 / CN3 / CN7** do `customerDebtReportRefresh.js` tính 5 phút/lần vào `customer_debt_activity_periods` để phục vụ cảnh báo "Chưa thu" trên màn hình Quản lý công nợ.
- **Kiểm tra đứt hàng** dựa trên dữ liệu đã đồng bộ và dữ liệu Trả NCC do người dùng tự upload (Excel xuất từ KiotViet).
- **Phân hệ nghỉ phép:** tự gửi trên web từ hồ sơ HR hoạt động hoặc bot nhân viên ngoài repo; người được cấp quyền duyệt theo phòng ban/cơ sở. Web có lịch nghỉ phép.
- **Vòng đời đơn hàng:** xem mọi đơn đặt hàng KiotViet cùng trạng thái vòng đời từ Google Sheet (HN, SG và luồng đơn Bắc-Nam của Kiot Hà Nội, tính như đơn Hà Nội); lọc, sắp xếp, phân trang ở máy chủ.
- **Vị trí hàng:** tra cứu và quản lý vị trí hàng HN/SG (VT Hà Nội / VT Sài Gòn) lưu trong hệ thống; module cũ đọc Google Sheets đã gỡ ngày 30/10/2026.
- **Sổ quỹ:** Quản lý xem số dư tài khoản ngân hàng và Tiền mặt, sổ phiếu thu chi gộp HN/SG, chốt số dư theo sao kê và xuất Excel/HTML. Code đã kiểm chứng cục bộ; cần migration `0033`, đồng bộ danh mục và chốt ban đầu trước khi dùng production. Từ 19/10/2026 trang đọc sổ phiếu qua view cơ sở dữ liệu để tải nhẹ hơn (không đổi nghiệp vụ).
- **Tài khoản và phân quyền theo tính năng** theo vai trò, Quản lý ghi đè từng tài khoản; ID Telegram do Quản lý quản lý.
- Kiến trúc mô-đun, dễ mở rộng theo lộ trình dài hạn.

# 3. Phạm vi dự án

## 3.1. Trong phạm vi (In-scope)

- **Nguồn dữ liệu:**
  - **Supabase PostgreSQL:** toàn bộ dữ liệu KiotViet (nhóm hàng, hàng hóa, hóa đơn + chi tiết + thanh toán, đặt hàng, trả hàng, khách hàng, nhập hàng, phiếu đặt hàng nhập, thu chi), bảng tổng hợp (rollup theo ngày, báo cáo hàng hóa, chi tiết hóa đơn 90 ngày, giá trị tồn kho theo ngày, CN1/CN3/CN7, doanh số tháng đã chốt của Báo cáo kinh doanh), Trả NCC upload, tài khoản `app_users`, nhân sự `hr_employees`, nghỉ phép và liên kết Telegram, trạng thái xử lý công nợ, tài liệu quy định công ty.
  - **Google Sheets:** Bảng Công nợ (`DEBT_MANAGEMENT_SPREADSHEET_ID`, chỉ đọc); Vòng đời đơn hàng (`ORDER_LIFECYCLE_SPREADSHEET_ID`, đọc `DonHang_HN`/`DonHang_SG`, ghi tab `Lịch sử cập nhật`); sheet CÂN ĐO (`STOCK_LOCATIONS_SPREADSHEET_ID` — tên biến di sản, hoặc `SHIPPING_MEASURE_SPREADSHEET_ID`, chỉ đọc); Báo cáo Marketing (ba workbook `MARKETING_*_SPREADSHEET_ID`, chỉ đọc).
- **Báo cáo tổng hợp (6 tab):** Tổng quan (Xu hướng, Kiểm tra đứt hàng), Hàng hóa (Báo cáo hàng hóa, Dự kiến hàng về, Tăng trưởng mã hàng), Hóa đơn (Chi tiết giao dịch), Khách hàng (Báo cáo doanh thu theo khách, Chỉ số tổng quát, Tăng trưởng Sale, Tăng trưởng Khách hàng; trước đây là tab Báo cáo kinh doanh), Quản lý công nợ, Báo cáo Marketing (BC tháng, Check tỷ lệ nhận số, Sao lưu SĐT, Chi phí).
- **Báo cáo kinh doanh:** thay báo cáo tăng trưởng làm tay trên Google Sheets. Doanh số tháng = hóa đơn hoàn thành trừ hàng khách trả, gộp HN + SG, từ T3/2026; sale = nhóm khách hàng trên KiotViet (khách chưa có nhóm gộp vào "Chưa phân nhóm"); tháng đang chạy quy đổi về 30 ngày để so tăng trưởng với tháng trước, kèm trung bình 4 tháng; các tháng đã qua được chốt cứng mỗi ngày mùng 1, Quản lý có thể tính lại và đổi team của từng sale bằng dropdown ngay trên bảng Tăng trưởng Sale. Từ 19/10/2026 doanh số tháng đang chạy được tính sẵn bằng job nền sau mỗi lượt đồng bộ KiotViet (tối đa 10 phút/lần), nên số liệu trễ khoảng 7–14 phút so với KiotViet; dữ liệu quá 30 phút thì báo cáo tính trực tiếp như trước. Không đổi quy tắc tính.
- **Màn hình Quản lý công nợ:** kết hợp Bảng Công nợ, đối chiếu CN1/CN3/CN7 và trạng thái xử lý lưu trong PostgreSQL.
- **Vòng đời đơn hàng, Vị trí hàng, Sổ quỹ (5 nhóm số dư), Quản lý nhân sự (Quy định công ty kèm Phúc lợi, Danh sách nhân sự theo trạng thái làm việc, Nghỉ phép theo lịch làm việc/hạn nộp và đơn cho tài khoản nội bộ), Quản lý tài khoản (Lịch sử chỉnh sửa tài khoản).**
- **Cập nhật dữ liệu dashboard** bằng nút "Làm mới", SSE `dashboard-updated` và tải bù khi quay lại tab trình duyệt.
- **Đồng bộ tự động** KiotViet → Supabase (polling; webhook chỉ lưu thô).
- **Xác thực & phân quyền:** đăng nhập tài khoản trong `app_users` (kể cả Google Sign-In cho tài khoản đã có), phân quyền theo tính năng; tự đăng ký tài khoản mới đang **khóa**.
- **Bot Telegram quản lý nghỉ phép** (mục 5.8).
- **Triển khai trên Render.com**, domain `tokosi.onrender.com`.

## 3.2. Ngoài phạm vi hiện tại (Out-of-scope)

- Ghi dữ liệu ngược lên KiotViet; ghi lên Google Sheets ngoài tab `Lịch sử cập nhật` của Vòng đời đơn hàng và cập nhật Khách mới / Ghi chú của Báo cáo Marketing.
- Bot xin nghỉ của nhân viên (chạy ngoài repo, chỉ ghi/đọc các bảng nền nghỉ phép trong Postgres).
- Tab Nhà cung cấp và KPI nhà cung cấp/nhập hàng (đã gỡ ngày 30/09/2026).
- Toàn bộ các module ở mục 3.3 (POS, Kho đa chi nhánh, Phân tích, AI).
- Xuất báo cáo PDF của toàn dashboard (hiện chỉ có Excel/HTML; tài liệu quy định có "Tải về PDF").

## 3.3. Định hướng mở rộng dài hạn

- **Bán hàng/POS:** tạo đơn bán, quản lý khách hàng, công nợ, in hóa đơn tương đương KiotViet.
- **Kho đa chi nhánh:** nhập/xuất/chuyển kho, kiểm kê, quản lý 5.000–20.000 SKU.
- **Phân tích & phát hiện bất thường:** xu hướng, dự đoán nhập hàng, sai lệch tồn kho/giá.
- **Danh bạ phòng ban:** sơ đồ tổ chức và danh bạ nhân sự.
- **Trợ lý AI:** hỏi-đáp số liệu bằng ngôn ngữ tự nhiên.
- **Định hướng cuối:** thay thế hoàn toàn KiotViet.

# 4. Đối tượng liên quan (Stakeholders)

| **Vai trò**                    | **Mô tả trách nhiệm / nhu cầu**                                                               |
|--------------------------------|-----------------------------------------------------------------------------------------------|
| Ban lãnh đạo / Quản lý         | Theo dõi KPI tổng quan, ra quyết định; duyệt nghỉ phép; quản lý tài khoản, phân quyền, ID Telegram. |
| Trợ lý                         | Xem báo cáo, xuất file, cập nhật trạng thái công nợ.                                          |
| Nhân viên sale / kế toán / kho | Xem báo cáo (sale), tra cứu vòng đời đơn hàng, vị trí hàng, nhân sự theo quyền được cấp.     |
| Người quản trị hệ thống (IT)   | Cấu hình biến môi trường, migration, webhook KiotViet, bot Telegram, Service Account Google.  |
| Đội phát triển (Dev team)      | Xây dựng, kiểm thử, triển khai; giữ tài liệu khớp code.                                       |

# 5. Yêu cầu nghiệp vụ chi tiết

## 5.1. Nguồn dữ liệu & kết nối

- Dữ liệu KiotViet đọc từ **Supabase PostgreSQL**; thông tin kết nối (`SUPABASE_DB_URL`), Service Account Google (`GOOGLE_SERVICE_ACCOUNT_JSON`) và các ID workbook cấu hình qua biến môi trường, không hard-code.
- Google Sheets dùng cho Bảng Công nợ (Viewer), Vòng đời đơn hàng (Editor — để ghi tab Lịch sử), workbook CÂN ĐO và ba workbook Marketing (Viewer). Thiếu ID workbook chỉ tắt tính năng tương ứng (trả 503), không làm sập dashboard.
- Một bảng/nguồn lỗi tạm thời chỉ làm rỗng hoặc cảnh báo phần tương ứng, các phần khác vẫn hiển thị.

## 5.2. KPI tổng quan

| **Nhóm**                  | **KPI**                                                                                          |
|---------------------------|--------------------------------------------------------------------------------------------------|
| Bán hàng hôm nay          | (Đã gỡ 05/10/2026 — không còn KPI "hôm nay"; mọi số liệu bán hàng tính theo kỳ lọc)               |
| Kỳ lọc (Từ – Đến)         | **Doanh thu thực tế** (hóa đơn hoàn thành trừ tiền hàng khách trả lại), số hóa đơn hoàn thành, số hóa đơn hủy, biểu đồ doanh thu theo ngày |
| Hàng hóa                  | Tổng mã hàng, mã đang có hàng, mã hết hàng, giá trị tồn kho (theo giá vốn), Tồn có thể bán, hàng đang vận chuyển |
| Khách hàng                | Tổng khách hàng, số khách có công nợ, tổng công nợ khách hàng                                   |
| Giao dịch (tab Hóa đơn)   | Số giao dịch, doanh thu, giảm giá, thực thu trong kỳ lọc                                         |
| Công nợ (tab riêng)       | Tổng nợ hiện tại, tổng nợ quá hạn, số khách cần xử lý, tỷ lệ nợ quá hạn so với doanh số         |

Chỉ hàng **Đang kinh doanh** được tính; không còn KPI nhà cung cấp/nhập hàng.

## 5.3. Biểu đồ & bảng dữ liệu chi tiết

- **Tổng quan:** biểu đồ doanh thu thực tế theo ngày; biểu đồ cột chồng **Giá trị tồn kho theo ngày** (HN + SG, bản chụp 23:59 mỗi ngày); **Kiểm tra đứt hàng** (nhập Trả NCC, hàng đứt gần đây, kiểm tra 30/90 ngày).
- **Hàng hóa:** Báo cáo hàng hóa gộp hai cơ sở (34 cột theo thứ tự sheet BC CHUNG từ 19/10/2026: tồn thực, có bán, SL bán 30 ngày, số ngày đứt hàng, số ngày bán hết, số đơn 30/90 ngày và tăng trưởng, giá trị có bán và đơn giá từng cơ sở, tổng, số ngày cần đặt, mô tả; cột mới ẩn mặc định, bật bằng "Cột hiển thị"; giá trị có bán và đơn giá chỉ Quản lý/Trợ lý thấy và xuất được; bấm dòng xem doanh số 90 ngày từng khách; từ 21/10/2026 Hàng dự kiến xem ở bảng Dự kiến hàng về) và Tăng trưởng mã hàng theo tháng. Các mục cũ (Cơ cấu tồn kho, Sản phẩm bán chạy, Tất cả mã hàng, Hàng mới nhập, Mã mới tạo) đã gỡ ngày 16/10/2026.
- **Hàng hóa — Dự kiến hàng về (20/10/2026, mục 2 của tab):** nhu cầu xem một chỗ toàn bộ hàng sắp về của mọi cont (trước đây chỉ tra theo từng mã trong hộp chi tiết Báo cáo hàng hóa). Bảng 11 cột (Nguồn, Lịch / Trạng thái, Tên Cont, Mã SP, Tên SP, Màu sắc, Ghi chú sale, Người đặt, Số cái/kiện, Số kiện, Tổng số lượng), lọc theo Nguồn, Cont và Trạng thái, xuất Excel/HTML theo bộ lọc; cột Lịch / Trạng thái là trạng thái + ngày dự kiến về lấy từ dòng nhãn CONT của Google Sheet. Dữ liệu tính sẵn trong DB từ snapshot CONT 10 phút, người xem chỉ đọc. Quyền riêng `reports.products.expected` cho Quản lý, Trợ lý, Nhân viên sale, Kế toán, Nhân viên marketing, Nhân viên mua hàng, Nhân viên kho (không cần quyền Báo cáo hàng hóa); Khách không xem. Ngoài phạm vi: sửa dữ liệu từ dashboard, đồ thị, cảnh báo. **Bổ sung 21/10/2026:** bấm dòng mở hộp chi tiết mọi CONT cùng mã SP kèm tổng số lượng theo từng trạng thái 1–5 (thay mục Hàng dự kiến trong hộp Chi tiết hàng hóa); thêm cột Giá SP (tệ) và Giá hàng về VN chỉ cho người có quyền `reports.overview.containers.full` (Quản lý, Trợ lý) — người này Màu sắc/Ghi chú sale ẩn mặc định, bật bằng "Cột hiển thị"; xuất file chỉ có cột giá khi có quyền; người khác không nhận dữ liệu giá từ máy chủ.
- **Hàng hóa — Dự kiến hàng về, khung tổng hợp theo CONT (24/10/2026):** nhu cầu nhìn nhanh từng cont đang ở trạng thái nào, dự kiến về khi nào mà không phải đọc cả bảng dòng hàng. Đầu mục có 3 chỉ số xếp dọc (Số cont, Số dòng hàng, Tổng số lượng) và bảng Tổng hợp CONT (Tên CONT, Trạng thái, Dự kiến nếu có) lọc theo Trạng thái, mỗi cont một dòng; bảng chi tiết dòng hàng ở ngay bên dưới, vẫn lọc và xuất file như cũ. Dùng lại dữ liệu và quyền sẵn có (`reports.products.expected`), không thay đổi nguồn dữ liệu.
- **Hóa đơn:** bảng Chi tiết giao dịch; bấm một dòng để xem chi tiết hóa đơn (dòng hàng, tổng tiền, thanh toán).
- **Khách hàng:** báo cáo tăng trưởng Sale / Khách hàng / Mã hàng theo tháng (tab Báo cáo kinh doanh cũ). Bảng Top khách theo doanh thu và Chi tiết khách nợ của tab Khách hàng cũ đã gỡ (16/10/2026); công nợ theo khách xem ở tab Công nợ.
- **Công thức Tồn có thể bán** = Tồn thực tế − Đặt hàng Phiếu tạm của khách (không kẹp về 0; không cộng hàng đang vận chuyển).
- **Giá vốn / giá trị tồn tab Hàng hóa:** quyền `reports.products.cost` đã gỡ cùng các mục cũ của tab (Báo cáo hàng hóa không hiển thị giá vốn).
- Mọi bảng có cột **Cơ sở**; cột thời gian sắp xếp theo thời gian thật.

## 5.4. Bộ lọc thời gian

- Mỗi bảng/biểu đồ có bộ lọc **Từ – Đến** riêng; xóa cả hai ô nghĩa là "Tất cả". Mặc định 30 ngày gần nhất (Top khách theo doanh thu: toàn thời gian). Giá trị tồn kho theo ngày chỉ hiển thị ngày có bản chụp, bắt đầu từ 30/09/2026.
- Không còn bộ lọc chung 7/30/90 ngày và không còn thanh tìm kiếm chung đầu tab; mỗi bảng có ô tìm kiếm riêng.
- Ranh giới "hôm nay", các ngày trong kỳ lọc và `updatedAt` theo **Asia/Ho_Chi_Minh (UTC+7)**.

## 5.5. Cập nhật dữ liệu

**Trên dashboard:**
- **Gần thời gian thực:** server phát SSE `dashboard-updated` sau mỗi lượt đồng bộ + rollup; trình duyệt tải lại tab đang xem (chỉ render lại khi dữ liệu thật sự đổi), các tab khác tải lại khi được mở.
- **Thủ công:** nút "Làm mới".
- **Khi quay lại tab:** nếu đã quá 60 giây kể từ lần tải gần nhất thì tải lại ngay và nối lại SSE.

**Đồng bộ nguồn (Node.js Sync Engine):**
- **Polling** là nguồn dữ liệu: nhóm fast (hóa đơn, đơn hàng, tồn kho, phiếu đặt hàng nhập) mỗi 7 phút; nhóm slow (nhóm hàng, hàng hóa, khách hàng, trả hàng, nhập hàng, thu chi) mỗi 20 phút; tồn kho được quét toàn bộ tối đa 10 phút/lần.
- **Webhook KiotViet** (`/api/kiotviet/webhook/<secret>`) hiện chỉ được lưu thô để phân tích, không cập nhật bảng nghiệp vụ.
- **Job tổng hợp:** rollup theo ngày; CN1/CN3/CN7 mỗi 5 phút; Báo cáo hàng hóa và chi tiết hóa đơn 90 ngày tính 1 lần/đêm; giá trị tồn kho chụp lúc 23:59.

## 5.6. Truy cập & bảo mật

- Xác thực bằng JWT cookie, mật khẩu băm bcrypt, khóa đăng nhập 5 phút khi sai 5 lần liên tiếp, khôi phục mật khẩu bằng OTP 6 số (email/SĐT khôi phục).
- Tài khoản, vai trò, quyền riêng và Telegram ID lưu trong PostgreSQL `app_users`.
- **Tự đăng ký tài khoản mới bị khóa từ 03/10/2026**; tài khoản mới do Quản lý tạo (có thể mở lại bằng cấu hình `ALLOW_SELF_REGISTRATION`). Đăng nhập Google chỉ dành cho tài khoản đã có.
- **Phân quyền theo tính năng:** mỗi vai trò có bộ quyền mặc định; Quản lý cấp/rút từng quyền cho từng tài khoản; một số quyền phụ chỉ có hiệu lực khi có quyền gốc (vd các quyền của Vòng đời đơn hàng). Quản lý thường không được thao tác nhạy cảm trên Quản lý khác; chỉ Quản lý cấp cao (admin cứng) giữ đủ quyền.
- **ID Telegram** chỉ Quản lý thêm/sửa được (kể cả hộ nhân viên); hệ thống chống trùng ID giữa tài khoản, liên kết bot và nhân sự.
- **Email và SĐT là định danh** để suy vai trò từ danh sách nhân sự nên không được tự đổi tùy ý (từ 05/10/2026): hồ sơ cá nhân chỉ đổi họ tên và email khôi phục; email/SĐT của tài khoản nhân sự chỉ Quản lý đổi ở trang quản trị (đồng bộ sang danh sách nhân sự); tài khoản thường (Khách, nội bộ không gắn nhân sự) tự đổi email bằng mã OTP gửi tới email mới, có giới hạn số lần gửi/nhập sai. Tài khoản đã gắn một nhân sự không tự chuyển sang nhân sự khác khi email/SĐT thay đổi.
- Dữ liệu nhạy cảm (Service Account, DB URL, JWT secret, KiotViet secret, token Telegram) chỉ ở biến môi trường, không commit; toàn bộ giao tiếp qua HTTPS.

## 5.7. Phạm vi dữ liệu theo cơ sở (Hà Nội / Sài Gòn / Cả hai)

- Mọi dữ liệu nghiệp vụ gắn với một **cơ sở vật lý** (`Hà Nội` hoặc `Sài Gòn`). **Cơ sở chỉ là bộ lọc xem:** mọi tài khoản xem được Hà Nội, Sài Gòn và **`Cả hai`**; cơ sở gán cho tài khoản (để trống = `Cả hai`) chỉ là cơ sở **mặc định** lúc đăng nhập.
- `Cả hai` là **phạm vi xem**, không phải cơ sở thứ ba, và không bao giờ được lưu vào dữ liệu nghiệp vụ.
- **Báo cáo tổng hợp ở `Cả hai`:** KPI và biểu đồ cộng dồn hai cơ sở. Hàng hóa và giao dịch cùng mã ở hai cơ sở là **hai dòng riêng** `(cơ sở, mã)` kèm nhãn Cơ sở; **khách hàng gộp theo tên** (mã khách khác nhau giữa hai cơ sở). Riêng Cơ cấu tồn kho và Báo cáo hàng hóa gộp 1 dòng/mã với cột HN/SG riêng.
- **Tìm kiếm trong bảng & xuất file:** chạy trên dữ liệu đã gộp theo đúng quy tắc của màn hình; file xuất ở `Cả hai` thêm cột `Cơ sở` cho bảng giao dịch và dùng tiền tố tên file `TKS_` thay `HN_`/`SG_`.
- **Quản lý công nợ:** mỗi khách là một dòng gộp theo khóa khách hàng kèm chi tiết từng cơ sở. Đổi trạng thái xử lý ở `Cả hai` ghi cho **cả hai cơ sở trong một giao dịch database**: hoặc cả hai cùng đổi hoặc không có gì đổi; mỗi cơ sở lưu chữ ký cảnh báo của chính nó. File Excel công nợ ở `Cả hai` tách một dòng cho mỗi cơ sở.
- **Nhân sự, Vòng đời đơn hàng, Đứt hàng:** nhân sự/nghỉ phép hiển thị cả hai cơ sở kèm cột và bộ lọc cơ sở; ghi nhận đơn nghỉ ở `Cả hai` lấy cơ sở từ hồ sơ nhân sự, không xác định được thì yêu cầu chọn. Vòng đời đơn hàng gắn nhãn cơ sở cho từng đơn. Kiểm tra đứt hàng ở `Cả hai` quét lần lượt từng cơ sở rồi gộp; một cơ sở lỗi thì cả lần quét báo lỗi.

## 5.8. Bot Telegram riêng cho quản lý nghỉ phép

- Bot chạy cùng máy chủ dashboard, dùng chung đơn PostgreSQL với bot xin nghỉ của nhân viên (ngoài repo). Mọi đơn **Xin nghỉ phép** mới gửi cho quản lý phù hợp, kể cả đơn `Vi phạm`; khi bật hệ thống, gửi bù đơn `Chưa duyệt`/`Vi phạm` chưa gửi. Bản ghi **Tự ý nghỉ (HR ghi nhận)** không gửi qua bot này.
- Người duyệt đang hoạt động, có `hr.leave.manage`, phòng ban được cấp và cơ sở được gán phù hợp với đơn; nhân viên được cấp quyền cũng được duyệt và được tự duyệt. Gửi tất cả người phù hợp, một quyết định thành công chốt phiên bản. Nếu không có người phù hợp, dùng quản trị cao nhất đang hoạt động; thiếu cả dự phòng thì giữ chờ và cảnh báo. Telegram ID/Start chỉ quyết định khả năng giao tin, không quyết định có người duyệt web.
- Người duyệt chọn Phê duyệt hoặc Từ chối. Từ chối mở Mini App tên nhân viên, OK/Hủy, lý do tùy chọn trim tối đa 500 ký tự; initData 15 phút. Phiên reply cũ tiếp tục đến hết hạn.
- Đã duyệt/Từ chối khóa thao tác tiếp trên Telegram; người đủ quyền vẫn đổi được trên web (chuyển về trạng thái chưa kết thúc mở lại Telegram). Các tin đã gửi cập nhật theo quyết định mới; thao tác cũ/trùng/đồng thời không ghi đè quyết định mới hơn.
- Trạng thái đơn nghỉ: `Chưa duyệt`, `Đã duyệt`, `Từ chối`, `Vi phạm` (đã gỡ `Tạm duyệt` ngày 02/10/2026).
- Bot nhân viên tiếp tục nhận đơn và báo kết quả cho nhân viên; bot quản lý không thay đổi quyền sở hữu liên kết Telegram hay phiên xin nghỉ của bot đó.
- Thông báo gần thời gian thực chỉ khi máy chủ chạy liên tục (quét mặc định 5 giây); máy chủ ngủ/tắt thì trì hoãn đến khi chạy lại. Hướng dẫn: [thiết lập bot](../telegram-manager-leave-setup.md).

## 5.9. Vị trí hàng

- **Chỉnh sửa khi xem trước import VT (28/10/2026):** người có quyền sửa có thể thêm/sửa/xóa dữ liệu nhập trực tiếp trước khi xác nhận, gồm cả dòng lỗi, bỏ qua hoặc không đổi. Dòng trùng mã + vị trí được sửa trên từng dữ liệu nguồn để số lượng không bị cộng lại hai lần; khi Thay toàn bộ có thể **Giữ dòng** mà hệ thống dự kiến xóa. Cảnh báo/lỗi được đưa lên đầu; tìm mã/tên/vị trí/ghi chú không dấu, kết hợp bộ lọc cảnh báo và loại thao tác, xem toàn bộ danh sách qua phân trang 100 dòng. Hệ thống kiểm tra lại sau thay đổi, khóa xác nhận khi còn lỗi hoặc chưa kiểm tra thành công; lỗi kết nối giữ bản sửa để thử lại. Chỉ xác nhận mới ghi dữ liệu theo quyền và cơ sở hiện có; không bổ sung migration.

- **Đã gỡ 30/10/2026:** hai tab cũ "Vị trí HN" / "Vị trí SG" (đọc Google Sheets dùng chung, 6 cột, không xuất file, Khách bị chặn) và tài liệu thiết lập `stock-locations-setup.md`. Link/bookmark cũ `/stock-locations` tự chuyển sang trang VT mới; từ nay Vị trí hàng chỉ còn VT Hà Nội / VT Sài Gòn. Bảng dữ liệu cũ trong cơ sở dữ liệu giữ lại chưa xóa, chờ người dùng quyết.
- **Phân quyền (30/10/2026):** xem VT Hà Nội/Sài Gòn và xuất Excel mặc định mở cho **mọi vai trò kể cả Khách**; Quản lý vẫn tắt được từng tài khoản (tắt xem thì xuất/sửa/xóa lịch sử mất theo). Sửa/thêm/xóa/import và xóa lịch sử giữ chỉ Quản lý (hoặc người được cấp), Khách bị cấm. Khách xem được toàn bộ cột (SL KiotViet, giữ chỗ, ghi chú, lịch sử chỉnh sửa kèm tên người sửa) theo phạm vi cơ sở của mình — đây là hành vi hiện tại.
- **VT Hà Nội / VT Sài Gòn (27/10/2026; từ 30/10/2026 là module Vị trí hàng duy nhất):** cơ sở dữ liệu Vị trí hàng trong hệ thống, dữ liệu đầu sao chép một lần từ Vị trí HN/SG rồi ngắt khỏi Google Sheets. Bảng gồm mã hàng, tên hàng (tự tra theo mã từ KiotViet), số lượng kho (tự tính từ ghi chú số thùng), số lượng KiotViet (tồn thực), ghi chú số thùng (tự chuẩn hóa khi lưu; trừ số lượng thì ghi chú tự cập nhật), ngày về (text, có thể trống), vị trí (mỗi dòng một vị trí của một mã), người cập nhật và thời gian cập nhật cuối. Giao diện: tiêu đề/tab/thanh công cụ có icon, cột "Cập nhật" gộp (giờ + người), vị trí dạng nhãn, chọn 50/100/200 dòng mỗi trang, lọc Cảnh báo / Hợp lệ / Tất cả. Bấm vào một dòng để mở hộp chi tiết (SL thùng, SL chiếc, SL KiotViet, vị trí, ngày về, lịch sử của dòng đó, nút Lưu và Xóa). Quản lý sửa trực tiếp trong hộp đó, thêm/xóa dòng, import file 4 cột (mã, ghi chú, ngày về, vị trí) theo hai chế độ (thay toàn bộ / bổ sung thêm), dòng hết hàng tự xóa, mọi thay đổi có lịch sử; người có quyền xuất Excel tải được bảng của cơ sở đang xem và cả Lịch sử cập nhật (theo bộ lọc hành động/từ khóa). Quyền xem/xuất mặc định mọi vai trò, sửa chỉ Quản lý và người được cấp (xem mục phân quyền phía trên); chưa deploy. Từ 28/10/2026: dòng có cảnh báo định dạng có thể đánh dấu **Đã sửa** (giữ mãi tới khi bỏ tay), lượt trừ tồn theo đơn ghi mã đơn làm người sửa, và người được cấp quyền riêng có thể xóa lịch sử theo khoảng ngày (để lại dấu vết); chưa migrate/deploy.

## 5.10. Vòng đời đơn hàng

- Trang liệt kê **mọi đơn đặt hàng KiotViet** của hai cơ sở (Phiếu tạm, Đã xác nhận, Đang giao hàng, Hoàn thành, Đã hủy) ghép với Google Sheet theo (cơ sở, mã đơn) để lấy trạng thái vòng đời (Đơn chưa gửi kế toán → Đã gửi kế toán → Đang được giao → Đã giao thành công → Đã nhận (Tại kho) → Đã nhận (Đi giao xong); thêm Sự cố/Đã hủy qua ghi đè).
- Có Trạng thái KiotViet, Ghi chú, Giá trị đơn và **Giá trị có bán** (đơn Phiếu tạm: Σ min(SL đặt, tồn) × đơn giá); lọc, sắp xếp, phân trang chạy ở máy chủ; bấm dòng xem chi tiết đơn.
- Tra cứu theo mã, Lịch sử cập nhật, Ghi đè trạng thái (mặc định chỉ Quản lý) và Xuất Excel (mặc định chỉ Quản lý, tối đa 20.000 dòng) đều là quyền phụ của quyền Vòng đời đơn hàng. Nhân viên kho, marketing, mua hàng và Khách không có trang này.

## 5.11. Báo cáo Marketing

Tab cấp 2 `/reports/#marketing` giúp Quản lý, Trợ lý và Nhân viên Marketing đọc BC tháng, Check tỷ lệ nhận số, Sao lưu SĐT và Báo cáo chi phí từ ba workbook Google Sheets. Bộ lọc mỗi phần độc lập; ba báo cáo tháng mặc định tháng hiện tại theo giờ Việt Nam, SĐT mặc định toàn bộ các tab CHUẨN. Bấm dòng tổng quan mở khung chi tiết giữa màn hình để tra cứu theo cùng phạm vi và đối chiếu số tổng nguồn với các dòng tìm thấy.

Dữ liệu chỉ đọc, giữ kết quả công thức, không gộp trùng SĐT giữa page, không cộng dòng tổng tháng chi phí với dòng ngày. Tự làm mới mỗi 5 phút khi đang xem; lỗi nguồn giữ dữ liệu cũ và thời điểm cũ. Tuân thủ Design System và giao diện các tab báo cáo hiện có. Không sửa Sheets, xuất file, dựng lịch sử từ THÔ hoặc truy vấn KiotViet. Nghiệm thu đủ nguồn cần Viewer cho service account trên cả ba workbook, gồm workbook SĐT. Xem [cấu hình và nghiệm thu](../marketing-report-setup.md); chưa xác nhận triển khai production.

Từ 19/10/2026 (không đổi nghiệp vụ, chỉ đổi độ tươi/hiệu năng): chi phí ADS được chép từ Google Sheets vào Postgres mỗi 30 phút nên khi bảng đã có dữ liệu, báo cáo Chi phí không còn gọi Google Sheets lúc mở trang (số có thể chậm tới ~30 phút so với sheet; bảng chưa có hoặc quá 3 giờ thì đọc Sheets như cũ); doanh số KiotViet theo tên khách và tổng hợp SĐT Pancake được tính sẵn trong cơ sở dữ liệu, thiếu thì tự dùng cách tính cũ.

## 5.12. Quản lý nhân sự

- **Quy định công ty:** hai tài liệu dựng sẵn (Giờ giấc làm việc, Quy định nghỉ phép) và PDF do Quản lý tải lên; gỡ/khôi phục mặc định; thêm/gỡ tài liệu báo lên chuông thông báo.
- **Danh sách nhân sự:** xem và xuất Excel; là nguồn đối chiếu vai trò theo bộ phận cho tài khoản.
- **Nghỉ phép:** bảng đơn có lọc cơ sở/phòng ban/ngày, phân trang, cảnh báo nghỉ gấp, xuất Excel; Quản lý nhập tay "Tự ý nghỉ" và duyệt/từ chối; lịch nghỉ phép ở thanh header cho mọi trang; thông báo chuông cho đơn mới. Quy tắc nghiệp vụ theo CSNS-NP-01.

# 6. Lợi ích kỳ vọng

- Tiết kiệm thời gian tổng hợp báo cáo thủ công từ KiotViet và Google Sheets.
- Ra quyết định nhanh hơn nhờ số liệu trực quan, cập nhật gần thời gian thực từ Supabase PostgreSQL.
- Chuẩn hóa cách theo dõi số liệu nội bộ, giảm phụ thuộc vào đọc sheet thô.
- Tập trung vận hành (công nợ, vòng đời đơn hàng, vị trí hàng, nghỉ phép) vào một hệ thống có phân quyền rõ ràng.
- Nền tảng kiến trúc dễ mở rộng theo lộ trình dài hạn.

# 7. Giả định & ràng buộc

## 7.1. Giả định

- Supabase PostgreSQL lưu toàn bộ dữ liệu nghiệp vụ với schema trong `server/db/SCHEMA.md`, đã thiết kế đến migration `0044`.
- Service Account Google được cấp Viewer trên workbook CÂN ĐO và ba workbook Marketing, Editor trên workbook Vòng đời đơn hàng.
- Scheduler Node.js hoạt động liên tục (một instance) để dữ liệu được cập nhật gần thời gian thực.
- Bot xin nghỉ của nhân viên vận hành ngoài repo và ghi trực tiếp vào Postgres.
- Số người dùng đồng thời khoảng 10–50 (nội bộ).

## 7.2. Ràng buộc

- Dữ liệu KiotViet phụ thuộc tốc độ polling và hạn mức KiotViet API; webhook không phải nguồn cập nhật.
- Bảng Công nợ, Vòng đời đơn hàng, CÂN ĐO, Báo cáo Marketing phụ thuộc cấu trúc header của Google Sheets; đổi tên tab/cột có thể làm tính năng báo lỗi cấu hình.
- Job nặng chạy một lần/đêm (Báo cáo hàng hóa, chi tiết hóa đơn 90 ngày) nên số liệu hôm nay chỉ xuất hiện ở đêm sau; giao diện ghi rõ mốc.
- Hiệu năng: cache hai tầng, phân trang, tải theo tab; hạn chế IO Postgres (job chỉ ghi dòng thay đổi).

# 8. Tiêu chí nghiệm thu (Acceptance Criteria)

- Dashboard hiển thị đủ KPI, biểu đồ, bảng với dữ liệu đúng từ Supabase PostgreSQL; chỉ tab/mục tài khoản có quyền mới hiện.
- Bộ lọc Từ – Đến của từng bảng đổi dữ liệu đúng khoảng ngày thực tế; "xóa cả hai ô" nghĩa là Tất cả.
- Sau mỗi lượt đồng bộ + rollup, tab đang xem tự cập nhật qua SSE; nút "Làm mới" và quay lại tab ≥ 60 giây tải lại dữ liệu.
- Mốc ngày lọc, chuỗi ngày trên biểu đồ và `updatedAt` thống nhất theo Asia/Ho_Chi_Minh.
- Doanh thu thực tế đã trừ hàng khách trả ở mọi nơi (theo ngày, theo khách, theo hàng hóa, Báo cáo hàng hóa).
- Xuất Excel/HTML các bảng với tùy chọn trường; tối đa 2 file xuất đồng thời.
- Bảng lớn phân trang 100 dòng/trang, tìm/sắp xếp trên toàn bộ dữ liệu đã lọc, cột thời gian sắp theo thời gian thật.
- CN1/CN3/CN7 tính chính xác và lưu trong `customer_debt_activity_periods`; cảnh báo "Chưa thu" đối chiếu đúng.
- Tài khoản chọn `Cả hai` thấy KPI/biểu đồ cộng dồn hai cơ sở, giao dịch trùng mã giữ hai dòng kèm nhãn cơ sở, không có giá trị `Cả hai` nào được ghi vào dữ liệu nghiệp vụ.
- Đổi trạng thái công nợ ở `Cả hai` cập nhật cả hai cơ sở hoặc không đổi gì khi có lỗi.
- Vòng đời đơn hàng hiển thị đủ đơn KiotViet, lọc/phân trang ở máy chủ, quyền phụ gắn đúng quyền gốc.
- Vị trí hàng (VT Hà Nội/Sài Gòn): mọi vai trò kể cả Khách xem và xuất Excel được theo phạm vi cơ sở; chỉ Quản lý (hoặc người được cấp) sửa/import/xóa lịch sử; link cũ `/stock-locations` chuyển sang `/vt-positions/`.
- Tự đăng ký trả `REGISTRATION_DISABLED` khi chưa bật; ID Telegram chỉ Quản lý sửa được và chống trùng.
- Bot quản lý giao đơn đúng cơ sở, loại tài khoản không đủ điều kiện và bản ghi tự ý nghỉ; Phê duyệt/Từ chối đồng bộ với web và mọi bản tin; nút cũ/đồng thời không ghi đè; phiên lý do chỉ nhận reply đúng tin, giới hạn 500 ký tự, hết hạn 15 phút; webhook không secret hợp lệ bị từ chối.
- Bộ kiểm thử tự động vượt qua: **2.207 test đạt (2.207/2.214, 3 bỏ qua)** ghi nhận 12/10/2026; 4 test lỗi cũ ở xuất Excel tồn kho không thuộc phạm vi.
- Hệ thống ổn định trên Render.com, uptime ≥ 99% trong giờ hành chính.

# 9. Kế hoạch triển khai tổng quan

## 9.1. Giai đoạn 1 & chuyển đổi PostgreSQL (đã hoàn thiện)

| **Bước**                          | **Nội dung**                                                                                      | **Trạng thái** |
|-----------------------------------|---------------------------------------------------------------------------------------------------|----------------|
| 1. Phân tích & thiết kế            | BRD, SRS, BPMN; thiết kế kiến trúc Supabase PostgreSQL                                           | Hoàn thành     |
| 2. Engine đồng bộ KiotViet        | `server/kiotvietSync/`: polling fast/slow, rollup, backfill, reconcile, job nền                  | Hoàn thành     |
| 3. Backend Node.js/Express         | API báo cáo theo tab, công nợ, auth/phân quyền, nhân sự, vòng đời đơn hàng, vị trí hàng          | Hoàn thành     |
| 4. Frontend HTML/CSS/JS            | Báo cáo tổng hợp, Quản lý công nợ, Vòng đời đơn hàng, Vị trí hàng, Nhân sự, Tài khoản             | Hoàn thành     |
| 5. Lớp hiệu ứng 3D                 | Đã gỡ bỏ hoàn toàn; giao diện 2D tối ưu hiệu năng                                                 | Đã gỡ bỏ       |
| 6. Xuất file                       | `exportService.js`: Excel/HTML nhiều worksheet, tùy chọn trường                                   | Hoàn thành     |
| 7. Bot Telegram quản lý nghỉ phép  | Code, migration `0029`/`0030`, tài liệu thiết lập; bật production theo hướng dẫn vận hành        | Code hoàn thành; vận hành chờ cấu hình |
| 8. Triển khai Render.com           | `tokosi.onrender.com`, kết nối Supabase                                                           | Hoàn thành (xác nhận phiên bản deploy ngoài phạm vi tài liệu) |

## 9.2. Lộ trình dài hạn (định hướng)

| **Giai đoạn**                                   | **Nội dung chính**                                                                                      | **Ghi chú**                                                          |
|-------------------------------------------------|---------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------|
| Giai đoạn 2 — Phân quyền & báo cáo              | Phân quyền theo tính năng, quản lý tài khoản (đã hoàn thành); xuất PDF cho báo cáo (chưa làm)          | Phần còn lại: PDF                                                    |
| Giai đoạn 3 — Bán hàng/POS                      | Tạo đơn bán, quản lý khách hàng, công nợ, in hóa đơn — tương đương nghiệp vụ KiotViet                  | Sau Giai đoạn 2                                                      |
| Giai đoạn 4 — Kho đa chi nhánh                  | Nhập/xuất/chuyển kho, tồn kho theo từng kho, kiểm kê định kỳ cho 5.000–20.000 SKU                      | Phụ thuộc dữ liệu chuẩn hoá từ Giai đoạn 3                           |
| Giai đoạn 5 — Phân tích & phát hiện bất thường  | Phân tích doanh số, dự đoán nhu cầu nhập hàng, phát hiện sai lệch tồn kho/giá bất thường               | Cần dữ liệu lịch sử đủ lớn từ Giai đoạn 3–4                          |
| Giai đoạn 6 — Danh bạ phòng ban                 | Sơ đồ tổ chức, danh bạ nhân sự (dạng xem thông tin)                                                    | Có thể triển khai song song, độc lập                                 |
| Giai đoạn 7 — Trợ lý AI                         | Chatbot hỏi-đáp số liệu bằng ngôn ngữ tự nhiên; AI dự đoán & phát hiện bất thường                      | Ưu tiên chatbot trước                                                |
| Giai đoạn 8 — Thay thế KiotViet                 | Ngừng sử dụng KiotViet, chuyển hoàn toàn nghiệp vụ sang hệ thống mới                                   | Chỉ thực hiện khi Giai đoạn 3–4 đã ổn định và nghiệm thu             |

*— Hết tài liệu BRD v2.2 —*


## Bổ sung 05/10/2026 — nghỉ phép và tài khoản

Người duyệt đang hoạt động, có `hr.leave.manage`, phòng ban được cấp và cơ sở được gán phù hợp với đơn; nhân viên được cấp quyền cũng được duyệt và được tự duyệt. Gửi tất cả người phù hợp, một quyết định thành công chốt phiên bản. Nếu không có người phù hợp, dùng quản trị cao nhất đang hoạt động; thiếu cả dự phòng thì giữ chờ và cảnh báo. Telegram ID/Start chỉ quyết định khả năng giao tin, không quyết định có người duyệt web.

Nhân viên HR hoạt động tự gửi đơn web bằng danh tính server, giữ phòng ban lúc gửi, tính thời gian Việt Nam. Quản lý mới chọn phòng ban; quản lý cũ mọi phòng ban một lần; cấp nhân viên lần đầu mặc định phòng ban mình, grant không đổi theo chuyển phòng ban. Tự ý nghỉ có quyền riêng. Web/Telegram version chống ghi đè; web sửa/mở lại. Mini App có tên nhân viên,lý do tùy chọn500 ký tự,OK/Hủy; `/donnghi`10 đơn/trang. Bảng người dùng chọn trường theo danh mục Excel,tên cố định,lưu riêng tài khoản,mặc định lọc hoạt động. [Hợp đồng](../hr-leave-upgrade.md). Migration `0031` và staging trước production.

## Bổ sung 09/10/2026 — ngày đặc biệt

Nhu cầu: nhắc mọi người dùng nội bộ biết ngày lễ Việt Nam và sinh nhật Nguyễn Ngọc Việt Thắng (27/10) ngay trên web, không cần thêm kênh khác. Giải pháp: thông báo chuông cho tài khoản có quyền xem lịch nghỉ phép và hiệu ứng pháo hoa thay sao băng trong các ngày đó; lịch nghỉ phép giữ nguyên. Ngày nghỉ bù hoặc nghỉ thêm do Chính phủ công bố từng năm không được tự tính.

## Marketing Pancake — cập nhật 12/10/2026

Mục tiêu giảm thao tác xuất/import SĐT hằng ngày bằng đồng bộ 23:55 Việt Nam, giữ lịch sử và doanh số KiotViet. Chỉ Quản lý nhập BC tháng trên web, ADS vẫn Sheets. Mã T3–T6 đã triển khai và qua kiểm thử; nguồn chính thức vẫn là Sheets. Ngày 12/10/2026 đã khôi phục ID tin nhắn từ sáu bản xuất đầy đủ (migration 0046): 18.304 dòng lịch sử thật đều có liên kết (18.294 duy nhất, 7 chỉ khác cách viết số +84/0 thừa đã kiểm cùng giây-cùng nhân viên, 3 dòng thuộc cặp tin tương đương = 6 liên kết); chỉ còn dòng tiêu đề lặp BL THÔ!1950 (không phải quan sát). 3.148 tin trong kỳ nằm ngoài nền Sheets được ghi sổ riêng, không tính. Đồng bộ thật đủ sáu page đạt (slot 12/10): 11.797 fact, 2.478 quan sát cùng ngày ghi nhận 12/10 (thay đổi nhân viên tích lũy từ lúc dán Sheets và 861 tin mới), 0 mục chưa giải quyết, 0 dòng lịch sử chưa liên kết; nền lịch sử khớp CHUẨN (11.942 nhóm SĐT); tổng khớp chi tiết 100/100 (T10) và 80/80 (T9). Công tắc job vẫn TẮT và nguồn vẫn Sheets: chưa có ba đợt hằng đêm đối soát, chưa cấu hình token trên Render. Lưu ý nghiệm thu: lần đồng bộ đầu dồn các thay đổi nhân viên cũ vào ngày 12/10 nên "chào lại" tháng 10 tăng mạnh (179 → 1.660); cần Quản lý xác nhận cách tính trước khi chuyển nguồn.

## Bổ sung 12/10/2026 — Vòng đời đơn hàng, Detail panel & Giảm egress

- **Khung chi tiết dùng chung (`detail-panel.css`):** Chuẩn hóa toàn bộ các hộp xem chi tiết trên dashboard (Chi tiết giao dịch, Báo cáo hàng hóa theo khách, Báo cáo kinh doanh Sale/Khách/Mã hàng, Chi tiết đơn Vòng đời, Chi tiết nghỉ phép, Chi tiết Marketing) thành thiết kế thống nhất: có hàng chỉ số tổng quan ở đầu hộp (`.dp-stats`), 1 khung cuộn mượt mà, tiêu đề dính. Từ 16/10/2026 mọi bảng thống nhất một kiểu tiêu đề sắp xếp (▲▼ chưa sắp, ▼ tăng dần, ▲ giảm dần, biểu tượng cố định ở mép phải ô) và bảng trong hộp chi tiết cũng có sắp xếp, kéo độ rộng cột, chọn "Cột hiển thị".
- **Vòng đời đơn hàng:** Bổ sung dải thẻ chỉ số tổng quát và lọc nhanh đầu trang; hỗ trợ 6 luồng đơn (HN, SG, Bắc-Nam `DonHang_MienNam`, Khách/Ship lấy tại kho `Khách_HN`/`Khách_SG`, Kế toán/Chứng từ `KeToan_ChungTu` dùng chung HN+SG với 2 trạng thái Đơn chưa gửi kế toán / Hoàn thành) và 6 loại cảnh báo có tên (Kế toán sót đơn [chỉ khi ở trạng thái Đơn đã gửi kế toán], Lái xe chưa chụp đơn, Lái xe quên chụp, Chưa nhận đơn quá 6 giờ, Khách/Ship chưa lấy, Chưa chụp bill tàu).
- **Phân trang Nhân sự & Tài khoản:** Bổ sung điều khiển phân trang chuẩn (`table-controls.js`) cho bảng nhân sự, chấm công, nghỉ phép và quản trị người dùng.
- **Giảm egress Supabase (migration 0044):** Tối ưu hóa đối soát phiếu nhập bằng hash (`purchases.raw_hash`), cache hóa đơn theo sự kiện, nạp lazy bot Telegram và realtime nghỉ phép rút gọn.

## Bổ sung 13/10/2026 — Báo cáo công nợ theo lịch thanh toán

Quy tắc cố định 1-3-7-Hàng tuần được thay bằng lịch thanh toán riêng cho từng khách tại từng cơ sở (số ngày nợ tối đa). Báo cáo chốt lúc 15:00 mỗi ngày, cảnh báo quá hạn khi có nợ vượt lịch, Sale và Quản lý phản hồi trực tiếp trên bảng (lưu DB, làm mới mỗi chu kỳ), mọi thay đổi có lịch sử.

Bổ sung 14/10/2026: bổ sung điểm/thưởng trực tiếp vào bảng phạt trong Chỉ số then chốt của tab Công nợ. Điểm theo từng khách (cơ sở + mã): số hóa đơn Hoàn thành và doanh số sau trừ trả hàng trong tháng; >=30 điểm mới xếp hạng chung HN + SG theo phạt gốc/điểm tăng dần, điểm giảm dần; bằng tỷ lệ và điểm thì đồng hạng kiểu 1–2–2–4, tên chỉ dùng sắp dòng hiển thị. Top 1–20 miễn phạt; Top 10 nhận quỹ max(80% phạt phải nộp, 3 triệu), 50% theo trọng số hạng 19–17–15–13–11–9–7–5–3–1 và 50% theo tỷ trọng điểm; thiếu 10 người chuẩn hóa trọng số, chia hết quỹ đến đồng. Sửa phạt chỉ thay phạt gốc từng khách; miễn phạt áp ở mức sale. GET /api/debt-management/penalty-board?month=YYYY-MM trả bảng từ backend (mặc định tháng chu kỳ đang mở), lọc cơ sở sau khi tính hạng/quỹ toàn công ty. Giao diện, hộp chi tiết và xuất Excel/HTML dùng cùng kết quả; context.debtRewardMonth chọn tháng xuất. Kết quả tháng cũ lưu bất biến trong debt_reward_months sau bản chốt 15:00 đầu tháng mới, khi đã chốt hết sổ phạt và doanh số tháng. Lỗi chốt thử lại mỗi phút; thiếu lịch sử phạt có cảnh báo rõ, không bù thành 0.

Bổ sung 17/10/2026: tab Công nợ có thêm bảng **Tuổi nợ theo hóa đơn** cập nhật cận thời gian thực (theo lần đồng bộ KiotViet, không chờ chốt 15:00) để tra cứu mỗi khách đang nợ tương đương bao nhiêu ngày hóa đơn và còn bao nhiêu ngày trước khi chạm lịch thanh toán (Còn hạn ≤ 0 bôi đỏ). Số liệu tính sẵn trên máy chủ vào bảng riêng, trình duyệt chỉ đọc; xuất Excel/HTML theo bộ lọc đang xem. Cập nhật cùng ngày: mục được **đổi tên "Kiểm tra công nợ" và đặt đầu tab Công nợ** (trước các khung Chỉ số then chốt / Danh sách thao tác, đánh lại số 1–3); bấm 1 dòng khách mở **hộp chi tiết hóa đơn** (hộp `#docModalBackdrop` dùng chung, kind `debtAgingInvoices`) liệt kê hóa đơn Hoàn thành của khách từ ngày hết nợ đến nay (Mã hóa đơn · Khách hàng · Nhân viên bán hàng · Ngày · Số tiền, tối đa 500, mới nhất trước) kèm hàng chỉ số tổng quan, sort cột và "Cột hiển thị"; API `GET /api/debt-management/aging/invoices?branch=&customerId=` (quyền `reports.debt`, chặn cơ sở ngoài quyền, đọc `invoices` trực tiếp, không migration mới).

Bổ sung 02/11/2026: bấm một dòng ở "Danh sách thao tác" mở hộp lịch sử công nợ 7 ngày của khách + cơ sở; người có quyền `reports.debt.edit` đổi được trạng thái từng ngày cũ (`PATCH /api/debt-management/status` với `historical: true`), các ngày sau tự tính lại số phiên và tiền phạt theo quy chế và đồng bộ sổ phạt đã chốt; ngày thuộc tháng đã chốt thưởng/phạt vẫn sửa được (đổi lịch sử và sổ phạt; bảng thưởng đã chốt `debt_reward_months.result` giữ nguyên). Đã bỏ phạt tay (gỡ `PATCH /api/debt-management/penalty` và quyền `reports.debt.penalty`). Xem `GET /api/debt-management/customer-history`.

2026-10-17 (bổ sung) — Tab Công nợ, mục 3 Tuổi nợ: **Ngày nợ tương đương = hôm nay − ngày hết nợ + 1** (tính cả ngày hết nợ; hết nợ hôm nay = 1 ngày, khách vượt khoảng tra cứu 30 ngày hiện ≥ 30), **Còn hạn** vẫn = Lịch TT − Ngày nợ tương đương. Cột Còn hạn tô màu theo dấu: âm đỏ, 0 vàng, dương xanh lá — áp dụng cả trên bảng web, hộp chi tiết hóa đơn, file Excel (màu chữ) và file HTML (cột đánh dấu `signTone`); cột số căn phải (table-align.js nhận diện cả ≥/≤). Độ rộng cột mặc định của bảng được đặt lại. Không migration; bảng tính sẵn `0059` tự cập nhật ở lượt `debtAgingRefresh` kế tiếp.

17/10/2026 — Báo cáo hàng hóa thêm hai cột **Đơn giá HN / Đơn giá SG** sau Tên sản phẩm (giá bán chung KiotViet từng cơ sở, migration `0063`), mặc định hiện cho Quản lý/Trợ lý (19/10/2026) và có trong file Excel/HTML xuất, chỉ Quản lý và Trợ lý (quyền `reports.products.price`) được thấy; API không trả giá cho tài khoản khác.

19/10/2026 — Báo cáo hàng hóa thay phần ghép tay của sheet **BC CHUNG** (VLOOKUP từ ONRENDER + gõ tay SL 30 ngày HN/SG, Đứt HN/SG, SL đơn 90/30 ngày, giá vốn): bảng web và file Excel/HTML nay có đủ 34 cột cùng thứ tự BC CHUNG, dữ liệu tính sẵn trong DB và cập nhật cận thời gian thực. Cột mới: Giá trị có bán HN/SG (Có bán × Đơn giá cùng cơ sở), SL bán 30 ngày HN/SG, Đứt HN/SG (tổng số ngày đứt hàng 30 ngày gần nhất, cập nhật sau mỗi lần chạy "Quét đứt hàng 30 ngày"; chưa quét = 0, không có lịch tự chạy), Ngày SG + ĐC / Ngày HN / Ngày 2 miền (số ngày bán hết), SL đơn 90/30 ngày và Tăng trưởng (= SL đơn 30 ngày × 3 ÷ SL đơn 90 ngày − 1), cùng DS khách lớn nhất. Đơn giá (chính là "giá vốn" của BC CHUNG) dời xuống cuối bảng; Giá trị có bán và Đơn giá chỉ Quản lý/Trợ lý (`reports.products.price`). Migration `0067` phải áp trước khi deploy; nhắc người dùng chạy "Quét đứt hàng 30 ngày" cơ sở "Cả hai" lần đầu.

Cập nhật gần nhất: 22/10/2026.

Điều chỉnh 15/10/2026: trong tháng hiển thị điểm/hạng, thưởng tạm tính và tổng phạt từ các ngày ĐÃ CHỐT, không cộng chu kỳ đang mở. Lúc 14:59 giờ Việt Nam lưu bản cuối của chu kỳ 15:00 hôm trước–14:59 hôm sau, mỗi chu kỳ đúng một lần và không ghi đè; 15:00 mới reset. Nhiều lần Tính lại trong chu kỳ chỉ cập nhật bản đang mở, không cộng thành nhiều ngày. Tiền thưởng hiện mỗi ngày với nhãn Thưởng tạm tính, thay đổi theo điểm và tổng phạt đã chốt ngày; chỉ chốt/lưu thưởng chính thức một lần khi kết thúc tháng. Web, hộp chi tiết và file xuất đều phân biệt tạm tính/đã chốt.

Đồng hạng (15/10/2026): bằng Phạt gốc/Điểm và tổng điểm thì cùng hạng, xếp 1–2–2–4. Tất cả đồng hạng 10 nhận thưởng, đồng hạng 20 miễn phạt. Nhóm đồng hạng gộp trọng số các vị trí chiếm trong Top 10 rồi chia đều, các vị trí ngoài 10 không thêm trọng số; giữ nguyên tổng quỹ, thưởng theo điểm chia trong toàn bộ nhóm nhận thưởng. Bản tháng đã chốt giữ nguyên quy tắc cũ; bản mới dùng debt-reward-2026-10-v2-shared-ranks.

Cùng khách ở 2 cơ sở (15/10/2026): ở bảng tổng thưởng/phạt sale, cùng 1 khách (cùng tên, không phân biệt hoa/thường và khoảng trắng thừa) bị phạt ở cả HN và SG trong cùng 1 ngày chốt chỉ tính mức phạt cao nhất ở 1 cơ sở, không cộng dồn (bằng nhau lấy Hà Nội); khách đó đếm 1 lần trong "Khách phạt", tổng các dòng ngày ở hộp chi tiết sale khớp Phạt gốc. Chỉ đổi lúc đọc (`debtRewardService.DAYS_SQL`); sổ `debt_penalty_daily`, bảng chi tiết khách và tháng đã chốt giữ nguyên, không migration. Quy tắc mới debt-reward-2026-10-v4-cross-branch-max.


Khách hoạt động (15/10/2026): toàn bộ tính năng Công nợ chỉ dùng khách đang hoạt động, kể cả khách đã hết nợ khi tính điểm. Lọc danh sách/KPI/bản chốt đang xem, phạt theo ngày và tháng, điểm thưởng, hộp chi tiết, xuất file và nhập lịch TT; khách không còn hồ sơ không được chuyển thành điểm Chưa phân nhóm. Lọc trước bước chọn khách mới nhất theo cơ sở+mã. Đồng bộ chuẩn hóa raw.isActive, xử lý removedIds và đối soát toàn bộ lần đầu/mỗi ngày; chỉ đánh dấu khách vắng mặt sau một lượt đầy đủ đã kiểm tra tổng/trang/ID. Không xóa dữ liệu nguồn hoặc sổ phạt; kết quả thưởng tháng đã chốt vẫn bất biến. Quy tắc mới debt-reward-2026-10-v3-active-customers; không migration.


21/10/2026 — Nhu cầu nghiệp vụ: Sài Gòn tạo đơn đặt hàng Phiếu tạm (khách "Điều chuyển SG", KH010020) tại Kiot Hà Nội nhưng Hà Nội chưa xuất kho nên chưa vào cột Điều chuyển SG. Báo cáo hàng hóa thêm cột **YC điều chuyển** hiển thị số lượng này theo mã hàng và cộng vào Tổng có bán + ĐC, Tổng tồn thực + ĐC.
16/10/2026 — Theo yêu cầu, Báo cáo hàng hóa (Tổng quan) thêm cột **Điều chuyển SG** giữa **Tồn HN** và **Tồn SG**, giữ Chưa bốc/Đã bốc. API và Excel/HTML dùng chung inTransitSource: tổng số lượng Đặt hàng nhập Đã xác nhận NCC của Kiot Sài Gòn trong DB, ghép mã trim/không phân biệt hoa thường. Theo yêu cầu tiếp theo, Tồn có bán = Có bán HN + Có bán SG + Điều chuyển SG, áp dụng riêng Báo cáo hàng hóa; hai cột Chưa bốc/Đã bốc không cộng vào công thức. Snapshot DB giữ số nền HN+SG đã trừ phiếu tạm, repository cộng điều chuyển đúng một lần khi đọc cho web/xuất file. Không migration, không sửa nguồn Sheets.

16/10/2026 — Gỡ tab Khách hàng cũ (Top khách theo doanh thu, Chi tiết khách nợ, quyền `reports.customers`, `view=customers`); tab Báo cáo kinh doanh đổi tên thành **Khách hàng** (giữ khóa quyền `reports.business`), Báo cáo tổng hợp còn 6 tab.

16/10/2026 — Tab Hàng hóa còn Báo cáo hàng hóa (từ Tổng quan) + Tăng trưởng mã hàng (từ tab Khách hàng); các mục cũ của tab Hàng hóa và quyền `reports.products.cost` đã gỡ.

16/10/2026 — **Báo cáo hàng hóa cơ cấu lại theo file HÀNG HÓA.xlsx (migration `0057`)**: bảng (tab Hàng hóa, `/reports/#products`) còn 19 cột — Mã sản phẩm, Tên sản phẩm, Chưa bốc, Đã bốc, Tồn thực HN, Có bán HN, Điều chuyển SG, Tồn thực SG, Có bán SG, Mô tả HN, Mô tả SG, Tổng tồn thực + ĐC, Tổng có bán + ĐC, SL bán 30 ngày, Ngày cần đặt, DS 90 ngày, SL khách bán, Khách lớn nhất, Tỉ trọng khách lớn nhất. **Có bán HN/SG** = tồn thực từng cơ sở trừ phiếu tạm của chính cơ sở đó (cộng hai cột = cột Tổng có bán đã lưu trừ phần Điều chuyển SG); **Mô tả HN/SG** = trường Mô tả sản phẩm trên KiotViet từng cơ sở (nhân viên ghi bảng giá cho sale tra cứu); **Ngày cần đặt** = (Tổng có bán + Chưa bốc + Đã bốc) × 30 ÷ SL bán 30 ngày, 1 số thập phân, để trống khi không bán được trong 30 ngày hoặc chưa có snapshot hàng dự kiến. **Khung nhìn mặc định**: Nhân viên sale hiện cột 1–11 + DS 90 ngày; Quản lý (và mọi vai trò khác) ẩn Tồn thực HN → Mô tả SG; chỉ là mặc định hiển thị, ai cũng đổi lại được bằng "Cột hiển thị". **Hộp chi tiết** đảo thứ tự: Hàng dự kiến lên đầu, sau đó Doanh số theo khách (kèm bảng Khách hàng); bấm số Chưa bốc/Đã bốc mở hộp ở mục Hàng dự kiến, bấm Tỉ trọng khách lớn nhất mở hộp và cuộn tới Doanh số theo khách. Migration `0057` thêm 4 cột nullable vào `product_report` (`available_hanoi`, `available_saigon`, `description_hanoi`, `description_saigon`; NULL = chưa tính lại, hiện "—"); job đêm và job tăng dần cùng ghi các cột này nên cận thời gian thực khi bật `REPORTS_INCREMENTAL_ENABLED`. Xuất Excel/HTML theo cùng thứ tự cột (nhãn viết đủ chữ). **Triển khai: áp `0057` TRƯỚC khi deploy mã mới**; sau khi áp, job đêm tự tính lại ở lượt kiểm tra 5 phút kế tiếp (hoặc chạy tay `node kiotvietSync/productReportRefresh.js` trong `server/`).

## Marketing 16/10/2026
Phương án B đã duyệt: tập SĐT/KPI Pancake riêng trong PostgreSQL, ngày tạo tin UTC+7, assignment chỉ từ nhật ký quan sát; không phụ thuộc đối soát hay baseline Sheets. BC chốt nhập web/DB có nguồn riêng, chưa đủ thì —. Doanh số KiotViet; chi phí ADS/VAT/phí thuê Sheets. Xem docs/marketing-report-setup.md về nguồn, coverage và trạng thái kích hoạt.

## Bổ sung 17/10/2026 — Kế toán – Nháp VAT

- **Vấn đề**: kế toán phải xuất file "Danh sách chi tiết hóa đơn" từ KiotViet cho từng lô hóa đơn khách cần VAT rồi upload vào app riêng (vat-draft-app) để phân bổ nguồn nháp và tạo QR; dữ liệu này tks_web đã có sẵn trong Postgres.
- **Giải pháp**: trang "Kế toán – Nháp VAT" trong tks_web có đủ 3 chức năng của app cũ (Xử lý hóa đơn, Tra cứu nguồn, Tạo QR), chọn thẳng hóa đơn và đơn đặt hàng chưa xuất hóa đơn theo mã sale báo (không cần xuất/nhập file), thêm cột **Ghi chú tổng** cạnh Ghi chú hàng hóa để biết ngữ cảnh cả đơn khi nháp.
- **Người dùng**: mặc định Quản lý; kế toán nào được dùng thì Quản lý bật quyền riêng.
- **Thành công**: dán mã HD/DH → ra đúng bảng phân bổ và QR như app cũ (đã đối chiếu khớp 100%), có ghi chú tổng, không mở KiotViet xuất file.
- **Ngoài phạm vi**: chuyển Gộp VAT/Khớp mã vào DB, 2 trang quản trị của app cũ, xuất template hóa đơn điện tử, tra MST, đổi thuật toán; tắt vat-draft-app làm sau khi nghiệm thu.
- **Điều chỉnh 17/10/2026 (chiều)**: bỏ chức năng Tra cứu nguồn (không còn dùng). Tạo QR hiện mã QR to ở cột phải cho dễ quét. Nhân viên sale được dùng riêng Tạo QR (tạo QR thu tiền cho khách) mà không thấy Xử lý hóa đơn.
- **Điều chỉnh 19/10/2026**: hóa đơn kế toán nhận thường là ảnh chụp/screenshot hoặc PDF scan nên đọc lớp text PDF không dùng được. Tạo QR chuyển sang cho AI (xKiro, model Qwen vision miễn phí) đọc ảnh/PDF: lấy tên công ty bán hàng và Tổng cộng tiền thanh toán, tự chọn tài khoản công ty và tạo QR; người dùng chỉ kiểm tra lại số tiền. Ảnh hóa đơn (gồm thông tin người mua) đi qua dịch vụ bên thứ ba xKiro — đã được chấp thuận.
- **Điều chỉnh 13/11/2026**: ô chọn tài khoản nhận tiền luôn có danh sách ngay (không chờ Google Sheets); mã QR chỉ được tạo khi đủ thông tin đúng chuẩn VietQR — nội dung chuyển khoản tự bỏ dấu/ký tự đặc biệt và tối đa 50 ký tự (quá thì chặn), mã ngân hàng nhập tay phải thuộc danh sách ngân hàng VietQR (76 ngân hàng), số TK tối đa 19 ký tự, số tiền tối đa 13 chữ số (để trống thì người chuyển tự nhập); tab Xử lý không còn tự chọn VCB TKS cho nguồn chưa cấu hình / chế độ gộp; nút Sao chép / Tải mã QR cho ra ảnh PNG (VietQR nay trả ảnh SVG).

19/10/2026 — Tính sẵn báo cáo (migration `0068`–`0070`): doanh số tháng hiện tại Báo cáo kinh doanh, chi phí ADS/doanh số theo tên/tổng hợp SĐT của Báo cáo Marketing, view đọc Sổ quỹ. Chỉ đổi độ tươi dữ liệu và hiệu năng, không đổi quy tắc nghiệp vụ.

## Bổ sung 20/10/2026 — Kế toán – ORDER VAT

- **Vấn đề**: sale gửi ORDER VAT qua Google Form vào sheet ORDER VAT 1; ai cũng sửa được mọi cột, không có lịch sử, tên sale gõ tay không thống nhất, cột Tên mã KT lỗi `#REF!`, Tồn VAT là số dán tĩnh, sale vẫn sửa được sau khi kế toán đã khai.
- **Giải pháp**: trang "Kế toán – ORDER VAT" (`/vat-request/`). Sale tạo yêu cầu (chọn mã SP, khách, SL, giá chưa VAT, Full VAT / Không full VAT, ghi chú), xem được toàn bộ bảng; chỉ Kế toán được cấp quyền xử lý riêng và Quản lý mới đổi trạng thái 0–4 theo quy ước sheet cũ, ghi chú (tên lô/cont), ngày về, làm hàng loạt. Yêu cầu đã xử lý (0, 1, 2) tự khóa với sale; lịch sử ghi ai đổi gì lúc nào. Tồn VAT, SLG cần khai, Dự kiến hàng về, Ngày về gần nhất tính live.
- **Người dùng**: Nhân viên sale, Kế toán, Quản lý có quyền xem/tạo mặc định; quyền xử lý mặc định chỉ Quản lý và được cấp riêng cho từng Kế toán ở `/account/`.
- **Thành công**: không còn sửa đè sau khi khai; kế toán lọc ra việc cần làm (chờ xử lý, 3, 4) và xử lý theo lô; số tồn / hàng về không còn là số dán tay.
- **Ngoài phạm vi**: thông báo (chuông, email, Zalo), ghi ngược ra Google Sheets, nối với Nháp VAT, chia Q/R theo công ty, tách cơ sở HN/SG. 3 sheet phụ XỬ LÝ VAT LÂU, HẢI - VAT, Chạy tồn VAT bỏ hẳn.
- **Xuất Excel (21/10/2026)**: kế toán / quản lý tải đúng danh sách đang lọc ra Excel (đủ cột, từng yêu cầu) để đối soát hoặc gửi đi; sale không có nút này.
- **VAT sẵn nhiều (22/10/2026)**: tách các yêu cầu "0. Không khai được" mà kế toán ghi là còn nhiều hàng VAT thành trạng thái riêng để sale biết lý do; kế toán thấy trạng thái + ngày về của cont gần nhất ngay trên bảng.
- **Dữ liệu cũ**: nhập toàn bộ sheet ORDER VAT 1 (1.357 dòng, nhập 20/10/2026) bằng script, map sale theo email.
- **Gợi ý nhập liệu**: khách tìm theo tên không dấu, mã khách hoặc các từ đảo thứ tự; gợi ý từ KiotViet và yêu cầu VAT trước đây. Giá chưa VAT lấy từ yêu cầu gần nhất cùng mã SP và chỉ áp dụng khi sale chọn. Tồn VAT đọc tab GỘP MỚI của sheet công khai được chỉ định (`gid=39032`).

## Bổ sung 20/10/2026 — Kiểm tra giá bán

- **Vấn đề**: việc soát hóa đơn bán dưới giá quy định (theo mô tả giá từng mã trên KiotViet, bậc số lượng, cấp khách, VAT, cước) làm tay trên Excel với nhiều bảng riêng, dễ sót và không có chốt trách nhiệm.
- **Giải pháp**: mục "Kiểm tra giá bán" trong tab Hóa đơn. Mỗi đêm 23:00 hệ thống chụp hóa đơn của 7 ngày gần nhất và đối chiếu giá min; sale giải thích dòng sai của khách mình phụ trách; Quản lý chốt Ok hoặc Phạt (tiền phạt = SL × chênh/đơn vị).
- **Người dùng**: Quản lý, Trợ lý, Nhân viên sale xem; sale giải thích; Quản lý (hoặc người được cấp) chốt.
- **Tổng hợp theo sale (23/10/2026)**: cạnh 5 khối chỉ số có bảng "Tiền phạt theo sale" (tiền chênh chưa chốt và tiền đã chốt Phạt của từng sale, tổng khớp các khối chỉ số; tìm kiếm, sắp xếp, xuất Excel/HTML) để Quản lý thấy ngay sale nào đang bị phạt/chờ chốt bao nhiêu; chữ Ok xanh lá, Phạt đỏ trong bảng chi tiết.
- **Thành công**: không còn đối chiếu thủ công, kết quả không đổi theo giá hiện tại, có dấu vết ai giải thích/chốt gì khi nào.
- **Ngoài phạm vi**: ghi ngược KiotViet/Google Sheets, lưu lịch sử quá 7 ngày. (Giá cắt lô riêng theo khách–mã nay đã có: xem "Bảng giá duyệt" 24/10/2026 bên dưới.)
- **Trạng thái**: code + test xong, **đã hoàn thiện, merge vào `main` và push cả 2 remote GitHub (`origin` và `tks_web`)**; chuẩn hóa 10 khách bao cước HN sang tên KiotViet mới (giữ dấu), đọc bậc giá theo chiếc (`CT`, `lẻ`) trực tiếp, khóa 4 mức giá Vừa - Lớn - VIP - Cắt lỗ, email 'mới' tính khách Lớn; 24/24 unit test đạt; giao diện và xuất Excel/HTML hoàn chỉnh; bước vận hành tiếp theo: áp migration `0077` lên DB production, deploy và bật cờ `INVOICE_PRICE_AUDIT_ENABLED`.

## Bổ sung 24/10/2026 — Bảng giá duyệt (áp dụng cho Kiểm tra giá bán)

- **Vấn đề**: Quản lý đôi khi duyệt giá đặc biệt cho một khách + một mã hàng thấp hơn giá min ghi trong mô tả KiotViet; Kiểm tra giá bán vẫn so với giá min nên đánh nhầm các dòng đó là "Sai giá" và sale bị phạt oan.
- **Giải pháp**: mục 2 "Bảng giá duyệt" trong tab Hóa đơn (thứ tự mục: 1 Kiểm tra giá bán, 2 Bảng giá duyệt, 3 Giao dịch). Mỗi bản ghi gồm Khách hàng, Cơ sở, Mã SP (tên SP tự điền từ KiotViet), Giá không VAT, Giá có VAT (2 giá tùy chọn, phải nhập ít nhất 1 giá, mỗi giá điền vào phải lớn hơn 0), Người duyệt (Anh Quân / Anh Duy / Anh Duy Khánh), Ngày duyệt. Có tạo, sửa, xóa (có xác nhận), lọc theo Người duyệt và khoảng Ngày duyệt, sắp xếp mọi cột, xuất Excel đúng tập đang lọc, chỉ số (số bản ghi, khách, mã hàng, ngày duyệt gần nhất).
- **Quy tắc nghiệp vụ**:
  - Khách và mã hàng phải có thật (đang hoạt động) trên KiotViet của cơ sở đã chọn; tên đổi trên KiotViet thì bảng tự hiện tên mới. Mỗi (cơ sở, khách, mã hàng, ngày duyệt) chỉ một bản ghi.
  - Giá duyệt thay giá min (là giá cuối đã gồm VAT/cước như đã nhập) cho hóa đơn cùng cơ sở + khách + mã hàng từ Ngày duyệt trở đi. Dòng hóa đơn Full VAT (ghi chú có VAT) dùng Giá có VAT, dòng không Full VAT dùng Giá không VAT; loại giá cần dùng mà để trống thì không áp giá duyệt cho dòng đó (vẫn so với giá min theo mô tả). Mỗi loại giá chọn riêng: lấy bản duyệt mới nhất không sau ngày hóa đơn CÓ loại giá đó (bản mới hơn để trống loại đó thì dùng bản cũ hơn). Giá bán >= giá duyệt là Đúng giá, thấp hơn là Sai giá và tiền chênh tính từ giá duyệt (nhãn "Giá duyệt" / "Theo giá duyệt").
  - Lưu xong, các dòng đã kiểm tra của khách + mã hàng đó từ Ngày duyệt được tính lại ngay (giải thích của sale, Chốt giữ nguyên); nếu chưa tính lại được thì áp dụng ở lượt kiểm tra kế tiếp.
- **Người dùng**: bảng nhạy cảm nên chỉ Quản lý xem được mặc định (quyền xem riêng `reports.invoices.approvedPrice`, Trợ lý / Nhân viên sale chỉ thấy khi được cấp); tạo/sửa/xóa cũng chỉ Quản lý (quyền `reports.invoices.approvedPrice.manage`, cấp riêng được ở trang Tài khoản); xuất Excel cần quyền xuất.
- **Thành công**: dòng bán đúng giá đã duyệt không còn bị báo Sai giá; mỗi thay đổi bảng giá có dấu vết bất biến (ai, khi nào, trước/sau).
- **Ngoài phạm vi**: ghi ngược giá duyệt lên KiotViet/Google Sheets, giá duyệt theo khoảng thời gian có ngày hết hạn, duyệt giá theo lô nhiều khách.
- **Trạng thái**: code + test cục bộ (migration `0091` và `0092` chưa áp DB thật, chưa commit/deploy; áp cả hai trước khi deploy). Cùng ngày 24/10/2026 giá duyệt được tách từ một giá thành 2 giá tùy chọn Giá không VAT / Giá có VAT theo quyết định với người dùng.

Cập nhật gần nhất: 24/10/2026.


21/10/2026 — **CONT TKS1 và cột Nguồn (mã cục bộ trên main, chưa deploy):** nguồn thứ bảy `CONT TKS1` sau KHÁC dùng chung snapshot, số Chưa bốc (1+2), Đã bốc (3) và chi tiết CONT; trạng thái 4 giữ trong Dự kiến hàng về, không cộng hai số tổng. Tên SP vẫn tra `product_report` theo mã. Bảng Dự kiến hàng về có 11 cột; Nguồn (`sheetName`) đứng đầu, mặc định hiện và được chọn khi xuất Excel/HTML; chọn riêng các cột cũ vẫn hợp lệ. Giữ tìm kiếm, ba bộ lọc Nguồn/Cont/Trạng thái, quyền, phân trang và cấu hình cột trong phiên. Đọc thiếu/lỗi bất kỳ nguồn nào giữ snapshot thành công gần nhất. Không thêm migration, dependency hoặc endpoint; bộ lọc Nguồn được bổ sung theo phê duyệt tiếp theo cùng ngày; không ghi Sheets hay chạy job ghi DB production trong lượt triển khai này.


21/10/2026 — **Dropdown Nguồn cho Dự kiến hàng về (main cục bộ, chưa deploy):** thêm dropdown trước Cont với Tất cả nguồn và đủ bảy tên YIWU, VK-DUNG, HÀ BẮC, SD, GDONG, KHÁC, CONT TKS1. Chọn một nguồn lọc chính xác sheetName, kết hợp Cont/Trạng thái/tìm kiếm; cập nhật KPI, số dòng, về trang 1, giữ lựa chọn khi render lại. Xuất Excel/HTML và số dòng trong hộp chọn trường áp cùng tham số source; HTML ghi bộ lọc Nguồn. Không đổi API đọc, DB/job, schema, dependency, endpoint hoặc quyền. Đây là bổ sung đã duyệt, thay điều kiện không thêm bộ lọc nguồn trong đợt CONT TKS1 trước đó. **Phân quyền cột Nguồn (21/10/2026):** cột Nguồn, dropdown Nguồn, cột Nguồn của file xuất và bộ lọc `source` chỉ dành cho người có quyền `reports.overview.containers.full` (Quản lý + người được phân quyền). Thiếu quyền này: `/api/expected-arrivals` trả `sheetName` ẩn danh `#1`, `#2`… (JSON không chứa tên nguồn thật); tham số `source` bị bỏ qua ở `/export` và `/export/fields`; file xuất không có cột Nguồn (10 trường thay vì 13) và HTML không có ghi chú lọc Nguồn; giao diện ẩn tiêu đề cột và dropdown.


21/10/2026 — **Chuyển Hàng dự kiến sang bảng Dự kiến hàng về + cột giá (mã cục bộ trên main, migration `0078` chưa áp DB, chưa commit/push/deploy):** mục "Hàng dự kiến" (bảng CONT theo mã SP) bị gỡ khỏi hộp "Chi tiết hàng hóa" của Báo cáo hàng hóa (hộp chỉ còn "Doanh số theo khách") và chuyển sang bảng **Dự kiến hàng về** (tab Hàng hóa, mục 2). Bấm một dòng bảng Dự kiến hàng về mở hộp chi tiết mới (loại `expectedArrival`, cỡ rộng, dùng chung `.dp-*`) liệt kê **mọi CONT của cùng mã SP**, kèm các chỉ số tổng số lượng theo từng trạng thái 1–5; hộp lọc từ dữ liệu bảng đã tải, không gọi API riêng. Bảng thêm hai cột **Giá SP (tệ)** và **Giá hàng về VN** (tổng 13 cột, colspan 13), chỉ hiện với quyền `reports.overview.containers.full` (Quản lý, Trợ lý); với quyền này **Màu sắc** và **Ghi chú sale** ẩn mặc định và bật lại bằng "Cột hiển thị"; không có quyền thì giữ nguyên 11 cột như cũ (không cột giá). Migration `0078_product_container_expected_prices.sql` thêm `listed_at`, `unit_price_cny`, `vietnam_price` vào `product_container_expected`; `expectedRefresh.js` sao ba cột từ `product_container_lines`. `GET /api/expected-arrivals` trả thêm `fullAccess` và bỏ `listedAt`, `unitPriceCny`, `vietnamPrice` khỏi từng dòng khi thiếu quyền (lọc ở lớp route trên bản sao, cache giữ bản đầy đủ); xuất Excel/HTML chỉ có hai cột giá khi có quyền. API `GET /api/product-report/containers` và `getContainerDetails` được giữ nguyên (Vòng đời đơn hàng còn dùng), chỉ bỏ lời gọi từ hộp Báo cáo hàng hóa. **Thứ tự triển khai:** áp `0078` (`npm run db:migrate`) → deploy → chạy tay MỘT LẦN `node productContainers/expectedRefresh.js` trong `server/` để đổ giá vào các dòng đã có; chưa áp migration thì hai cột giá trống, không lỗi (bắt `42703`).


### Cập nhật 21/10/2026 — Nhóm sale trong Công nợ

Quản lý có thể theo dõi và xuất công nợ/thưởng phạt theo Nhóm sale. Đổi nhóm tại Khách hàng được phản ánh tại Công nợ, bao gồm công nợ hiện có và nhãn nhóm của tháng thưởng/phạt đã chốt; số tiền/hạng đã chốt không tính lại.


21/10/2026 — **Tìm kiếm gần đúng theo từ + tìm ngay khi gõ + chỉ số theo bộ lọc (không migration; mã đã commit trên `codex/debt-sale-teams`, chưa deploy):** mọi thanh tìm kiếm văn bản thường dùng một luật chung — bỏ dấu và phân biệt hoa/thường không còn ảnh hưởng, tách câu tìm thành từng từ: 1 từ thì từ đó phải khớp; 2 từ thì khớp cả 2; từ 3 từ trở lên khớp quá nửa; kết quả xếp theo số từ khớp, khớp nguyên cụm đứng đầu. Ví dụ "combo 100 set" ra cả dòng "combo set". Ô tìm theo mã chính xác (mã hàng, mã đơn…) giữ nguyên. Frontend dùng `public/shared/fuzzy-search.js` (UMD, `window.TKSFuzzySearch`: `fold/tokens/score/matches/filter`, kiểm thử `fuzzy-search.test.js`); server dùng `shared/fuzzySearch.js` (CommonJS, `createMatcher`) và `shared/fuzzySql.js` (cùng luật ngay trong SQL, tham số hóa, dùng cho bảng lớn cần lọc + phân trang + tổng ở Postgres). Áp ở Vòng đời đơn hàng (`orderLifecycleQuery` — `filterRows`, `sortExplicit`, xếp hạng), Sổ quỹ, Nhân sự/Nghỉ phép, lịch sử tài khoản và xuất người dùng, Kiểm tra giá bán, Dự kiến hàng về (xuất), Nháp VAT (chứng từ), Báo cáo tổng hợp, Marketing, Vị trí hàng. **Sửa lỗi:** xóa hết từ khóa (Backspace) không làm mới kết quả — nay lọc lại ngay qua sự kiện `input`. **Tìm ngay khi gõ, gỡ nút "Tìm kiếm" thừa:** Vòng đời đơn hàng (`bulkSearchInput` debounce 300ms phía máy chủ, `historySearchInput` lọc phía client); ORDER VAT (`vat-request`) lọc client trên dữ liệu đã tải (tối đa `LIST_LIMIT` 5000) thay vì gửi `q` lên máy chủ. **Chỉ số/thẻ KPI nhảy theo từ khóa + bộ lọc** của bảng trên toàn bộ dòng đã lọc (không chỉ trang hiện tại): hook `afterRender` trong `renderPaginatedRows` (`index.html`, Sổ quỹ, Tài khoản, Nhân sự, Marketing); Vòng đời đơn hàng tính qua `countSummary` phía máy chủ. **Vòng đời đơn hàng:** chế độ tìm mặc định đổi sang "Theo tên khách" (`parseParams` phía máy chủ vẫn mặc định `mode='code'`). **Kiểm thử:** có 3 test đỏ nền từ trước, không do thay đổi này — quyền marketing `/api/product-report*` trong `test/overview-endpoints-access.test.js`. Không migration nên `SCHEMA.md` không đổi.

## Bổ sung 22/10/2026 — Ghi chú và Tiếp khách lần cuối theo khách

- **Vấn đề**: bảng Doanh số theo khách chỉ có số liệu doanh số; thông tin nghiệp vụ về từng khách (kho ở đâu, quy mô, đối thủ, kênh bán, lần gặp gần nhất, lịch sử trao đổi) nằm rời rạc ngoài hệ thống.
- **Giải pháp**: hai cột mới trên bảng — **Ghi chú** (nút Chi tiết) và **Tiếp khách lần cuối**. Hộp Chi tiết khách có Thông tin chung (định vị kho, số lượng kho, ảnh kho, quy mô kho, đối thủ, hình thức bán hàng) và Note kiểu tin nhắn, mới nhất ở trên.
- **Quy tắc nghiệp vụ**:
  - Xem: Quản lý, Trợ lý, Nhân viên sale (quyền mới `reports.business.customerNotes`, cần quyền Khách hàng); Khách bên ngoài không xem.
  - Sửa Thông tin chung, ảnh và Note: Quản lý, hoặc người được Quản lý gán riêng cho từng khách (Quản lý chọn từ danh sách tài khoản nội bộ đang hoạt động). Người không được gán chỉ xem.
  - Mỗi khách tối đa 1 note mỗi ngày; chỉ sửa được trong ngày tạo (theo giờ Việt Nam), sang ngày sau note bị khóa; ai trong danh sách được sửa cũng sửa được note của ngày đó.
  - Ảnh kho: tối đa 5 MB mỗi ảnh, tối đa 10 ảnh mỗi khách.
  - Ngày tiếp khách chỉ Quản lý chọn (lịch chọn nhiều ngày đã đi, không chọn ngày tương lai); "Tiếp khách lần cuối" luôn là ngày lớn nhất trong các ngày đã chọn.
- **Người dùng**: Quản lý (toàn quyền, gán người sửa), Trợ lý và Nhân viên sale (xem; sửa nếu được gán).
- **Thành công**: sale/quản lý mở một hộp là thấy đủ hồ sơ và lịch sử trao đổi của khách; biết ngay lần tiếp khách gần nhất mà không cần hỏi miệng.
- **Ngoài phạm vi**: xuất note/ảnh ra file (file xuất chỉ thêm cột Tiếp khách lần cuối), xóa note, lịch sử chỉnh sửa note, tự chuyển ghi chú khi khách đổi tên (liên kết theo tên chuẩn hóa nên khách đổi tên sẽ mất liên kết).
- **Trạng thái**: code + test xong, đã commit trên `main`; migration `0080` đã áp DB dùng chung (22/10/2026); chưa push/deploy. Spec: `docs/superpowers/specs/2026-10-22-customer-notes-design.md`.
### Cập nhật 22/10/2026 — Nháp VAT: dán mã hóa đơn là xử lý luôn

- **Vấn đề**: kế toán luôn biết sẵn hóa đơn cần sửa nên không dùng bảng tick chọn từng chứng từ; dán mã xong vẫn phải bấm "Thêm vào danh sách" rồi "Xử lý chứng từ đã chọn", và không xem được nội dung hóa đơn ngay trên trang.
- **Giải pháp**: chỉ còn ô dán mã + Cơ sở + nút Xử lý (một bước); danh sách hóa đơn đã dán bấm được để xem chi tiết như hộp "Chi tiết giao dịch" ở dashboard.
- **Thành công**: dán mã, bấm một nút là có kết quả phân bổ; mã lỗi được chỉ rõ mà không chặn các mã đúng.
- **Ngoài phạm vi**: chế độ "Dán dữ liệu" (cột Excel), tab Tạo QR, thuật toán phân bổ và bảng kết quả không đổi.

## Cập nhật Chi tiết khách — 23/10/2026

Bổ sung Diện tích, kênh bán Khác và đánh giá Rất to. Đánh giá quy mô do Quản lý thực hiện riêng, cạnh danh sách người sửa và lịch tiếp khách gọn. Thông tin dài xuống dòng, Note cũ xem bằng cuộn trong khung; xem ảnh lớn chuyển được ảnh trước/sau. Bảng doanh số chỉ hiển thị ngày tiếp khách; chỉnh ngày trong Chi tiết khách. Quy tắc Note và quyền sửa thông tin chung giữ nguyên. Thiết kế đã duyệt trong `docs/superpowers/specs/2026-10-23-customer-profile-refinement-design.md`; migration 0084 chưa áp DB thật, chưa deploy.


23/10/2026: Dự kiến hàng về bổ sung **Ghi chú khác** từ cột G của 7 nguồn CONT; quyền riêng `reports.products.expected.otherNote`, mặc định Quản lý, cho phép cấp riêng từng tài khoản; áp dụng bảng, chi tiết, API và xuất Excel/HTML. Migration 0086 đã áp DB, đã nạp 5.839 ghi chú trên 13.044 dòng; code chưa deploy.

## Bổ sung 23/10/2026 — Kế toán – Tra cứu VAT

- **Vấn đề**: sale tra tồn VAT và hàng sắp về bằng một app Apps Script riêng (link khác, đăng nhập khác) trước khi báo khách và tạo ORDER VAT.
- **Giải pháp**: trang "Tra cứu VAT" trong menu Kế toán của web, giữ nguyên cách dùng và kết quả của app cũ (2 tab Hàng VAT có sẵn / Hàng sắp về, dán nhiều mã), có nút qua lại với ORDER VAT.
- **Người dùng**: Nhân viên sale (chính), Kế toán, Quản lý.
- **Thành công**: tra cùng một mã cho cùng dòng VAT và dòng sắp về như app cũ logic v12 (đối chiếu 23/10/2026: 3.142 sản phẩm; `TALEWS` 3 dòng VAT11629, CONT 10-10Y "Đang chờ khai" 972); sau đó có thể bỏ link Apps Script.
- **Ngoài phạm vi**: cột tình trạng vận chuyển từ bảng CONT, nút tạo ORDER VAT điền sẵn mã, đổi tab nguồn của Nháp VAT / ORDER VAT, lưu dữ liệu vào DB.
- **Việc cần xác nhận với người làm sheet**: "DK về 2" có lấy dữ liệu bằng IMPORTRANGE không (nếu có, có thể trả `#REF!` như sheet DK VỀ cũ; trang sẽ báo lỗi rõ).

Cập nhật gần nhất: 23/10/2026.

# Cập nhật nghiệp vụ 23/10/2026 — quản lý level giá trên Dashboard

Quản lý lọc khách theo kênh bán/quy mô đánh giá và xuất thông tin Chi tiết không kèm Note. Level giá được quản lý độc lập với email KiotViet sau bước sao lưu ban đầu, dùng chung các mã cùng tên HN/SG; Quản lý hoặc người được gán sửa được thay trực tiếp trên bảng. Thay đổi chỉ ảnh hưởng các hóa đơn kiểm tra được chụp sau đó; bản chụp cũ giữ nguyên để đối soát. Mã đang kiểm chứng cục bộ, chưa chuyển dữ liệu vận hành hoặc deploy (migration 0087).

Khi cần đổi level giá hàng loạt (hàng trăm khách), người có quyền tải file Excel lên, xem trước thay đổi rồi mới áp dụng, thay cho sửa tay từng khách.
Người có quyền sửa level điền thêm nhãn "Khách mới"; SĐT và địa chỉ khách xem/sửa trong Chi tiết; có script nhập từ file Excel DS khách.

24/10/2026: Dự kiến hàng về bổ sung khung tổng hợp theo CONT (Tên CONT, Trạng thái, Dự kiến) kèm 3 chỉ số xếp dọc và bộ lọc Trạng thái; dùng lại dữ liệu và quyền sẵn có.

# 24/10/2026 — Chuông thông báo lưu Postgres

Người dùng phản ánh tài khoản quản trị không có lịch sử thông báo. Nguyên nhân: chuông lưu trên đĩa tạm của máy chủ nên mất sau mỗi lần cập nhật web. Nay lưu trong cơ sở dữ liệu nên lịch sử chuông được giữ lại. Người nhận thông báo nghỉ phép vẫn theo phòng ban và cơ sở được giao duyệt.

# 24/10/2026 — Báo cáo dùng tên hiện tại của khách/hàng

Khi khách hoặc hàng hóa được đổi tên trên KiotViet, báo cáo trước đây vẫn hiện tên cũ ghi trên chứng từ. Nay báo cáo hiển thị tên hiện tại, và khách cùng tên nhưng khác mã được tính là một khách trong Báo cáo hàng hóa. Số liệu tháng đã chốt giữ nguyên tên lúc chốt. Chứng từ cũ không có mã khách có thể chưa khớp lại sau khi đổi tên trong báo cáo kinh doanh tháng (chưa xử lý).

Cập nhật gần nhất: 27/10/2026.

## Cá nhân tự rút đơn nghỉ phép — 26/10/2026

Nhân viên đổi kế hoạch được tự xóa vĩnh viễn đơn của mình trước buổi nghỉ đầu tiên, dù đang chờ, đã duyệt hay bị từ chối; áp dụng đơn gửi từ web và Telegram. Người duyệt liên quan được báo hủy, lịch và thống kê bỏ đơn. Không cho quản lý hủy thay, không áp dụng nghỉ không phép HR ghi nhận, không hủy sau giờ bắt đầu. Có xác nhận trước khi xóa, không cần duyệt lại.

## Bổ sung 27/10/2026 — Chỉ định vị trí trên Vòng đời đơn hàng

Khi đơn đã gửi kế toán, Quản lý chỉ định hàng của đơn lấy từ thùng/vị trí nào trong kho ngay trên trang Vòng đời đơn hàng, thay vì ghi tay. Hệ thống gợi ý thùng nguyên, **giữ chỗ** theo mã hàng đã gộp và cơ sở HN/SG (khả dụng = lượng ghi chú trừ giữ chỗ của đơn khác đang nhặt), in **phiếu nhặt** 9 cột, rồi khi kho lấy xong thì **Xác nhận nhặt** để trừ thùng thật trong sổ Vị trí hàng (VT Hà Nội/Sài Gòn), hoặc **Hủy nhặt** để hoàn lại đúng như trước. Mỗi đơn/cơ sở chỉ có một chỉ định hoạt động; sau hủy có thể chỉ định lại, trạng thái danh sách lấy lần chỉ định mới nhất kể cả đã hủy. Xác nhận/hủy lặp không được trừ/cộng hai lần. Mỗi bước lưu lịch sử người thực hiện. Đợt đầu chỉ Quản lý dùng (cấp thêm cho tài khoản khác được), chưa gồm kiểm kê, thực nhặt/lấy bù và thông báo chuông.

Rà soát bản trước khi sửa ngày 2026-10-27 ghi lỗi xử lý vị trí/quy cách đổi sau giữ chỗ, số lượng lẻ, tiền khi gộp dòng và popup khi mất mạng ([báo cáo](../superpowers/reviews/2026-10-27-pick-assign-review.md)). Prototype chỉ là demo, 92/92 test đạt không chứng minh luồng DB thật đã hoàn chỉnh.

**Quy tắc đã được người dùng chốt trong đợt sửa:** nhặt theo số chiếc nguyên, số thùng quy đổi vẫn có thể lẻ. Phiếu đã in phải giữ đúng vị trí và cách lấy; đổi mã/vị trí/quy cách làm phiếu không còn đúng thì hủy và chỉ định lại, không âm thầm trừ ở chỗ mới. Đơn khác giảm tồn bình thường không làm phiếu mất hiệu lực nếu vẫn lấy đúng và đủ. Tiền trên phiếu giữ từng dòng giá/chiết khấu gốc; cùng mã không bị mất tiền vì bình quân giá. Phiếu A4 theo mẫu kho người dùng cung cấp, vẫn có cột ST; thông tin lấy hàng theo mã chỉ xuất hiện một lần khi có nhiều dòng giá. Mất mạng cho đóng/thử tải lại, kiểm trạng thái trước thao tác tiếp để tránh gửi lặp. Phiếu cũ thiếu dấu vết được hủy/chỉ định lại; lịch sử đã nhặt lẻ hoặc lệch phải đối soát trước hoàn. Đợt sửa đang kiểm chứng cục bộ theo [thiết kế](../superpowers/specs/2026-10-27-pick-assign-hardening-design.md), chưa nghiệm thu vận hành.

**Trạng thái bốc hàng (27/10/2026, tối).** Cột **Trạng thái bốc** ở Vòng đời đơn hàng cho người phụ trách thấy đơn đang ở bước nào: Chưa bốc, Đang bốc, Đã bốc, Đã hủy. In phiếu là chỉ giữ chỗ hàng (cột "Có thể bốc" ở VT Hà Nội/Sài Gòn giảm), số lượng thực tế trong kho chỉ đổi khi đơn sang Đã bốc; có thể in lại đơn Đang bốc (coi như hủy phiếu cũ, in phiếu mới). Người có quyền chỉ định đổi tay Đang bốc → Đã bốc hoặc Đã hủy; người khác không thấy cột. Đơn Đang bốc mà Kiot đã hoàn thành thì tự sang Đã bốc, Kiot hủy thì về Chưa bốc; đơn Đã bốc là trạng thái cuối và không bị Kiot hủy. Đã hủy được coi như chưa từng bốc. Khi số thùng đã chỉ định lệch SL trên Kiot (Đang bốc hoặc Đã bốc), dòng đơn tô đỏ kèm cảnh báo lệch SL và tự hết khi Kiot cập nhật khớp lại. Phiếu in đổi thứ tự cột (Ghi chú, Vị trí, Thùng, Thực nhặt), ô Vị trí ghi gọn (1 vị trí chỉ tên vị trí, nhiều vị trí mỗi dòng `VT: SL`), và ghi chú thùng chấp nhận thêm cách viết `9*12` (= `9T x 12`).

**Sửa chỉ định khi đang nhặt, phiếu theo kho, Đã xử lý lệch SL (27/10/2026, khuya).** Không còn nút Chỉ định lại: đơn Đang nhặt được sửa vị trí/số lượng ngay trong hộp chỉ định rồi lưu bằng nút “Cập nhật chỉ định & In phiếu” (chưa lưu thì chưa cho xác nhận nhặt hoặc in đơn, tránh xác nhận nhầm bản cũ); Đã hủy chỉ định mới ngay; Đã bốc chỉ xem. Các vị trí của mỗi mã hàng được xếp theo thứ tự hệ thống ưu tiên bốc (vị trí gợi ý trước) thay vì theo tên kho. Phiếu in sắp dòng theo vị trí kho đầu tiên (theo chữ cái đầu cột Vị trí) để người kho đi lấy theo tuyến, cột TT vẫn đánh 1, 2, 3. Với đơn Lệch SL bốc, người có quyền chỉ định mở chi tiết đơn và bấm **Đã xử lý** khi đã xem xét mà không đổi số lượng: cảnh báo chuyển sang “Đã xử lý” màu vàng, và tự hiện lại nếu Kiot sửa tiếp làm số lệch thay đổi. Cần áp thêm migration `0098`.

**Sửa vị trí kho ngay khi chỉ định (31/10/2026, chưa commit/deploy):** số thùng thực tế ở kho hay lệch với sổ Vị trí hàng, nên người bốc có **cả** quyền chỉ định và quyền sửa VT Hà Nội/Sài Gòn được thêm vị trí mới, sửa ghi chú số thùng (gõ `+1T x 50` để cộng thêm, gõ `0` hoặc để trống là hết hàng — hỏi xác nhận rồi xóa) hoặc xóa vị trí của các mã hàng trong đơn ngay trong hộp Chỉ định vị trí, không phải chuyển sang trang VT. Sửa vị trí được lưu vào sổ VT ngay (lịch sử ghi người bấm kèm "Chỉ định đơn <mã>", trang VT tự cập nhật) và hệ thống chỉ gợi ý lại mã vừa sửa; phân bổ của đơn vẫn chỉ lưu khi bấm Xác nhận & In / Cập nhật chỉ định & In phiếu. Để không làm hỏng phiếu đã in của đơn khác: vị trí đang được đơn Đang bốc khác giữ chỗ vẫn sửa được nhưng không hạ dưới phần đang giữ, không đổi quy cách khiến phiếu đó không lấy được nữa, và không xóa được; đơn Đã bốc chỉ xem. Quy tắc này áp dụng cả khi sửa ghi chú trên trang VT Hà Nội/Sài Gòn (trước đây chỉ bị phát hiện lúc xác nhận nhặt).

**Sửa SL cần nhặt và cảnh báo chỉ định (30/10/2026; 2 cảnh báo Lệch Kiot / Lệch SL trong đơn ĐÃ GỠ 02/11/2026 — Vòng đời chỉ còn 6 cảnh báo giao hàng; sửa SL cần nhặt vẫn giữ, chỉ lưu nội bộ):** người có quyền bốc có thể sửa tay số lượng cần nhặt khi chỉ định (vd kho chỉ đủ 5 thùng x 100 nên nhặt 500 thay vì 600); phiếu in ghi số đã sửa và giữ thứ tự dòng như đơn Kiot. Hệ thống cảnh báo **Lệch Kiot** (số đã sửa ≠ số trên đơn Kiot, hết khi Kiot sửa khớp) và **Lệch SL trong đơn** (số chọn theo thùng ≠ số cần nhặt), có trong bộ lọc cảnh báo của Vòng đời đơn hàng; thay cho cảnh báo “Lệch SL bốc” và nút “Đã xử lý” cũ.

**Có thể bốc và ST đầy đủ khi chỉ định (28/10/2026).** Hộp chỉ định cho người bốc thấy thêm số **Có thể bốc** (tồn còn lại sau khi trừ số đang chọn) và cột ST ghi đầy đủ quy cách thùng đã gộp từ mọi vị trí, ví dụ `5T x 100 + 2T x 50 - 30`, để biết ngay phải lấy bao nhiêu thùng loại nào và phần lẻ trừ đi. Phiếu in chưa đổi.

Trạng thái: đang làm trên nhánh `feat/lifecycle-pick-assign`, **chưa merge, chưa migrate (`0096`, `0097`, `0098`), chưa deploy**; phần trạng thái bốc và đợt khuya chưa commit.

Cập nhật gần nhất: 28/10/2026.
## Bổ sung nghiệp vụ in phiếu kho — 28/10/2026

Kho được chọn thêm Phiếu xác nhận giao hàng theo mẫu bảy cột và ba phần ký nhận. Tất cả phiếu chỉ hiện tên hàng, bỏ mã trong ngoặc; nội dung và số liệu lấy từ đơn/chỉ định đã lưu và không được chỉnh trên màn hình in. Cho phép căn trình bày bằng độ rộng cột, font và cỡ chữ, dùng cả khi tải HTML. Các thao tác căn/in không thay đổi đơn hàng hay tồn kho.

28/10/2026 — **Form phiếu in dùng chung:** kéo viền chỉnh độ rộng cột/chiều cao hàng, bôi đen và Ctrl+] / Ctrl+[ chỉnh cỡ chữ (7–36pt), bỏ ô chọn định dạng. Lưu PostgreSQL theo mẫu `order`/`delivery` cho mọi người, mọi phiên/máy; GET/PUT `/api/shipment/pick/print-layout/:template` cần `shipment.pick`; kiểm tra version chống ghi đè (409). Chỉ lưu định dạng, không sửa text/số liệu. Migration `0100_shared_print_layouts.sql` chưa áp DB; chưa deploy.

28/10/2026 — Phiếu in: UI thanh công cụ theo ảnh demo (mã đơn, trạng thái form chung, khôi phục, phím tắt; responsive sáng/tối), kéo viền chỉnh cột/hàng; Thùng căn giữa, gộp quy cách chỉ trong cùng khu và nối cộng giữa khu. Lời lưu ý theo sát khối ký, bỏ đẩy đáy/min-height gây trang lẻ khi in 120%; Edge/PDF xác nhận phiếu ngắn còn 1 trang. Không đổi API/migration/tính SL nguồn.

Cập nhật gần nhất: 28/10/2026 (chỉnh sửa khi xem trước import VT).

28/10/2026 — Phiếu in: đồng bộ chiều cao và cỡ chữ mọi hàng dữ liệu trong bảng, tiêu đề chỉnh riêng. Ctrl+L/R/E căn trái/phải/giữa và Ctrl+B/I đậm/nghiêng cho các cột bôi chọn ở mọi hàng cùng nhóm; ngoài bảng định dạng vùng chữ/đoạn chọn. Form chung JSONB thêm `groups.body/header` (height/size/columns: align/bold/italic), `blocks` (căn đoạn); `fonts` hỗ trợ đậm/nghiêng vùng chữ. Cấu hình áp dụng cả phiếu số dòng khác, qua tài khoản/máy/phiên; giữ kiểm tra version, chỉ lưu khi báo thành công. Không migration/API mới; nội dung chỉ đọc.

- (Lịch sử 30/10/2026, phần ghi ngược Kiot đã gỡ 02/11/2026) Chỉ định vị trí: người có quyền chỉ định kéo-thả (nhấn giữ) để đổi thứ tự dòng hàng trong hộp và trên phiếu in (chỉ trong lần mở hộp, không lưu); xóa dòng hàng khỏi đơn và sửa số lượng cần nhặt đều **ghi ngược lên đơn KiotViet** ở mọi trạng thái đơn, có hộp xác nhận, đối chiếu sau khi ghi, tự khôi phục nếu Kiot ghi lệch và nhật ký người thao tác. Không cho xóa dòng hàng cuối cùng của đơn.

## Bổ sung 02/11/2026 — Kiểm kê trên web

- Thay tab "KIỂM KÊ HN T10" của sheet kiểm kê: không còn xuất đơn TEAM / danh sách hàng từ KiotViet rồi dán vào sheet; web tự lấy số đếm từ đơn TEAM, tồn và giá vốn từ dữ liệu đồng bộ.
- Ba quản lý kiểm kho (Thắng, Quân, Hưng) làm chung một bảng thay cho ba tab sao chép riêng; giao mã cho người kiểm lại, ghi trạng thái và lý do; bảng đếm số mã mỗi người được giao (thay Sheet87).
- Quản lý đóng đợt để chốt số liệu; đợt sau tự có cột "KK trước sai".
- Bảng web có đủ 23 cột như tab T10 (kể cả Trang in, Giờ in, Do KK trước, Kiểm SG/HN) và bấm tiêu đề để sắp xếp; kiểm kê Sài Gòn dùng chung cách làm và đối chiếu chéo với Hà Nội; dán nhanh một cột từ Google Sheets thay cho gõ tay; nạp thêm tab KIỂM SG.
- Chưa làm: chia team/khu, thưởng/phạt; cân bằng kho trên KiotViet vẫn làm tay.
- **Trạng thái (03/11/2026):** mỗi mã chọn một trong 7 loại (Mất, KK trước, OK, Nhầm SG/HN, Thừa, Lẫn, Chưa XL), màu tự động theo loại; phía trên bảng có thẻ tổng số mã và giá trị chênh theo từng trạng thái, bấm thẻ để lọc.

**Chỉ định vị trí không sửa đơn KiotViet (02/11/2026, chưa commit/deploy):** dashboard không còn ghi gì lên đơn đặt hàng KiotViet. Nút **Xóa dòng** chỉ bỏ mã hàng khỏi chỉ định và phiếu in của kho (đơn Kiot giữ nguyên; đơn phải còn ít nhất một dòng); mở lại chỉ định thấy dòng “Đã bỏ: MÃ ↺” để đưa mã trở lại. Sửa số lượng cần nhặt chỉ ghi trên phiếu in, không đổi đơn Kiot. Phiếu in theo đúng thứ tự dòng đang thấy trong hộp (đã kéo-thả hoặc đã sort cột; không sort thì theo thứ tự đơn Kiot). Bỏ hai cảnh báo Lệch Kiot và Lệch SL trong đơn; Vòng đời đơn hàng chỉ còn 6 cảnh báo giao hàng.

- **Đơn xuất kho VT (02/11/2026, chưa commit/deploy):** hàng mới về ghi vị trí CONT, người bốc ghi lại vị trí thật; kho lập một Đơn xuất kho tạm dùng chung để ghi phần đã bốc (gõ theo tên hàng), chốt đơn mới trừ tồn VT, cho phép ra số âm để bù khi xếp hàng lên vị trí; lịch sử VT lưu người chốt và mã đơn, bấm xem lại chi tiết đơn.
- Kiểm kê (04/11/2026): khi số liệu đợt nạp từ sheet đã cũ, Quản lý nạp lại từ sheet (xem trước rồi mới thay) thay vì phải xóa tay trong DB; đợt sai thì hủy (ẩn, khôi phục được, không mất dữ liệu); người kiểm chọn được đợt nào làm số "KK trước" của đợt đang mở.

- Kiểm kê (05/11/2026): Tổng kiểm tự cập nhật từ đơn của các đội `TEAM` + số, quản lý thấy ngay đơn nào chưa được tính vì sai ngày và sửa được ngày của đợt; giá vốn trên web khớp KiotViet với độ trễ tối đa khoảng 20 phút.

- Kiểm kê (05/11/2026): sau khi thêm hàng vào đơn TEAM trên KiotViet, người kiểm bấm **Cập nhật đơn Kiot** để thấy Tổng kiểm mới ngay, không phải ngồi chờ.

- Kiểm kê (05/11/2026): thao tác không mở lại được như Đóng đợt được tách khỏi các nút thường dùng để tránh nhấn nhầm.

- Kiểm kê (05/11/2026): thấy đủ hàng đang hoạt động kể cả hàng không có tồn, và xuất file thống kê tự chỉ ra dòng có quy cách lệch số lượng hoặc nhập sai, không phải tự nhân tay.

- Kiểm kê (05/11/2026): đóng đợt giữ nguyên dữ liệu trước khi xóa khách TEAM, và anh kho vẫn ghi được kết quả kiểm lại vào đợt đó.

Cập nhật gần nhất: 05/11/2026 (Kiểm kê: đóng đợt vẫn sửa được; đủ sản phẩm, file thống kê; chống đóng đợt nhầm; nút Cập nhật đơn Kiot; gom đơn TEAM + số, sửa ngày đợt, giá vốn khớp KiotViet; trước đó 04/11/2026: Kiểm kê: KK trước chọn tay, hủy đợt, nạp lại sheet; trước đó 02/11/2026: Kiểm kê trên web: đủ cột T10, Sài Gòn, dán cột; trước đó: Chỉ định vị trí: kéo-thả, xóa dòng, ghi ngược Kiot; trước đó: gỡ module Vị trí hàng cũ; VT Đơn xuất kho + số lượng âm, migration 0104; Chỉ định vị trí không sửa đơn KiotViet: Xóa dòng/SL cần nhặt chỉ nội bộ, phiếu in theo thứ tự trong hộp, gỡ cảnh báo Lệch Kiot / Lệch SL trong đơn) — trước đó 31/10/2026 (Chỉ định vị trí: thêm/sửa/xóa vị trí VT ngay trong hộp, bảo vệ giữ chỗ đơn Đang bốc khác; trước đó 30/10: kéo-thả, xóa dòng, ghi ngược Kiot; gỡ module Vị trí hàng cũ).


## 03/11/2026 — Tăng tốc chỉ định và in phiếu (cục bộ, chưa deploy)

Đường chỉ định tra đúng mã đơn HN/SG và dùng lại quy tắc gộp Vòng đời/Accounting, không tải toàn bộ đơn hoặc tính cước/điều chuyển. Ghi dòng chỉ định theo lô trong cùng giao dịch/khóa PostgreSQL; bản in tiếp tục dùng snapshot sau commit. Tải trước tài nguyên phiếu và QR song song; chỉ cho in khi form chung đọc mới thành công và không còn lượt lưu form đang chạy.

Redis/Valkey dùng cho SĐT sale (fresh 5 phút, last-good tối đa 30 phút, worker hiện có làm mới 4 phút) và nguồn Sheets/lịch sử Vòng đời (15 giây, generation token chống ghi cache cũ kể cả eviction). Không cache tồn, giữ chỗ, auth hoặc form in. Redis lỗi thì đọc nguồn, lệnh cache tối đa 150ms, hàng đợi client tối đa 100 lệnh; cold SĐT chỉ chờ 1 giây. `REDIS_ENABLED=false` hoặc thiếu `REDIS_URL` dùng cache RAM; khi bật cần `REDIS_NAMESPACE` riêng môi trường và private URL cùng vùng trên web/worker.

Server-Timing cho `/api/shipment/pick/*`; browser measures `tokosi.pick.assets/render/layout/preview-ready/submit-ready` không chứa dữ liệu đơn. Monitor bổ sung eventLoopP95/Max, poolTotal/Idle/Waiting, cacheHit/Miss/Error/Bypass bên cạnh RSS/heap.

Kiểm chứng/triển khai: xem [kế hoạch Redis](../../tasks/redis-performance/plan.md), [benchmark cục bộ](../../tasks/redis-performance/benchmark.md) và [runbook](../../tasks/redis-performance/rollout.md). Giữ worker Singapore hiện có; tạo web Singapore thay thế Oregon sau kiểm chứng. Chưa thay đổi dịch vụ Render/domain hoặc xác nhận p95 production; không migration. Integration Redis thật đang chờ TEST Redis; công cụ browser dừng vì không xác định chắc chắn URL Windows.

Cập nhật gần nhất: 03/11/2026 (Kiểm kê: trạng thái 7 loại và thẻ tổng).

Cập nhật gần nhất: 03/11/2026.

## 03/11/2026 — Tra cứu lịch sử mua và trả theo hàng hóa

Người xem Báo cáo chung mở một hàng hóa để tra cứu thêm hóa đơn hoàn thành và trả hàng thành công trong 90 ngày gồm hôm nay, giữ phần doanh số/khách và biểu đồ cũ. Tìm khách và chọn loại giao dịch làm bốn tổng mua/trả (số lượng và lượt chứng từ) thay đổi đồng thời, giúp đối chiếu hành vi mua/trả của khách; phân trang không làm thay đổi tổng. Giá vốn lịch sử chỉ hiển thị cho người có quyền xem giá; dữ liệu nguồn chưa xác minh được thì hiện “—”, không thay bằng giá bán hoặc giá vốn hiện tại. Không thay quy trình tạo hóa đơn/trả hàng, không ghi KiotViet. Cục bộ trên main, chưa deploy.

Cập nhật gần nhất: 03/11/2026.

## 04/11/2026 — Hàng hóa 90 ngày

Bổ sung mục 4 trong tab Hàng hóa để so sánh sức bán danh mục gộp hai miền, chỉ mã hàng đang hoạt động (is_active IS NOT FALSE ở ít nhất một cơ sở) qua ba khoảng 30 ngày liên tiếp và tổng 90 ngày. Mỗi khoảng thể hiện số lượng, doanh số, giá trung bình, số khách, lượt mua và ba khách lớn nhất kèm tỷ trọng/DS/SL. Dữ liệu chỉ từ hóa đơn/trả hàng thành công trong DB; trả hàng ảnh hưởng SL/DS theo ngày trả, không giảm số khách/lượt mua. Khách gộp theo tên hiện tại. Dùng báo cáo tính sẵn hằng ngày 02:00 giờ Việt Nam, kết thúc hết hôm qua, để web đọc nhanh và số liệu ổn định trong ngày. Đợt này đã tạo DB/nạp đầu 11.135 mã (06/08–03/11/2026), code lịch sẵn sàng chờ deploy worker. Giao diện mục 4 và API đọc đã làm xong (cùng ngày, chưa deploy): người có quyền xem doanh số hàng hóa (`reports.products` + `reports.products.sales`) tìm theo mã/tên, sắp xếp và phân trang bảng 26 cột, thấy rõ thời điểm dữ liệu cập nhật; web chỉ đọc số liệu tính sẵn, không có nút làm mới. Tài khoản thiếu quyền không thấy mục này. Chưa có số liệu thì báo “chưa nạp báo cáo”, lỗi thì cho thử lại, không bao giờ hiển thị thành số 0.

Cập nhật gần nhất: 04/11/2026.

Cập nhật gần nhất: 04/11/2026.

## Bổ sung 04/11/2026 — Theo dõi khách mua và đơn tạm theo hàng hóa

Hộp Chi tiết hàng hóa giúp người dùng xem nhanh chỉ số cạnh biểu đồ, so sánh doanh số từng khách qua ba kỳ 30 ngày liên tiếp và xem lịch sử bán/trả/đặt. Phiếu tạm được trình bày riêng với số lượng và số đơn đặt, không làm tăng doanh số hoặc số mua hoàn thành. Bảng giao dịch có mã kèm cơ sở HN/SG, tìm khách, lọc loại, sắp xếp và xuất Excel đầy đủ theo lựa chọn đang xem. Dùng trên điện thoại/máy tính với giao diện Sáng/Tối, giữ phân quyền hiện hành. Triển khai cần migration 0108 và tính lại dữ liệu tổng hợp; chưa áp DB thật/chưa deploy.

Cập nhật gần nhất: 04/11/2026.


## Thu mua — PR production 05/11/2026

Thêm /thu-mua/dat-hang/ và /api/purchase-orders với quyền purchase.view/edit/import/export/depart/arrive; mặc định chỉ Quản lý, quyền mở rộng qua cơ chế cấp quyền hiện có. Module có bảng Chỉ số cont và Đặt hàng sửa trực tiếp, lọc riêng theo tài khoản, dropdown NV/cont/trạng thái, tách .01/.02 đệ quy, sửa hàng loạt, undo/xóa mềm/khôi phục, import toàn bộ hợp lệ mới ghi, audit/realtime và bộ công thức dùng chung. Source gate ngăn job Sheet và web ghi đè nhau.

Migrations Thu mua được đổi sang 0110–0116 vì main đã dùng 0101–0109 và 0114 (0114_stocktake_frozen_lines.sql). db/ensurePurchaseSchema.js hiện đăng ký 9 migration Thu mua 0110–0113, 0115–0119 khi web startup (0119 seed riêng danh mục NV từ buyer hiện có), transaction/advisory lock/rollback, không chạy migration khác. Nguồn mặc định Sheets được giữ nguyên; không seed đơn hàng/cutover hay thay dữ liệu đọc cũ trong lần deploy code. Backup và đối soát dữ liệu thật là bước riêng được mô tả tại server/purchaseOrders/ROLLOUT.md. Mockup/fixture dữ liệu thử không đưa lên production. Luồng phát hành: branch → PR → CI/review → merge main → Render auto-deploy; không thao tác Render dashboard.



### Thu mua — phạm vi v1 đã chốt, 03/11/2026
Lên list bằng mã và lấy lần lên list gần nhất; xếp/chuyển/tách cont dùng chung Dự kiến hàng về; khóa nhánh .01/.02 đệ quy; chi phí nhập tay. Xuất cont ghi số thực xuất; trạng thái 4 chỉ xác nhận đã về, không nhận đủ/khớp Kiot/cộng tồn. Cho sửa sau xuất có lịch sử. Mockup chưa phải module production; import yêu cầu đúng toàn bộ, không lưu một phần; nguồn seed còn chờ chốt.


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


### 03/11/2026 — Chốt lại thao tác phương án cont ngay trong Đặt hàng
- Yêu cầu mới thay thế khung Xếp cont hai bảng: ẩn hoàn toàn khung/nút chọn–so sánh cont, giữ các helper nghiệp vụ cũ để tương thích lịch sử; production đưa + Tạo cont về thanh tác vụ Đặt hàng.
- Mockup thêm public/prototypes/thu-mua/planning.js: sửa ô số lượng, mã, cont trên bảng tạo bản nháp; Chỉ số cont/KPI phản ánh ngay cả cont nguồn và đích, không lấy bộ lọc bảng dưới làm tập dữ liệu tính cont. Hiển thị tấn/m³ so giới hạn xe, phần còn/vượt và cảnh báo thiếu số đo. Thiếu số đo không được coi là phù hợp; cảnh báo tham chiếu không khẳng định chắc chắn xếp vừa thực tế.
- Thêm mã bất kỳ qua form lấy lại dữ liệu lần đặt gần nhất; chọn cont để thử, chưa cấp khóa chính thức đến khi xác nhận. Có Hủy bản nháp, kiểm trước/phiên bản khi lưu, không đưa dòng mới chưa lưu vào export. Production lưu draft/newRows riêng theo user trong sessionStorage; bản nháp không phát SSE.
- API tạo dòng nhận contId tùy chọn; PATCH dòng nhận contId cùng số lượng trong một giao dịch, kiểm khóa lạc quan của cùng trường. Không còn bắt buộc mã mới phải đi qua hàng chờ nếu người dùng đã chọn cont trong form.
- Trạng thái cont là dropdown 1–4 trực tiếp, cho sửa lại, không mở wizard bốc/xác nhận về. POST /api/purchase-orders/status vẫn yêu cầu view + edit; đích 3 cần depart, đích 4 cần arrive; kiểm version, audit status_edit, projection nguyên tử. Không tự cộng tồn, không tự ghi nhận đã nhận đủ, không bịa ngày/kho hoặc ảnh chụp thực xuất. Luồng depart/arrive có manifest cũ vẫn tồn tại ở API, không phải điều kiện dropdown mới.
- Nút Việt/中文 chỉ áp dụng #mainHead / #orderTable th (43 nhãn gồm khóa dòng); không đổi bảng Chỉ số cont, bộ lọc, tác vụ, popup hay dữ liệu.
- Chưa migrate/seed/chuyển nguồn/deploy; source_mode=sheets vẫn chặn ghi. Kiểm DOM/mockup/Excel/API/service/quyền/scoped headers bằng bộ kiểm tra liên quan; PostgreSQL thật/nhiều tài khoản thực vẫn là bước staging.


05/11/2026 — Hoàn thiện năng suất trên mockup Thu mua bằng public/prototypes/thu-mua/productivity.js: dán vùng Excel kiểm cả vùng trước staging; Enter/Tab điều hướng; đặt lại từ lần lên list gần nhất; chuyển cont nhiều dòng; bộ lọc nhanh riêng; danh sách lỗi có điều hướng ô. Thêm hoàn tác từng thao tác và từng lần lưu với so sánh trạng thái dòng trước khi khôi phục, tách xử lý hai nhánh; xóa mềm có xác nhận/lưu, khôi phục và audit, stale delete chặn cả lần lưu. Dữ liệu thử/lịch sử/undo giữ theo sessionStorage; menu Tác vụ tránh thêm quá nhiều nút. Hướng dẫn public/prototypes/thu-mua/USAGE.md. Đây là mở rộng mockup, chưa có API/DB cho xóa/khôi phục/undo và chưa triển khai các tiện ích này vào trang production.


05/11/2026 — Chuẩn bị production Thu mua: chuyển các tiện ích dán bảng/bàn phím/đặt lại/chuyển cont/lọc nhanh/soát lỗi sang purchase.js; dropdown NV theo mô tả HR/ID cũ (được thay bằng danh mục Thu mua độc lập và snapshot buyer từ 07/11/2026, xem hợp đồng 0119 bên dưới). Thêm migration 0102_purchase_operations.sql (chưa chạy): xóa mềm và snapshot thao tác máy chủ, API trash/delete/restore/operations/undo có quyền edit/view, actor ownership, CAS và projection trong cùng transaction. Hoàn tác nhiều bước và hai nhánh tách được kiểm trước khi đảo; import/xuất/nhận không hoàn tác bằng endpoint này. Có công cụ purchaseOrdersReconcile.js đọc hai JSON chuẩn hóa, không ghi DB. Chi tiết schema/giới hạn/cách đối chiếu tại server/purchaseOrders/ROLLOUT.md. Chưa seed/chạy migration/cutover/deploy; chưa đối chiếu nguồn thật hay kiểm nhiều trình duyệt/máy chủ thật.


05/11/2026 — Đợt hoàn thiện trước nghiệm thu: thêm 0103_purchase_requests.sql chưa áp dụng, mã Idempotency-Key theo tài khoản/fingerprint và kết quả ghi chung transaction; UI outbox giữ request qua mất mạng/reload, chỉ dọn đúng draft đã gửi khi xác nhận lại, không mất draft khác. Đồng bộ ghim dòng cont live với mockup (chọn theo dõi không tự lọc), lịch sử theo họ khóa và chỉ dblclick Mã SP. Hoàn tác có preview trường/giá trị, audit có liên kết operation. Tối ưu lookup và không dựng packing ẩn; có test 5,001 dòng UI và 5,000 dòng/500 sửa service. Bảng phạm vi server/purchaseOrders/READINESS.md ghi 38/40 tiêu chí đã triển khai/kiểm cục bộ (95% triển khai), không phải nghiệm thu production; nguồn thật và staging nhiều tài khoản là hai cổng bắt buộc còn lại. Chưa migrate/seed/cutover/deploy.


05/11/2026 — Quyết định mới thay thế quy tắc VC dòng nhập tay: Tiền VC từng mã = tổng m³ mã × VC/m³ cont. Tính lại khi đổi số thùng, số đo, cont hoặc cước cont; Tiền VC dòng là cột suy ra, không nhập/import đè. Giá NET và projection dùng cùng phân bổ. Cước cont nhập tay chia cho tổng m³ cont; thiếu số đo thì chưa phân bổ để tránh tính sai. Giữ độ chính xác đơn giá khi tính, làm tròn đồng khi hiển thị. Dòng cont ghim cho sửa Tiền VC và công thức qua cùng luồng kiểm tra/lưu của bảng gốc. Chưa áp migration hoặc deploy.

05/11/2026 — Thu mua: bổ sung trang dùng thử dữ liệu mẫu tách biệt (`?trial=1`), cùng giao diện/nghiệp vụ/quyền purchase.*; cho thử thêm/sửa/cont/import/hoàn tác trên schema riêng, không chuyển nguồn chính hoặc cập nhật Dự kiến hàng về/tồn kho. Thay thế giới hạn trước đây chỉ có thể xem dữ liệu mẫu ở production; dữ liệu nghiệp vụ thật chưa được nạp hoặc cutover.

05/11/2026 — Thu mua: khóa dòng cấp ngay khi tạo. `POST /api/purchase-orders/next-key` (quyền `purchase.edit`) trả khóa kế tiếp từ `purchase_order_key_seq`; popup Thêm mã gọi endpoint này nên dòng mới hiện khóa thật thay cho "MỚI". Khi lưu, server nhận lại đúng khóa đó qua `claimKey`: chỉ chấp nhận khóa đúng dạng `D` + 5 chữ số, đã thực sự phát ra từ sequence (`<= last_value`) và chưa có trong `purchase_orders` lẫn `purchase_key_history`; khóa lạ, khóa trùng hoặc khóa đã nghỉ đều báo `ROW_KEY_UNKNOWN` chứ không tự cấp khóa khác. Không gửi khóa thì vẫn tự sinh như cũ nên đường import không đổi. `nextval` không quay lui khi rollback, nên mở popup rồi hủy sẽ bỏ trống một số — đúng quy tắc không tái sử dụng khóa. Không migration.

05/11/2026 — Thu mua (giao diện): bảng Đặt hàng và Chỉ số cont phủ kín bề ngang với mọi số cột, cuộn ngang khi vượt khung; cột số không còn cắt chữ (đệm đủ, tính cả bề rộng tiêu đề). Ô Mã SP: một nhấn mở hộp xác nhận chọn cont rồi mới tách, hai nhấn xem lịch sử, bút chì hoặc F2 mới sửa mã; bỏ nút "Tách dòng". Cột ngày hiển thị ngày/tháng, bấm vào mở ô ngày đầy đủ. Bảng Chỉ số cont bỏ cột rỗng chứa nút "Sửa", còn 14 cột, nút đồng cỡ chữ. Form Thêm mã có gợi ý mã kèm tên và NCC, chọn xong tự điền. Sidebar Thu mua có mục con Đặt hàng / Lịch sử. Không migration, không đổi API.

06/11/2026 — **Vòng đời đơn hàng:** thêm tìm kiếm theo mã/tên hàng để xem những đơn đang chứa một mặt hàng.

## 06/11/2026 — Hàng hóa 90 ngày: Khách hàng theo sản phẩm + Tăng trưởng

Mục 4 tab Hàng hóa chuyển sang bảng theo từng cặp sản phẩm × khách hàng để thấy ngay khách nào đang giảm mua. Mỗi dòng có doanh số 90 ngày, ba kỳ 30 ngày liên tiếp (T.này, T.trước, T.trước nữa), tỷ trọng trong sản phẩm và **Tăng trưởng** = T.này so với trung bình hai kỳ trước. Mức giảm được tô ba màu ngay trên con số % để sale ưu tiên gọi hỏi thăm: **đỏ** khi khách giảm hết 100% (hai kỳ trước có mua nhưng 30 ngày gần nhất không còn), **cam** khi giảm hơn 50%, **vàng** khi giảm dưới 50%; khách mới (hai kỳ trước chưa mua) được tách riêng. Nhãn "Cần check" cũ đã bỏ vì gom hơn một nửa số dòng vào một mức, khó ưu tiên. Người dùng lọc theo tên sản phẩm, tên khách và nhóm tăng trưởng (Tất cả / Giảm hết 100% / Giảm hơn 50% / Giảm dưới 50% / Đang tăng / Khách mới), sắp xếp theo mọi cột và xuất Excel/HTML đúng bộ lọc đang chọn (tối đa 50.000 dòng). Từ 10/11/2026 bảng sắp xếp được nhiều cấp (tối đa 4 cấp): bấm thường vào tiêu đề cột nào cũng thêm một cấp (tăng dần), bấm lại để đổi sang giảm dần rồi gỡ cấp; khi đã đủ 4 cấp thì bấm cột mới sẽ thay cấp cuối; tiêu đề hiện số cấp, có nút "Xóa sắp xếp (N)" và file xuất sắp đúng thứ tự nhiều cấp đang hiển thị. Chỉ người có quyền xem Hàng hóa và doanh số hàng hóa (`reports.products` + `reports.products.sales`) mới xem được; xuất file cần thêm quyền xuất báo cáo. Dữ liệu cập nhật sau mỗi lượt đồng bộ KiotViet, không phát sinh chi phí vận hành mới.

07/11/2026 — Kiểm kê: chỉ gom đơn TEAM có `raw.statusValue = "Phiếu tạm"` ở cả hai cơ sở; số đếm, chi tiết, xuất thống kê, bộ đếm và cảnh báo ngoài khoảng ngày dùng cùng điều kiện. Đơn hủy/hoàn thành/trạng thái khác hoặc thiếu trạng thái bị loại, kể cả dòng đã sửa trên web. Đợt đã chốt giữ nguyên ảnh chụp lịch sử; không migration, chưa deploy.

Cập nhật gần nhất: 07/11/2026.

07/11/2026 — Kiểm kê: bảng đối chiếu hỗ trợ sắp xếp nhiều cột. Bấm tiêu đề để chọn một cột; Shift + bấm để thêm/đổi lớp, tăng → giảm → bỏ. Tiêu đề hiển thị hướng và số ưu tiên; hòa mới xét cột kế tiếp, ô trống luôn cuối. Sắp xếp toàn bộ kết quả sau lọc/tìm kiếm trước khi vẽ; xuất Excel đối chiếu giữ thứ tự mã đang hiển thị. Không đổi schema/API.

Cập nhật gần nhất: 07/11/2026.

07/11/2026 — Kiểm kê: số trên giao diện làm tròn đến số nguyên; ô số lượng khi sửa giữ đầy đủ phần thập phân. Tính toán/sắp xếp/lưu trữ và xuất Excel dùng giá trị gốc. Kiểm thử liên quan 76/76 đạt, kiểm Edge đạt; chưa deploy.

Cập nhật gần nhất: 07/11/2026.

## 07/11/2026 — Sắp xếp nhiều cột dùng chung

Quy tắc đã được người dùng yêu cầu áp dụng cho mọi bảng: bấm thường chọn một cột; Shift + bấm thêm/đổi lớp theo thứ tự ưu tiên; mỗi lớp tăng → giảm → bỏ, đánh lại số 1/2/3 khi bỏ lớp. Tiêu đề hiển thị hướng và số ưu tiên, tên nút hỗ trợ đọc màn hình; ô trống cuối mỗi lớp. So sánh ngày/số theo giá trị gốc; chỉ xét lớp kế khi bằng nhau. Bỏ hết lớp trả lại thứ tự mặc định của từng bảng.

Thiết kế triển khai: public/shared/table-controls.js cung cấp nextSorts / compareValues / syncSortHeaders và áp dụng cho các bảng chi tiết/sort local; cấu hình tài khoản user_table_prefs.prefs thêm mảng sorts, tương thích sort đơn cũ, không migration. server/shared/multiSort.js và multiSort.test.js chuẩn hóa/kiểm whitelist khóa và hướng, tạo ORDER BY chỉ từ biểu thức do máy chủ định nghĩa. Bảng phân trang sort toàn bộ kết quả trước LIMIT/OFFSET; luồng xuất/in dùng cùng ưu tiên hoặc thứ tự mã/ID đã được phân quyền.

Kế hoạch kiểm chứng: (1) test hồi quy nhiều lớp, bằng nhau/NULL, chu kỳ/bỏ lớp và lưu-khôi phục; (2) tích hợp nhóm Dashboard/Nhân sự/Tài khoản, nhóm báo cáo phân trang, nhóm Thu mua/VAT/VT/Marketing và chi tiết kiểm kê; (3) chạy test toàn bộ liên quan, kiểm trình duyệt sáng/tối, cập nhật graphify và CURRENT. Không thay nguồn dữ liệu hoặc chạy migration.

## 08/11/2026 — Bảng dữ liệu lớn

Mục tiêu nghiệp vụ: bảng nhiều dòng tải nhanh hơn nhưng người dùng vẫn tìm, sắp xếp và xuất được trên toàn bộ dữ liệu được phép xem; các màn tính toán/thao tác (đặt hàng, kiểm kê, xuất kho) giữ đủ dữ liệu để không sai số.

- Chọn vùng ô kiểu Excel (08/11/2026): người dùng bôi đen khối ô (và nhiều khối bằng Ctrl) trên mọi bảng để xem ngay tổng / trung bình / đếm và chép sang Excel mà không phải xuất file; không đổi dữ liệu. Cũng như Excel, người dùng có thể xóa (Delete), cắt (Ctrl+X) và dán khối từ Excel (Ctrl+V) lên các ô sửa được; riêng bảng VT Hà Nội / VT Sài Gòn lưu thẳng vào Ghi chú / Ngày về / Vị trí.

Cập nhật gần nhất: 10/11/2026.

Cập nhật gần nhất: 08/11/2026.

## Thu mua — quy tắc nghiệp vụ NV và Chờ xếp (07/11/2026)

Các quy tắc sau thay mô tả NV lấy từ HR/nhập tên tự do và mã mới tự vào cont ở các mốc cũ.

- **Nhân viên phụ trách:** quản lý danh mục NV riêng cho Thu mua, có thêm, đổi tên, ngừng/kích hoạt; chỉ người có purchase.edit được thay đổi. Nhân sự HR không quyết định danh mục này. Tên lưu trên đơn là ảnh chụp lúc chọn, nên đổi tên/ngừng nhân viên không làm mất tên cũ. Không cho gán tên mới ngoài danh mục active; tên legacy giữ nguyên vẫn sửa các thông tin hàng khác được. Migration 0119 đưa tên buyer hiện có vào danh mục sau trim/khử trùng.
- **Hàng mới:** Mọi mã hàng mới từ create trực tiếp, `plan.creates` hoặc import đều lưu `container_id=NULL` (**Chờ xếp**), kể cả request create gửi `contId`. Việc xếp/chuyển/tách cont là thao tác riêng có xác nhận và kiểm phiên bản. Tên legacy vẫn đọc được; chỉ lựa chọn buyer mới/đổi mới bắt buộc danh mục đang hoạt động.
- **Cont dùng chung:** sửa tên/trạng thái có hiệu lực với mọi mã thuộc cont. Xe, nhà vận chuyển, người xếp, tên TQ, lịch bốc, dự kiến/ngày về và sức chứa/cước là thông tin của cont. Ngày dự kiến/ngày về truyền sang mọi dòng thuộc cont trong cùng lần lưu; cần version cont và snapshot `rows:[{id,version}]` đầy đủ (kể cả dòng đang bị lọc), sai phiên bản/danh sách thì không lưu phần nào. Đổi cước tính lại phân bổ và NET; tổng tấn/m³/số dòng vẫn tính từ hàng, không tự sửa số lượng vật lý hoặc tồn kho.
- **Làm việc đồng thời:** bản nháp/bộ lọc cá nhân không phát cho người khác; realtime làm mới dữ liệu đã lưu, giữ chữ đang nhập và báo xung đột cần xử lý. Một lần sửa ô được gom thành một bước hoàn tác cá nhân. Shared helpers `purchase-container-workspace.js`, `purchase-draft-history.js`, `purchase-realtime.js` thống nhất các hành vi này; SSE kiểm revision lịch sử mỗi 3 giây với lease 45 giây, không phải bảo đảm độ trễ tuyệt đối.

API tích hợp: GET `/api/purchase-orders/employees` trả `{rows:[{id,name,isActive,version}]}`; POST nhận `{name}`; PATCH `/employees/:id` nhận `{version,changes:{name?,isActive?}}`. Trạng thái cont tiếp tục qua `/status`. Chi tiết kiểm phiên bản và lỗi tại [SRS](../02-srs/SRS_Dashboard_GoogleSheets.md).

Tiêu chí nghiệm thu: thêm/ngừng/đổi tên NV không làm mất lịch sử; không gán tên lạ; mã mới nằm Chờ xếp; sửa ngày cont cập nhật tất cả dòng hoặc hủy cả lần lưu khi xung đột; cước và NET cùng kết quả; tổng hàng/tồn giữ nguyên; nháp không mất khi có thay đổi từ tài khoản khác.

Migration `0119_purchase_employees.sql` đã chuẩn bị và được thêm vào `ensurePurchaseSchema.FILES`; **chưa áp DB thật trong tác vụ này**. Không tự bật nguồn web/cờ tích hợp, không seed đơn hàng, không merge/deploy. Phần UI do luồng tích hợp giao diện hoàn thiện; hợp đồng tài liệu không phải xác nhận nghiệm thu trình duyệt/production.

Cập nhật gần nhất: 07/11/2026.

## Thu mua: làm việc trên bảng và phối hợp — 10/11/2026

Áp dụng thao tác vùng giống bảng tính (chọn, copy/dán, điền xuống, kéo điền, thống kê vùng) trong mô hình bản nháp Thu mua. Dùng Mã dòng để phân biệt cùng mã SP nằm nhiều cont; không tự đoán mã SP. Đồng bộ gộp cập nhật, giảm tải khi tab ẩn, không để danh mục NV chặn bảng; giữ mốc đối chiếu, xác nhận lưu và chống gửi trùng hiện có. Không chuyển sang lưu ngay theo mô hình Kiểm kê.

Khi nhiều người cùng mở bảng, sau snapshot ban đầu client đồng bộ theo revision lịch sử và chỉ nhận các dòng đổi cuối cùng, ID bị xóa cùng metadata cont/danh mục liên quan. Tín hiệu realtime được gộp; tab ẩn hoãn cập nhật. Delta tối đa 500 ID; cursor lỗi hoặc thay đổi vượt giới hạn sẽ tải lại snapshot đầy đủ để tránh bỏ sót. Bản nháp, kiểm xung đột cùng ô và xác nhận lưu vẫn được giữ. Backend `GET /api/purchase-orders/changes` và client delta sau SSE/revision/lưu đã được tích hợp trong mã hiện tại; còn cần kiểm nhiều tab/reconnect và chạy staging/production để xác nhận. Mục tiêu là giảm payload và thời gian chờ cập nhật; chưa có số đo production để cam kết độ trễ.

11/11/2026 — Thu mua tính Giá NET theo tab VK-DUNG: cộng Thuế và VC sau CNY × 3,920 vào Tiền hàng + Tiền VC mã trước khi chia Tổng SL; 3,920 chỉ dành cho VC sau, giá hàng tiếp tục theo tỉ giá dòng. Giá tệ hiển thị 2 chữ số; Tổng tệ làm tròn đơn vị, bấm/Enter/Space hiện 3 chữ số chính xác ngay trong ô đến khi blur, không bật popup.
11/11/2026 — Nhóm Đối chiếu Cân đo trong Thu mua cho phép sửa số đo/tính toán theo từng dòng mà không sửa dữ liệu Cân đo nguồn; xóa giá trị riêng để dùng lại nguồn hoặc tính tự động. Migration 0122 lưu các ghi đè theo đơn hàng.

12/11/2026 — Người dùng tải toàn bộ dữ liệu Thu mua hiện tại kèm hướng dẫn, sửa cùng workbook rồi upload lại. File là bản thay thế đầy đủ: ô trống xóa giá trị, dòng vắng mặt xóa mềm; preview làm rõ số lượng và phải xác nhận toàn bộ. Nếu dữ liệu có người khác sửa sau khi tải, hệ thống yêu cầu tải snapshot mới để tránh ghi đè. Từ 15/11, preview cũng nêu nhân viên Thu mua sẽ được thêm/kích hoạt theo tên buyer; chỉ lưu danh mục cùng snapshot sau khi xác nhận.

Cập nhật cuối: 15/11/2026.

## Thu mua — Mã dòng có thể tái sử dụng (13/11/2026)

Khi toàn bộ một đơn và các nhánh tách đã xóa mềm, hệ thống có thể cấp lại Mã dòng gốc theo số trống nhỏ nhất. Mã hiển thị chỉ phải duy nhất giữa các đơn đang hoạt động; ID đơn và ID họ gốc vẫn phân biệt lịch sử qua các chu kỳ tái sử dụng. Mã mới được giữ cho người đang thao tác tối đa 30 phút và có thể nhả khi bỏ dòng chưa lưu. Import Excel thay thế đầy đủ: dòng vắng mặt được xóa mềm, mã được thu hồi trước khi cấp cho dòng mới để trống Mã dòng trong cùng giao dịch. Migration 0125 phải chạy trước khi deploy; code hiện ở `main`, migration chưa áp staging/production và chưa deploy.
Cập nhật cuối: 13/11/2026.

## Thu mua — chỉnh công thức tiền vận chuyển cont (14/11/2026)
Người dùng cần thay đổi linh hoạt các thành phần của cước cont (ví dụ phí cố định, tỉ giá, sức chứa) ngay tại ô Tiền VC. Hệ thống cho nhập công thức theo cont; khi tổng m³ thay đổi, tiền vận chuyển/m³, tiền VC từng mã và giá NET được tính lại. Nhập số tiền vẫn dùng cách nhập thủ công hiện tại.
Cập nhật gần nhất: 16/11/2026.

## Hiệu năng ghi Thu mua — 16/11/2026
Hệ thống cần xác nhận lưu đơn hàng nhanh mà vẫn giữ cập nhật dùng chung bền vững. Giao dịch chính lưu dữ liệu và tác vụ chiếu trong cùng commit; worker có thể gộp nhiều thay đổi, tự thử lại khi lỗi, và không để thao tác chiếu toàn bảng chặn người đang nhập. Các bảng được chiếu có thể cập nhật trễ ngắn; người dùng vẫn nhận xác nhận ngay cho dữ liệu canonical và đồng bộ realtime theo revision.

Cập nhật gần nhất: 16/11/2026.

## Thu mua — thể tích giả định và phụ phí (14/11/2026)
Người dùng tạo cont với Tổng m³ giả định để dự tính cước. Khi đang xếp hàng, hệ thống theo dõi Tổng m³ đang xếp từ số đo và số thùng của từng mã. Cước/m³ dùng m³ giả định cho tới khi người dùng xóa giá trị này; sau đó chuyển sang m³ đang xếp. Phụ phí thay Thuế, được nhập theo phần trăm và tính trên tổng tiền hàng CNY của từng mã.

Cập nhật gần nhất: 14/11/2026.

22/11/2026 — Thu mua cần tìm kiếm nhanh không dấu, giữ nguyên các ngày lên list khi gộp mã và gán các nhãn Chờ nhập mới vào đúng nhóm Chờ xếp theo vùng.

Cập nhật gần nhất: 22/11/2026.

## Thu mua — import tự tạo vùng và cont mới (18/11/2026)

Khi import snapshot có tên vùng hoặc cont chưa tồn tại, màn hình xem trước nhận diện và liệt kê các danh mục sẽ được thêm. Xác nhận import sẽ tạo vùng/cont mới rồi gán các mã hàng theo nội dung file; nếu cont mới không có vùng thì dùng vùng mặc định AA. Preview, revise và file sai không tạo danh mục. Tên trùng sau chuẩn hóa dùng chung một danh mục; cont mới xuất hiện ở nhiều vùng trong cùng file bị báo lỗi. Tạo danh mục và ghi snapshot cùng một transaction; không thay đổi bảng ngoài phạm vi file, trừ các dòng bị xóa mềm theo quy tắc snapshot.

Cập nhật gần nhất: 18/11/2026.

## Thu mua — phân bổ Tiền VC mã từ giá quy đổi (16/11/2026)
Đơn giá cont quy đổi là Đơn giá cont sau khi trừ tổng Phụ phí của các mã. Tiền VC từng mã được tính bằng m³ xếp mã nhân Đơn giá cont quy đổi chia cho m³ giả định; khi không có m³ giả định, dùng tổng m³ xếp. Giá NET cộng phụ phí riêng và không tính lặp phụ phí trong VC.

Cập nhật gần nhất: 16/11/2026.


## Thu mua — chi phí vận chuyển, phụ phí và quản lý vùng (14/11/2026)

Người dùng nhập tổng chi phí vận chuyển theo cont, có thể là số hoặc biểu thức. Hệ thống giữ chi phí gốc ở Đơn giá cont và tính VC/m³ theo m³ giả định; khi bỏ m³ giả định, dùng m³ đang xếp. Chi phí vận chuyển từng mã thay đổi theo VC/m³ và m³ thực tế của mã. Phụ phí nhận phần trăm âm/dương, hiển thị thành số tiền trên Tiền hàng của mã. Bảng chỉ số cont cần trình bày tổng phụ phí và đơn giá quy đổi, ghi chú, trạng thái Chưa xếp. Người dùng quản lý vùng và màu, gán vùng khi tạo đơn/cont, phân biệt cont chờ xếp theo vùng và lọc vùng trong cả hai bảng.

Cập nhật gần nhất: 14/11/2026.

22/11/2026 — Thu mua: khi người dùng xác nhận xóa cont, các mã đang thuộc cont đó được đưa khỏi bảng Đặt hàng và chuyển vào thùng rác để khôi phục riêng nếu cần.

Cập nhật gần nhất: 22/11/2026.

26/11/2026 — Thu mua: Tỉ giá thiếu được mặc định 3900 để tránh bỏ trống các kết quả tiền hàng/NET; giá trị tỉ giá đã nhập được bảo toàn và không chấp nhận 0.

Cập nhật gần nhất: 26/11/2026.


## 26/11/2026 — Phân biệt tổng tồn VAT và phần sale dùng được

Sale cần thấy lượng VAT còn thuộc công ty và lượng còn dùng được cho đơn mới: đơn nháp của sale khác có thể giữ VAT dù hàng vẫn còn trong tồn thực. Báo cáo Hàng hóa mục 1 thêm Tồn VAT thực (I) và Tồn VAT có bán (O) sau Có bán SG; ví dụ 1.000 tổng tồn, nháp giữ 300 thì còn dùng được 700. Có thể xem phân bổ theo công ty và xuất số liệu.

Để không tăng tải lên workbook nặng, worker Render hiện có đọc một bản chung mỗi 5 phút, các trang sử dụng dữ liệu đã lưu trong PostgreSQL. Người xem được biết thời điểm và tình trạng dữ liệu; không diễn giải bản cũ thành tồn thời gian thực hoặc biến dữ liệu thiếu thành 0. Không thay đổi nghiệp vụ giữ chỗ/chốt đơn trong đợt này.

Cập nhật gần nhất: 26/11/2026.
### Quản lý tài sản trong module Nhân sự — 30/11/2026

Quản lý tạo hồ sơ bằng mã máy duy nhất, theo dõi thiết bị trong kho/đang bàn giao/đang sửa/thất lạc/ngừng sử dụng, bàn giao hoặc thu hồi một phía và tra cứu lịch sử theo mã máy, người giữ, thời gian. Nhân sự có tài khoản liên kết chỉ nhận thông báo chuông, không phải xác nhận. Dữ liệu thiết bị lưu PostgreSQL, không phụ thuộc Google Sheets trong luồng sử dụng.

Bảng chính lấy nhân sự làm cột đầu tiên, tiếp theo là từng cột thiết bị với mã thiết bị có thể bấm để mở toàn bộ lịch sử luân chuyển của mã đó; một người có nhiều máy cùng loại sẽ thấy nhiều mã trong ô. Các cột tài khoản iCloud, Telegram, Zalo, email, Facebook hiển thị giá trị thông thường; mỗi loại tài khoản chỉ có một bản ghi cho mỗi người. Mở người để quản lý thiết bị/tài khoản. Điện thoại giữ IMEI/chủ SIM, máy tính chỉ cần tên máy và trường chung. Mật khẩu chỉ báo có/chưa lưu, việc xem cần quyền riêng và được ghi nhật ký. Không sao chép mật khẩu từ ảnh mẫu vào dữ liệu minh họa.

Nhập danh sách Excel theo chế độ xem trước rồi mới xác nhận. Dữ liệu hiện có không bị ghi đè; tài khoản từ dòng có cả người cầm chính và người cầm tạm được gắn cho cả hai hồ sơ. Tên nhân sự không khớp chính xác, mã thiết bị trùng và tài khoản có giá trị xung đột cần được rà soát riêng, không tự ghép gần đúng.

## 05/12/2026 — Chuẩn bị bàn giao VAT sang ViVu (chưa triển khai)

`VAT_SHEETS_SYNC_ENABLED` mặc định true ở TKS; false dừng riêng poller VAT và force refresh, giữ bản lưu cũ có tuổi/stale. `VAT_REQUEST_READ_ONLY=true` chặn API/service/import ORDER VAT bằng `VAT_MOVED`; `VIVU_VAT_URL` là origin HTTPS cho link 3 màn. `/api/vat-handoff` trả trạng thái cho người đã đăng nhập; không redirect POST. Không đổi schema hoặc dừng job khác. Phải áp cờ trên mọi runtime, drain I/O/ghi trước khi bật ViVu; chưa thực hiện bước này. Giữ dữ liệu để rollback, không tự bật ghi TKS sau khi ViVu nhận yêu cầu mới. Báo cáo/diễn tập ở repo ViVu `docs/superpowers/plans/2026-12-05-vat-handoff-verification.md`.

Cập nhật gần nhất: 05/12/2026.
