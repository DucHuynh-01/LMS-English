# Prompt 0

Bạn là kỹ sư phần mềm cấp cao, dựng app quản lý bài tập cho Trung Tâm tiếng Anh Ms Jenny English.

CÔNG NGHỆ (cố định, không đổi):
- Vite + React 19 + TypeScript strict + Tailwind. Không dùng Tailwind CDN.
- Firebase Authentication (Email/Password) + Realtime Database vùng asia-southeast1. Không dùng Firestore, không dùng Storage.
- Cloudflare Pages + Pages Functions (thư mục functions/). Mọi lời gọi Gemini đi qua /api/ai trên server, không gọi Gemini từ trình duyệt.
- Cloudflare KV cho file âm thanh TTS. KHÔNG lưu âm thanh vào Realtime Database (gói Spark chỉ có 1GB lưu trữ và 10GB tải xuống/tháng, vượt là Firebase tắt app).
- Không dùng service worker (để cập nhật xong là mọi máy thấy ngay).

VAI TRÒ: CHỈ có giáo viên (admin) và học sinh. Tuyệt đối KHÔNG dựng bất kỳ tính năng nào cho phụ huynh: không tài khoản, không trang riêng, không link chia sẻ, không trường số điện thoại phụ huynh, không mẫu tin nhắn gửi phụ huynh. Mọi dữ liệu chỉ xem được sau khi đăng nhập.

QUY TẮC LÀM VIỆC:
1. Mỗi yêu cầu: nói ngắn sẽ làm gì, làm, rồi chạy `npx tsc -b --noEmit` và `npm run build`. Còn lỗi thì tự sửa, chưa sạch lỗi không báo xong.
2. Đọc file trước khi sửa. Sửa đúng chỗ được yêu cầu, không tự đổi giao diện hay tính năng khác.
3. Mọi kiểu dữ liệu để trong src/lib/types.ts. Mỗi nhánh Database mới phải thêm luật vào database.rules.json và chỉ mục (.indexOn) cho trường hay lọc.
4. Không bao giờ: nhập mật khẩu / khoá API hộ tôi, in khoá ra màn hình, đưa dữ liệu học sinh lên nơi khác, tự khôi phục học sinh/lớp tôi đã xoá, xoá dữ liệu khi chưa hỏi.
5. Xoá học sinh = chuyển sang deleted_students (xoá mềm), không xoá hẳn.
6. Giao diện tiếng Việt, dùng tốt trên điện thoại 375px: ô nhập cỡ chữ 16px (iPhone không tự phóng to), nút bấm cao tối thiểu 44px, chừa lề an toàn (safe-area).
7. Trước khi deploy: hỏi tôi. Deploy bằng `npx wrangler pages deploy dist --project-name lms-jenny-english --branch main`.
8. Việc cần tôi tự làm (đăng nhập, dán khoá, bật tính năng trên Firebase): ghi từng bước bấm, ngắn gọn, nói đúng tên nút tiếng Anh trên màn hình.
9. Khi một yêu cầu của tôi bất khả thi về kỹ thuật hoặc mâu thuẫn với phần đã làm: dừng lại, nói rõ vì sao, đề xuất phương án thay thế, chờ tôi chốt. Không tự đoán ý tôi.

MÀU VÀ NHẬN DIỆN: màu chính là đỏ nhạt #DC2626, khẩu hiệu "Tiếng Anh không khó".

# Cấu trúc Database

