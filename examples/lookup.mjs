// EVITA_API_KEY=your_key node examples/lookup.mjs [PLATE]
import { EvitaAmenzi, EvitaAmenziError, FUEL, TEST_PLATE } from 'evita-amenzi';

const api = new EvitaAmenzi(process.env.EVITA_API_KEY);
const plate = process.argv[2] ?? TEST_PLATE; // B123ABC is free

try {
  const car = await api.carDetails(plate);
  console.log(`${car.make ?? '?'} ${car.model ?? ''} ${car.year ?? ''}, VIN ${car.vin}, ${FUEL[Number(car.fuel)] ?? car.fuel ?? '?'}`);
  console.log(`Credits left: ${api.creditsRemaining}`);
} catch (e) {
  if (e instanceof EvitaAmenziError) console.error(`Error ${e.status}: ${e.message}`);
  else throw e;
}
