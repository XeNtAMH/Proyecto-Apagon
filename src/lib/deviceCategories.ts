/**
 * Metadatos de las categorías del catálogo de equipos.
 *
 * Están escritos en lenguaje llano a propósito: muchas personas no saben si su
 * equipo es un «power bank», un «SAI» o un «inversor». Cada categoría incluye
 * ejemplos de uso y los nombres coloquiales con los que la gente la busca.
 *
 * `fallback` son valores conservadores para la opción «No sé»: capacidad y
 * potencia bajas y eficiencia del 75-80 % para no prometer carga de más.
 */
import type { IconName } from '../components/Icon';
import type { CatalogDevice, DeviceCategory } from './deviceCatalog';

export interface DeviceCategoryMeta {
  id: DeviceCategory;
  /** Nombre corto que se muestra en botones y chips. */
  label: string;
  /** Explicación en palabras simples de qué entra en la categoría. */
  hint: string;
  /** Ejemplos concretos para reconocer el equipo. */
  examples: string[];
  /** Cómo suele llamarlo la gente; se usa en el buscador. */
  aliases: string[];
  icon: IconName;
  fallback: {
    batteryWh: number;
    chargeWatts: number;
    efficiency: number;
  };
}

export const DEVICE_CATEGORY_META: DeviceCategoryMeta[] = [
  {
    id: 'phone',
    label: 'Celular',
    hint: 'El teléfono que usas todos los días',
    examples: ['Samsung Galaxy', 'iPhone', 'Tecno Spark'],
    aliases: ['celular', 'movil', 'telefono', 'smartphone', 'android', 'iphone'],
    icon: 'phone',
    fallback: { batteryWh: 16, chargeWatts: 10, efficiency: 0.75 },
  },
  {
    id: 'powerbank',
    label: 'Batería portátil',
    hint: 'Para cargar el celular cuando no hay luz',
    examples: ['Anker 10.000 mAh', 'Xiaomi 20.000 mAh'],
    aliases: [
      'bateria',
      'bateria portatil',
      'bateria externa',
      'power bank',
      'powerbank',
      'cargador portatil',
      'pila',
    ],
    icon: 'battery',
    fallback: { batteryWh: 74, chargeWatts: 12, efficiency: 0.75 },
  },
  {
    id: 'laptop',
    label: 'Computadora portátil',
    hint: 'Laptop o notebook de trabajo o estudio',
    examples: ['HP 250 G9', 'Lenovo ThinkPad', 'MacBook Air'],
    aliases: ['laptop', 'computadora', 'computador', 'notebook', 'pc', 'macbook'],
    icon: 'monitor',
    fallback: { batteryWh: 55, chargeWatts: 35, efficiency: 0.8 },
  },
  {
    id: 'tablet',
    label: 'Tablet',
    hint: 'Pantalla táctil grande, más que un celular',
    examples: ['iPad', 'Galaxy Tab', 'Lenovo Tab'],
    aliases: ['tablet', 'tableta', 'ipad', 'pantalla'],
    icon: 'tablet',
    fallback: { batteryWh: 30, chargeWatts: 15, efficiency: 0.8 },
  },
  {
    id: 'ups',
    label: 'SAI / No break',
    hint: 'Caja con enchufes que mantiene encendido lo que conectas',
    examples: ['APC Back-UPS', 'EcoFlow RIVER', 'Inversor con batería'],
    aliases: [
      'sai',
      'ups',
      'no break',
      'nobreak',
      'inversor',
      'respaldo',
      'planta',
      'bateria de respaldo',
    ],
    icon: 'plug',
    fallback: { batteryWh: 200, chargeWatts: 25, efficiency: 0.75 },
  },
  {
    id: 'router',
    label: 'Router / Wi-Fi',
    hint: 'El aparato que te da internet en casa',
    examples: ['TP-Link Archer', 'MikroTik', 'Mini UPS de router'],
    aliases: ['router', 'wifi', 'internet', 'modem', 'mini ups', 'antena'],
    icon: 'wifi',
    fallback: { batteryWh: 18, chargeWatts: 10, efficiency: 0.75 },
  },
  {
    id: 'fan',
    label: 'Abanico',
    hint: 'Ventilador recargable o de camping',
    examples: ['Ventilador 6"', 'Jisulife', 'Ventilador de mesa'],
    aliases: ['abanico', 'ventilador', 'ventilador recargable', 'fan'],
    icon: 'fan',
    fallback: { batteryWh: 15, chargeWatts: 7.5, efficiency: 0.75 },
  },
  {
    id: 'lamp',
    label: 'Bombillo / lámpara',
    hint: 'Luz recargable, linterna o bombillo LED',
    examples: ['Bombillo LED recargable', 'Linterna', 'Lámpara de camping'],
    aliases: ['bombillo', 'lampara', 'linterna', 'luz', 'led', 'foco'],
    icon: 'lamp',
    fallback: { batteryWh: 8, chargeWatts: 5, efficiency: 0.75 },
  },
  {
    id: 'radio',
    label: 'Radio',
    hint: 'Radio o grabadora con batería',
    examples: ['Radio FM portátil', 'Grabadora'],
    aliases: ['radio', 'grabadora', 'fm', 'radio portatil'],
    icon: 'radio',
    fallback: { batteryWh: 5, chargeWatts: 5, efficiency: 0.75 },
  },
  {
    id: 'medical',
    label: 'Equipo médico',
    hint: 'Nebulizador, tensiómetro u otro equipo de salud',
    examples: ['Nebulizador', 'Tensiómetro', 'Glucómetro'],
    aliases: [
      'medico',
      'nebulizador',
      'tensiometro',
      'glucometro',
      'oximetro',
      'salud',
    ],
    icon: 'medical',
    fallback: { batteryWh: 7.4, chargeWatts: 5, efficiency: 0.75 },
  },
  {
    id: 'tool',
    label: 'Herramienta',
    hint: 'Taladro, atornillador o su batería',
    examples: ['DeWalt 20V', 'Makita', 'Atornillador'],
    aliases: [
      'herramienta',
      'taladro',
      'atornillador',
      'dewalt',
      'makita',
      'bateria de taladro',
    ],
    icon: 'tool',
    fallback: { batteryWh: 40, chargeWatts: 40, efficiency: 0.8 },
  },
  {
    id: 'other',
    label: 'Bocina u otro',
    hint: 'Bocina Bluetooth, estación de energía u otro equipo',
    examples: ['JBL Flip', 'Bocina Bluetooth', 'Power station'],
    aliases: [
      'bocina',
      'parlante',
      'speaker',
      'bluetooth',
      'power station',
      'estacion de energia',
      'otro',
    ],
    icon: 'bolt',
    fallback: { batteryWh: 50, chargeWatts: 20, efficiency: 0.75 },
  },
];

