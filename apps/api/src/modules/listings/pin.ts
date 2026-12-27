import {z} from "zod";

// Reject the common unset GPS sentinel as well as incomplete coordinates.
export const entrancePin=z.object({
  lat:z.number().finite().min(-90).max(90),
  lng:z.number().finite().min(-180).max(180)
}).strict().refine(p=>p.lat!==0||p.lng!==0,"Select the office entrance.");
