/**
 * Client for the Evita Amenzi API (https://api.evita-amenzi.ro): Romanian vehicle data by plate number.
 *
 *   const api = new EvitaAmenzi('YOUR_API_KEY');
 *   const car = await api.carDetails('B123ABC'); // free test plate
 *   console.log(car.make, car.model, car.vin);
 */

export const VERSION = '1.0.0';
export const DEFAULT_BASE_URL = 'https://api.evita-amenzi.ro';
export const TEST_PLATE = 'B123ABC';

/** Fuel codes used in `Vehicle.fuel`. */
export const FUEL: Record<number, string> = {
  1: 'petrol',
  2: 'diesel',
  3: 'electric',
  4: 'petrol + LPG',
  5: 'petrol + alcohol',
  6: 'hybrid (petrol)',
  7: 'hybrid (diesel)',
  8: 'other',
};

export interface Vehicle {
  exist?: number;
  plate?: string;
  vin: string;
  civ?: string;
  type?: number | string;
  make?: string;
  model?: string;
  variant?: string;
  year?: number | string;
  /** Engine size in cm3. */
  cc?: number | string;
  /** Engine power in kW. */
  kw?: number | string;
  weight?: number | string;
  seats?: number | string;
  /** Fuel code, see FUEL. */
  fuel?: number | string;
  implicitUsage?: string;
  [key: string]: unknown;
}

export interface Meta {
  credits_used?: number;
  credits_remaining?: number;
  response_time_ms?: number;
}

export interface InspectionData {
  /** RCA (motor insurance) expiry date. */
  rez_aid?: string | null;
  /** Insurer of the current RCA policy. */
  aid_insurer?: string | null;
  /** ITP (technical inspection) expiry date. */
  rez_rar?: string | null;
  /** Rovinieta expiry date. */
  rez_rov?: string | null;
  /** ARR transport licence status. */
  rez_arr?: string | null;
  /** 0 registered, 1 deregistered. */
  radiat?: number | null;
  [key: string]: unknown;
}

export interface DocumentsTask {
  plate_number: string;
  vin?: string;
  status: 'processing' | 'completed' | string;
  message?: string;
  credits_charged?: number;
  credit_balance?: number;
  inspection_data?: InspectionData;
  rov_type?: string | null;
  [key: string]: unknown;
}

export interface Options {
  baseUrl?: string;
  /** Request timeout in milliseconds (default 60000). */
  timeout?: number;
  /** Custom fetch, for tests or older runtimes. */
  fetch?: typeof fetch;
}

/** The API answered with an error, or could not be reached (status 0). Errors use no credits. */
export class EvitaAmenziError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly response?: unknown,
  ) {
    super(message);
    this.name = 'EvitaAmenziError';
  }
  /** 402: the balance is empty. */
  get isOutOfCredits(): boolean {
    return this.status === 402;
  }
  /** 404 on a lookup: no data for this plate (no credit used). */
  get isNotFound(): boolean {
    return this.status === 404;
  }
}

export function normalizePlate(plate: string): string {
  const p = String(plate).replace(/[\s-]+/g, '').toUpperCase();
  if (!/^[A-Z0-9]{2,12}$/.test(p)) throw new TypeError(`Invalid plate number: ${plate}`);
  return p;
}

