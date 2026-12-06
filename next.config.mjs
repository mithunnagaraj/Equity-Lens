const authOrigin=process.env.NEXT_PUBLIC_SUPABASE_URL
 ?new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
 :null;

export default {
 poweredByHeader:false,
 async headers(){return [{source:'/:path*',headers:[
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'Referrer-Policy',value:'no-referrer'},
 {key:'X-Frame-Options',value:'DENY'},
 {key:'Content-Security-Policy',value:`frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; connect-src 'self'${authOrigin?' '+authOrigin:''};`}]}];}
};
