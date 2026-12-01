/**
 * Image Upload Handler
 *
 * Handles image uploads to Minio object storage via Go backend.
 * Features:
 * - File validation (size, type)
 * - JWT authentication
 * - Error handling with descriptive messages
 */

import { CREPE_CONFIG } from '../config/crepe.config'
import { apiService } from '../core/services/api.service'
import { validatePostMediaFile } from '../features/media/media.upload'

/**
 * Response structure from Go backend /images/upload endpoint
 */
interface UploadResult {
  url: string
  objectKey: string
  filename: string
  size: number
}

interface UploadResponse {
  data: UploadResult
  message: string
}

/**
 * Handles image uploads with validation and authentication
 */
export class ImageUploadHandler {
  /**
   * Upload an image file to Minio via Go backend
   *
   * @param file - The image file to upload
   * @returns Promise<string> - The URL of the uploaded image
   * @throws Error - If validation fails or upload fails
   */
  async uploadImage(file: File): Promise<string> {
    // Validate file before upload
    this.validateFile(file)

    // Prepare form data
    const formData = new FormData()
    formData.append('file', file)

    // Upload to Minio via Go backend using the API service
    // The API service handles base URL, authentication, and error handling
    const data: UploadResponse = await apiService.post<UploadResponse>(
      CREPE_CONFIG.upload.endpoint,
      formData,
    )

    if (!data.data?.url) {
      throw new Error('Invalid response from server: missing image URL')
    }

    return data.data.url
  }

  /**
   * Validate file size and type
   *
   * @param file - The file to validate
   * @throws Error - If validation fails
   */
  private validateFile(file: File): void {
    const refusal = validatePostMediaFile(file)
    if (refusal) throw new Error(refusal)
  }
}

/**
 * Singleton instance of ImageUploadHandler
 * Use this exported instance for all image uploads
 */
export const imageUploadHandler = new ImageUploadHandler()
