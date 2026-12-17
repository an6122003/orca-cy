import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** A phone names the machine only; the host reads its address from Tailscale again. */
export const TailscaleMachinesPairPhoneParams = lazyZodSchema(() =>
  z.object({ machineId: z.string().min(1).max(128) }).strict()
)
