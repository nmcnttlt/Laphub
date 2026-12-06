import { useState, type ImgHTMLAttributes } from 'react'
import { PRODUCT_IMAGE_FALLBACK } from '../store/data'

type Props = ImgHTMLAttributes<HTMLImageElement> & { src?: string }

export function SafeProductImage({ src, alt = '', ...rest }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = Boolean(src) && failedSrc === src

  return (
    <img
      {...rest}
      src={failed || !src ? PRODUCT_IMAGE_FALLBACK : src}
      alt={alt}
      onError={(event) => {
        setFailedSrc(src ?? null)
        rest.onError?.(event)
      }}
    />
  )
}
