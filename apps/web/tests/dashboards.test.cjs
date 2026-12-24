// Run from apps/web with node --import tsx --test tests/dashboards.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const dom = new JSDOM("<body></body>", { url: "https://example.test/" });
const { window } = dom;
Object.assign(globalThis, {
  window, Event: window.Event, self: window, document: window.document, location: window.location,
  HTMLElement: window.HTMLElement, Node: window.Node, FormData: window.FormData,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestIdleCallback: () => 0, cancelIdleCallback: () => {},
});
window.scrollTo = () => {};
window.requestIdleCallback = requestIdleCallback;
window.cancelIdleCallback = cancelIdleCallback;
process.env.NEXT_PUBLIC_API_URL = "https://example.test/api/v1";
require.extensions[".css"] = module => { module.exports = {}; };
const React = require("react");
const { render, screen, fireEvent, cleanup } = require("@testing-library/react");
const { AuthProvider } = require("../src/components/auth/auth-provider");
const { dashboardPath } = require("../src/lib/dashboard");
const Dashboard = require("../src/app/listings/page").default;

test("role dashboards submit the correct changes and filter listings", async t => {
  t.after(cleanup);
  for (const role of ["Landlord", "Admin", "Tenant"]) {
    const user = { id: "1", name: "Demo", role };
    window.history.replaceState({}, "", dashboardPath(role));
    window.sessionStorage.setItem("tenant-workspace.access-token", "demo");
    window.sessionStorage.setItem("tenant-workspace.user", JSON.stringify(user));
    const changes = [];
    global.fetch = async (url, init) => {
      if (url.endsWith("/auth/me")) return Response.json({ success: true, user });
      if (init.method !== "GET") {
        changes.push([init.method, url.split("/").pop(), init.body && JSON.parse(init.body)]);
        return Response.json({ success: true });
      }
      return Response.json({ data: [{ _id: "office", __v: 4, title: "Studio", city: "Pune", area: 700, rent: 24000,
        status: role === "Admin" ? "Pending" : "Approved" }] });
    };
    render(React.createElement(AuthProvider, null, React.createElement(Dashboard)));
    await screen.findByText("Studio");
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "Delhi" } });
    assert.equal(screen.queryByText("Studio"), null);
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(screen.getByText(/Advanced filters/));
    fireEvent.change(screen.getByLabelText("Max rent (₹)"), { target: { value: "23000" } });
    assert.equal(screen.queryByText("Studio"), null);
    fireEvent.change(screen.getByLabelText("Max rent (₹)"), { target: { value: "24000" } });
    assert.ok(screen.getByText("Studio"));
    fireEvent.change(screen.getByLabelText("Min area (sq ft)"), { target: { value: "701" } });
    assert.equal(screen.queryByText("Studio"), null);
    fireEvent.click(screen.getByText("Reset filters"));
    assert.equal(screen.getByText(/photos$/).closest("a").getAttribute("href"),"/listings/office");
    if (role === "Landlord") {
      fireEvent.click(screen.getByText("Edit property"));
      fireEvent.change(screen.getByLabelText("Monthly rent (₹)"), { target: { value: "25000" } });
      fireEvent.click(screen.getByText("Save and resubmit"));
      await screen.findByText("Submitted for review.");
      assert.equal(changes[0][2].rent, 25000);
      fireEvent.click(screen.getByText(/^All ·/));
      window.confirm = () => false;
      fireEvent.click(screen.getByText("Withdraw"));
      assert.equal(changes.length, 1);
      window.confirm = () => true;
      fireEvent.click(screen.getByText("Withdraw"));
      await screen.findByText("Property withdrawn.");
      assert.deepEqual(changes[1], ["POST", "withdraw", { version: 4 }]);
    } else if (role === "Admin") {
      fireEvent.click(screen.getByText("Approve"));
      await screen.findByText("Listing approved.");
      assert.deepEqual(changes[0], ["PATCH", "office", { status: "Approved", version: 4 }]);
    } else {
      assert.equal(screen.queryByText("Edit property"), null);
      fireEvent.click(screen.getByText("Send enquiry"));
      await screen.findByText("Enquiry sent to Ricozz.");
      assert.equal(changes[0][1], "enquiries");
    }
    cleanup();
  }
});
test("property gallery loads authenticated images and changes selection", async t => {
  t.after(cleanup);
  const { PathParamsContext } = require("next/dist/shared/lib/hooks-client-context.shared-runtime");
  const Detail = require("../src/app/listings/[id]/page").default;
  const user = { id: "1", name: "Demo", role: "Tenant" };
  window.sessionStorage.setItem("tenant-workspace.access-token", "demo");
  window.sessionStorage.setItem("tenant-workspace.user", JSON.stringify(user));
  global.fetch = async (url,init) => {
    assert.equal(init.headers.get ? init.headers.get("Authorization") : init.headers.Authorization,"Bearer demo");
    if (url.endsWith("/auth/me")) return Response.json({success:true,user});
    if (url.includes("/photos/")) return new Response(new Blob(["photo"]));
    return Response.json({data:{_id:"office",title:"Studio",city:"Pune",area:700,rent:24000,status:"Approved",
      photos:[{_id:"one"},{_id:"two"}]}});
  };
  render(React.createElement(AuthProvider,null,React.createElement(PathParamsContext.Provider,{value:{id:"office"}},React.createElement(Detail))));
  await screen.findByAltText("Studio · photo 1");
  fireEvent.click(screen.getByText("Next"));
  await screen.findByAltText("Studio · photo 2");
  fireEvent.click(screen.getByLabelText("Show photo 1"));
  await screen.findByAltText("Studio · photo 1");
  assert.equal(screen.queryByText("Remove selected photo"), null);
});
test("enquiry controls for landlord, admin, consultant and tenant", async t => {
  t.after(cleanup);
  const Board = require("../src/app/enquiries/page").default;
  for (const role of ["Landlord","Admin","Consultant","Tenant"]) {
    const user = {id:"1", name:"Demo", role};
    window.sessionStorage.setItem("tenant-workspace.access-token","demo");
    window.sessionStorage.setItem("tenant-workspace.user",JSON.stringify(user));
    window.confirm = () => true;
    const changes=[];
    global.fetch = async (url,init) => {
      if (url.endsWith("/auth/me")) return Response.json({success:true,user});
      if (init.method === "POST") {
        changes.push(JSON.parse(init.body));
        return Response.json({success:true});
      }
      return Response.json({consultants:[{name:"Agent",_id:"agent"}],data:[{
        title:"Suite A",city:"Pune",status:"Approved",listing:"office",tenant:"tenant",
        consultant:"Agent",linked:true,client:{name:"Client",company:"Demo",_id:"crm"},
        slots:[{start:"2027-03-10T04:30:00.000Z",id:"time",state:"Open"},
          {start:"2026-03-01T04:30:00.000Z",id:"past",state:"Completed"}]
      }]});
    };
    render(React.createElement(AuthProvider,null,React.createElement(Board)));
    await screen.findByText("Suite A");
    if (role==="Landlord") {
      fireEvent.change(screen.getByLabelText("Visit date"),{target:{value:"2027-03-10"}});
      fireEvent.click(screen.getByText("Add availability"));
      await screen.findByText("Availability published.");
      assert.equal(changes[0].start,"2027-03-10T04:30:00.000Z");
    } else if (role==="Admin") {
      fireEvent.change(screen.getByLabelText("CRM consultant"),{target:{value:"agent"}});
      fireEvent.click(screen.getByText("Assign client"));
      await screen.findByText("CRM consultant assigned.");
      assert.equal(changes[0].consultant,"agent");
      fireEvent.change(screen.getByLabelText("Commission (₹)"),{target:{value:"2000"}});
      fireEvent.click(screen.getByText("Close agreed deal"));
      await screen.findByText("Deal recorded.");
      assert.equal(changes[1].commission,2000);
    } else if (role==="Consultant") {
      fireEvent.click(screen.getByText("Book visit"));
      await screen.findByText("Visit scheduled.");
      assert.deepEqual(changes[0],{tenant:"tenant",slot:"time"});
      assert.equal(screen.queryByText("Close agreed deal"),null);
      fireEvent.change(screen.getByLabelText("Next follow-up (IST)"),{target:{value:"2030-01-01T12:30"}});
      fireEvent.change(screen.getByLabelText("Staff note"),{target:{value:"Call back"}});
      fireEvent.click(screen.getByText("Save follow-up"));
      await screen.findByText("Follow-up saved.");
      assert.equal(changes[1].due,"2030-01-01T07:00:00.000Z");
    } else {
      fireEvent.change(screen.getByLabelText("Rating"),{target:{value:"4"}});
      fireEvent.change(screen.getByLabelText("Feedback for Ricozz"),{target:{value:"Good fit"}});
      fireEvent.click(screen.getByText("Submit feedback"));
      await screen.findByText("Feedback submitted.");
      assert.equal(changes[0].rating,4);
      assert.equal(screen.queryByText("Assign client"),null);
    }
    cleanup();
  }
});