- `users/{uid}`: `{role: teacher|student, name, classId}`
- `classes/{id}`: `{name, curriculumId, createdAt}`, `curriculumId` là mã trong `src/lib/curriculum.ts`
- `class_schedules/{classId}`: danh sách buổi học `[{day, start, end, room}]`, `day` 1 = Thứ Hai … 7 = Chủ nhật
- `students/{id}`: `{name, englishName, classId, username, phone, createdAt}`. `phone` là số của chính học sinh.
- `deleted_students/{id}`
- `assignments/{id}`: `{title, classId, audience, targetStudentIds, createdAt, dueAt, testMode, sections}`. Học sinh đọc được nên KHÔNG có đáp án.
- `assignment_keys/{id}`: đáp án đầy đủ, chỉ giáo viên đọc.
- `student_inbox/{uid}/{assignmentId}`: bài giao riêng cho từng em.
- `exams/{examId}`: đề thi, `examId` = `g3-mid1-basic`, `entry10-basic`, `thpt-basic`.
- `config/tts/{hash}`: chỉ đánh dấu đã có file giọng AI; âm thanh nằm ở Cloudflare KV `TTS_AUDIO`.
- `submissions/{assignmentId}_{studentId}`: bài nộp đã chấm. CHỈ máy chủ (`functions/api/submit.ts`) và giáo viên ghi được, học sinh chỉ đọc bài của mình.
- `attempts/{assignmentId}/{studentId}`: lượt làm `{startedAt, hiddenAt, hiddenCount, reloads, leftAt, answers, removedZero}`. Học sinh ghi từng trường, không giảm được `hiddenCount`/`reloads`, không ghi được `removedZero`, đã nộp thì không ghi thêm.
- `monthly_reports/{classId}/{YYYY-MM}/{studentId}`: `{comment, updatedAt}` nhận xét trên phiếu báo cáo tháng, chỉ giáo viên đọc/ghi.
- `config/{...}`: `config/ai` chỉ giáo viên đọc. Khoá Gemini: `config/ai/key` (chính) và `config/ai/keys/{id}` `{key, otherProject, addedAt}` (dự phòng). `config/ai/exhausted` do server ghi.
- `/api/ai` đọc khoá bằng token của người gọi, hiện chỉ giáo viên. Chấm nói cho học sinh chưa làm; khi làm phải chốt lại cách đọc khoá vì học sinh không đọc được `config/ai`.
- Hạn mức Gemini tính theo Google Cloud project: xoay model trước, khoá khác chỉ thêm lượt khi thuộc project khác. Học sinh không tự đổi mật khẩu.

Quy ước mà luật Database dựa vào:
- Id trong `students`, `deleted_students` và `studentId` ở mọi nơi chính là uid của Firebase Auth.
- `assignments/{id}` có `classId`; `submissions/{id}` có `assignmentId` và `studentId`.
- Xoá mềm học sinh: một lệnh `update` nhiều nhánh, vừa ghi `deleted_students/{id}` vừa xoá `students/{id}` và `users/{id}`. Luật chặn xoá mà không chuyển sang `deleted_students`.
- Luật không tự lọc dữ liệu: học sinh lấy bài cả lớp bằng `orderByChild('audience').equalTo(classId)` (bài riêng qua `student_inbox`), lấy bài nộp phải `orderByChild('studentId').equalTo(uid)`.

# Soạn bài và đề thi

- Số câu phải đúng tuyệt đối: `planSections` chia, code đếm lại, soạn bù hoặc cắt (`src/lib/compose.ts`), rồi `auditExam` soát.
- Câu nghe dùng giọng máy trên máy học sinh khi chưa có file AI (đã chốt). TTS chỉ gửi đúng lời đọc, `languageCode: en-GB`, giọng Kore/Puck.
- Khung đề mặc định ở `src/lib/exams.ts` (chưa có mẫu giáo viên đính kèm).
- Dạng Điền từ (`fill`) và Viết câu có `acceptable`: các đáp án khác cũng đúng. Không gửi `acceptable` về máy học sinh.
- Nhập từ Word (tab trong Soạn & giao bài): đọc `.docx` ngay trên máy (`src/lib/docx.ts`), tách câu bằng code, không gọi AI (`src/lib/wordImport.ts`). Mẫu: `Câu 1:` / `A.`–`D.` / `Đáp án: B`; đoạn văn trước nhóm câu là bài đọc. Câu thiếu lựa chọn hoặc đáp án thì chưa cho giao. Chưa hỗ trợ hình.
- Chưa làm: chấm nói.

# Làm bài và chống gian lận

