import { apiFetch } from "@/lib/api";
type Contact = { name: string; email: string };
export type Listing = {
  _id: string; title: string; city: string; area: number; rent: number;
  status: "Pending" | "Approved" | "Rejected" | "Paused" | "Leased" | "Withdrawn";
  __v: number;
  pin?: {lat:number;lng:number}|null;
  description?: string; locality?: string; furnishing?: string;
  photos?: { _id: string }[];
  reviews?: {average:number;count:number};
  saved?: boolean; enquired?: boolean; owner?: Contact; enquiries?: Contact[];
};
const api = process.env.NEXT_PUBLIC_API_URL;

export async function request(path = "", method = "GET", body?: object) {
  if (!api) throw new Error("The listings service is not configured.");
  const response = await apiFetch(api + "/listings" + path, {
    method, cache: "no-store",
    headers: body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => { throw new Error("Unexpected server response. Refresh and retry."); });
  if (!response.ok) throw new Error(result.message || "Please try again.");
  if(method!=="GET"&&!path.startsWith("/alerts"))window.dispatchEvent(new Event("ricozz-refresh"));
  return result;
}
