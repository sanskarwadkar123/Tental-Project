import Link from "next/link";
import css from "../../sales/sales.module.css";
export default function Start(){
 return <main className={css.page}>
   <header><strong>RICOZZ / LANDLORDS</strong><Link href="https://ricozz-landlords.vercel.app/login">Sign in</Link></header>
   <h1>List your office in Pune</h1>
   <p>Start with one office. You can add more spaces after your company is approved.</p>
   <article><h2>1 · Submit your office</h2><p>Have your company details, locality, area in sq ft and monthly rent ready. Only submit spaces you are authorised to list.</p>
   <Link href="/pune?role=landlord&via=leasing">Apply with office details →</Link></article>
   <article><h2>2 · Set up your account</h2><p>Already applied? Use your invitation after review. For direct registration you need an email verification code. If delivery is unavailable, use the application above.</p>
   <Link href="https://ricozz-landlords.vercel.app">Register directly →</Link></article>
   <article><h2>3 · Complete your listing</h2><p>Once approved, confirm availability, pin the location, upload authorised photos and submit for review. Only approved properties appear to customers.</p>
   <Link href="/landlord/dashboard">Open my dashboard →</Link></article>
 </main>
}