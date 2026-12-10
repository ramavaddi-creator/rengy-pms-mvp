require('dotenv').config();
const bcrypt=require('bcryptjs'),pool=require('./pool');
(async()=>{
 const email=String(process.env.ADMIN_BOOTSTRAP_EMAIL||'').trim().toLowerCase();
 const password=process.env.ADMIN_BOOTSTRAP_PASSWORD||'';
 if(!email||password.length<16)throw Error('Set ADMIN_BOOTSTRAP_EMAIL and a unique ADMIN_BOOTSTRAP_PASSWORD of 16+ characters');
 if(['Rengy@123','Welcome@Rengy2026'].includes(password))throw Error('Unsafe demo password');
 const r=await pool.query('SELECT id FROM employees WHERE lower(email)=$1 AND (role=$2 OR is_hr_admin=true)',[email,'ceo']);
 if(r.rowCount!==1)throw Error('Exactly one existing authorized admin account must match');
 const hash=await bcrypt.hash(password,12);
 await pool.query('UPDATE employees SET password_hash=$1,password_reset_required=false WHERE id=$2',[hash,r.rows[0].id]);
 console.log('Administrator credential provisioned for existing account');
})().then(()=>pool.end()).catch(e=>{console.error(e.message);process.exit(1);});
