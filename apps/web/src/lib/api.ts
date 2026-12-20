import { createApiClient } from '@pulikkal/shared';

export const api = createApiClient({
  client: 'web',
  validateResponses: import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock',
});
