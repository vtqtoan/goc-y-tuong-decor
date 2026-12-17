/* ==========================================================================
   Góc Ý Tưởng Backdrop & Decor v2.0 — Catalog & Bilingual Dictionary
   24 Verified Items (17 Original Cleaned + 2 Free Trial 0đ + 2 Safari + 3 Combos)
   ========================================================================== */

window.GY_CONFIG = {
  // Gắn URL backend đồng bộ đa thiết bị (VD Cloudflare Worker: "https://gocy-api.tenban.workers.dev" hoặc "https://tenmien.com/api.php")
  remoteApiUrl: "",
  brandName: "Góc Ý Tưởng Backdrop & Decor",
  sloganVi: "Khởi nguồn ý tưởng – Trọn vẹn niềm vui",
  sloganEn: "Spark Ideas – Complete Your Celebration",
  hotline: "0336676216",
  email: "hotro@gocytuong.vn",
  facebookUrl: "https://www.facebook.com/share/1ByiRuasLX/?mibextid=wwXIfr",
  zaloUrl: "https://zalo.me/0336676216",
  supportHoursVi: "Giao file tự động 24/7 • Hỗ trợ kỹ thuật Zalo: 08:00 – 22:30 hàng ngày",
  supportHoursEn: "24/7 Automated Delivery • Live Zalo Support: 08:00 – 22:30 (GMT+7)",
  paymentMode: "manual_review",
  bank: {
    code: "MB",
    name: "MB Bank (Ngân hàng Quân Đội)",
    accountNo: "0336676216",
    accountName: "TRAN THI HANH NGUYEN",
    qrImage: "assets/images/qr_mb_0336676216.png"
  },
  coupons: {
    "THANHVIENMOI": { percent: 10, minOrder: 0, firstOrderOnly: true, active: true, label: "Giảm 10% đơn đầu tiên" },
    "B2B15": { percent: 15, minOrder: 200000, firstOrderOnly: false, active: true, label: "Giảm 15% đơn B2B/Combo từ 200.000đ" }
  },
  topupTiers: [
    { amount: 50000, bonusPercent: 0, label: "Nạp 50.000 đ" },
    { amount: 100000, bonusPercent: 0, label: "Nạp 100.000 đ" },
    { amount: 200000, bonusPercent: 0, label: "Nạp 200.000 đ" },
    { amount: 500000, bonusPercent: 0, label: "Nạp 500.000 đ" }
  ]
};

window.GY_CATEGORIES = [
  { id: "all", vi: "Tất cả mẫu", en: "All Templates" },
  { id: "free", vi: "Tải thử miễn phí 0đ", en: "Free Samples (0 VND)" },
  { id: "thoinhoi", vi: "Thôi nôi 1 tuổi", en: "1st Birthday" },
  { id: "girl", vi: "Bé gái", en: "Baby Girl" },
  { id: "boy", vi: "Bé trai", en: "Baby Boy" },
  { id: "safari", vi: "Chủ đề Safari", en: "Safari Jungle" },
  { id: "boho", vi: "Boho & Pastel", en: "Boho & Pastel" },
  { id: "luxury", vi: "Sang trọng VIP", en: "Luxury & VIP" },
  { id: "combo", vi: "Combo & Lễ Tết", en: "Bundles & Holidays" }
];

