# evita-amenzi

[![CI](https://github.com/gondas33/evita-amenzi-node/actions/workflows/ci.yml/badge.svg)](https://github.com/gondas33/evita-amenzi-node/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/evita-amenzi)](https://www.npmjs.com/package/evita-amenzi)

Node.js and TypeScript client for the [Evita Amenzi API](https://github.com/gondas33/evita-amenzi-api): vehicle data for cars registered in Romania. No dependencies, ESM and CommonJS, types included. Node 18+ (uses the built-in `fetch`).

- VIN and technical data by plate number: make, model, year, engine size, power, weight, seats, fuel
- Expiry dates of the RCA motor insurance (with the insurer), ITP inspection and rovinieta, and the ARR licence status

[Română mai jos](#română)

## Install

```bash
npm install evita-amenzi
```

## Get a key

Create an account at [api.evita-amenzi.ro/portal/signup](https://api.evita-amenzi.ro/portal/signup?src=npm&lang=en). You get the key as soon as you confirm your email. The test plate `B123ABC` is free on every key, also with an empty balance.

## Use

```ts
import { EvitaAmenzi, EvitaAmenziError, FUEL } from 'evita-amenzi';
// const { EvitaAmenzi } = require('evita-amenzi');

const api = new EvitaAmenzi(process.env.EVITA_API_KEY!);

try {
  const car = await api.carDetails('B123ABC'); // free test plate; 1 credit for real plates
  console.log(car.make, car.model, car.year, car.vin, FUEL[Number(car.fuel)]);
  console.log('Credits left:', api.creditsRemaining);

  // RCA, ITP, rovinieta, ARR: 1 v2 credit, then free polling
  const docs = await api.documents('B123ABC', 'VF1CB0A0F20507251');
  console.log('RCA until', docs.inspection_data?.rez_aid, docs.inspection_data?.aid_insurer);
} catch (e) {
  // Errors use no credits. e.isNotFound (404), e.isOutOfCredits (402), e.status, e.message
  if (e instanceof EvitaAmenziError) console.error(e.status, e.message);
  else throw e;
}
```

| Method | Endpoint | Cost |
|:---|:---|:---|
| `carDetails(plate)` | `POST /api/v1/car-details` | 1 credit if found, free if not; `B123ABC` free |
| `documents(plate, vin, { maxWaitMs })` | add, then poll until completed | 1 v2 credit |
| `startDocuments(plate, vin)` | `POST /api/v2/cars/add` | 1 v2 credit |
| `getDocuments(plate)` | `GET /api/v2/cars/get` | free |
| `listDocuments()` | `GET /api/v2/cars/list` | free |
| `cancelDocuments(plate)` | `DELETE /api/v2/cars/delete` | free |

Documents result: `inspection_data.rez_aid` RCA expiry, `aid_insurer` insurer, `rez_rar` ITP expiry, `rez_rov` rovinieta expiry (`rov_type` period), `rez_arr` ARR status.

Prices (list, VAT not included): EUR 0.15 per successful lookup, EUR 0.80 per documents check. Top up by card in the portal from EUR 50.

## Tests

```bash
npm test                              # against a local stub
EVITA_API_KEY=your_key npm test       # plus the real API, free test plate
```

## Română

Client Node.js / TypeScript pentru [API-ul Evita Amenzi](https://evita-amenzi.ro/api-inmatriculare): VIN și date tehnice după numărul de înmatriculare, plus data de expirare RCA (cu asigurătorul), ITP, rovinietă și licența ARR.

```bash
npm install evita-amenzi
```

```js
import { EvitaAmenzi } from 'evita-amenzi';
const masina = await new EvitaAmenzi('CHEIA_TA').carDetails('B123ABC');
console.log(masina.make, masina.model, masina.vin);
```

Cheia API o primești pe loc după ce îți faci cont pe [api.evita-amenzi.ro/portal/signup](https://api.evita-amenzi.ro/portal/signup?src=npm). Numărul de test `B123ABC` e gratuit. Prețuri (fără TVA): 0,15 EUR pe interogare reușită, 0,80 EUR pe verificare de acte; căutările fără rezultat nu consumă credite.

## License

MIT. Use of the API is subject to the [terms](https://evita-amenzi.ro/termeni-si-conditii/).
