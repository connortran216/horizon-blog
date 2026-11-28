import { CREPE_CONFIG } from '../../config/crepe.config'

const MEDIA_TYPE_LABELS: Record<string, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/gif': 'GIF',
}

const BYTES_PER_MB = 1024 * 1024

export const isAllowedMediaUpload = (file: File): boolean =>
  CREPE_CONFIG.upload.allowedTypes.includes(file.type)

export const getAllowedMediaTypeLabel = (mimeType: string): string =>
  MEDIA_TYPE_LABELS[mimeType] ?? mimeType.split('/')[1]

const joinLabels = (labels: string[]): string =>
  labels.length < 2
    ? labels.join('')
    : `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`

/** e.g. "JPEG, PNG, WebP or GIF, up to 10 MB" - derived from CREPE_CONFIG. */
export const describePostMediaLimits = (): string =>
  `${joinLabels(CREPE_CONFIG.upload.allowedTypes.map(getAllowedMediaTypeLabel))}, up to ${CREPE_CONFIG.upload.maxFileSize} MB`

export const postMediaRefusal = (reason: 'type' | 'size', file?: File): string => {
  const base = `This image can't be added. Use ${describePostMediaLimits()}.`
  if (reason === 'size' && file) {
    return `This image is ${(file.size / BYTES_PER_MB).toFixed(1)} MB. ${base}`
  }
  return base
}

/** Returns a refusal message, or null when the file may be uploaded. */
export const validatePostMediaFile = (file: File): string | null => {
  if (file.size > CREPE_CONFIG.upload.maxFileSize * BYTES_PER_MB) {
    return postMediaRefusal('size', file)
  }
  if (!isAllowedMediaUpload(file)) {
    return postMediaRefusal('type', file)
  }
  return null
}
