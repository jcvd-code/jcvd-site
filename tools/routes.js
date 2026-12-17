// Run from the repo root after adding a product or collection:  node tools/routes.js .
// writes one folder per public address (copy of index.html) + sitemap.xml
const fs=require('fs'),path=require('path');const root=path.resolve(process.argv[2]||'.');
global.window={};require(path.join(root,'assets/content.js'));const C=window.JCVD;
const sl=t=>t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const PUB={},INT={};const add=(k,v)=>{if(INT[v])v=v+"-"+sl(k);PUB[k]=v;INT[v]=k;};
C.collections.forEach(c=>add((c.partner?"p-":"c-")+c.handle,c.partner?sl(c.handle):sl(c.label).replace(/-/g,"")));
Object.keys(C.products).forEach(k=>{const p=C.products[k];add("product-"+k,sl(p.num?p.num+" "+p.name:p.name));});
const idx=fs.readFileSync(path.join(root,'index.html'));const out=[];
for(const v of Object.values(PUB)){fs.mkdirSync(path.join(root,v),{recursive:true});fs.writeFileSync(path.join(root,v,'index.html'),idx);out.push(v);}
const main=['','about','projects','products','partners','contact','policies','case-0','case-1','case-2'];
fs.writeFileSync(path.join(root,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+main.concat(out).map(u=>`  <url><loc>https://www.jcvd.com.br/${u}</loc></url>`).join('\n')+'\n</urlset>\n');
console.log(JSON.stringify(PUB,null,0));