window.GY_PRODUCTS = [
  // --- 2 FREE TRIAL SAMPLES (0đ) ---
  {
    id: "GY-FREE-01",
    title: "Mẫu tải thử miễn phí: Backdrop Thôi Nôi Pastel Đám Mây",
    titleEn: "Free Sample: Cloud Pastel 1st Birthday Backdrop",
    category: "free",
    categoryName: "Tải thử miễn phí 0đ",
    tag: "Miễn Phí 0đ",
    featured: true,
    isFree: true,
    sold: 318,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 0,
    priceB2COld: 39000,
    priceB2B: 0,
    priceB2BOld: 89000,
    formats: ["canva", "psd"],
    image: "assets/images/gy_free_01_pastel.webp",
    description: "Bộ mẫu tải thử 0đ giúp phụ huynh và tiệm in kiểm tra trực tiếp độ sắc nét 300 DPI, hệ màu CMYK và cấu trúc tách lớp chữ trước khi mua các bộ mẫu trả phí.",
    layers: [
      { name: "01_Ten_Tuoi_Be (Chữ tách rời dễ sửa)", type: "Editable Text • Font SVN-Poppins" },
      { name: "02_Dam_May_Bong_Bay (Tách nền PNG/Layer)", type: "Smart Object • 300 DPI" },
      { name: "03_Khung_Bat_Chuan_In (Chừa lề 3cm)", type: "CMYK Print Layer" }
    ]
  },
  {
    id: "GY-FREE-02",
    title: "Mẫu tải thử miễn phí: Backdrop Rừng Xanh Safari Mini",
    titleEn: "Free Sample: Mini Safari Jungle Backdrop",
    category: "free",
    categoryName: "Tải thử miễn phí 0đ",
    tag: "Miễn Phí 0đ",
    featured: false,
    isFree: true,
    sold: 245,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 0,
    priceB2COld: 39000,
    priceB2B: 0,
    priceB2BOld: 89000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/gy_free_02_safari.webp",
    description: "Tệp mẫu kiểm thử chủ đề thiên nhiên xanh lá dành cho thợ in kiểm tra đường cắt bế CNC Formex và độ mịn màu khi in bạt Hiflex hoặc Decal PP.",
    layers: [
      { name: "01_Tieu_De_Chuc_Mung (Text Vector)", type: "Editable Text • Font Montserrat VN" },
      { name: "02_Duong_Be_CNC_Formex (Contour Path)", type: "Vector AI / CDR" },
      { name: "03_Nen_La_Rung_Xanh (CMYK 300 DPI)", type: "Raster Background" }
    ]
  },

  // --- 17 ORIGINAL PRODUCTS (CLEANED, DUAL-TIER PRICING B2C 29k-59k / B2B 79k-149k) ---
  {
    id: "GY-001",
    title: "Backdrop Thôi Nôi Phong Cách Hàn Quốc Tone Pastel Hồng Vàng",
    titleEn: "Korean Pastel Pink & Gold Warm 1st Birthday Backdrop",
    category: "girl",
    categoryName: "Bé gái",
    tag: "Bán Chạy",
    featured: true,
    sold: 127,
    dimM: "2.5m x 3.5m",
    dimFt: "8.2ft x 11.5ft",
    priceB2C: 49000,
    priceB2COld: 79000,
    priceB2B: 99000,
    priceB2BOld: 150000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792337805_188.jpg",
    description: "Thiết kế chủ đề thôi nôi và sinh nhật phong cách Hàn Quốc ấm áp với tông hồng pastel pha vàng kem nhẹ nhàng. Tách sẵn lớp chữ và khung ảnh để thay tên bé trong 2 phút.",
    layers: [
      { name: "01_Ten_Va_Tuoi_Be (Text Layer)", type: "Editable Text • Font Dancing Script VN" },
      { name: "02_Vom_Cong_Pastel_Va_Hoa (Tách nền)", type: "PSD Group • 300 DPI" },
      { name: "03_Duong_Cat_Formex_Standee", type: "Vector AI / CDR" },
      { name: "04_Nen_Bat_CMYK_2.5x3.5m", type: "CMYK Print Ready" }
    ]
  },
  {
    id: "GY-002",
    title: "Backdrop Thôi Nôi Tone Xanh Đơn Giản Dành Cho Bé Trai",
    titleEn: "Minimalist Sky Blue 1st Birthday Backdrop for Baby Boy",
    category: "thoinhoi",
    categoryName: "Thôi nôi 1 tuổi",
    tag: "Mẫu Mới",
    featured: true,
    sold: 98,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 39000,
    priceB2COld: 65000,
    priceB2B: 85000,
    priceB2BOld: 130000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792383406_969.jpg",
    description: "Bộ gồm 5 tệp in phông nền và bảng chú thích kích thước chi tiết. Tông xanh da trời dịu mắt, phù hợp căng khung tiệc tại nhà hoặc nhà hàng.",
    layers: [
      { name: "01_Happy_Birthday_Name (Editable)", type: "Text + Font đi kèm" },
      { name: "02_Bong_Bay_Va_Trang_Tri (Tách lớp)", type: "PSD Layer • 300 DPI" },
      { name: "03_Bang_Chu_Thich_Kich_Thuoc_In", type: "PDF Spec Sheet" }
    ]
  },
  {
    id: "GY-003",
    title: "Backdrop Khu Vườn Bướm Hồng Pastel Dành Cho Bé Gái",
    titleEn: "Pink Butterfly Garden Pastel Backdrop for Girls",
    category: "girl",
    categoryName: "Bé gái",
    tag: "Mẫu HOT",
    featured: true,
    sold: 141,
    dimM: "2.6m x 3.2m",
    dimFt: "8.5ft x 10.5ft",
    priceB2C: 49000,
    priceB2COld: 75000,
    priceB2B: 99000,
    priceB2BOld: 149000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792338025_809.jpg",
    description: "Chủ đề khu vườn bướm hồng nhẹ nhàng, uyển chuyển dành cho tiệc sinh nhật và thôi nôi bé gái. Đã căn chỉnh sẵn vùng sáng chụp hình không bị chói đèn flash.",
    layers: [
      { name: "01_Chu_Chuc_Mung_Va_Ten_Be", type: "Editable Text • Font Playfair VN" },
      { name: "02_Canh_Buom_3D_Cat_Formex", type: "Vector AI / CDR" },
      { name: "03_Nen_Vuon_Hoa_Pastel_CMYK", type: "PSD • 300 DPI" }
    ]
  },
  {
    id: "GY-004",
    title: "Backdrop Tiệc Boho Hiện Đại Tone Hồng Nude Thanh Lịch",
    titleEn: "Modern Boho Blush Nude Minimalist Party Backdrop",
    category: "boho",
    categoryName: "Boho & Pastel",
    tag: "Xu Hướng",
    featured: true,
    sold: 162,
    dimM: "3.2m x 4.0m",
    dimFt: "10.5ft x 13.1ft",
    priceB2C: 45000,
    priceB2COld: 69000,
    priceB2B: 95000,
    priceB2BOld: 145000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792339223_354.jpg",
    description: "Phong cách Boho châu Âu tinh tế với tông hồng nude dịu mắt, phù hợp cho cả tiệc sinh nhật bé gái lẫn tiệc kỷ niệm, đầy tháng trong nhà hàng.",
    layers: [
      { name: "01_Typography_Chu_De (Dễ đổi tên)", type: "Editable Text" },
      { name: "02_Vom_Boho_Va_La_Co_Lau", type: "PSD Smart Object" },
      { name: "03_Nen_Hong_Nude_CMYK_3.2x4m", type: "Print Ready • 300 DPI" }
    ]
  },
  {
    id: "GY-005",
    title: "Backdrop Vòm Tròn Đơn Giản Tone Xanh Dương Hiện Đại",
    titleEn: "Modern Blue Round Arch Minimalist Backdrop",
    category: "boy",
    categoryName: "Bé trai",
    tag: "Giá Mềm",
    featured: false,
    sold: 119,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 29000,
    priceB2COld: 49000,
    priceB2B: 79000,
    priceB2BOld: 119000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792379829_689.webp",
    description: "Bố cục vòm tròn hiện đại dễ phối cùng bóng bay trắng – xanh, tiết kiệm chi phí in bạt cho các buổi tiệc gọn gàng tại nhà hoặc quán cà phê.",
    layers: [
      { name: "01_Ten_Be_Va_Ngay_Sinh", type: "Editable Text" },
      { name: "02_Khung_Vom_Tron_Tach_Nen", type: "PSD Layer • 300 DPI" }
    ]
  },
  {
    id: "GY-006",
    title: "Backdrop Phiêu Lưu Đại Dương Xanh Dành Cho Bé Trai",
    titleEn: "Blue Ocean Adventure Backdrop for Baby Boy",
    category: "boy",
    categoryName: "Bé trai",
    tag: "Bé Trai Thích",
    featured: false,
    sold: 85,
    dimM: "2.8m x 3.5m",
    dimFt: "9.2ft x 11.5ft",
    priceB2C: 39000,
    priceB2COld: 65000,
    priceB2B: 89000,
    priceB2BOld: 135000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792339390_260.jpg",
    description: "Minh họa sắc xanh biển năng động với các họa tiết sáng tạo độc bản (không sử dụng nhân vật hoạt hình bản quyền), an toàn pháp lý cho cả tiệm in thương mại.",
    layers: [
      { name: "01_Tieu_De_Va_Ten_Be", type: "Editable Text" },
      { name: "02_Cum_Hoa_Tiet_Dai_Duong", type: "Vector AI / PSD Layer" },
      { name: "03_Nen_Xanh_Bien_CMYK", type: "300 DPI Print Layer" }
    ]
  },
  {
    id: "GY-007",
    title: "Backdrop Vàng Gold Sang Trọng – Sinh Nhật Mẹ & Người Lớn",
    titleEn: "Luxury Gold Minimalist Backdrop – Mom & Adult Birthday",
    category: "luxury",
    categoryName: "Sang trọng VIP",
    tag: "Bán Chạy",
    featured: false,
    sold: 134,
    dimM: "2.2m x 3.0m",
    dimFt: "7.2ft x 9.8ft",
    priceB2C: 49000,
    priceB2COld: 79000,
    priceB2B: 99000,
    priceB2BOld: 149000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792317763_279.jpg",
    description: "Hiệu ứng ánh kim Gold cao cấp dành cho tiệc sinh nhật người lớn, kỷ niệm ngày cưới hoặc tiệc doanh nghiệp nhỏ. Chữ nổi bật, in trên Decal PP cán mờ rất sang.",
    layers: [
      { name: "01_Chu_Gold_Foil_Effect (Tự đổi chữ)", type: "Smart Object PSD" },
      { name: "02_Khung_Anh_Sang_Kim_Tuyen", type: "PSD Layer • 300 DPI" }
    ]
  },
  {
    id: "GY-008",
    title: "Backdrop Bầu Trời Tuổi Thơ Tone Xanh Biển Nhẹ Nhàng",
    titleEn: "Childhood Sky Soft Blue Birthday Backdrop",
    category: "thoinhoi",
    categoryName: "Thôi nôi 1 tuổi",
    tag: "Giá Sinh Viên",
    featured: false,
    sold: 112,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 29000,
    priceB2COld: 45000,
    priceB2B: 79000,
    priceB2BOld: 115000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792380090_819.webp",
    description: "Lựa chọn tiết kiệm cho gia đình và sinh viên tổ chức sinh nhật. Màu xanh bầu trời sáng, dễ đọc chữ và không kén ánh sáng không gian tiệc.",
    layers: [
      { name: "01_Ten_Va_Loi_Chuc (Canva & PSD)", type: "Editable Text" },
      { name: "02_May_Trang_Bong_Bay", type: "PSD Group • 300 DPI" }
    ]
  },
  {
    id: "GY-009",
    title: "Backdrop Chủ Đề Vườn Táo Xanh Tươi Mát Cho Bé Trai",
    titleEn: "Fresh Green Apple Garden Backdrop for Baby Boy",
    category: "boy",
    categoryName: "Bé trai",
    tag: "Mẫu Mới",
    featured: false,
    sold: 65,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 39000,
    priceB2COld: 59000,
    priceB2B: 89000,
    priceB2BOld: 129000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792743081_534.jpg",
    description: "Sắc xanh táo mát mắt, rất hợp cho tiệc ngoài trời hoặc sân vườn. Đã tách sẵn lớp ảnh ghép chân dung bé ở góc trái.",
    layers: [
      { name: "01_Ten_Be_Va_So_Tuoi", type: "Editable Text" },
      { name: "02_Hinh_Minh_Hoa_Tao_Xanh", type: "PSD Layer • 300 DPI" }
    ]
  },
  {
    id: "GY-010",
    title: "Backdrop Lâu Đài Công Chúa Tone Hồng Pastel Cho Bé Gái",
    titleEn: "Pastel Pink Princess Castle Backdrop for Baby Girl",
    category: "girl",
    categoryName: "Bé gái",
    tag: "Yêu Thích",
    featured: false,
    sold: 92,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 45000,
    priceB2COld: 69000,
    priceB2B: 95000,
    priceB2BOld: 140000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792743148_379.jpg",
    description: "Thiết kế lâu đài công chúa tông hồng pastel chuẩn in, hỗ trợ kèm file đường bế Formex nổi giúp góc chụp hình có chiều sâu như studio.",
    layers: [
      { name: "01_Ten_Cong_Chua_Nho", type: "Editable Text" },
      { name: "02_Lau_Dai_Cat_Be_Formex", type: "Vector AI / CDR" },
      { name: "03_Nen_Hong_Pastel_CMYK", type: "PSD • 300 DPI" }
    ]
  },
  {
    id: "GY-011",
    title: "Backdrop Sang Trọng Ánh Kem Hoàng Gia – Mẫu VIP 01",
    titleEn: "Royal Cream Luxury Backdrop – VIP Edition 01",
    category: "luxury",
    categoryName: "Sang trọng VIP",
    tag: "Chuẩn 300 DPI",
    featured: false,
    sold: 79,
    dimM: "3.0m x 3.0m",
    dimFt: "9.8ft x 9.8ft",
    priceB2C: 55000,
    priceB2COld: 85000,
    priceB2B: 119000,
    priceB2BOld: 179000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792384750_711.jpeg",
    description: "Phiên bản VIP khổ vuông 3m × 3m chuyên dụng cho sảnh nhà hàng, kèm đầy đủ tệp PSD tách lớp, TIFF 300 DPI và đường cắt bế Formex.",
    layers: [
      { name: "01_Chu_Noi_Hoang_Gia", type: "Editable Text + Font VN" },
      { name: "02_Vom_Hoa_Va_Chi_Vang", type: "PSD Tách Layer" },
      { name: "03_Duong_Cat_CNC_Formex", type: "AI / CDR Vector" }
    ]
  },
  {
    id: "GY-012",
    title: "Backdrop Tiệc Tinh Tế Tone Trắng Kem – Mẫu VIP 02",
    titleEn: "Refined White & Cream Celebration Backdrop – VIP 02",
    category: "luxury",
    categoryName: "Sang trọng VIP",
    tag: "Chuẩn 300 DPI",
    featured: false,
    sold: 86,
    dimM: "3.0m x 3.0m",
    dimFt: "9.8ft x 9.8ft",
    priceB2C: 55000,
    priceB2COld: 85000,
    priceB2B: 119000,
    priceB2BOld: 169000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792392413_486.jpg",
    description: "Tông trắng kem tối giản sang trọng, giữ chi tiết sắc nét khi phóng đại khổ lớn 3m × 3m. Phù hợp tiệc thôi nôi cao cấp, đính hôn và sinh nhật.",
    layers: [
      { name: "01_Ten_Su_Kien_Va_Ngay", type: "Editable Text" },
      { name: "02_Khung_Vien_Tinh_Te", type: "PSD • 300 DPI CMYK" }
    ]
  },
  {
    id: "GY-013",
    title: "Backdrop Phong Cách Nhẹ Nhàng Tone Be Ấm – Mẫu VIP 03",
    titleEn: "Soft Warm Beige Studio Backdrop – VIP 03",
    category: "boho",
    categoryName: "Boho & Pastel",
    tag: "Chuẩn 300 DPI",
    featured: false,
    sold: 93,
    dimM: "3.0m x 3.0m",
    dimFt: "9.8ft x 9.8ft",
    priceB2C: 59000,
    priceB2COld: 89000,
    priceB2B: 129000,
    priceB2BOld: 189000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792393036_115.jpg",
    description: "Sắc be ấm chuẩn phong cách Hàn Quốc, được các studio decor chọn nhiều nhất cho tiệc nhà hàng ánh đèn vàng.",
    layers: [
      { name: "01_Text_Chuc_Mung", type: "Editable Text" },
      { name: "02_Cum_Vom_Be_Am_3_Lop", type: "PSD + Vector Cutline" }
    ]
  },
  {
    id: "GY-014",
    title: "Backdrop Vũ Trụ Galaxy Phi Hành Gia – Mẫu VIP 04",
    titleEn: "Galaxy Space Astronaut Party Backdrop – VIP 04",
    category: "luxury",
    categoryName: "Sang trọng VIP",
    tag: "Độc Bản VIP",
    featured: false,
    sold: 110,
    dimM: "2.6m x 3.0m",
    dimFt: "8.5ft x 9.8ft",
    priceB2C: 59000,
    priceB2COld: 95000,
    priceB2B: 149000,
    priceB2BOld: 210000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/img_1792393697_577.jpg",
    description: "Chủ đề dải ngân hà và phi hành gia nhiều lớp chi tiết nổi bật, xử lý sẵn dải màu đen sâu chuẩn hệ màu CMYK không bị bệt mực khi in khổ lớn.",
    layers: [
      { name: "01_Ten_Phi_Hanh_Gia_Nho", type: "Editable Text • Glow Effect" },
      { name: "02_Hanh_Tinh_Va_Ten_Lua_Formex", type: "Vector AI / CDR" },
      { name: "03_Nen_Galaxy_CMYK_300DPI", type: "PSD High-Res" }
    ]
  },
  {
    id: "GY-015",
    title: "Backdrop Tiệc Đêm Ánh Kim Thanh Lịch – Mẫu VIP 05",
    titleEn: "Elegant Metallic Evening Celebration Backdrop – VIP 05",
    category: "luxury",
    categoryName: "Sang trọng VIP",
    tag: "Chuẩn 300 DPI",
    featured: false,
    sold: 64,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 55000,
    priceB2COld: 85000,
    priceB2B: 119000,
    priceB2BOld: 169000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792412020_279.webp",
    description: "Thiết kế phông nền sự kiện cao cấp tách lớp hoàn toàn, phù hợp tiệc sinh nhật, lễ kỷ niệm thành lập hoặc tiệc gala nhỏ.",
    layers: [
      { name: "01_Logo_Va_Tieu_De_Tiec", type: "Smart Object PSD" },
      { name: "02_Khung_Anh_Kim_Tach_Nen", type: "PSD • 300 DPI" }
    ]
  },
  {
    id: "GY-016",
    title: "Backdrop Gấu Bông Ngọt Ngào Dành Cho Bé Gái",
    titleEn: "Sweet Teddy Bear Pastel Backdrop for Baby Girl",
    category: "girl",
    categoryName: "Bé gái",
    tag: "Dễ Thương",
    featured: false,
    sold: 77,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 45000,
    priceB2COld: 69000,
    priceB2B: 95000,
    priceB2BOld: 139000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792412115_289.webp",
    description: "Họa tiết dễ thương tông ngọt dành cho tiệc thôi nôi và sinh nhật bé gái từ 1 đến 5 tuổi, hỗ trợ sửa tên nhanh trên điện thoại bằng Canva.",
    layers: [
      { name: "01_Ten_Be_Va_Loi_Chuc", type: "Editable Text" },
      { name: "02_Nhan_Vat_De_Thuong_Tach_Lop", type: "PSD • 300 DPI" }
    ]
  },
  {
    id: "GY-017",
    title: "Backdrop Tối Giản Tone Trắng Sữa Cho Bé Gái",
    titleEn: "Minimalist Milky White Backdrop for Baby Girl",
    category: "boho",
    categoryName: "Boho & Pastel",
    tag: "Tối Giản",
    featured: false,
    sold: 82,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 45000,
    priceB2COld: 69000,
    priceB2B: 95000,
    priceB2BOld: 139000,
    formats: ["canva", "psd"],
    image: "assets/images/img_1792412589_578.jpg",
    description: "Bố cục thoáng, tập trung tôn nhân vật chụp ảnh chính, dễ phối bóng bay tự chọn màu theo sở thích gia đình.",
    layers: [
      { name: "01_Ten_Be_Toi_Gian", type: "Editable Text" },
      { name: "02_Nen_Trang_Sua_Chuan_In", type: "PSD CMYK • 300 DPI" }
    ]
  },

  // --- 2 NEW SAFARI DESIGNS (FIXES EMPTY SAFARI CATEGORY FROM V1) ---
  {
    id: "GY-018",
    title: "Backdrop Rừng Xanh Safari Khám Phá – Thôi Nôi Bé 1 Tuổi",
    titleEn: "Safari Jungle Explorer – 1st Birthday Backdrop",
    category: "safari",
    categoryName: "Chủ đề Safari",
    tag: "Mới Ra Mắt",
    featured: false,
    sold: 54,
    dimM: "2.5m x 3.0m",
    dimFt: "8.2ft x 9.8ft",
    priceB2C: 49000,
    priceB2COld: 75000,
    priceB2B: 99000,
    priceB2BOld: 149000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/gy_018_safari_jungle.webp",
    description: "Bổ sung mới theo góp ý từ khách hàng và studio decor: chủ đề rừng xanh Safari với cụm lá nhiệt đới và thú rừng dễ thương tách sẵn đường bế CNC Formex.",
    layers: [
      { name: "01_Bang_Go_Ten_Be_Safari", type: "Editable Text" },
      { name: "02_Cum_Thu_Rung_Va_La_Formex", type: "Vector AI / CDR + PSD" },
      { name: "03_Nen_Rung_Xanh_CMYK", type: "300 DPI Print Layer" }
    ]
  },
  {
    id: "GY-019",
    title: "Backdrop Safari Thiên Nhiên Hoang Dã Tone Xanh Be",
    titleEn: "Wild Nature Safari Green & Beige Backdrop",
    category: "safari",
    categoryName: "Chủ đề Safari",
    tag: "Studio Chọn",
    featured: false,
    sold: 48,
    dimM: "3.0m x 3.5m",
    dimFt: "9.8ft x 11.5ft",
    priceB2C: 49000,
    priceB2COld: 75000,
    priceB2B: 109000,
    priceB2BOld: 159000,
    formats: ["canva", "psd", "vector"],
    image: "assets/images/gy_019_safari_beige.webp",
    description: "Tông xanh rêu kết hợp be đất chuẩn xu hướng decor 2026–2027, phù hợp dựng khung tiệc ngoài trời hoặc nhà hàng sân vườn.",
    layers: [
      { name: "01_Chu_Noi_Safari_Name", type: "Editable Text" },
      { name: "02_Khung_Vom_Va_Standee_3D", type: "Vector AI / CDR" },
      { name: "03_Nen_Safari_3x3.5m", type: "PSD CMYK 300 DPI" }
    ]
  },

  // --- 3 B2B COMBO & HOLIDAY PACKS (SOLVES B2B COMBO + HOLIDAY DEMAND) ---
  {
    id: "GY-CB-01",
    title: "Combo 5 Mẫu Thôi Nôi Pastel Hàn Quốc (Tiết Kiệm 45%)",
    titleEn: "5-Pack Korean Pastel 1st Birthday Bundle (Save 45%)",
    category: "combo",
    categoryName: "Combo & Lễ Tết",
    tag: "Gói Combo B2B",
    featured: false,
    isCombo: true,
    sold: 67,
    dimM: "5 mẫu chuẩn 2.5m – 3.5m",
    dimFt: "5 templates (8.2ft – 11.5ft)",
    priceB2C: 249000,
    priceB2COld: 450000,
    priceB2B: 249000,
    priceB2BOld: 450000,
    formats: ["combo", "psd", "canva"],
    image: "assets/images/combo_thoinhoi_5.jpg",
    description: "Trọn bộ 5 mẫu thôi nôi bán chạy nhất (GY-001, GY-002, GY-003, GY-004, GY-016), bao gồm cả link Canva lẫn file gốc PSD tách layer CMYK 300 DPI và bộ font Việt hóa.",
    layers: [
      { name: "Bao gồm 5 bộ file PSD + AI tách lớp đầy đủ", type: "CMYK • 300 DPI" },
      { name: "Bao gồm 5 link Canva sửa tên nhanh trên điện thoại", type: "Canva Pro & Free" },
      { name: "Lưu trọn đời trong mục Đã Mua, tải lại miễn phí", type: "Lifetime Access" }
    ]
  },
  {
    id: "GY-CB-02",
    title: "Combo 5 Mẫu Bé Trai & Rừng Xanh Safari Chuẩn Xưởng In",
    titleEn: "5-Pack Baby Boy & Safari Print-Shop Bundle",
    category: "combo",
    categoryName: "Combo & Lễ Tết",
    tag: "Gói Combo B2B",
    featured: false,
    isCombo: true,
    sold: 52,
    dimM: "5 mẫu chuẩn 2.5m – 3.5m",
    dimFt: "5 templates (8.2ft – 11.5ft)",
    priceB2C: 249000,
    priceB2COld: 440000,
    priceB2B: 249000,
    priceB2BOld: 440000,
    formats: ["combo", "psd", "vector"],
    image: "assets/images/combo_betrai_safari.jpg",
    description: "Dành riêng cho tiệm in quảng cáo và đội ngũ decor: gồm 5 bộ thiết kế bé trai & Safari có sẵn đường cắt bế CNC Formex (AI/CDR) và bảng chú thích kích thước.",
    layers: [
      { name: "5 bộ PSD + Vector AI/CDR tách sẵn đường bế CNC", type: "Print Shop Ready" },
      { name: "Kèm đủ bộ font chữ tiếng Việt có dấu", type: "TTF / OTF Pack" }
    ]
  },
  {
    id: "GY-CB-03",
    title: "Combo Sự Kiện Quanh Năm: Lễ Tết, 8/3, 20/10 & Khai Trương",
    titleEn: "All-Season Holiday Bundle: Tet, Women's Day & Grand Opening",
    category: "combo",
    categoryName: "Combo & Lễ Tết",
    tag: "Chạy Quanh Năm",
    featured: false,
    isCombo: true,
    sold: 41,
    dimM: "8 mẫu chuẩn 2.5m – 4.0m",
    dimFt: "8 templates (8.2ft – 13.1ft)",
    priceB2C: 349000,
    priceB2COld: 680000,
    priceB2B: 349000,
    priceB2BOld: 680000,
    formats: ["combo", "psd", "vector"],
    image: "assets/images/combo_le_tet_vip.jpg",
    description: "Bộ 8 mẫu phục vụ các mùa cao điểm quanh năm của xưởng in: Khai trương hồng phát, Quốc tế Phụ nữ 8/3, Phụ nữ Việt Nam 20/10, Trung Thu, Tất niên và Tết Nguyên Đán.",
    layers: [
      { name: "8 bộ file gốc PSD + AI/CDR chuẩn hệ màu CMYK", type: "CMYK • 300 DPI" },
      { name: "Cập nhật miễn phí phiên bản năm mới 2027", type: "Free Update 2027" }
    ]
  }
];

