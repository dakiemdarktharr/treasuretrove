import { z } from 'zod';
import { GROUPS, type GroupName } from './inventory';

// Server only: keeps the validation library out of the browser download.
const optionalText = (max: number) => z.string().trim().max(max).default('');
export const partSchema = z.object({
  partId: z
    .string()
    .trim()
    .min(1, 'Enter a part ID.')
    .max(100, 'Keep the ID under 100 characters.')
    .refine((v) => /[\p{L}\p{N}]/u.test(v), 'Use a letter or number in the ID.'),
  quantity: z
    .number()
    .int('Use a whole number.')
    .min(0, 'Quantity cannot be negative.')
    .max(1_000_000, 'Maximum quantity is 1,000,000.'),
  name: optionalText(150),
  type: optionalText(100),
  usage: optionalText(500),
  location: optionalText(100),
  notes: optionalText(2000),
  group: z.enum(GROUPS.map((g) => g.name) as [GroupName, ...GroupName[]]).optional(),
});
