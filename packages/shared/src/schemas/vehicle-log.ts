import { z } from 'zod';
import { isoDateSchema, methodSchema, positiveIntIdSchema, refSchema } from './common';

// Vehicle log (D-110; docs/05 section 3 and 13.1, docs/04 section 11).

export const fuelSchema = z.enum(['petrol', 'diesel']);

/** A vehicle number as typed: spaces go, letters become capitals, then 4 to 12 letters and digits (BR-TXN-02). */
export const vehicleNoInputSchema = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{4,12}$/, 'Use 4 to 12 letters and digits.'));

// An item of settings.vehicles (BR-VEH-01).
export const vehicleSchema = z
  .object({
    vehicle_no: vehicleNoInputSchema,
    label: z.string().trim().min(2).max(40),
    fuel: fuelSchema,
    active: z.boolean(),
  })
  .strict();

// The list may be empty: a branch types its vehicles when it has them.
export const vehiclesSettingSchema = z.array(vehicleSchema).superRefine((items, ctx) => {
  const seen = new Set<string>();
  items.forEach((item, idx) => {
    if (seen.has(item.vehicle_no)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [idx, 'vehicle_no'],
        message: 'Each vehicle number can be used only once.',
      });
    }
    seen.add(item.vehicle_no);
  });
});

export const vehicleRefSchema = z
  .object({
    vehicle_no: z.string().min(1),
    label: z.string(),
  })
  .strict();

const amountPaiseSchema = z.number().int().positive().max(100_000_000);

export const vehicleLogFuelEntrySchema = z
  .object({
    amount_paise: amountPaiseSchema,
    litres_milli: z.number().int().positive(),
    method: methodSchema,
    station: z.string().nullable(),
  })
  .strict();

export const vehicleLogExpenseSchema = z
  .object({
    amount_paise: amountPaiseSchema,
    note: z.string().min(1),
    method: methodSchema,
  })
  .strict();

export const vehicleLogSchema = z
  .object({
    id: positiveIntIdSchema,
    log_date: isoDateSchema,
    vehicle: vehicleRefSchema,
    // The in-charge's staff row.
    driver: refSchema,
    start_km: z.number().int().nonnegative(),
    end_km: z.number().int().nonnegative(),
    // end_km - start_km
    km: z.number().int().nonnegative(),
    fuel: fuelSchema,
    fuel_entry: vehicleLogFuelEntrySchema.nullable(),
    other_expenses: z.array(vehicleLogExpenseSchema),
    // fuel + other expenses
    total_paise: z.number().int().nonnegative(),
    note: z.string().nullable(),
    created_at: z.string().min(1),
    created_by_name: z.string().min(1),
    voided_at: z.string().nullable(),
    voided_by_name: z.string().nullable(),
    void_reason: z.string().nullable(),
  })
  .strict();

// BR-VEH-08. Cancelled entries are left out; the cost per km is null when the km run is 0.
export const vehicleLogTotalsSchema = z
  .object({
    entries: z.number().int().nonnegative(),
    km: z.number().int().nonnegative(),
    fuel_paise: z.number().int().nonnegative(),
    litres_milli: z.number().int().nonnegative(),
    other_paise: z.number().int().nonnegative(),
    total_paise: z.number().int().nonnegative(),
    cost_per_km_paise: z.number().int().nonnegative().nullable(),
  })
  .strict();

// EP-VEH-01: GET /api/vehicle-log/vehicles
export const vehicleLogVehicleSchema = z
  .object({
    vehicle_no: z.string().min(1),
    label: z.string(),
    fuel: fuelSchema,
    last_end_km: z.number().int().nonnegative().nullable(),
    last_date: isoDateSchema.nullable(),
  })
  .strict();

export const epVeh01ResponseSchema = z
  .object({
    items: z.array(vehicleLogVehicleSchema),
  })
  .strict();

// EP-VEH-02: GET /api/vehicle-log
export const epVeh02QuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    vehicle_no: z.string().max(20).optional(),
    driver_staff_id: z.string().regex(/^[1-9]\d*$/).optional(),
    voided: z.enum(['yes', 'no', 'all']).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 200, 'Limit must be between 1 and 200')
      .optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict();

export const vehicleLogByVehicleSchema = vehicleLogTotalsSchema
  .extend({ vehicle: vehicleRefSchema })
  .strict();
export const vehicleLogByDriverSchema = vehicleLogTotalsSchema.extend({ driver: refSchema }).strict();

export const epVeh02ResponseSchema = z
  .object({
    items: z.array(vehicleLogSchema),
    next_cursor: z.string().nullable(),
    totals: vehicleLogTotalsSchema,
    // null for a Vehicle In-charge, who reads only their own entries (D-109).
    by_vehicle: z.array(vehicleLogByVehicleSchema).nullable(),
    by_driver: z.array(vehicleLogByDriverSchema).nullable(),
  })
  .strict();

// EP-VEH-03: POST /api/vehicle-log (BR-VEH-02). `fuel` here is the fuel bought, not the fuel type:
// the type is copied from the vehicle. Litres are required when fuel is entered.
export const epVeh03RequestSchema = z
  .object({
    log_date: isoDateSchema,
    vehicle_no: vehicleNoInputSchema,
    start_km: z.number().int().nonnegative(),
    end_km: z.number().int().nonnegative(),
    fuel: z
      .object({
        amount_paise: amountPaiseSchema,
        litres_milli: z.number().int().positive(),
        method: methodSchema,
        station: z.string().trim().max(100).optional(),
      })
      .strict()
      .optional(),
    other_expenses: z
      .array(
        z
          .object({
            amount_paise: amountPaiseSchema,
            note: z.string().trim().min(2, 'Say what it was (2 to 200 characters).').max(200),
            method: methodSchema,
          })
          .strict(),
      )
      .max(10)
      .optional(),
    note: z.string().trim().max(500).optional(),
    confirm: z.array(z.string().min(1)).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.end_km < data.start_km) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_km'],
        message: 'The end km cannot be below the start km.',
      });
    }
  });

export const epVeh03ResponseSchema = z.object({ log: vehicleLogSchema }).strict();

// EP-VEH-04: POST /api/vehicle-log/:id/void
export const epVeh04RequestSchema = z
  .object({
    reason: z.string().trim().min(5, 'Enter a reason (at least 5 characters).').max(200),
  })
  .strict();

export const epVeh04ResponseSchema = z.object({ log: vehicleLogSchema }).strict();
