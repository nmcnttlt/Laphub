/** Dữ liệu hành chính 3 cấp rút gọn dùng cho demo giao hàng. */
export interface Province {
  name: string
  districts: { name: string; wards: string[] }[]
}

export const PROVINCES: Province[] = [
  {
    name: 'TP. Hồ Chí Minh',
    districts: [
      { name: 'Quận 1', wards: ['Phường Bến Nghé', 'Phường Bến Thành', 'Phường Đa Kao', 'Phường Tân Định'] },
      { name: 'Quận 3', wards: ['Phường 1', 'Phường 5', 'Phường 6', 'Phường Võ Thị Sáu'] },
      { name: 'Quận 5', wards: ['Phường 1', 'Phường 4', 'Phường 8', 'Phường 11'] },
      { name: 'Quận 7', wards: ['Phường Bình Thuận', 'Phường Tân Hưng', 'Phường Tân Phong', 'Phường Phú Mỹ'] },
      { name: 'TP. Thủ Đức', wards: ['Phường Linh Trung', 'Phường Hiệp Phú', 'Phường Thảo Điền', 'Phường An Phú'] },
    ],
  },
  {
    name: 'Hà Nội',
    districts: [
      { name: 'Quận Hoàn Kiếm', wards: ['Phường Hàng Bài', 'Phường Tràng Tiền', 'Phường Cửa Nam'] },
      { name: 'Quận Đống Đa', wards: ['Phường Láng Hạ', 'Phường Ô Chợ Dừa', 'Phường Văn Miếu'] },
      { name: 'Quận Cầu Giấy', wards: ['Phường Dịch Vọng', 'Phường Nghĩa Tân', 'Phường Yên Hòa'] },
      { name: 'Quận Hai Bà Trưng', wards: ['Phường Bách Khoa', 'Phường Đồng Tâm', 'Phường Phố Huế'] },
    ],
  },
  {
    name: 'Đà Nẵng',
    districts: [
      { name: 'Quận Hải Châu', wards: ['Phường Hải Châu 1', 'Phường Thạch Thang', 'Phường Phước Ninh'] },
      { name: 'Quận Thanh Khê', wards: ['Phường An Khê', 'Phường Chính Gián', 'Phường Xuân Hà'] },
      { name: 'Quận Sơn Trà', wards: ['Phường An Hải Bắc', 'Phường Mân Thái', 'Phường Thọ Quang'] },
    ],
  },
  {
    name: 'Bình Dương',
    districts: [
      { name: 'TP. Thủ Dầu Một', wards: ['Phường Phú Hòa', 'Phường Hiệp Thành', 'Phường Chánh Nghĩa'] },
      { name: 'TP. Dĩ An', wards: ['Phường Đông Hòa', 'Phường Dĩ An', 'Phường Tân Đông Hiệp'] },
      { name: 'TP. Thuận An', wards: ['Phường Lái Thiêu', 'Phường An Thạnh', 'Phường Bình Nhâm'] },
    ],
  },
  {
    name: 'Đồng Nai',
    districts: [
      { name: 'TP. Biên Hòa', wards: ['Phường Quang Vinh', 'Phường Tân Tiến', 'Phường Trung Dũng'] },
      { name: 'TP. Long Khánh', wards: ['Phường Xuân An', 'Phường Xuân Bình', 'Phường Phú Bình'] },
    ],
  },
  {
    name: 'Cần Thơ',
    districts: [
      { name: 'Quận Ninh Kiều', wards: ['Phường Tân An', 'Phường An Phú', 'Phường Xuân Khánh'] },
      { name: 'Quận Bình Thủy', wards: ['Phường Bình Thủy', 'Phường Trà An', 'Phường Long Hòa'] },
    ],
  },
  {
    name: 'Hải Phòng',
    districts: [
      { name: 'Quận Hồng Bàng', wards: ['Phường Minh Khai', 'Phường Quang Trung', 'Phường Hoàng Văn Thụ'] },
      { name: 'Quận Lê Chân', wards: ['Phường Cát Dài', 'Phường Lam Sơn', 'Phường An Biên'] },
    ],
  },
  {
    name: 'Khánh Hòa',
    districts: [
      { name: 'TP. Nha Trang', wards: ['Phường Tân Lập', 'Phường Lộc Thọ', 'Phường Vĩnh Hải'] },
      { name: 'TP. Cam Ranh', wards: ['Phường Cam Lộc', 'Phường Cam Phú', 'Phường Ba Ngòi'] },
    ],
  },
  {
    name: 'Thừa Thiên Huế',
    districts: [
      { name: 'TP. Huế', wards: ['Phường Phú Hội', 'Phường Vĩnh Ninh', 'Phường Thuận Hòa'] },
      { name: 'TX. Hương Thủy', wards: ['Phường Phú Bài', 'Phường Thủy Châu', 'Phường Thủy Dương'] },
    ],
  },
  {
    name: 'Nghệ An',
    districts: [
      { name: 'TP. Vinh', wards: ['Phường Lê Mao', 'Phường Hưng Bình', 'Phường Trường Thi'] },
      { name: 'TX. Cửa Lò', wards: ['Phường Nghi Hương', 'Phường Nghi Thu', 'Phường Thu Thủy'] },
    ],
  },
]

export function districtsOf(province: string): string[] {
  return PROVINCES.find((p) => p.name === province)?.districts.map((d) => d.name) ?? []
}

export function wardsOf(province: string, district: string): string[] {
  return PROVINCES.find((p) => p.name === province)?.districts.find((d) => d.name === district)?.wards ?? []
}

export const EXPRESS_CITIES = ['TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng']