window.GY_DEFAULT_REVIEWS = [
  {
    id: "rv-1",
    name: "Chị Mai Phương",
    role: "Phụ huynh • TP. Hồ Chí Minh",
    stars: 5,
    daysAgo: 2,
    content: "Tải thử mẫu 0đ thấy in ra rất nét nên mua luôn gói 49k bản Canva cho tiệc thôi nôi bé. Quét VietQR xong nhận link ngay không phải chờ ai duyệt, đổi tên con trên điện thoại chỉ mất 3 phút."
  },
  {
    id: "rv-2",
    name: "Xưởng In Quang Huy",
    role: "Đối tác B2B • TP. Hồ Chí Minh",
    stars: 5,
    daysAgo: 5,
    content: "Phiên bản mới tách rõ gói PSD/AI chuẩn CMYK 300 DPI nên anh em thợ in rất yên tâm. Mình nạp ví 500k được tặng thêm 15% rồi lấy luôn bộ Combo Sự kiện chạy khách dịp cuối năm."
  },
  {
    id: "rv-3",
    name: "Hoàng Anh Event & Decor",
    role: "Studio Decor • TP. Hồ Chí Minh",
    stars: 4,
    daysAgo: 9,
    content: "Rất thích nút sao chép link từng mẫu để gửi Zalo cho khách chọn trực tiếp. Kho mẫu Safari và Boho đẹp, chỉ mong sắp tới web ra thêm nhiều mẫu chủ đề tiệc cưới ngoài trời."
  },
  {
    id: "rv-4",
    name: "Thu Trang",
    role: "Khách hàng • Đà Nẵng",
    stars: 4,
    daysAgo: 14,
    content: "Phần hướng dẫn phân biệt bạt Hiflex gân mờ với Decal PP bồi Formex rất có ích cho người không chuyên. Mua một lần lưu sẵn trong mục Đã Mua nên đổi điện thoại vẫn tải lại được."
  }
];

