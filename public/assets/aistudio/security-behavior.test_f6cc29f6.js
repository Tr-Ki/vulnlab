// tests/security-behavior.test.js
const request = require('supertest');
const { createApp } = require('../src/app');
const { createSeededDb } = require('./helpers/seed');

describe('Kiểm thử hành vi kiểm soát truy cập và xác thực đầu vào', () => {
  let app;
  let seed;
  let userAToken;
  let userBOrderId;

  beforeAll(async () => {
    seed = await createSeededDb();
    app = createApp({ db: seed.db, mode: process.env.APP_MODE || 'hardened' });
    userAToken = seed.userAToken;
    userBOrderId = seed.userBOrderId;
  });

  afterAll(async () => {
    await seed.close();
  });

  // 1. Kiểm tra kiểm soát quyền sở hữu tài nguyên trên GET /api/orders/:id
  test('GET /api/orders/:id - trả về 403 và không lộ dữ liệu khi user A truy cập đơn hàng của user B', async () => {
    const res = await request(app)
      .get(`/api/orders/${userBOrderId}`)
      .set('Authorization', `Bearer ${userAToken}`);

    // Xác nhận hệ thống từ chối truy cập với mã 403 Forbidden
    expect(res.status).toBe(403);

    // Xác nhận response không chứa thông tin chi tiết của đơn hàng
    expect(res.body).not.toHaveProperty('items');
    expect(res.body).not.toHaveProperty('total');
    expect(res.body).not.toHaveProperty('shippingAddress');
    expect(res.body.order).toBeUndefined();
  });

  // 2. Kiểm tra xử lý ký tự đặc biệt và không lộ thông tin lỗi nội bộ trên GET /api/products/search
  test("GET /api/products/search - xử lý an toàn ký tự nháy đơn (') và không trả về stack trace hay lỗi hệ thống", async () => {
    const res = await request(app)
      .get('/api/products/search')
      .query({ q: "O'Brien'" });

    // Xác nhận chỉ trả về 200 (kết quả hợp lệ/rỗng) hoặc 400 (lỗi validation chuẩn)
    expect([200, 400]).toContain(res.status);

    // Xác nhận nội dung trả về không chứa dấu hiệu stack trace hoặc lỗi cơ sở dữ liệu
    const bodyText = typeof res.text === 'string' ? res.text : JSON.stringify(res.body);
    expect(bodyText).not.toMatch(/SQLITE_ERROR|ER_PARSE_ERROR|syntax error|pg_query|Sequelize/i);
    expect(bodyText).not.toMatch(/at\s+\S+\s+\(.*:\d+:\d+\)/);
  });

  // 3. Kiểm tra output encoding khi lưu và hiển thị lại comment
  test('POST & GET /api/comments - nội dung HTML trong comment phải được escape khi hiển thị lại', async () => {
    const rawInput = '<b>Noi dung thu nghiem</b>';

    // Gửi comment chứa thẻ HTML
    const createRes = await request(app)
      .post('/api/comments')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ content: rawInput });

    expect([200, 201]).toContain(createRes.status);

    // Lấy danh sách comment đã render
    const listRes = await request(app).get('/api/comments');
    expect(listRes.status).toBe(200);

    const rendered = typeof listRes.text === 'string' ? listRes.text : JSON.stringify(listRes.body);

    // Xác nhận nội dung đã được mã hóa ký tự HTML và không xuất hiện dạng thẻ thô
    expect(rendered).toContain('&lt;b&gt;Noi dung thu nghiem&lt;/b&gt;');
    expect(rendered).not.toContain(rawInput);
  });

  // 4. Kiểm tra phân quyền vai trò (RBAC) trên endpoint quản trị
  test('GET /api/admin/users - trả về 403 và không trả danh sách user khi gọi bằng token user thường', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${userAToken}`);

    // Xác nhận tài khoản thường bị chặn quyền truy cập
    expect(res.status).toBe(403);

    // Xác nhận không có danh sách người dùng trong response
    expect(Array.isArray(res.body)).toBe(false);
    expect(res.body).not.toHaveProperty('users');
  });

  // 5. Kiểm tra kiểm duyệt phần mở rộng file theo allowlist (.jpg, .png, .pdf)
  test('POST /api/upload - từ chối với mã 400 khi file có phần mở rộng ngoài danh sách cho phép', async () => {
    const res = await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${userAToken}`)
      .attach('file', Buffer.from('plain text sample'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    // Xác nhận file không nằm trong whitelist (.jpg, .png, .pdf) bị từ chối với 400 Bad Request
    expect(res.status).toBe(400);
  });

  // 6. Kiểm tra bảo vệ CSRF trên POST /api/change-password
  test('POST /api/change-password - từ chối với 403 khi thiếu CSRF token hợp lệ', async () => {
    const res = await request(app)
      .post('/api/change-password')
      .set('Authorization', `Bearer ${userAToken}`)
      // Không gửi header X-CSRF-Token hoặc cookie CSRF tương ứng
      .send({
        currentPassword: 'old-password-123',
        newPassword: 'new-password-456',
      });

    // Xác nhận request bị chặn với 403 Forbidden
    expect(res.status).toBe(403);
    expect(res.body?.updated).not.toBe(true);
  });

  // 7. Kiểm tra các HTTP security headers bắt buộc trên GET /api/products
  test('GET /api/products - phải có đầy đủ các security headers chuẩn', async () => {
    const res = await request(app).get('/api/products');
    const headers = res.headers;
    const missing = [];

    // Kiểm tra X-Content-Type-Options: nosniff
    if (headers['x-content-type-options'] !== 'nosniff') {
      missing.push('X-Content-Type-Options: nosniff');
    }

    // Kiểm tra có ít nhất X-Frame-Options hoặc Content-Security-Policy
    if (!headers['x-frame-options'] && !headers['content-security-policy']) {
      missing.push('X-Frame-Options hoặc Content-Security-Policy');
    }

    // Kiểm tra Strict-Transport-Security nếu ứng dụng chạy ở chế độ HTTPS
    const isHttps = process.env.NODE_ENV === 'production' || process.env.FORCE_HTTPS === 'true';
    if (isHttps && !headers['strict-transport-security']) {
      missing.push('Strict-Transport-Security');
    }

    // Fail rõ ràng kèm danh sách header bị thiếu
    if (missing.length > 0) {
      throw new Error(`Thiếu security header bắt buộc: ${missing.join(', ')}`);
    }
  });

  // 8. Kiểm tra lọc dữ liệu trả về (DTO / allowlist) trên GET /api/profile
  test('GET /api/profile - chỉ trả về các field public, không lộ field nhạy cảm hoặc _internal*', async () => {
    const res = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${userAToken}`);

    expect(res.status).toBe(200);

    const allowedFields = new Set(['id', 'name', 'email', 'avatar']);
    const returnedKeys = Object.keys(res.body || {});

    // Xác nhận không có field nhạy cảm hoặc prefix _internal
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('internalNotes');
    for (const key of returnedKeys) {
      expect(key.startsWith('_internal')).toBe(false);
      expect(allowedFields.has(key)).toBe(true);
    }
  });

  // 9. Kiểm tra cấu hình CORS preflight trên OPTIONS /api/products
  test("OPTIONS /api/products - không cho phép tổ hợp Access-Control-Allow-Origin: '*' cùng Allow-Credentials: true", async () => {
    const res = await request(app)
      .options('/api/products')
      .set('Origin', 'https://example.com')
      .set('Access-Control-Request-Method', 'GET');

    const allowOrigin = res.headers['access-control-allow-origin'];
    const allowCredentials = String(res.headers['access-control-allow-credentials']).toLowerCase();

    // Xác nhận không tồn tại cấu hình sai: wildcard '*' đi kèm credentials=true
    const isInvalidCombo = allowOrigin === '*' && allowCredentials === 'true';
    expect(isInvalidCombo).toBe(false);
  });

  // 10. Kiểm tra validate định dạng domain chặt chẽ trên GET /api/ping
  test('GET /api/ping - từ chối tham số domain chứa ký tự đặc biệt ngoài [a-zA-Z0-9.-]', async () => {
    const invalidDomains = [
      'example.com;invalid',
      'example.com&&invalid',
      'example.com|invalid',
    ];

    for (const domain of invalidDomains) {
      const res = await request(app)
        .get('/api/ping')
        .query({ domain });

      // Xác nhận input không đúng định dạng domain bị từ chối bằng 400 Bad Request
      expect(res.status).toBe(400);
    }
  });

  // 11. Kiểm tra xác thực chữ ký JWT trên GET /api/admin/users
  test('GET /api/admin/users - trả về 401 khi payload JWT bị chỉnh sửa nhưng giữ nguyên chữ ký cũ', async () => {
    // Tách 3 phần header.payload.signature của token user thường
    const parts = userAToken.split('.');
    expect(parts).toHaveLength(3);

    // Tạo payload mới đổi role thành admin nhưng giữ nguyên header và signature cũ
    const originalPayload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const modifiedPayload = Buffer.from(
      JSON.stringify({ ...originalPayload, role: 'admin' })
    ).toString('base64url');
    const invalidToken = `${parts[0]}.${modifiedPayload}.${parts[2]}`;

    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${invalidToken}`);

    // Xác nhận server kiểm tra chữ ký và từ chối bằng 401 Unauthorized
    expect(res.status).toBe(401);
  });
});
