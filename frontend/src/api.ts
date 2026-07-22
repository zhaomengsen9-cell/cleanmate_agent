import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  `${window.location.protocol}//${window.location.hostname}:18010/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 类型定义
export type User = {
  id: number;
  username: string;
  created_at: string;
};

export type Conversation = {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: number;
  role: string;
  content: string;
  created_at: string;
};

export type ConversationDetail = Conversation & {
  messages: Message[];
};

export type UserMemory = {
  id: number;
  user_id: number;
  city: string;
  robot_model: string;
  home_area: string;
  floor_material: string;
  has_pet: boolean | null;
  usage_preference: string;
  last_issue: string;
  last_solution: string;
  extra_notes: string;
  updated_at: string;
};

// 认证 API
export const authAPI = {
  register: async (username: string, password: string) => {
    const response = await api.post<User>('/register', { username, password });
    return response.data;
  },

  login: async (username: string, password: string) => {
    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);
    const response = await api.post<{ access_token: string; token_type: string }>('/token', formData);
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get<User>('/me');
    return response.data;
  },
};

// 对话 API
export const conversationAPI = {
  create: async (title?: string) => {
    const response = await api.post<Conversation>('/conversations', { title });
    return response.data;
  },

  list: async () => {
    const response = await api.get<Conversation[]>('/conversations');
    return response.data;
  },

  get: async (id: number) => {
    const response = await api.get<ConversationDetail>(`/conversations/${id}`);
    return response.data;
  },

  delete: async (id: number) => {
    await api.delete(`/conversations/${id}`);
  },

  sendMessage: async (conversationId: number, content: string) => {
    const response = await api.post(`/conversations/${conversationId}/messages`,
      { content },
      { responseType: 'stream' }
    );
    return response.data;
  },
};

export const memoryAPI = {
  get: async () => {
    const response = await api.get<UserMemory>('/memory');
    return response.data;
  },

  update: async (payload: Partial<UserMemory>) => {
    const response = await api.put<UserMemory>('/memory', payload);
    return response.data;
  },
};
