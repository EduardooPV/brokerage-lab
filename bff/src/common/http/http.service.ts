import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { CorrelationContext } from '../context/correlation.context';

@Injectable()
export class CoreHttpService {
  constructor(private readonly http: HttpService) {}

  async get<T>(url: string): Promise<T> {
    const correlationId = CorrelationContext.get();
    const headers = correlationId ? { 'x-correlation-id': correlationId } : {};
    const response = await firstValueFrom(this.http.get<T>(url, { headers }));
    return response.data;
  }

  async post<T>(
    url: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<T> {
    const correlationId = CorrelationContext.get();
    const allHeaders = correlationId
      ? { ...headers, 'x-correlation-id': correlationId }
      : headers;
    const response = await firstValueFrom(
      this.http.post<T>(url, body, { headers: allHeaders }),
    );
    return response.data;
  }
}