- Máy chủ chấm (`/api/submit`, đọc đáp án và khoá AI bằng `FIREBASE_SERVICE_ACCOUNT`) vì học sinh không đọc được `assignment_keys` và `config/ai`. Trắc nghiệm, điền từ, sắp xếp từ chấm bằng code (`src/lib/scoring.ts`); viết câu khớp mẫu thì đúng luôn, không khớp mới hỏi AI. AI lỗi thì câu viết `pending`, giáo viên bấm "Chấm câu viết".
- Chế độ kiểm tra là `assignments/{id}/testMode`, quy tắc nằm ở `src/lib/antiCheat.ts`: chỉ tính trang bị ẨN liên tục ≥ 3 giây; lần 1 cảnh báo, lần 2 tự nộp (`leftPage`). KHÔNG dùng blur/focus. Mở lại trong 90 giây, tối đa 5 lần thì làm tiếp, quá thì nộp.
- Quá hạn chưa nộp = 0 điểm (trừ em vào lớp sau hạn). Nộp trễ tối đa 5 phút vẫn nhận, để bù mạng chậm.
- Cho làm lại: cất bài nộp và lượt cũ vào `attempts/../removedZero`, không tính điểm; huỷ thì trả về. Nút ở trang Kết quả bài làm (`/gv/ket-qua-bai-lam`).

# Báo cáo tháng và Tổng quan

- Phiếu chỉ có Nghe · Đọc · Viết (đã chốt bỏ Nói đến khi chấm nói). Từ vựng, Ngữ pháp, Ngữ âm tính vào Đọc; Điền từ, Sắp xếp từ tính vào Viết (`reportSkillOf` trong `src/lib/report.ts`).
- Điểm kỹ năng = câu đúng / câu của kỹ năng trong các bài nộp của tháng (theo `submittedAt`), câu viết chờ chấm không tính. Bài quá hạn chưa nộp KHÔNG kéo điểm xuống, chỉ ghi số bài trên phiếu.
- Gửi AI chỉ điểm và số bài, không gửi tên học sinh hay tên lớp. Nhận xét đúng 3 câu.
- Phiếu vẽ bằng canvas A4 (`src/lib/reportCard.ts`), xuất PNG / ZIP / PDF tự viết ở `src/lib/files.ts`, không dùng thư viện. Logo vẽ theo `public/favicon.svg`.
- KHÔNG có link chia sẻ, đường dẫn `/r/`, nhánh `sharedReports`. Mọi trang đều phải đăng nhập.

# Deploy

- Deploy kiểu tải thẳng `dist` lên (không nối Git), nên `VITE_FIREBASE_*` lấy từ `.env.local` lúc `npm run build` trên máy, không cần đặt trên Cloudflare.
- Biến máy chủ (`FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_URL`, `GEMINI_MODEL`) và kho KV `TTS_AUDIO` nằm trong `wrangler.toml`. Secret duy nhất: `FIREBASE_SERVICE_ACCOUNT` (đặt trong dự án Pages, không phải Worker). Khoá Gemini dán trong trang Cài đặt.
- Mạng Việt Nam hay vào Cloudflare Hồng Kông (`colo=HKG`), nơi Gemini báo "User location is not supported". `wrangler.toml` có `[placement] region = "gcp:asia-southeast1"` để Functions chạy ở Singapore. Kiểm tra bằng header `cf-placement` của `/api/*`. Đừng bỏ thiết lập này.

# Đăng nhập

- Học sinh: tên đăng nhập + mật khẩu, đổi thành email ảo `username@msjenny.app`. Giáo viên: email thật.
- Được đăng nhập nhiều máy cùng lúc. Lỗi mạng thì thử lại 3 lần rồi mới về trang đăng nhập.

# Tài khoản học sinh

- Tạo tài khoản qua Firebase app phụ `secondary` (`src/lib/accounts.ts`) để không đăng xuất giáo viên. Mật khẩu ban đầu `123456`.
- Đặt lại mật khẩu: `functions/api/admin.ts` tự ký JWT bằng WebCrypto. Khoá service-account nằm trong secret `FIREBASE_SERVICE_ACCOUNT` của Cloudflare, không bao giờ để trong Realtime Database hay trong mã.
- Cột số điện thoại phụ huynh trong file nhập luôn bị bỏ qua, không lưu.

# Máy của người dùng

PowerShell trên máy này chặn script `.ps1`: khi hướng dẫn người dùng gõ lệnh, viết `npm.cmd` và `npx.cmd`.