window.GY_I18N = {
  vi: {
    promoText: "Giao file thiết kế tự động 24/7 — Tự động giảm 10% đơn đầu với mã",
    navHome: "Trang chủ",
    navProducts: "Kho mẫu",
    navGuide: "Hướng dẫn in",
    navAbout: "Giới thiệu",
    navReviews: "Đánh giá",
    navContact: "Liên hệ",
    heroEyebrow: "Hệ thống giao file tự động 24/7 • Chuẩn in 300 DPI",
    heroTitle: "Kho tài nguyên thiết kế <span>Backdrop & Decor</span> chuẩn in ấn",
    heroDesc: "Chọn mẫu, quét VietQR nhận file ngay trong 30 giây từ bất cứ đâu. Tách rõ gói Canva giá mềm cho gia đình và file gốc PSD/AI CMYK tách lớp cho tiệm in, studio.",
    ctaExplore: "Khám phá kho 24 mẫu",
    ctaFree: "Tải thử miễn phí 0đ",
    featuredTitle: "Mẫu nổi bật & Tải thử miễn phí",
    featuredSub: "Kiểm chứng độ nét trước với mẫu 0đ hoặc chọn ngay gói B2C / B2B phù hợp nhu cầu.",
    btnAddCart: "+ Giỏ hàng",
    btnBuyNow: "Mua ngay",
    btnFreeTry: "⬇ Tải thử miễn phí 0 đ",
    lblSold: "Đã tải",
    lblLibrary: "Đã mua",
    lblCart: "Giỏ",
    lblAccount: "Tài khoản",
    lblResetFilter: "Đặt lại bộ lọc",
    lblSearchPlaceholder: "Tìm mẫu thôi nôi, Safari, Boho, Combo...",
    lblSearchBtn: "Tìm",
    lblFoundCount: "Tìm thấy {n} mẫu phù hợp",
    lblEmptyFilter: "Không tìm thấy mẫu khớp điều kiện lọc hiện tại.",
    lblSeeAll: "Xem lại tất cả {n} mẫu"
  },
  en: {
    promoText: "24/7 Instant Digital Delivery — Auto 10% OFF first order with code",
    navHome: "Home",
    navProducts: "Catalog",
    navGuide: "Print Guide",
    navAbout: "About",
    navReviews: "Reviews",
    navContact: "Contact",
    heroEyebrow: "24/7 Automated Delivery • 300 DPI Print Ready",
    heroTitle: "Print-Ready <span>Backdrop & Decor</span> Design Library",
    heroDesc: "Browse templates, pay in 30 seconds from anywhere worldwide. Clear two-tier pricing: easy Canva packs for parents and layered CMYK PSD/AI files for print shops & studios.",
    ctaExplore: "Explore 24 Templates",
    ctaFree: "Try Free Samples (0 VND)",
    featuredTitle: "Featured & Free Sample Templates",
    featuredSub: "Verify print sharpness with our 0 VND samples or switch cleanly between B2C and B2B formats.",
    btnAddCart: "+ Add Cart",
    btnBuyNow: "Buy Now",
    btnFreeTry: "⬇ Free Sample (0 VND)",
    lblSold: "Downloads",
    lblLibrary: "Purchased",
    lblCart: "Cart",
    lblAccount: "Account",
    lblResetFilter: "Reset Filters",
    lblSearchPlaceholder: "Search 1st birthday, Safari, Boho, Bundles...",
    lblSearchBtn: "Search",
    lblFoundCount: "Showing {n} matching templates",
    lblEmptyFilter: "No templates match your current filters.",
    lblSeeAll: "View all {n} templates"
  }
};
