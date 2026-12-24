import Link from "next/link";

const privacySections=[
  ["Account and company details","Ricozz uses names, email addresses, phone numbers, company and registration details to manage pilot access, send verification codes, review applications and assign consultants. Sign-in uses browser session storage. Shared devices should be signed out after use."],
  ["Office search and communication","We process office details, locations, images, saves, enquiries, negotiation messages, appointments and feedback to show suitable properties, coordinate visits and record agreements. Browser preferences help personalise results. Location and notifications are optional. You can revoke them in your browser. Map and direction services may receive location coordinates and network information."],
  ["Who can see your data","Approved listing details are available to signed-in customers. Landlords receive relevant messages and visit information. Assigned staff and workspace administrators use enquiry records to manage follow-ups. Administrators record commissions and receipts. Visit ratings can appear as an aggregate. Staff notes are internal."],
  ["Identity and property evidence","For this pilot, use synthetic documents only. Do not submit raw government IDs, bank details, signatures or unredacted deeds. Proof images are encrypted and restricted to workspace administrators for manual review. We remove the active image on review and schedule unreviewed images for deletion after seven days. Decisions, reviewer identifiers and rejection reasons can remain on file."],
  ["Service providers and retention","Ricozz uses Vercel for hosting and private cloud backups, MongoDB Atlas for data and Resend for email. Push providers deliver optional alerts. Notifications are scheduled for deletion after 60 days. Account, listing and deal records remain until removed by an authorised operator. Encrypted local and cloud backups can retain earlier copies after deletion. Cloud rotation keeps the seven latest snapshots. Local copies are managed separately."],
  ["Your choices and requests","Edit your listing, withdraw an office, disable browser permissions or sign out at any time. To request access, correction, deletion or a review of a decision, contact the Ricozz representative who invited you through your original invitation channel. Include the account email and relevant listing title. Never send passwords, codes or identity images in a support message."]
];
const termsSections=[
  ["Using the pilot","Ricozz provides an invitation-based commercial office search and coordination pilot. Use it only for accounts and businesses you are authorised to represent. Use test documents during the pilot. Keep sign-in credentials private and report suspected misuse to your pilot representative."],
  ["Publishing offices","Landlords must have permission to market the office and share its descriptions, photographs and location. Keep availability and rent accurate. Identity and property reviews are manual checks. They do not certify legal title, guarantee availability or replace independent checks. Earlier pilot listings may predate these checks."],
  ["Appointments and availability","Only book visits you intend to attend. Cancel or reschedule promptly if plans change. Pausing, leasing or withdrawing a listing cancels open and scheduled listing visits. Reopening a paused or leased listing requires resubmission. Withdrawal is final."],
  ["Negotiations and payments","The platform supports price offers up to 3.5% below the current listed rent. Chat acceptance records a negotiation outcome. It does not execute a lease, transfer property or collect payment. Confirm the final rent, deposit, fees, taxes and authority to lease independently. Commission entries are internal records of amounts agreed or already received. Statements are not tax invoices."],
  ["Responsible use","Do not post misleading listings, impersonate others, submit confidential documents in chat or reviews, scrape personal information or attempt to access another workspace. Submit feedback only for visits you attended. Administrators may reject submissions or restrict access to protect participants."],
  ["Changes, support and exit","Features and availability may change during testing. Review updated terms before continuing. Contact the representative who invited you through your original invitation channel to report a concern, dispute an entry or request account closure. Stop using the pilot if you do not accept these terms."]
];
export default function Policy({privacy}:{privacy:boolean}){
  return <main style={{maxWidth:760,margin:"0 auto",padding:"48px 24px",lineHeight:1.7,color:"#203b32",background:"#fffef9"}}>
    <Link href={process.env.NEXT_PUBLIC_MARKETPLACE==="true"?"/offices":"/login"}>← Ricozz</Link>
    <p>COMMERCIAL OFFICES · PILOT</p>
    <h1>{privacy?"Privacy policy":"Terms of use"}</h1>
    {(privacy?privacySections:termsSections).map(([title,body])=><section key={title}>
      <h2 style={{marginTop:28,fontSize:21}}>{title}</h2><p>{body}</p>
    </section>)}
  </main>
}
