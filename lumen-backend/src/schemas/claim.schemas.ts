import { z } from "zod";
import { MAX_CLAIM_TEXT_LENGTH } from "../domain/claim-signals";

// Allows some headroom for identifiers that are removed during minimization.
export const claimCheckSchema = z.object({
  text: z.string().trim().min(1).max(MAX_CLAIM_TEXT_LENGTH + 500),
}).strict();
