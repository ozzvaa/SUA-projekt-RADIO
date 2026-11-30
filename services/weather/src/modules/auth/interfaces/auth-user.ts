export interface AuthUser {
  id: string;
  role: 'user' | 'station';
  token: string;
}
