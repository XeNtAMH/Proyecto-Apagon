import type { OfficialSchedulesFile } from '../lib/validation';

/**
 * Respaldo local mínimo para el primer arranque sin red. Los datos oficiales
 * normales llegan desde public/schedules.json y se persisten en IndexedDB.
 * Los IDs coinciden con public/geo/circuits-points.json para que el circuito
 * elegido en el mapa tenga un horario coherente en la demo.
 */
export const FALLBACK_SCHEDULES: OfficialSchedulesFile = {
  "version": 1,
  "updatedAt": "2026-11-09T12:00:00.000Z",
  "circuits": [
    {
      "id": "1233",
      "name": "PD 1081",
      "municipality": "San Juan y Martinez",
      "schedule": {
        "monday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "10:30",
            "end": "14:00"
          },
          {
            "start": "18:00",
            "end": "22:00"
          }
        ],
        "tuesday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "10:30",
            "end": "14:00"
          },
          {
            "start": "18:00",
            "end": "22:00"
          }
        ],
        "wednesday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "10:30",
            "end": "14:00"
          },
          {
            "start": "18:00",
            "end": "22:00"
          }
        ],
        "thursday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "10:30",
            "end": "14:00"
          },
          {
            "start": "18:00",
            "end": "22:00"
          }
        ],
        "friday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "10:30",
            "end": "14:00"
          },
          {
            "start": "18:00",
            "end": "22:00"
          }
        ],
        "saturday": [
          {
            "start": "06:00",
            "end": "12:00"
          },
          {
            "start": "16:00",
            "end": "23:00"
          }
        ],
        "sunday": [
          {
            "start": "08:00",
            "end": "12:00"
          },
          {
            "start": "20:00",
            "end": "02:00"
          }
        ]
      }
    },
    {
      "id": "1242",
      "name": "PD 60",
      "municipality": "Minas de Matahambre",
      "schedule": {
        "monday": [
          {
            "start": "01:00",
            "end": "05:00"
          },
          {
            "start": "11:00",
            "end": "15:00"
          },
          {
            "start": "19:00",
            "end": "23:30"
          }
        ],
        "tuesday": [
          {
            "start": "01:00",
            "end": "05:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "wednesday": [
          {
            "start": "00:00",
            "end": "05:30"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "thursday": [
          {
            "start": "00:00",
            "end": "05:00"
          },
          {
            "start": "10:00",
            "end": "14:00"
          }
        ],
        "friday": [
          {
            "start": "00:00",
            "end": "05:00"
          },
          {
            "start": "11:00",
            "end": "15:00"
          },
          {
            "start": "19:00",
            "end": "01:00"
          }
        ],
        "saturday": [
          {
            "start": "01:00",
            "end": "06:00"
          },
          {
            "start": "13:00",
            "end": "17:00"
          },
          {
            "start": "21:00",
            "end": "02:00"
          }
        ],
        "sunday": [
          {
            "start": "02:00",
            "end": "06:00"
          },
          {
            "start": "14:00",
            "end": "18:00"
          }
        ]
      }
    },
    {
      "id": "1227",
      "name": "P 560",
      "municipality": "Pinar del Rio",
      "schedule": {
        "monday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "tuesday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "wednesday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "thursday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "friday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "saturday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ],
        "sunday": [
          {
            "start": "00:00",
            "end": "08:00"
          },
          {
            "start": "12:00",
            "end": "16:00"
          },
          {
            "start": "20:00",
            "end": "00:00"
          }
        ]
      }
    }
  ],
  "demo": true
};
