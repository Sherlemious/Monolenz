import type { Application } from '@monolenz/types/entities';
import type { ApplicationCreateInput, ApplicationUpdateInput } from '@monolenz/types/validation/application-schemas';
import type { ApiResponse } from '@monolenz/types/api';
import type { ApiClient } from './common';

type ApplicationResponse = ApiResponse<Application>;
type ApplicationListResponse = ApiResponse<Application[]>;

export function createApplicationApi(client: ApiClient) {
  const BASE_PATH = '/api/v1/applications';

  return {
    async list(): Promise<Application[]> {
      const response = await client.get<ApplicationListResponse>(BASE_PATH);
      return response.data ?? [];
    },

    async get(id: string): Promise<Application> {
      const response = await client.get<ApplicationResponse>(`${BASE_PATH}/${id}`);
      if (!response.data) throw new Error('Failed to load application');
      return response.data;
    },

    async create(payload: ApplicationCreateInput): Promise<Application> {
      const response = await client.post<ApplicationResponse, ApplicationCreateInput>(BASE_PATH, payload);
      if (!response.data) throw new Error('Failed to create application');
      return response.data;
    },

    async update(id: string, payload: ApplicationUpdateInput): Promise<Application> {
      const response = await client.put<ApplicationResponse, ApplicationUpdateInput>(`${BASE_PATH}/${id}`, payload);
      if (!response.data) throw new Error('Failed to update application');
      return response.data;
    },

    async delete(id: string): Promise<void> {
      await client.delete(`${BASE_PATH}/${id}`);
    },
  };
}

export type ApplicationApi = ReturnType<typeof createApplicationApi>;
