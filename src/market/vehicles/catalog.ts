import type { Vehicle } from '../../lib/car';
export const catalog = [
  {
    vehicleId: 0,
    modelKey: 'rio',
    name: 'Starter',
    color: '#c5c9ce',
    reference: 'Ücretsiz',
  },
  {
    vehicleId: 1,
    modelKey: 'linea',
    name: 'Sarı Taksi',
    color: '#ffd447',
    reference: '0.01 test MON',
  },
] as const satisfies readonly {
  vehicleId: number;
  modelKey: Vehicle;
  name: string;
  color: string;
  reference: string;
}[];
