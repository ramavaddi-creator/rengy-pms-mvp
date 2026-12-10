const test=require('node:test'),assert=require('node:assert/strict');
const b=require('../src/services/brand-extract');
test('website domain safety blocks localhost and addresses',()=>{
 for(const value of ['localhost','http://127.0.0.1','http://192.168.1.2','http://internal.local','https://example.com:8443','ftp://example.com','https://a@external.com']){
  assert.throws(()=>b.safeUrl(value));
 }
 assert.equal(b.publicIPv4('10.1.0.2'),false);
 assert.equal(b.publicIPv4('169.254.169.254'),false);
 assert.equal(b.publicIPv4('203.0.113.12'),false);
 assert.equal(b.publicIPv4('8.8.8.8'),true);
});
test('extracts brand colors and enforces readable button text',()=>{
 const html='<html><head><title>Acme Industries | Home</title><meta name="theme-color" content="#163c67"><style>:root{--brand-primary:#163c67;--accent:#ee9933}</style></head></html>';
 const result=b.analyze(html,'','https://acme.org');
 assert.equal(result.brandName,'Acme Industries');
 assert.equal(result.primary,'#163C67');
 assert.equal(result.accent,'#EE9933');
 assert.ok(result.contrastRatio>=4.5);
});
test('validates manual brand values and rejects executable CSS injection',()=>{
 assert.throws(()=>b.validateTheme({brandName:'Fake',primary:'url(javascript:alert(1))',accent:'#133344'}));
 const theme=b.validateTheme({brandName:'Acme',primary:'#ffbb00',accent:'#124567'});
 assert.equal(theme.onPrimary,'#152C3A');
});
