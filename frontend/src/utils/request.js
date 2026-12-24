import { api } from '@/utils/api';

export const request = {
  get: async (url, params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const res = await api.get(url, { params: cleanParams });
    return res.data;
  },
  post: async (url, data = {}, config = {}) => {
    const res = await api.post(url, data, config);
    return res.data;
  },
  put: async (url, data = {}, config = {}) => {
    const res = await api.put(url, data, config);
    return res.data;
  },
  delete: async (url) => {
    const res = await api.delete(url);
    return res.data;
  },
};

export const getErrorMessage = (err, fallback = 'Terjadi kesalahan pada server') => {
  return err?.response?.data?.message || err?.message || fallback;
};
