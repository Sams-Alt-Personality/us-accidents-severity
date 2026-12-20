import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

export type Features = Record<string, string | number>;

export interface User { id: number; name: string; email: string; }
export interface PredictionResponse {
  id: number;
  prediction: string | number;
  task: string;
  probabilities?: number[];
  disclaimer?: string;
}
export interface SavedPrediction {
  id: number;
  severity: number;
  probabilities: number[];
  input: Features;
  created_at: string;
}
export interface RecordSummary {
  id: string;
  severity: number;
  state: string;
  city: string;
  start_time: string;
  weather: string;
}
export interface AccidentRecord extends RecordSummary { features: Features; }
export interface RecordPage { items: RecordSummary[]; total: number; page: number; pages: number; }
interface SessionResponse { token: string; user: User; }

const TOKEN_KEY = 'accidents-token';

/** Sends requests to the PHP API and keeps track of who is logged in. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  readonly user = signal<User | null>(null);

  /** Restores the login after a page reload. */
  restoreSession() {
    if (!sessionStorage.getItem(TOKEN_KEY)) return;
    this.http.get<{ user: User }>('/api/me').subscribe({
      next: response => this.user.set(response.user),
      error: () => undefined,
    });
  }

  register(name: string, email: string, password: string) {
    return this.startSession(this.http.post<SessionResponse>('/api/register', { name, email, password }));
  }

  login(email: string, password: string) {
    return this.startSession(this.http.post<SessionResponse>('/api/login', { email, password }));
  }

  logout() {
    this.http.post('/api/logout', null).pipe(finalize(() => this.clearSession())).subscribe({
      error: () => undefined,
    });
  }

  clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    this.user.set(null);
  }

  predict(features: Features) { return this.http.post<PredictionResponse>('/api/predict', features); }
  predictions() { return this.http.get<{ items: SavedPrediction[] }>('/api/predictions'); }
  record(id: string) { return this.http.get<AccidentRecord>(`/api/records/${id}`); }
  records(page: number, state: string, severity: string) {
    return this.http.get<RecordPage>('/api/records', { params: { page, state, severity } });
  }

  private startSession(request: Observable<SessionResponse>) {
    return request.pipe(tap(response => {
      sessionStorage.setItem(TOKEN_KEY, response.token);
      this.user.set(response.user);
    }));
  }
}

/** Adds the login token to API requests, and ends the session when the API no longer accepts it. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return next(request);
  const api = inject(ApiService);
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) api.clearSession();
      return throwError(() => error);
    }),
  );
};

export function errorText(error: HttpErrorResponse): string {
  return error.error?.error ?? 'The server could not be reached. Try again in a moment.';
}
