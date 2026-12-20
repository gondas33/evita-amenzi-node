// Local stand-in for api.evita-amenzi.ro. Mirrors the live answers.
import http from 'node:http';

export function startStub() {
  let polls = 0;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      const fail = (status, error) => send(status, { success: false, data: null, error, meta: [] });
      const key = req.headers['x-api-key'];
      if (!key) return fail(401, 'API key is required');
      if (key !== 'k_test') return fail(401, 'Invalid API key');
      const url = new URL(req.url, 'http://x');
      const body = raw ? JSON.parse(raw) : {};
      const route = `${req.method} ${url.pathname}`;
      if (route === 'POST /api/v1/car-details') {
        const p = body.plate_number;
        if (p === 'XX00XXX') return fail(404, 'No vehicle data found');
        if (p === 'B999ZZZ') return fail(402, 'Insufficient credits');
        return send(200, {
          success: true,
          data: { exist: 1, plate: p, vin: 'VF1CB0A0F20507251', make: 'RENAULT', model: 'CLIO', year: 1999, fuel: 1, ua: req.headers['user-agent'] },
          error: null,
          meta: { credits_used: p === 'B123ABC' ? 0 : 1, credits_remaining: 41, response_time_ms: 12 },
        });
      }
      if (route === 'POST /api/v2/cars/add') {
        if (body.plate_number === 'CJ01OPN') return fail(409, 'Task already exists for this plate');
        polls = 0;
        return send(201, { success: true, data: { plate_number: body.plate_number, vin: body.vin, status: 'processing', credits_charged: 1, credit_balance: 9 }, error: null });
      }
      if (route === 'GET /api/v2/cars/get') {
        polls++;
        if (polls < 2) return send(200, { success: true, data: { plate_number: url.searchParams.get('plate'), status: 'processing' }, error: null });
        return send(200, {
          success: true,
          data: {
            plate_number: url.searchParams.get('plate'),
            status: 'completed',
            inspection_data: { rez_aid: '2027-01-31', aid_insurer: 'Groupama', rez_rar: '2027-05-01', rez_rov: '2027-02-01', rez_arr: 'not_required', radiat: 0 },
            rov_type: '12 luni',
          },
          error: null,
        });
      }
      if (route === 'GET /api/v2/cars/list') return send(200, { success: true, data: { tasks: [], active_tasks: 0, credit_balance: 9 }, error: null });
      if (route === 'DELETE /api/v2/cars/delete') return send(200, { success: true, data: { plate_number: body.plate_number }, error: null });
      return fail(404, 'Not found');
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}
