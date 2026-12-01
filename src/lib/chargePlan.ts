import type { Device } from '../types';
import { getCapacityWh } from './schedule';

const DEFAULT_EFFICIENCY = 0.85;

export interface ChargePlanStep {
  device: Device;
  /** Minutos que se le asignan dentro de la ventana. */
  minutes: number;
  /** Carga estimada al terminar su tramo, de 0 a 100. */
  estimatedPercent: number;
  fullyCharged: boolean;
}

export interface ChargePlan {
  steps: ChargePlanStep[];
  /** Minutos de la ventana que no se usan porque no quedan equipos. */
  unusedMinutes: number;
}

function efficiencyOf(device: Device): number {
  const value = device.efficiency ?? DEFAULT_EFFICIENCY;
  return Number.isFinite(value) && value > 0 && value <= 1
    ? value
    : DEFAULT_EFFICIENCY;
}

function fullChargeMinutes(device: Device): number {
  const capacityWh = getCapacityWh(device);
  if (capacityWh <= 0 || device.chargerWatts <= 0) return Number.POSITIVE_INFINITY;
  return (capacityWh / (device.chargerWatts * efficiencyOf(device))) * 60;
}

/**
 * Reparte una ventana con luz entre varios equipos. Los que menos tardan en
 * cargarse van primero, para que el mayor número posible quede al 100 %. El
 * resultado es una recomendación, no una promesa: la potencia real del enchufe
 * puede ser menor.
 */
export function buildChargePlan(
  devices: Device[],
  availableMinutes: number,
): ChargePlan {
  let remaining = Math.max(0, Math.round(availableMinutes));
  const steps: ChargePlanStep[] = [];

  const candidates = devices
    .filter(
      (device) =>
        device.chargerWatts > 0 &&
        getCapacityWh(device) > 0 &&
        Number.isFinite(fullChargeMinutes(device)),
    )
    .sort((a, b) => fullChargeMinutes(a) - fullChargeMinutes(b));

  for (const device of candidates) {
    if (remaining <= 0) break;

    const capacityWh = getCapacityWh(device);
    const efficiency = efficiencyOf(device);
    const neededMinutes = fullChargeMinutes(device);
    const minutes = Math.min(remaining, neededMinutes);
    const estimatedPercent = Math.min(
      100,
      Math.round(
        ((device.chargerWatts * (minutes / 60) * efficiency) / capacityWh) * 100,
      ),
    );

    steps.push({
      device,
      minutes,
      estimatedPercent,
      fullyCharged: minutes >= neededMinutes - 0.5,
    });
    remaining -= minutes;
  }

  return { steps, unusedMinutes: remaining };
}
