import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader:false,
  async headers(){
    return [{source:"/:path*",headers:[
      {key:"Content-Security-Policy",value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(self)"}
    ]}];
  },
  async redirects() {
    if(process.env.NEXT_PUBLIC_LANDLORD==="true") return [
      {source:"/login",destination:"/owners?login=1",permanent:false},
      ...["/","/signup","/home","/create-workspace","/customers","/admin/dashboard","/users","/crm","/sales","/landlord/start"].map(source=>({source,destination:"/owners",permanent:false}))
    ];
    if (process.env.NEXT_PUBLIC_MARKETPLACE !== "true") return [];
    return ["/", "/login", "/create-workspace"].map(source => ({
      source, destination: source === "/" ? "/home" : source === "/login" ? "/offices?login=1" : "/offices", permanent:false
    }));
  }
};

export default nextConfig;