export function normalizeVin(vin: string): string {
  const v = String(vin).trim().toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) throw new TypeError(`A VIN has 17 letters and digits (no I, O or Q): ${vin}`);
  return v;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class EvitaAmenzi {
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly fetchImpl: typeof fetch;
  /** `meta` of the last lookup. */
  lastMeta: Meta = {};

  constructor(
    private readonly apiKey: string,
    options: Options = {},
  ) {
    if (!apiKey || !String(apiKey).trim()) {
      throw new TypeError('API key missing. Get one at https://api.evita-amenzi.ro/portal/signup');
    }
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeout = options.timeout ?? 60000;
    const f = options.fetch ?? (globalThis as { fetch?: typeof fetch }).fetch;
    if (!f) throw new Error('fetch is not available: use Node 18+ or pass options.fetch');
    this.fetchImpl = f;
  }

  /** VIN and technical data by plate. 1 credit when found; not found (404) is free; B123ABC is free. */
  async carDetails(plate: string): Promise<Vehicle> {
    const r = await this.request<{ data: Vehicle; meta?: Meta }>('POST', '/api/v1/car-details', {
      plate_number: normalizePlate(plate),
    });
    this.lastMeta = r.meta && !Array.isArray(r.meta) ? r.meta : {};
    return r.data;
  }

  /** Credits left after the last lookup, or undefined before the first one. */
  get creditsRemaining(): number | undefined {
    return this.lastMeta.credits_remaining;
  }

  /** Start a documents check (RCA, ITP, rovinieta, ARR). 1 v2 credit. */
  async startDocuments(plate: string, vin: string): Promise<DocumentsTask> {
    const r = await this.request<{ data: DocumentsTask }>('POST', '/api/v2/cars/add', {
      plate_number: normalizePlate(plate),
      vin: normalizeVin(vin),
    });
    return r.data;
  }

  /** Poll a documents check. Free. `status` is "processing", then "completed" (delivered once). */
  async getDocuments(plate: string): Promise<DocumentsTask> {
    const q = new URLSearchParams({ plate: normalizePlate(plate) });
    return (await this.request<{ data: DocumentsTask }>('GET', `/api/v2/cars/get?${q}`)).data;
  }

  /**
   * Start a documents check and wait until it is completed. If a check for this plate is
   * already open (409), it waits for that one instead of paying again.
   */
  async documents(
    plate: string,
    vin: string,
    { maxWaitMs = 180000, pollEveryMs = 5000 }: { maxWaitMs?: number; pollEveryMs?: number } = {},
  ): Promise<DocumentsTask> {
    try {
      await this.startDocuments(plate, vin);
    } catch (e) {
      if (!(e instanceof EvitaAmenziError) || e.status !== 409) throw e;
    }
    const deadline = Date.now() + maxWaitMs;
    for (;;) {
      const d = await this.getDocuments(plate);
      if (d.status !== 'processing') return d;
      if (Date.now() + pollEveryMs > deadline) {
        throw new EvitaAmenziError(
          `Documents check still processing after ${maxWaitMs} ms; poll getDocuments() later (free).`,
          0,
          d,
        );
      }
      await sleep(pollEveryMs);
    }
  }

  /** Open documents checks and the v2 balance. Free. */
  async listDocuments(): Promise<{ tasks: DocumentsTask[]; active_tasks: number; credit_balance: number }> {
    return (await this.request<{ data: { tasks: DocumentsTask[]; active_tasks: number; credit_balance: number } }>(
      'GET',
      '/api/v2/cars/list',
    )).data;
  }

  /** Cancel an open documents check. Free; the credit is not returned. */
  async cancelDocuments(plate: string): Promise<Record<string, unknown>> {
    return (await this.request<{ data: Record<string, unknown> }>('DELETE', '/api/v2/cars/delete', {
      plate_number: normalizePlate(plate),
    })).data;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      'X-API-Key': this.apiKey,
      Accept: 'application/json',
      'User-Agent': `evita-amenzi-node/${VERSION}`,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeout);
    let res: Response;
    try {
      res = await this.fetchImpl(this.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (e) {
      throw new EvitaAmenziError(`Could not reach the API: ${(e as Error).message}`, 0);
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let json: { success?: boolean; error?: string | null } & Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      throw new EvitaAmenziError(`Unexpected answer (HTTP ${res.status})`, res.status);
    }
    if (!res.ok || json.success !== true) {
      throw new EvitaAmenziError(json.error || `HTTP ${res.status}`, res.status, json);
    }
    return json as T;
  }
}

export default EvitaAmenzi;