export const CATEGORY_META_BY_ID = DEVICE_CATEGORY_META.reduce(
  (acc, meta) => {
    acc[meta.id] = meta;
    return acc;
  },
  {} as Record<DeviceCategory, DeviceCategoryMeta>,
);

export function getCategoryMeta(category: DeviceCategory): DeviceCategoryMeta {
  return CATEGORY_META_BY_ID[category];
}

/** Sufijo de los equipos «No sé»: permite reconocerlos sin cargar el catálogo. */
export const UNKNOWN_DEVICE_SUFFIX = '-sin-modelo';

export function isUnknownDeviceId(id: string | undefined): boolean {
  return typeof id === 'string' && id.endsWith(UNKNOWN_DEVICE_SUFFIX);
}

/**
 * Equipo genérico y conservador de una categoría, para quien no encuentra su
 * modelo. Se marca con `confidence: 'low'` para que la interfaz avise.
 */
export function createUnknownDevice(category: DeviceCategory): CatalogDevice {
  const meta = getCategoryMeta(category);
  return {
    id: `${category}${UNKNOWN_DEVICE_SUFFIX}`,
    category,
    brand: '',
    model: `${meta.label} genérico`,
    batteryWh: meta.fallback.batteryWh,
    chargeWatts: meta.fallback.chargeWatts,
    efficiency: meta.fallback.efficiency,
    rechargeable: true,
    source: 'manual',
    confidence: 'low',
  };
}
