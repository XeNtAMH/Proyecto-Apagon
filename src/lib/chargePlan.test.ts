import { describe, expect, it } from 'vitest';
import type { Device } from '../types';
import { buildChargePlan } from './chargePlan';

const phone: Device = {
  id: 'phone',
  name: 'Móvil',
  capacityWh: 15,
  chargerWatts: 18,
  efficiency: 1,
};

const powerbank: Device = {
  id: 'bank',
  name: 'Power bank',
  capacityWh: 74,
  chargerWatts: 18,
  efficiency: 1,
};

describe('plan de carga multi-equipo', () => {
  it('carga primero el equipo que termina antes', () => {
    const plan = buildChargePlan([powerbank, phone], 60);

    expect(plan.steps[0].device.id).toBe('phone');
    expect(plan.steps[0].fullyCharged).toBe(true);
    expect(plan.steps[1].device.id).toBe('bank');
    expect(plan.steps[1].fullyCharged).toBe(false);
  });

  it('no asigna más minutos que la ventana disponible', () => {
    const plan = buildChargePlan([phone, powerbank], 30);
    const total = plan.steps.reduce((sum, step) => sum + step.minutes, 0);

    expect(total).toBeCloseTo(30, 5);
    expect(plan.unusedMinutes).toBeCloseTo(0, 5);
  });

  it('deja minutos sin usar si no hay equipos', () => {
    const plan = buildChargePlan([], 90);

    expect(plan.steps).toHaveLength(0);
    expect(plan.unusedMinutes).toBe(90);
  });

  it('ignora equipos sin potencia o capacidad válida', () => {
    const plan = buildChargePlan(
      [
        { id: 'bad', name: 'Roto', capacityWh: 0, chargerWatts: 0 },
        phone,
      ],
      60,
    );

    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].device.id).toBe('phone');
  });
});
