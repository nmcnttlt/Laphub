import { PROVINCES, districtsOf, wardsOf } from '../data/geo'

export interface AddressInput {
  recipientName: string
  phoneNumber: string
  province: string
  district: string
  ward: string
  streetAddress: string
}

export function AddressFields({
  value,
  onChange,
  errors = {},
}: {
  value: AddressInput
  onChange: (value: AddressInput) => void
  errors?: Partial<Record<keyof AddressInput, string>>
}) {
  const set = (key: keyof AddressInput, next: string) => onChange({ ...value, [key]: next })
  const districts = districtsOf(value.province)
  const wards = wardsOf(value.province, value.district)

  return (
    <div className="address-fields">
      <div className="form-row two">
        <label className={`field ${errors.recipientName ? 'has-error' : ''}`}>
          <span>Họ và tên người nhận *</span>
          <input value={value.recipientName} onChange={(e) => set('recipientName', e.target.value)} placeholder="Nguyễn Văn A" />
          {errors.recipientName && <em>{errors.recipientName}</em>}
        </label>
        <label className={`field ${errors.phoneNumber ? 'has-error' : ''}`}>
          <span>Số điện thoại *</span>
          <input value={value.phoneNumber} onChange={(e) => set('phoneNumber', e.target.value)} placeholder="0901 234 567" inputMode="tel" />
          {errors.phoneNumber && <em>{errors.phoneNumber}</em>}
        </label>
      </div>
      <div className="form-row three">
        <label className={`field ${errors.province ? 'has-error' : ''}`}>
          <span>Tỉnh / Thành phố *</span>
          <select
            value={value.province}
            onChange={(e) => onChange({ ...value, province: e.target.value, district: '', ward: '' })}
          >
            <option value="">Chọn Tỉnh/TP</option>
            {PROVINCES.map((province) => <option key={province.name} value={province.name}>{province.name}</option>)}
            {value.province && !PROVINCES.some((p) => p.name === value.province) && <option value={value.province}>{value.province}</option>}
          </select>
          {errors.province && <em>{errors.province}</em>}
        </label>
        <label className={`field ${errors.district ? 'has-error' : ''}`}>
          <span>Quận / Huyện *</span>
          <select
            value={value.district}
            onChange={(e) => onChange({ ...value, district: e.target.value, ward: '' })}
            disabled={!value.province}
          >
            <option value="">Chọn Quận/Huyện</option>
            {districts.map((district) => <option key={district} value={district}>{district}</option>)}
            {value.district && !districts.includes(value.district) && <option value={value.district}>{value.district}</option>}
          </select>
          {errors.district && <em>{errors.district}</em>}
        </label>
        <label className={`field ${errors.ward ? 'has-error' : ''}`}>
          <span>Phường / Xã *</span>
          <select value={value.ward} onChange={(e) => set('ward', e.target.value)} disabled={!value.district}>
            <option value="">Chọn Phường/Xã</option>
            {wards.map((ward) => <option key={ward} value={ward}>{ward}</option>)}
            {value.ward && !wards.includes(value.ward) && <option value={value.ward}>{value.ward}</option>}
          </select>
          {errors.ward && <em>{errors.ward}</em>}
        </label>
      </div>
      <label className={`field ${errors.streetAddress ? 'has-error' : ''}`}>
        <span>Địa chỉ cụ thể (Số nhà, tên đường, tòa nhà) *</span>
        <input value={value.streetAddress} onChange={(e) => set('streetAddress', e.target.value)} placeholder="VD: 123 Nguyễn Văn Cừ, Tòa nhà A..." />
        {errors.streetAddress && <em>{errors.streetAddress}</em>}
      </label>
    </div>
  )
}
