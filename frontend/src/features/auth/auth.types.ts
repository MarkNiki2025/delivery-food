export type Role = 'CLIENT' | 'RESTAURANT' | 'COURIER' | 'ADMIN';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  locale: string;
};

export type AuthResponse = { accessToken: string; user: PublicUser };

export type LoginInput = { email: string; password: string };

export type RegisterInput = { email: string; password: string; name: string; phone?: string };
