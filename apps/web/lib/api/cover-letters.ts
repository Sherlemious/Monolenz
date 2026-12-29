import type { CoverLetter } from '@monolenz/types/entities';
import type {
  CoverLetterCreateInput,
  CoverLetterGenerateInput,
  CoverLetterUpdateInput,
} from '@monolenz/types/validation/workspace-schemas';
import type { ApiResponse } from '@monolenz/types/api';
import type { ApiClient } from './common';

export function createCoverLetterApi(client: ApiClient) {
  const BASE_PATH = '/api/v1/cover-letters';
  const letter = (response: ApiResponse<CoverLetter>) => {
    if (!response.data) throw new Error('The server sent an empty answer');
    return response.data;
  };

  return {
    list: async () => (await client.get<ApiResponse<CoverLetter[]>>(BASE_PATH)).data ?? [],
    get: async (id: string) => letter(await client.get<ApiResponse<CoverLetter>>(`${BASE_PATH}/${id}`)),
    create: async (payload: CoverLetterCreateInput) =>
      letter(await client.post<ApiResponse<CoverLetter>>(BASE_PATH, payload)),
    generate: async (payload: CoverLetterGenerateInput) =>
      letter(await client.post<ApiResponse<CoverLetter>>(`${BASE_PATH}/generate`, payload)),
    update: async (id: string, payload: CoverLetterUpdateInput) =>
      letter(await client.put<ApiResponse<CoverLetter>>(`${BASE_PATH}/${id}`, payload)),
    delete: async (id: string) => void (await client.delete(`${BASE_PATH}/${id}`)),
    async downloadPdf(id: string) {
      const { blob, filename } = await client.getBlob(`${BASE_PATH}/${id}/pdf`);
      return { blob, filename: filename || 'cover-letter.pdf' };
    },
  };
}
