const {Pool}=require('pg');
require('dotenv').config();
const url=process.env.DATABASE_URL||'';
if(!url)throw Error('DATABASE_URL is required');
const local=/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)(:|\/)/i.test(url);
const pool=new Pool({connectionString:url,ssl:local?false:{rejectUnauthorized:true,...(process.env.PG_CA_CERT?{ca:process.env.PG_CA_CERT.replace(/\\n/g,'\n')}:{} )},max:10,connectionTimeoutMillis:8000});
module.exports=pool;
