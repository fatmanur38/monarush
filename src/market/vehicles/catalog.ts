export const models = [
  {
    modelKey: 'tipo',
    vehicleId: 2,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'Nieve5677',
    source:
      'https://sketchfab.com/3d-models/fiat-tipo-sedan-c70f3955a9cd442f8c719f8c198ec3df',
    name: 'Fiat Tipo',
    detail: 'Sedan',
    plate: '33 K 5112',
    length: 4.54,
    yaw: Math.PI,
    color: '#babec7',
  },
  {
    modelKey: 'broadway',
    vehicleId: 3,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'ARDmation',
    source:
      'https://sketchfab.com/3d-models/renault-broadway-6cb18fbc481742328e71a59ed5303e62',
    name: 'Renault Broadway',
    detail: 'Sedan',
    length: 4.24,
    yaw: Math.PI,
    color: '#7893a2',
  },
  {
    modelKey: 'clio',
    vehicleId: 4,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'Nieve5677',
    source:
      'https://sketchfab.com/3d-models/renault-clio-rs-line-52290215ad774f58a68452c20503bf28',
    name: 'Renault Clio',
    detail: 'RS Line',
    length: 4.05,
    yaw: Math.PI,
    color: '#e44632',
  },
  {
    modelKey: 'carry',
    vehicleId: 5,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'ProPolyModels',
    source:
      'https://sketchfab.com/3d-models/suzuki-carry-minivan-5c0007c0c6ed4d298b8c80646efa09d2',
    name: 'Suzuki Carry',
    detail: 'Minivan',
    length: 3.32,
    yaw: -Math.PI * 0.75,
    color: '#c5dbec',
  },
  {
    modelKey: 'isuzu',
    vehicleId: 6,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'ActsOfDoge',
    source:
      'https://sketchfab.com/3d-models/2006-isuzu-elf-a2e86b9db3ff4636a4164de55c4f430e',
    name: 'Isuzu Elf',
    detail: '2006',
    length: 6.2,
    yaw: Math.PI / 2,
    color: '#dadada',
  },
  {
    modelKey: 'beetle',
    vehicleId: 7,
    access: 'free',
    reference: 'Ücretsiz',
    author: 'Ddiaz Design',
    source:
      'https://sketchfab.com/3d-models/1968-volkswagen-beetle-969a477451ee40bb8e715ec0907d187e',
    name: 'Volkswagen Beetle',
    detail: '1968',
    plate: '34 FE 397',
    length: 4.08,
    yaw: Math.PI,
    color: '#d73638',
  },
] as const;
export type Model = (typeof models)[number];
export const catalog = [
  {
    vehicleId: 0,
    access: 'free',
    modelKey: 'rio',
    name: 'Starter',
    color: '#c5c9ce',
    reference: 'Ücretsiz',
  },
  {
    vehicleId: 1,
    access: 'contract',
    modelKey: 'linea',
    name: 'Sarı Taksi',
    color: '#ffd447',
    reference: '0.01 test MON',
  },
  ...models,
  {
    vehicleId: 8,
    access: 'free',
    modelKey: 'corolla',
    name: 'Toyota Corolla E170',
    detail: '2017',
    author: 'Blender Boy',
    source: 'https://sketchfab.com/3d-models/toyota-corolla-e170-2017-d87af59849814c5cb35a0c233f2c2f19',
    color: '#b82b32',
    reference: 'Ücretsiz',
  },
] as const;
export const freeVehicle = (id: number) =>
  catalog.some((v) => v.vehicleId === id && v.access === 'free');
export const freeModel = (key: unknown) =>
  catalog.some((v) => v.modelKey === key && v.access === 'free');
