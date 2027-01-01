'use client';

import type { User } from '@/types/user';
import { AxiosError } from 'axios';
import apiClient from '@/lib/api-client';

export interface SignUpParams {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface SignInWithOAuthParams {
  provider: 'google' | 'discord';
}

export interface SignInWithPasswordParams {
  email: string;
  password: string;
}

export interface ResetPasswordParams {
  email: string;
}

class AuthClient {
  async signUp(_: SignUpParams): Promise<{ error?: string }> {
    return { error: 'El registro no está disponible.' };
  }

  async signInWithOAuth(_: SignInWithOAuthParams): Promise<{ error?: string }> {
    return { error: 'El inicio de sesión con redes sociales no está disponible.' };
  }

  async signInWithPassword(params: SignInWithPasswordParams): Promise<{ error?: string }> {
    const { email, password } = params;

    try {
      const response = await apiClient.post('Auth/login', { username: email, email, password });
      const { token } = response.data; // The backend returns { user, token }

      try {
        localStorage.setItem('custom-auth-token', token);
      } catch (err) {
        console.error('Failed to set token in localStorage', err);
      }

      return {};
    } catch (error: unknown) {
      const status = (error as AxiosError).response?.status;
      if (status === 401) {
        return { error: 'Usuario o contraseña incorrectos.' };
      }
      if (status === 429) {
        return { error: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.' };
      }
      return { error: 'No se pudo iniciar sesión. Revisa tu conexión e inténtalo de nuevo.' };
    }
  }

  async resetPassword(_: ResetPasswordParams): Promise<{ error?: string }> {
    return { error: 'La recuperación de contraseña no está disponible.' };
  }

  async signOut(): Promise<{ error?: string }> {
    try {
      // Closes the login session on the server; the token is discarded either way.
      await apiClient.post('Auth/logout');
    } catch {
      // Ignore: an expired token can't be logged out and is already useless.
    }

    try {
      localStorage.removeItem('custom-auth-token');
    } catch (err) {
      console.error('Failed to remove token from localStorage', err);
    }

    return {};
  }

  async getUser(): Promise<{ data?: User | null; error?: string }> {
    const token = localStorage.getItem('custom-auth-token');

    if (!token) {
      return { data: null };
    }

    try {
      const response = await apiClient.get('Auth/me');
      // The API points every user at a placeholder image the frontend does not have: show initials instead.
      const { avatarUrl, ...user } = response.data;
      return { data: avatarUrl === '/assets/avatar.png' ? user : response.data };
    } catch (error: unknown) {
      console.error('Failed to fetch user in AuthClient:', error);
      return { data: null };
    }
  }
}

export const authClient = new AuthClient();
